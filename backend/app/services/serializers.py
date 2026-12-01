from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import is_admin
from app.models import CleaningListing, GoodsListing, ListingImage, RentListing, Review, ShiftingListing, User
from app.schemas import RoleOut, UserOut
from app.services.wallet import balance


async def user_out(db: AsyncSession, user: User) -> UserOut:
    paid, bonus = await balance(db, user.id)
    return UserOut(
        id=user.id,
        name=user.name,
        email=user.email,
        phone=user.phone,
        language=user.language,
        email_verified=user.email_verified_at is not None,
        roles=[RoleOut(role=r.role, kyc_status=r.kyc_status, review_note=r.review_note) for r in user.roles],
        is_admin=is_admin(user),
        balance=paid + bonus,
        paid_balance=paid,
        bonus_balance=bonus,
    )


async def rating_summary(db: AsyncSession, user_id: int) -> dict:
    avg, count = (
        await db.execute(
            select(func.avg(Review.rating), func.count(Review.id)).where(Review.target_user_id == user_id)
        )
    ).one()
    return {"avg": round(float(avg), 1) if avg else None, "count": count}


async def images_for(db: AsyncSession, listing_type: str, ids: list[int]) -> dict[int, list[str]]:
    if not ids:
        return {}
    rows = (
        await db.execute(
            select(ListingImage)
            .where(ListingImage.listing_type == listing_type, ListingImage.listing_id.in_(ids))
            .order_by(ListingImage.listing_id, ListingImage.sort_order)
        )
    ).scalars().all()
    out: dict[int, list[str]] = {i: [] for i in ids}
    for img in rows:
        out[img.listing_id].append(img.url)
    return out


def _area_payload(area, lang: str = "bn") -> dict | None:
    if area is None:
        return None
    return {
        "id": area.id,
        "name": area.name_en if lang == "en" else area.name_bn,
        "name_bn": area.name_bn,
        "name_en": area.name_en,
    }


def _owner_payload(owner, verified: bool, owner_rating: dict | None = None, include_name: bool = True) -> dict | None:
    if owner is None:
        return None
    payload = {"id": owner.id, "verified": verified, "rating": owner_rating}
    if include_name:
        payload["name"] = owner.name
    return payload


def rent_out(
    listing: RentListing,
    images: list[str],
    show_private: bool,
    lang: str = "bn",
    owner_rating: dict | None = None,
    unlocked: bool = False,
    is_owner: bool = False,
) -> dict:
    """Private fields are left out of the response (not just hidden in the UI)
    unless the viewer is the owner, an admin or has unlocked the post."""
    owner = getattr(listing, "owner", None)
    owner_verified = bool(
        owner and any(r.role == "landlord" and r.kyc_status == "verified" for r in (owner.roles or []))
    )
    data = {
        "id": listing.id,
        "type": listing.type,
        "area": _area_payload(getattr(listing, "area", None), lang),
        "title": listing.title,
        "description": listing.description,
        "rent": listing.rent,
        "service_charge": listing.service_charge,
        "advance_months": listing.advance_months,
        "rooms": listing.rooms,
        "baths": listing.baths,
        "size_sqft": listing.size_sqft,
        "floor": listing.floor,
        "tenant_type": listing.tenant_type,
        "amenities": listing.amenities or [],
        "available_from": listing.available_from.isoformat() if listing.available_from else None,
        "images": images,
        "status": listing.status,
        "expires_at": listing.expires_at.isoformat() if listing.expires_at else None,
        "created_at": listing.created_at.isoformat() if listing.created_at else None,
        "owner": _owner_payload(owner, owner_verified, owner_rating, include_name=False),
        "unlocked": unlocked,
        "is_owner": is_owner,
        "private": None,
    }
    if show_private:
        data["private"] = {
            "road_no": listing.road_no,
            "house_no": listing.house_no,
            "contact_phone": listing.contact_phone,
            "latitude": listing.latitude,
            "longitude": listing.longitude,
        }
    return data


def shifting_out(
    listing: ShiftingListing,
    images: list[str],
    show_private: bool,
    lang: str = "bn",
    owner_rating: dict | None = None,
    unlocked: bool = False,
    is_owner: bool = False,
) -> dict:
    """Private fields (contact_phone) stay hidden until unlocked."""
    owner = getattr(listing, "owner", None)
    driver_verified = bool(
        owner and any(r.role == "driver" and r.kyc_status == "verified" for r in (owner.roles or []))
    )
    data = {
        "id": listing.id,
        "area": _area_payload(getattr(listing, "area", None), lang),
        "title": listing.title,
        "description": listing.description,
        "vehicle_type": listing.vehicle_type,
        "capacity_ton": listing.capacity_ton,
        "vehicle_reg_no": listing.vehicle_reg_no,
        "base_fare": listing.base_fare,
        "per_km_rate": listing.per_km_rate,
        "service_areas": listing.service_areas or [],
        "helper_available": listing.helper_available,
        "helper_count": listing.helper_count,
        "images": images,
        "status": listing.status,
        "expires_at": listing.expires_at.isoformat() if listing.expires_at else None,
        "created_at": listing.created_at.isoformat() if listing.created_at else None,
        "owner": _owner_payload(owner, driver_verified, owner_rating, include_name=True),
        "unlocked": unlocked,
        "is_owner": is_owner,
        "private": None,
    }
    if show_private:
        data["private"] = {
            "contact_phone": listing.contact_phone,
        }
    return data


def cleaning_out(
    listing: CleaningListing,
    images: list[str],
    show_private: bool,
    lang: str = "bn",
    owner_rating: dict | None = None,
    unlocked: bool = False,
    is_owner: bool = False,
) -> dict:
    """Private fields (contact_phone) stay hidden until unlocked."""
    owner = getattr(listing, "owner", None)
    cleaner_verified = bool(
        owner and any(r.role == "cleaner" and r.kyc_status == "verified" for r in (owner.roles or []))
    )
    data = {
        "id": listing.id,
        "area": _area_payload(getattr(listing, "area", None), lang),
        "title": listing.title,
        "description": listing.description,
        "service_type": listing.service_type,
        "base_price": listing.base_price,
        "per_sqft_rate": listing.per_sqft_rate,
        "team_size": listing.team_size,
        "equipment_included": listing.equipment_included,
        "service_areas": listing.service_areas or [],
        "images": images,
        "status": listing.status,
        "expires_at": listing.expires_at.isoformat() if listing.expires_at else None,
        "created_at": listing.created_at.isoformat() if listing.created_at else None,
        "owner": _owner_payload(owner, cleaner_verified, owner_rating, include_name=True),
        "unlocked": unlocked,
        "is_owner": is_owner,
        "private": None,
    }
    if show_private:
        data["private"] = {
            "contact_phone": listing.contact_phone,
        }
    return data


def goods_out(
    listing: GoodsListing,
    images: list[str],
    show_private: bool,
    lang: str = "bn",
    owner_rating: dict | None = None,
    unlocked: bool = False,
    is_owner: bool = False,
) -> dict:
    owner = getattr(listing, "owner", None)
    data = {
        "id": listing.id,
        "type": listing.type,
        "category": listing.category,
        "condition": listing.condition,
        "area": _area_payload(getattr(listing, "area", None), lang),
        "title": listing.title,
        "description": listing.description,
        "price": 0 if listing.type == "donate" else listing.price,
        "images": images,
        "status": listing.status,
        "expires_at": listing.expires_at.isoformat() if listing.expires_at else None,
        "created_at": listing.created_at.isoformat() if listing.created_at else None,
        "owner": _owner_payload(owner, True, owner_rating, include_name=True),
        "unlocked": unlocked,
        "is_owner": is_owner,
        "private": None,
    }
    if show_private:
        data["private"] = {
            "pickup_address": listing.pickup_address,
            "contact_phone": listing.contact_phone,
        }
    return data


def listing_out(
    listing_type: str,
    listing,
    images: list[str],
    show_private: bool,
    lang: str = "bn",
    owner_rating: dict | None = None,
    unlocked: bool = False,
    is_owner: bool = False,
) -> dict:
    if listing_type == "shifting":
        return shifting_out(listing, images, show_private, lang, owner_rating, unlocked, is_owner)
    if listing_type == "cleaning":
        return cleaning_out(listing, images, show_private, lang, owner_rating, unlocked, is_owner)
    if listing_type == "goods":
        return goods_out(listing, images, show_private, lang, owner_rating, unlocked, is_owner)
    return rent_out(listing, images, show_private, lang, owner_rating, unlocked, is_owner)