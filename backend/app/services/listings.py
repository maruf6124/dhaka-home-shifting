"""Lookup across listing types."""
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import utcnow
from app.core.errors import AppError
from app.models import CleaningListing, GoodsListing, RentListing, ShiftingListing

LISTING_MODELS = {
    "rent": RentListing,
    "shifting": ShiftingListing,
    "cleaning": CleaningListing,
    "goods": GoodsListing,
}
LINKS = {
    "rent": "/rent/{id}",
    "shifting": "/shifting/{id}",
    "cleaning": "/cleaning/{id}",
    "goods": "/goods/{id}",
}


async def get_listing(db: AsyncSession, listing_type: str, listing_id: int):
    model = LISTING_MODELS.get(listing_type)
    if model is None:
        raise AppError("invalid", 422)
    listing = await db.get(model, listing_id)
    if listing is None or listing.status == "deleted":
        raise AppError("not_found", 404)
    return listing


def is_open(listing) -> bool:
    return listing.status == "active" and listing.expires_at > utcnow()


def link_for(listing_type: str, listing_id: int) -> str:
    return LINKS[listing_type].format(id=listing_id)