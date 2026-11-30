"""Buy, Sell & Donate listings (any verified client can post and unlock)."""
from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db, utcnow
from app.core.deps import get_optional_user, get_verified_user, is_admin
from app.core.errors import AppError, pick_lang
from app.models import Area, GoodsListing, ListingImage, Report, Unlock, User
from app.schemas import GoodsCategory, GoodsIn, GoodsType, GoodsUpdateIn, StatusIn
from app.services.refunds import refund_unlock
from app.services.serializers import goods_out, images_for, rating_summary
from app.services.settings_store import get_setting

router = APIRouter(prefix="/goods", tags=["goods"])


async def _unlocked_ids(db: AsyncSession, user_id: int, ids: list[int]) -> set[int]:
    if not ids:
        return set()
    rows = (await db.execute(
        select(Unlock.listing_id).where(
            Unlock.user_id == user_id,
            Unlock.listing_type == "goods",
            Unlock.listing_id.in_(ids),
            Unlock.refunded.is_(False),
        )
    )).scalars().all()
    return set(rows)


async def _set_images(db: AsyncSession, listing_id: int, urls: list[str]) -> None:
    existing = (await db.execute(
        select(ListingImage).where(ListingImage.listing_type == "goods", ListingImage.listing_id == listing_id)
    )).scalars().all()
    for img in existing:
        await db.delete(img)
    for idx, url in enumerate(urls[:8]):
        db.add(ListingImage(listing_type="goods", listing_id=listing_id, url=url, sort_order=idx))


@router.get("")
async def list_goods(
    request: Request,
    type: GoodsType | None = None,
    category: GoodsCategory | None = None,
    area_id: int | None = None,
    max_price: int | None = Query(default=None, ge=0),
    q: str | None = Query(default=None, max_length=80),
    sort: Literal["newest", "price_asc", "price_desc"] = "newest",
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    user: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    lang = pick_lang(request)
    stmt = select(GoodsListing).where(GoodsListing.status == "active", GoodsListing.expires_at > utcnow())
    if type:
        stmt = stmt.where(GoodsListing.type == type)
    if category:
        stmt = stmt.where(GoodsListing.category == category)
    if area_id:
        stmt = stmt.where(GoodsListing.area_id == area_id)
    if max_price is not None:
        stmt = stmt.where(GoodsListing.price <= max_price)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(GoodsListing.title.ilike(like) | GoodsListing.description.ilike(like))

    total = await db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    order = {
        "newest": GoodsListing.created_at.desc(),
        "price_asc": GoodsListing.price.asc(),
        "price_desc": GoodsListing.price.desc(),
    }[sort]
    items = (await db.execute(stmt.order_by(order).offset((page - 1) * page_size).limit(page_size))).scalars().all()

    ids = [i.id for i in items]
    imgs = await images_for(db, "goods", ids)
    unlocked = await _unlocked_ids(db, user.id, ids) if user else set()
    admin = is_admin(user)
    out = [
        goods_out(
            item,
            imgs.get(item.id, []),
            show_private=bool(admin or (user and item.owner_id == user.id) or item.id in unlocked),
            lang=lang,
            unlocked=item.id in unlocked,
            is_owner=bool(user and item.owner_id == user.id),
        )
        for item in items
    ]
    return {"items": out, "total": total, "page": page, "page_size": page_size}


@router.get("/mine")
async def my_goods(request: Request, user: User = Depends(get_verified_user), db: AsyncSession = Depends(get_db)):
    lang = pick_lang(request)
    items = (await db.execute(
        select(GoodsListing).where(GoodsListing.owner_id == user.id, GoodsListing.status != "deleted")
        .order_by(GoodsListing.created_at.desc())
    )).scalars().all()
    imgs = await images_for(db, "goods", [i.id for i in items])
    return [goods_out(i, imgs.get(i.id, []), show_private=True, lang=lang, is_owner=True) for i in items]


@router.get("/{listing_id}")
async def get_goods_detail(
    listing_id: int,
    request: Request,
    user: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    listing = await db.get(GoodsListing, listing_id)
    if listing is None or listing.status == "deleted":
        raise AppError("not_found", 404)
    lang = pick_lang(request)
    is_owner = bool(user and listing.owner_id == user.id)
    unlocked = listing.id in (await _unlocked_ids(db, user.id, [listing.id]) if user else set())
    show_private = bool(is_admin(user) or is_owner or unlocked)

    imgs = await images_for(db, "goods", [listing.id])
    rating = await rating_summary(db, listing.owner_id)
    data = goods_out(listing, imgs.get(listing.id, []), show_private=show_private, lang=lang,
                     owner_rating=rating, unlocked=unlocked, is_owner=is_owner)
    if is_owner:
        data["owner_stats"] = {
            "unlocks": await db.scalar(select(func.count()).select_from(Unlock).where(
                Unlock.listing_type == "goods", Unlock.listing_id == listing.id, Unlock.refunded.is_(False))) or 0,
            "open_reports": await db.scalar(select(func.count()).select_from(Report).where(
                Report.listing_type == "goods", Report.listing_id == listing.id, Report.status == "open")) or 0,
        }
    return data


@router.post("", status_code=201)
async def create_goods(
    data: GoodsIn,
    request: Request,
    user: User = Depends(get_verified_user),
    db: AsyncSession = Depends(get_db),
):
    if await db.get(Area, data.area_id) is None:
        raise AppError("invalid_area")
    days = int(await get_setting(db, "other_expiry_days") or 15)
    listing = GoodsListing(
        owner_id=user.id,
        type=data.type,
        category=data.category,
        condition=data.condition,
        area_id=data.area_id,
        title=data.title.strip(),
        description=data.description.strip(),
        price=0 if data.type == "donate" else data.price,
        pickup_address=data.pickup_address.strip(),
        contact_phone=data.contact_phone,
        expires_at=utcnow() + timedelta(days=days),
    )
    db.add(listing)
    await db.flush()
    if data.images:
        await _set_images(db, listing.id, data.images)
    await db.commit()
    await db.refresh(listing)
    imgs = await images_for(db, "goods", [listing.id])
    return goods_out(listing, imgs.get(listing.id, []), show_private=True, lang=pick_lang(request), is_owner=True)


@router.patch("/{listing_id}")
async def update_goods(
    listing_id: int,
    data: GoodsUpdateIn,
    request: Request,
    user: User = Depends(get_verified_user),
    db: AsyncSession = Depends(get_db),
):
    listing = await db.get(GoodsListing, listing_id)
    if listing is None or listing.status == "deleted":
        raise AppError("not_found", 404)
    if listing.owner_id != user.id and not is_admin(user):
        raise AppError("forbidden", 403)

    patch = data.model_dump(exclude_unset=True)
    images = patch.pop("images", None)
    if listing.type == "donate" and "price" in patch:
        patch["price"] = 0
    for k, v in patch.items():
        setattr(listing, k, v)
    if images is not None:
        await _set_images(db, listing.id, images)
    await db.commit()
    await db.refresh(listing)
    imgs = await images_for(db, "goods", [listing.id])
    return goods_out(listing, imgs.get(listing.id, []), show_private=True, lang=pick_lang(request), is_owner=True)


@router.patch("/{listing_id}/status")
async def update_goods_status(
    listing_id: int,
    data: StatusIn,
    user: User = Depends(get_verified_user),
    db: AsyncSession = Depends(get_db),
):
    listing = await db.get(GoodsListing, listing_id)
    if listing is None or listing.status == "deleted":
        raise AppError("not_found", 404)
    if listing.owner_id != user.id and not is_admin(user):
        raise AppError("forbidden", 403)
    if data.status not in ("active", "sold", "donated"):
        raise AppError("invalid", 422)
    listing.status = data.status
    await db.commit()
    return {"status": listing.status}


@router.post("/{listing_id}/renew")
async def renew_goods(listing_id: int, user: User = Depends(get_verified_user), db: AsyncSession = Depends(get_db)):
    listing = await db.get(GoodsListing, listing_id)
    if listing is None or listing.status == "deleted":
        raise AppError("not_found", 404)
    if listing.owner_id != user.id:
        raise AppError("forbidden", 403)
    days = int(await get_setting(db, "other_expiry_days") or 15)
    listing.expires_at = utcnow() + timedelta(days=days)
    if listing.status == "expired":
        listing.status = "active"
    await db.commit()
    return {"expires_at": listing.expires_at.isoformat()}


@router.delete("/{listing_id}")
async def delete_goods(listing_id: int, user: User = Depends(get_verified_user), db: AsyncSession = Depends(get_db)):
    listing = await db.get(GoodsListing, listing_id)
    if listing is None or listing.status == "deleted":
        raise AppError("not_found", 404)
    if listing.owner_id != user.id and not is_admin(user):
        raise AppError("forbidden", 403)
    listing.status = "deleted"
    listing.deleted_at = utcnow()

    cutoff = utcnow() - timedelta(hours=24)
    recent_unlocks = (await db.execute(
        select(Unlock).where(
            Unlock.listing_type == "goods",
            Unlock.listing_id == listing.id,
            Unlock.refunded.is_(False),
            Unlock.created_at >= cutoff,
        )
    )).scalars().all()
    refunded = 0
    for u in recent_unlocks:
        if await refund_unlock(db, u, "listing_deleted"):
            refunded += 1

    await db.commit()
    return {"status": "deleted", "refunded": refunded}