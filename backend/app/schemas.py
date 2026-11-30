from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator

Lang = Literal["bn", "en"]
_BN_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")


def normalize_phone(value: str) -> str:
    digits = "".join(ch for ch in value.translate(_BN_DIGITS) if ch.isdigit())
    if digits.startswith("880"):
        digits = digits[2:]
    if len(digits) != 11 or not digits.startswith("01") or digits[2] not in "3456789":
        raise ValueError("invalid Bangladeshi mobile number")
    return digits


# ---------------------------------------------------------------- auth
class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: str
    password: str = Field(min_length=8, max_length=128)
    language: Lang = "bn"

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v: str) -> str:
        return normalize_phone(v)


class EmailIn(BaseModel):
    email: EmailStr


class OtpVerifyIn(BaseModel):
    email: EmailStr
    code: str = Field(min_length=6, max_length=6)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class ResendIn(BaseModel):
    email: EmailStr
    purpose: Literal["signup", "login", "reset"]


class ResetIn(BaseModel):
    email: EmailStr
    code: str = Field(min_length=6, max_length=6)
    new_password: str = Field(min_length=8, max_length=128)


class RoleOut(BaseModel):
    role: str
    kyc_status: str
    review_note: str | None = None


class UserOut(BaseModel):
    id: int
    name: str
    email: str
    phone: str
    language: str
    email_verified: bool
    roles: list[RoleOut]
    is_admin: bool
    balance: int = 0
    paid_balance: int = 0
    bonus_balance: int = 0


class UserUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    language: Lang | None = None


# ---------------------------------------------------------------- listings
TenantType = Literal["family", "bachelor", "female", "any"]
RentType = Literal["entire_flat", "sublet"]
Amenity = Literal["lift", "gas", "generator", "parking", "cctv", "guard"]


class RentIn(BaseModel):
    type: RentType
    area_id: int
    title: str = Field(min_length=5, max_length=150)
    description: str = Field(default="", max_length=3000)
    rent: int = Field(gt=0, le=10_000_000)
    service_charge: int = Field(default=0, ge=0)
    advance_months: int = Field(default=0, ge=0, le=12)
    rooms: int = Field(ge=1, le=20)
    baths: int = Field(ge=0, le=20)
    size_sqft: int | None = Field(default=None, gt=0)
    floor: int | None = Field(default=None, ge=0, le=100)
    tenant_type: TenantType = "any"
    amenities: list[Amenity] = []
    available_from: date | None = None
    road_no: str = Field(min_length=1, max_length=60)
    house_no: str = Field(min_length=1, max_length=60)
    contact_phone: str
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    images: list[str] = Field(default=[], max_length=8)

    @field_validator("contact_phone")
    @classmethod
    def check_contact_phone(cls, v: str) -> str:
        return normalize_phone(v)


class RentUpdateIn(BaseModel):
    title: str | None = Field(default=None, min_length=5, max_length=150)
    description: str | None = Field(default=None, max_length=3000)
    rent: int | None = Field(default=None, gt=0)
    service_charge: int | None = Field(default=None, ge=0)
    advance_months: int | None = Field(default=None, ge=0, le=12)
    rooms: int | None = Field(default=None, ge=1, le=20)
    baths: int | None = Field(default=None, ge=0, le=20)
    size_sqft: int | None = None
    floor: int | None = None
    tenant_type: TenantType | None = None
    amenities: list[Amenity] | None = None
    available_from: date | None = None
    road_no: str | None = None
    house_no: str | None = None
    contact_phone: str | None = None
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    images: list[str] | None = Field(default=None, max_length=8)

    @field_validator("contact_phone")
    @classmethod
    def check_phone_opt(cls, v):
        return normalize_phone(v) if v else v


VehicleType = Literal["mini_pickup", "covered_van", "medium_truck", "large_truck"]


class ShiftingIn(BaseModel):
    area_id: int
    title: str = Field(min_length=5, max_length=150)
    description: str = Field(default="", max_length=3000)
    vehicle_type: VehicleType
    capacity_ton: float = Field(gt=0, le=50)
    vehicle_reg_no: str = Field(min_length=3, max_length=40)
    base_fare: int = Field(gt=0, le=1_000_000)
    per_km_rate: int = Field(default=0, ge=0)
    service_areas: list[str] = []
    helper_available: bool = True
    helper_count: int = Field(default=1, ge=0, le=20)
    contact_phone: str
    images: list[str] = Field(default=[], max_length=8)

    @field_validator("contact_phone")
    @classmethod
    def check_contact_phone(cls, v: str) -> str:
        return normalize_phone(v)


class ShiftingUpdateIn(BaseModel):
    title: str | None = Field(default=None, min_length=5, max_length=150)
    description: str | None = Field(default=None, max_length=3000)
    vehicle_type: VehicleType | None = None
    capacity_ton: float | None = Field(default=None, gt=0, le=50)
    vehicle_reg_no: str | None = Field(default=None, min_length=3, max_length=40)
    base_fare: int | None = Field(default=None, gt=0)
    per_km_rate: int | None = Field(default=None, ge=0)
    service_areas: list[str] | None = None
    helper_available: bool | None = None
    helper_count: int | None = Field(default=None, ge=0, le=20)
    contact_phone: str | None = None
    images: list[str] | None = Field(default=None, max_length=8)

    @field_validator("contact_phone")
    @classmethod
    def check_phone_opt(cls, v):
        return normalize_phone(v) if v else v


CleaningServiceType = Literal[
    "deep_clean",
    "move_in_out",
    "sofa_carpet",
    "kitchen_bath",
    "water_tank",
    "office_clean",
]


class CleaningIn(BaseModel):
    area_id: int
    title: str = Field(min_length=5, max_length=150)
    description: str = Field(default="", max_length=3000)
    service_type: CleaningServiceType
    base_price: int = Field(gt=0, le=1_000_000)
    per_sqft_rate: int = Field(default=0, ge=0)
    team_size: int = Field(default=2, ge=1, le=50)
    equipment_included: bool = True
    service_areas: list[str] = []
    contact_phone: str
    images: list[str] = Field(default=[], max_length=8)

    @field_validator("contact_phone")
    @classmethod
    def check_contact_phone(cls, v: str) -> str:
        return normalize_phone(v)


class CleaningUpdateIn(BaseModel):
    title: str | None = Field(default=None, min_length=5, max_length=150)
    description: str | None = Field(default=None, max_length=3000)
    service_type: CleaningServiceType | None = None
    base_price: int | None = Field(default=None, gt=0)
    per_sqft_rate: int | None = Field(default=None, ge=0)
    team_size: int | None = Field(default=None, ge=1, le=50)
    equipment_included: bool | None = None
    service_areas: list[str] | None = None
    contact_phone: str | None = None
    images: list[str] | None = Field(default=None, max_length=8)

    @field_validator("contact_phone")
    @classmethod
    def check_phone_opt(cls, v):
        return normalize_phone(v) if v else v


GoodsType = Literal["sell", "donate"]
GoodsCategory = Literal["furniture", "electronics", "appliances", "kitchen", "books", "other"]
GoodsCondition = Literal["new", "like_new", "used", "fair"]


class GoodsIn(BaseModel):
    type: GoodsType
    category: GoodsCategory = "furniture"
    condition: GoodsCondition = "used"
    area_id: int
    title: str = Field(min_length=4, max_length=150)
    description: str = Field(default="", max_length=3000)
    price: int = Field(default=0, ge=0, le=5_000_000)
    pickup_address: str = Field(min_length=3, max_length=200)
    contact_phone: str
    images: list[str] = Field(default=[], max_length=8)

    @field_validator("contact_phone")
    @classmethod
    def check_contact_phone(cls, v: str) -> str:
        return normalize_phone(v)

    @field_validator("price")
    @classmethod
    def check_price(cls, v: int, info):
        if info.data.get("type") == "donate":
            return 0
        if info.data.get("type") == "sell" and v <= 0:
            raise ValueError("Price must be greater than 0 for sell items")
        return v


class GoodsUpdateIn(BaseModel):
    category: GoodsCategory | None = None
    condition: GoodsCondition | None = None
    title: str | None = Field(default=None, min_length=4, max_length=150)
    description: str | None = Field(default=None, max_length=3000)
    price: int | None = Field(default=None, ge=0, le=5_000_000)
    pickup_address: str | None = Field(default=None, min_length=3, max_length=200)
    contact_phone: str | None = None
    images: list[str] | None = Field(default=None, max_length=8)

    @field_validator("contact_phone")
    @classmethod
    def check_phone_opt(cls, v):
        return normalize_phone(v) if v else v


class StatusIn(BaseModel):
    status: Literal["active", "rented", "busy", "sold", "donated"]


class UnlockIn(BaseModel):
    listing_type: Literal["rent", "shifting", "cleaning", "goods"]
    listing_id: int


class ReportIn(BaseModel):
    listing_type: Literal["rent", "shifting", "cleaning", "goods"]
    listing_id: int
    reason: Literal["fake", "already_rented", "scam", "no_reply", "abuse", "other"]
    note: str | None = Field(default=None, max_length=500)


class ReviewIn(BaseModel):
    listing_type: Literal["rent", "shifting", "cleaning", "goods"]
    listing_id: int
    rating: int = Field(ge=1, le=5)
    comment: str | None = Field(default=None, max_length=500)


# ---------------------------------------------------------------- wallet
class TopupIn(BaseModel):
    method: Literal["bkash", "nagad"]
    package_key: str
    trx_id: str = Field(min_length=6, max_length=40)
    sender_number: str

    @field_validator("sender_number")
    @classmethod
    def check_sender_number(cls, v: str) -> str:
        return normalize_phone(v)

    @field_validator("trx_id")
    @classmethod
    def check_trx(cls, v: str) -> str:
        v = v.strip().upper()
        if not v.isalnum():
            raise ValueError("TrxID must be letters and digits")
        return v


class FreeRequestIn(BaseModel):
    reason: str = Field(min_length=3, max_length=300)


# ---------------------------------------------------------------- chat
class MessageIn(BaseModel):
    body: str = Field(min_length=1, max_length=2000)


# ---------------------------------------------------------------- admin
class ReviewDecisionIn(BaseModel):
    note: str | None = Field(default=None, max_length=500)


class BonusApproveIn(BaseModel):
    amount: int = Field(ge=1, le=100)


class GiftIn(BaseModel):
    user: str = Field(description="email or mobile number")
    amount: int = Field(ge=1, le=1000)
    reason: str = Field(min_length=3, max_length=255)


class SettingsIn(BaseModel):
    values: dict


class NotificationOut(BaseModel):
    id: int
    type: str
    title: str
    body: str
    link: str | None
    is_read: bool
    created_at: datetime