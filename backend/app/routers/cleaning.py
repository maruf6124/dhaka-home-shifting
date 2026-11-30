"""Home & Office Cleaning service (verified cleaners only)."""
from datetime import timedelta

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db, utcnow
from app.core.deps import get_optional_user, get_verified_user, has_verified_role, is_admin
from app.core.errors import AppError, pick_lang
from app.models import Area, CleaningListing, ListingImage, Report, Unlock, User, UserRole
from app.schemas import CleaningIn, CleaningUpdateIn, StatusIn
from app.services.contact_filter import clean_public_text
from app.services.notify import notify
from app.services.refunds import refund_unlock
from app.services.serializers import cleaning_out, images_for, rating_summary
from app.services.settings_store import get_setting
from app.services.wallet import spend

router = APIRouter(prefix="/cleaning", tags=["cleaning"])
LISTING_TYPE = "cleaning"


async def _get(db: AsyncSession, listing_id: int) -> CleaningListing:
    listing = await db.get(CleaningListing, listing_id)
    if listing is None or listing.status == "deleted":
        raise AppError("not_found", 404)
    return listing


async def _has_unlock(db: AsyncSession, user: User | None, listing_id: int) -> bool:
    if user is None:
        return False
    return bool(await db.scalar(select(Unlock.id).where(
        Unlock.user_id == user.id, Unlock.listing_type == LISTING_TYPE, Unlock.listing_id == listing_id,
        Unlock.refunded.is_(False),
    )))


async def _set_images(db: AsyncSession, listing_id: int, urls: list[str]) -> None:
    if len(urls) > 8:
        raise AppError("too_many_images")
    await db.execute(delete(ListingImage).where(ListingImage.listing_type == LISTING_TYPE, ListingImage.listing_id == listing_id))
    for i, url in enumerate(urls):
        db.add(ListingImage(listing_type=LISTING_TYPE, listing_id=listing_id, url=url[:500], sort_order=i))


@router.get("")
async def list_cleaning(
    request: Request,
    service_type: str | None = Query(
        default=None,
        pattern="^(deep_clean|move_in_out|sofa_carpet|kitchen_bath|water_tank|office_clean)$",
    ),
    area_id: int | None = None,
    max_price: int | None = None,
    equipment_only: bool = False,
    sort: str = Query(default="newest", pattern="^(newest|price_asc|price_desc)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
):
    now = utcnow()
    verified_cleaners = select(UserRole.user_id).where(UserRole.role == "cleaner", UserRole.kyc_status == "verified")
    q = select(CleaningListing).where(
        CleaningListing.status == "active",
        CleaningListing.expires_at > now,
        CleaningListing.owner_id.in_(verified_cleaners),
    )
    if service_type:
        q = q.where(CleaningListing.service_type == service_type)
    if area_id:
        child_ids = (await db.execute(select(Area.id).where(Area.parent_id == area_id))).scalars().all()
        q = q.where(CleaningListing.area_id.in_([area_id, *child_ids]))
    if max_price is not None:
        q = q.where(CleaningListing.base_price <= max_price)
    if equipment_only:
        q = q.where(CleaningListing.equipment_included.is_(True))

    total = await db.scalar(select(func.count()).select_from(q.subquery()))
    order = {
        "newest": CleaningListing.created_at.desc(),
        "price_asc": CleaningListing.base_price.asc(),
        "price_desc": CleaningListing.base_price.desc(),
    }[sort]
    rows = (await db.execute(q.order_by(order, CleaningListing.id.desc()).offset((page - 1) * page_size).limit(page_size))).scalars().unique().all()
    imgs = await images_for(db, LISTING_TYPE, [r.id for r in rows])
    lang = pick_lang(request)
    return {
        "items": [cleaning_out(r, imgs[r.id], show_private=False, lang=lang) for r in rows],
        "total": total, "page": page, "page_size": page_size,
    }


@router.get("/{listing_id}")
async def get_cleaning(listing_id: int, request: Request, user: User | None = Depends(get_optional_user), db: AsyncSession = Depends(get_db)):
    listing = await _get(db, listing_id)
    is_owner = user is not None and user.id == listing.owner_id
    admin = user is not None and is_admin(user)
    if listing.status in ("hidden", "removed") and not (is_owner or admin):
        raise AppError("listing_unavailable", 410)
    unlocked = await _has_unlock(db, user, listing_id)
    imgs = await images_for(db, LISTING_TYPE, [listing.id])
    room_id = None
    if unlocked:
        room_id = await db.scalar(select(Unlock.room_id).where(
            Unlock.user_id == user.id, Unlock.listing_type == LISTING_TYPE, Unlock.listing_id == listing_id))
    data = cleaning_out(
        listing, imgs[listing.id], show_private=is_owner or admin or unlocked, lang=pick_lang(request),
        owner_rating=await rating_summary(db, listing.owner_id), unlocked=unlocked, is_owner=is_owner,
    )
    data["room_id"] = room_id
    if is_owner:
        data["stats"] = {
            "unlocks": await db.scalar(select(func.count()).select_from(Unlock).where(
                Unlock.listing_type == LISTING_TYPE, Unlock.listing_id == listing_id)),
            "open_reports": await db.scalar(select(func.count()).select_from(Report).where(
                Report.listing_type == LISTING_TYPE, Report.listing_id == listing_id, Report.status == "open")),
        }
    return data


@router.post("", status_code=201)
async def create_cleaning(data: CleaningIn, user: User = Depends(get_verified_user), db: AsyncSession = Depends(get_db)):
    if not has_verified_role(user, "cleaner"):
        raise AppError("kyc_required", 403, {"role": "cleaner"})
    if await db.get(Area, data.area_id) is None:
        raise AppError("invalid", 422, {"field": "area_id"})

    days = await get_setting(db, "rent_expiry_days")
    costs = await get_setting(db, "costs")
    post_cost = int(costs.get("cleaning_post", costs.get("shifting_post", 5)))

    payload = data.model_dump(exclude={"images"})
    payload["title"] = clean_public_text(payload["title"])
    payload["description"] = clean_public_text(payload["description"])
    listing = CleaningListing(**payload, owner_id=user.id, status="active", expires_at=utcnow() + timedelta(days=int(days)))
    db.add(listing)
    await db.flush()
    await _set_images(db, listing.id, data.images)

    if post_cost > 0:
        await spend(
            db,
            user.id,
            post_cost,
            kind="post",
            ref_type="cleaning",
            ref_id=listing.id,
            note=f"cleaning_post:{listing.id}",
        )

    await db.commit()
    return {"id": listing.id, "diamonds_spent": post_cost}


@router.post("/{listing_id}/renew")
async def renew_cleaning(listing_id: int, user: User = Depends(get_verified_user), db: AsyncSession = Depends(get_db)):
    listing = await _get(db, listing_id)
    if listing.owner_id != user.id:
        raise AppError("forbidden", 403)
    if listing.status not in ("active", "expired"):
        raise AppError("listing_unavailable", 410)

    days = await get_setting(db, "rent_expiry_days")
    costs = await get_setting(db, "costs")
    post_cost = int(costs.get("cleaning_post", costs.get("shifting_post", 5)))

    if post_cost > 0:
        await spend(
            db,
            user.id,
            post_cost,
            kind="post",
            ref_type="cleaning",
            ref_id=listing.id,
            note=f"cleaning_renew:{listing.id}",
        )

    listing.expires_at = utcnow() + timedelta(days=int(days))
    listing.status = "active"
    await db.commit()
    return {"status": "active", "expires_at": listing.expires_at.isoformat(), "diamonds_spent": post_cost}


@router.patch("/{listing_id}")
async def update_cleaning(listing_id: int, data: CleaningUpdateIn, user: User = Depends(get_verified_user), db: AsyncSession = Depends(get_db)):
    listing = await _get(db, listing_id)
    if listing.owner_id != user.id:
        raise AppError("forbidden", 403)
    if listing.status == "removed":
        raise AppError("listing_unavailable", 410)
    changes = data.model_dump(exclude_unset=True, exclude={"images"})
    for field in ("title", "description"):
        if field in changes and changes[field] is not None:
            changes[field] = clean_public_text(changes[field])
    for key, value in changes.items():
        if value is not None:
            setattr(listing, key, value)
    if data.images is not None:
        await _set_images(db, listing.id, data.images)
    await db.commit()
    return {"status": "ok"}


@router.post("/{listing_id}/status")
async def set_cleaning_status(listing_id: int, data: StatusIn, user: User = Depends(get_verified_user), db: AsyncSession = Depends(get_db)):
    listing = await _get(db, listing_id)
    if listing.owner_id != user.id:
        raise AppError("forbidden", 403)
    if listing.status in ("hidden", "removed"):
        raise AppError("listing_unavailable", 410)
    if data.status == "active" and listing.expires_at < utcnow():
        raise AppError("listing_unavailable", 410)
    listing.status = data.status
    await db.commit()
    return {"status": listing.status}


@router.delete("/{listing_id}")
async def delete_cleaning(listing_id: int, user: User = Depends(get_verified_user), db: AsyncSession = Depends(get_db)):
    listing = await _get(db, listing_id)
    if listing.owner_id != user.id:
        raise AppError("forbidden", 403)
    hours = int(await get_setting(db, "delete_refund_hours"))
    since = utcnow() - timedelta(hours=hours)
    recent = (await db.execute(select(Unlock).where(
        Unlock.listing_type == LISTING_TYPE, Unlock.listing_id == listing_id,
        Unlock.refunded.is_(False), Unlock.created_at >= since,
    ))).scalars().all()
    for unlock in recent:
        await refund_unlock(db, unlock, "owner_deleted")
        await notify(db, unlock.user_id, "refund", listing.title, f"/cleaning/{listing_id}")
    listing.status = "deleted"
    listing.deleted_at = utcnow()
    await db.commit()
    return {"status": "deleted", "refunded": len(recent)}