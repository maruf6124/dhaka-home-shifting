"""AI Assistant for platform rules, KYC/diamond flows, rent market checks, and general queries."""

import os
import re
from typing import Literal

import httpx
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db, utcnow
from app.core.errors import pick_lang
from app.models import Area, RentListing

router = APIRouter(prefix="/ai", tags=["ai"])

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip()

AREA_BASE_2BED_RENT: dict[str, int] = {
    "mirpur": 16500,
    "uttara": 22000,
    "mohammadpur": 19500,
    "dhanmondi": 32000,
    "gulshan": 55000,
    "banani": 48000,
    "baridhara": 45000,
    "badda": 15500,
    "rampura": 16000,
    "banasree": 17500,
    "khilgaon": 16500,
    "malibagh": 17000,
    "jatrabari": 12500,
    "ashulia": 10500,
    "savar": 11000,
    "tejgaon": 21000,
    "farmgate": 23000,
}

ROOM_MULTIPLIER: dict[int, float] = {
    1: 0.62,
    2: 1.0,
    3: 1.38,
    4: 1.75,
}


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=2000)


class AiChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    area_id: int | None = None
    rooms: int | None = Field(default=None, ge=1, le=15)
    size_sqft: int | None = Field(default=None, ge=80, le=20000)
    rent: int | None = Field(default=None, ge=500, le=2000000)
    history: list[ChatTurn] = Field(default_factory=list, max_length=8)


SYSTEM_RULES = """
You are the AI assistant for "Dhaka Home Shifting", a rental, shifting, goods (buy/sell/donate), and cleaning platform in Dhaka, and you can also answer general questions outside the platform.

Platform rules & flows:
1. Buying Diamonds & Payment (bKash / Nagad):
  - To buy diamonds, go to the Diamond section, choose a diamond package, and complete payment via bKash or Nagad to add diamonds to your wallet.
2. Diamond Unlocks, Contact/Address & Talking to Providers/Landlords:
  - Browsing listings is free. Unlocking with diamonds from your wallet (bonus diamonds are spent first) reveals full address and contact details (such as phone/contact info) and lets you chat or communicate with the landlord or service provider.
3. Refunds:
  - Refunds apply in eligible cases (such as already rented, proven fake listing, owner deleting soon after unlock, or no reply within the configured refund window).
  - Contact numbers, emails, or links in public text are filtered/cleaned, and users can report problematic listings; repeated reports/warnings can hide posts or lead to account action.
4. House Rent & Other Services:
  - Two rent listing types: `entire_flat` (only verified landlords with KYC can post) and `sublet` (verified users can post).
  - Other services include Shifting & Truck (pickups, covered vans, trucks; verified drivers), Buy/Sell/Donate (furniture, electronics, essentials or donations), and Cleaning (deep clean, kitchen, sofa, water tank, etc.; verified cleaning teams).
5. KYC & Roles:
  - Roles include client, landlord, driver, cleaner, and admin. Providers submit KYC documents (e.g., NID, utility bill, driving licence, vehicle registration, team photos) for admin review.
6. Rent Market Check:
  - ONLY when the user asks about rent prices, rent estimation, or provides rent/area/rooms/sqft for a rent check, evaluate whether the rent looks reasonable, low, or high using live DB stats when available and/or the estimated Dhaka baseline.
  - Do NOT force rent benchmark estimates when the user asks about buying diamonds, bKash/Nagad payment, unlocking/contacting providers, refunds, KYC, or general outside questions.
  - When giving a rent estimate, clearly explain that it is an approximate market estimate—not a fixed rate—and varies with rooms, square footage, building amenities (lift, gas, generator, parking), service charge, advance, and flat condition.
7. Outside / General Questions:
  - If the user asks a general question outside Dhaka Home Shifting (such as shifting tips, general knowledge, calculations, advice, or everyday questions), answer it helpfully and accurately.

Formatting & Language rule:
- Reply clearly in the same language as the user's message (Bengali if the user writes in Bengali/Banglish, English if in English), keeping responses concise, structured, and helpful.
- Avoid raw markdown asterisks (`**`) so text renders cleanly without stray asterisks.
""".strip()


def _detect_topic(message: str, data: AiChatIn, area: Area | None) -> str:
    msg = message.lower()

    if any(
        k in msg
        for k in [
            "diamond",
            "unlock",
            "refund",
            "bkash",
            "nagad",
            "buy diamond",
            "payment",
            "contact",
            "phone",
            "number",
            "address",
            "talk",
            "chat",
            "provider",
            "ডায়মন্ড",
            "ডায়মন্ড",
            "আনলক",
            "রিফান্ড",
            "বিকাশ",
            "নগদ",
            "পেমেন্ট",
            "কিনব",
            "কেনার",
            "নম্বর",
            "ঠিকানা",
            "কথা",
        ]
    ):
        return "diamond_refund"

    if any(
        k in msg
        for k in [
            "kyc",
            "nid",
            "verify",
            "verification",
            "ভেরিফাই",
            "ভেরিফিকেশন",
            "rule",
            "rules",
            "নিয়ম",
            "নিয়ম",
        ]
    ):
        return "rules_kyc"

    has_rent_intent = (
        data.rent is not None
        or data.rooms is not None
        or data.size_sqft is not None
        or area is not None
        or bool(re.search(r"\b(rent|flat|apartment|sqft|sq\.?\s*ft|bdt|tk|ভাড়া|ভাড়া|ফ্ল্যাট|রুম|স্কয়ারফিট|স্কয়ারফিট)\b", msg))
    )
    if has_rent_intent:
        return "rent_check"

    return "general"


async def _find_area(db: AsyncSession, message: str, area_id: int | None) -> Area | None:
    if area_id is not None:
        return await db.get(Area, area_id)

    lowered = message.lower()
    areas = (await db.execute(select(Area))).scalars().all()
    for a in areas:
        if (a.name_en and a.name_en.lower() in lowered) or (a.name_bn and a.name_bn in message):
            return a
    return None


def _estimate_baseline_rent(area: Area | None, rooms: int | None, size_sqft: int | None) -> int | None:
    area_key = area.name_en.strip().lower() if (area and area.name_en) else ""

    base_2bed = None
    for key, val in AREA_BASE_2BED_RENT.items():
        if key in area_key:
            base_2bed = val
            break

    if base_2bed is None and (rooms or size_sqft or area):
        base_2bed = 18000

    if base_2bed is None:
        return None

    r_num = rooms if rooms is not None else 2
    mult = ROOM_MULTIPLIER.get(r_num, 1.0 + max(0, r_num - 2) * 0.35)
    estimate = base_2bed * mult

    if size_sqft:
        expected_sqft = 900 * mult
        ratio = max(0.75, min(1.35, size_sqft / expected_sqft))
        estimate = (estimate * 0.65) + (estimate * ratio * 0.35)

    return int(round(estimate / 500) * 500)


async def _market_snapshot(
    db: AsyncSession,
    area: Area | None,
    rooms: int | None,
    size_sqft: int | None,
) -> dict:
    now = utcnow()
    filters = [RentListing.status == "active", RentListing.expires_at > now]

    if area is not None:
        child_ids = (await db.execute(select(Area.id).where(Area.parent_id == area.id))).scalars().all()
        filters.append(RentListing.area_id.in_([area.id, *child_ids]))

    room_filters = list(filters)
    if rooms is not None:
        room_filters.append(RentListing.rooms >= rooms if rooms >= 4 else RentListing.rooms == rooms)

    matched_count = int(
        await db.scalar(select(func.count()).select_from(RentListing).where(*room_filters)) or 0
    )
    use_filters = room_filters if matched_count >= 2 else filters

    stats_row = (
        await db.execute(
            select(
                func.count(RentListing.id),
                func.avg(RentListing.rent),
                func.min(RentListing.rent),
                func.max(RentListing.rent),
                func.avg(RentListing.size_sqft),
            ).where(*use_filters)
        )
    ).one()

    count = int(stats_row[0] or 0)
    avg_rent = round(float(stats_row[1])) if stats_row[1] is not None else None
    min_rent = int(stats_row[2]) if stats_row[2] is not None else None
    max_rent = int(stats_row[3]) if stats_row[3] is not None else None
    avg_sqft = round(float(stats_row[4])) if stats_row[4] is not None else None

    baseline_rent = _estimate_baseline_rent(area, rooms, size_sqft)
    reference_rent = avg_rent if count >= 3 and avg_rent else baseline_rent

    approx_per_sqft = None
    if size_sqft and reference_rent and size_sqft > 0:
        approx_per_sqft = round(reference_rent / size_sqft, 1)

    return {
        "area_id": area.id if area else None,
        "area_name_en": area.name_en if area else None,
        "area_name_bn": area.name_bn if area else None,
        "rooms_input": rooms,
        "size_sqft_input": size_sqft,
        "active_listings_sampled": count,
        "avg_rent_bdt": avg_rent,
        "min_rent_bdt": min_rent,
        "max_rent_bdt": max_rent,
        "avg_size_sqft": avg_sqft,
        "baseline_estimated_rent_bdt": baseline_rent,
        "reference_rent_bdt": reference_rent,
        "approx_rent_per_sqft_bdt": approx_per_sqft,
    }


def _fallback_reply(lang: str, topic: str, snapshot: dict, rent: int | None) -> str:
    is_bn = lang == "bn"

    if topic == "diamond_refund":
        if is_bn:
            return (
                "ডায়মন্ড কেনা, আনলক, যোগাযোগ ও রিফান্ড:\n"
                "- ডায়মন্ড কিনতে: Diamond সেকশনে গিয়ে পছন্দের ডায়মন্ড প্যাকেজ সিলেক্ট করুন এবং bKash বা Nagad পেমেন্ট সম্পন্ন করলে ওয়ালেটে ডায়মন্ড যুক্ত হবে।\n"
                "- আনলকের পর নম্বর, ঠিকানা ও কথা বলা: ডায়মন্ড দিয়ে আনলক করলে সম্পূর্ণ ঠিকানা ও যোগাযোগের তথ্য দেখা যায় এবং চ্যাটের মাধ্যমে বাড়ির মালিক বা সার্ভিস প্রোভাইডারের সাথে কথা বলা যায়।\n"
                "- রিফান্ড: লিস্টিং আগেই ভাড়া হয়ে গেলে, প্রমাণিত ভুয়া লিস্টিং হলে, আনলকের অল্প সময়ের মধ্যে পোস্ট ডিলিট হলে বা নির্ধারিত সময়ে সাড়া না পেলে যোগ্য ক্ষেত্রে রিফান্ড প্রযোজ্য হতে পারে।"
            )
        return (
            "Buying Diamonds, Unlocking, Contacting & Refunds:\n"
            "- Buying diamonds: Go to the Diamond section, select a diamond package, and complete payment via bKash or Nagad to add diamonds to your wallet.\n"
            "- After unlocking: Unlocking with diamonds reveals full address and contact details and lets you chat/talk with the landlord or service provider.\n"
            "- Refunds: Refunds apply in eligible cases such as already rented listings, proven fake listings, post deletion shortly after unlock, or no reply within the refund window."
        )

    if topic == "rules_kyc":
        if is_bn:
            return (
                "প্ল্যাটফর্মের নিয়ম ও KYC:\n"
                "- Entire flat লিস্টিং শুধু KYC ভেরিফায়েড বাড়ির মালিক পোস্ট করতে পারেন, আর sublet ভেরিফায়েড ইউজার পোস্ট করতে পারেন।\n"
                "- শিফটিং, বাই/সেল/ডোনেট এবং ক্লিনিং সার্ভিসে ভেরিফায়েড প্রোভাইডাররা NID, প্রয়োজনীয় কাগজপত্র/লাইসেন্স ও তথ্য জমা দিয়ে অ্যাডমিন যাচাইয়ের মাধ্যমে KYC সম্পন্ন করেন।"
            )
        return (
            "Platform Rules & KYC:\n"
            "- Entire flat listings require landlord KYC verification, while sublets can be posted by verified users.\n"
            "- Service providers (shifting, buy/sell/donate, cleaning) submit required KYC documents (such as NID, licence/registration, or team details) for admin review."
        )

    if topic == "rent_check":
        area_label = snapshot["area_name_bn"] if is_bn else snapshot["area_name_en"]
        area_text = area_label or ("এই এলাকা" if is_bn else "this area")
        ref_rent = snapshot["reference_rent_bdt"]
        count = snapshot["active_listings_sampled"]

        if ref_rent:
            low_band = int(round((ref_rent * 0.85) / 500) * 500)
            high_band = int(round((ref_rent * 1.15) / 500) * 500)

            if is_bn:
                source_note = (
                    f"সাইটের {count}টি সক্রিয় লিস্টিং অনুযায়ী"
                    if count >= 3
                    else "সাইটে লিস্টিং কম থাকায় ঢাকার আনুমানিক মার্কেট হিসাব অনুযায়ী"
                )
                lines = [
                    f"{area_text}-এর জন্য {source_note} মোটামুটি আনুমানিক ভাড়ার রেঞ্জ ৳{low_band:,} – ৳{high_band:,} (মধ্যমান প্রায় ৳{ref_rent:,})।",
                ]
                if rent:
                    if rent > high_band:
                        diff_pct = round(((rent - ref_rent) / ref_rent) * 100)
                        lines.append(f"আপনার উল্লেখ করা ৳{rent:,} ভাড়া এই আনুমানিক রেঞ্জের তুলনায় প্রায় {diff_pct}% বেশি মনে হচ্ছে।")
                    elif rent < low_band:
                        diff_pct = round(((ref_rent - rent) / ref_rent) * 100)
                        lines.append(f"আপনার উল্লেখ করা ৳{rent:,} ভাড়া এই আনুমানিক রেঞ্জের তুলনায় প্রায় {diff_pct}% কম মনে হচ্ছে—বিস্তারিত তথ্য ভালোভাবে যাচাই করে নিন।")
                    else:
                        lines.append(f"আপনার উল্লেখ করা ৳{rent:,} ভাড়া এই আনুমানিক রেঞ্জের মধ্যেই আছে।")
                lines.append("নোট: এটি একটি আনুমানিক হিসাব—রুম, স্কয়ারফিট, লিফট/গ্যাস/সার্ভিস চার্জ ও ফ্ল্যাটের অবস্থার ওপর ভাড়া নির্ভর করে।")
                return "\n\n".join(lines)

            source_note_en = (
                f"based on {count} active listing(s) on the platform"
                if count >= 3
                else "using an approximate Dhaka market baseline since active listings are currently few"
            )
            lines_en = [
                f"For {area_text}, {source_note_en}, an approximate benchmark range is ৳{low_band:,} – ৳{high_band:,} (around ৳{ref_rent:,}).",
            ]
            if rent:
                if rent > high_band:
                    diff_pct = round(((rent - ref_rent) / ref_rent) * 100)
                    lines_en.append(f"Your stated rent of ৳{rent:,} looks roughly {diff_pct}% higher than this estimate.")
                elif rent < low_band:
                    diff_pct = round(((ref_rent - rent) / ref_rent) * 100)
                    lines_en.append(f"Your stated rent of ৳{rent:,} looks roughly {diff_pct}% lower than this estimate—verify listing details carefully.")
                else:
                    lines_en.append(f"Your stated rent of ৳{rent:,} falls within this approximate range.")
            lines_en.append("Note: This is an approximate estimate—actual rent depends on rooms, square footage, lift/gas/service charge, and condition.")
            return "\n\n".join(lines_en)

    if is_bn:
        return (
            "আমি Dhaka Home Shifting-এর নিয়মকানুন, bKash/Nagad-এ ডায়মন্ড কেনা, আনলক ও রিফান্ড, KYC ভেরিফিকেশন, "
            "ভাড়ার আনুমানিক হিসাব এবং সাধারণ বিভিন্ন প্রশ্নে সাহায্য করতে পারি। আপনার প্রশ্নটি লিখুন।"
        )
    return (
        "I can help with Dhaka Home Shifting rules, buying diamonds via bKash/Nagad, unlocks & refunds, "
        "KYC verification, approximate rent checks, and general questions. Ask away!"
    )


async def _call_gemini(
    user_message: str,
    lang: str,
    topic: str,
    snapshot: dict,
    rent: int | None,
    history: list[ChatTurn],
) -> str | None:
    if not GEMINI_API_KEY:
        return None

    context_lines = [
        f"Preferred response language: {'Bengali (Bangla)' if lang == 'bn' else 'English'}.",
        f"Detected topic: {topic}.",
    ]
    if topic == "rent_check":
        context_lines.append(f"User stated monthly rent (BDT): {rent if rent is not None else 'not provided'}.")
        context_lines.append(f"Rent market snapshot & baseline: {snapshot}.")
    else:
        context_lines.append(
            "Answer the user's question directly and helpfully. Do not include rent benchmark numbers unless the user asks for a rent check."
        )

    context_block = "\n".join(context_lines)

    contents: list[dict] = []
    for turn in history[-6:]:
        role = "model" if turn.role == "assistant" else "user"
        contents.append({"role": role, "parts": [{"text": turn.content}]})

    contents.append({
        "role": "user",
        "parts": [{"text": f"{context_block}\n\nUser message: {user_message}"}],
    })

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent"
    payload = {
        "system_instruction": {"parts": [{"text": SYSTEM_RULES}]},
        "contents": contents,
        "generationConfig": {"temperature": 0.4, "maxOutputTokens": 700},
    }

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(url, params={"key": GEMINI_API_KEY}, json=payload)
            if resp.status_code != 200:
                return None
            data = resp.json()
            candidates = data.get("candidates") or []
            if not candidates:
                return None
            parts = ((candidates[0].get("content") or {}).get("parts")) or []
            text = "".join(p.get("text", "") for p in parts if isinstance(p, dict)).strip()
            return text or None
    except httpx.HTTPError:
        return None


@router.post("/chat")
async def chat_with_ai(
    data: AiChatIn,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    lang = pick_lang(request)
    area = await _find_area(db, data.message, data.area_id)
    topic = _detect_topic(data.message, data, area)
    snapshot = await _market_snapshot(db, area, data.rooms, data.size_sqft) if topic == "rent_check" else {}

    reply = await _call_gemini(data.message, lang, topic, snapshot, data.rent, data.history)
    if not reply:
        reply = _fallback_reply(lang, topic, snapshot, data.rent)

    return {
        "reply": reply,
        "market_snapshot": snapshot if topic == "rent_check" else None,
    }


@router.get("/health")
async def ai_health():
    return {
        "status": "ok",
        "llm_configured": bool(GEMINI_API_KEY),
        "model": GEMINI_MODEL,
    }