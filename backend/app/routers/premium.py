"""Zakupy: weryfikacja serwerowa, przywracanie, anulowanie, zwrot, wygaśnięcie, rozłączenie pary.
Uprawnienie należy do kupującego; partner korzysta tylko w aktywnej parze."""
from typing import Literal

from fastapi import APIRouter, Depends, Header
from pydantic import BaseModel
from sqlalchemy import select

from ..adapters.purchases import PRODUCTS, InvalidReceipt, NotConfigured, verify
from ..bus import emit
from ..config import get_settings
from ..db import get_db
from ..deps import active_couple, current_user, err
from ..flags import compute
from ..models import Entitlement, InventoryItem, User
from ..premium import couple_premium, user_premium
from ..progress import FREE_CAPSULES_ACTIVE, FREE_DATES_PER_MONTH, FREE_ROUNDS_PER_DAY
from ..security import now

router = APIRouter(prefix="/premium", tags=["premium"])

FREE = {"rounds_per_day": FREE_ROUNDS_PER_DAY, "date_draws_per_month": FREE_DATES_PER_MONTH,
        "active_capsules": FREE_CAPSULES_ACTIVE, "widgets": ["counter", "mood", "question"]}


@router.get("/status")
async def status(u: User = Depends(current_user), db=Depends(get_db)):
    mine = await user_premium(db, u.id)
    r = await active_couple(db, u.id)
    shared = await couple_premium(db, r[0].id) if r else False
    return {"premium": bool(mine) or shared, "owner": bool(mine), "via_partner": shared and not mine,
            "product": mine.product if mine else None, "expires_at": mine.expires_at.isoformat() if mine and mine.expires_at else None,
            "status": mine.status if mine else None, "free_limits": FREE,
            # ceny z konfiguracji są tylko propozycją — klient pokazuje cenę ze sklepu (StoreKit/Play Billing)
            "products": [{"id": k, "suggested_price": v["suggested"]} for k, v in PRODUCTS.items()]}


class VerifyIn(BaseModel):
    platform: Literal["ios", "android"]
    receipt: str


async def _apply(db, u: User, platform: str, receipt: str) -> Entitlement:
    if not compute(get_settings())["purchases"]:
        raise err(503, "feature_off")
    try:
        v = verify(platform, receipt)
    except NotConfigured as e:
        raise err(503, "store_not_configured") from e
    except InvalidReceipt as e:
        raise err(400, "receipt_invalid") from e
    e = (await db.execute(select(Entitlement).where(Entitlement.original_tx == v.original_tx))).scalar_one_or_none()
    if e and e.user_id != u.id:
        raise err(409, "receipt_owned_by_other")  # uprawnienie zostaje przy kupującym
    if not e:
        e = Entitlement(user_id=u.id, product=v.product, platform=platform, original_tx=v.original_tx)
        db.add(e)
    e.status, e.expires_at, e.auto_renew, e.updated_at = v.status, v.expires_at, v.auto_renew, now()
    if v.product.startswith("cosmetic:"):
        r = await active_couple(db, u.id)
        if r:
            import uuid

            from sqlalchemy.dialects.postgresql import insert

            await db.execute(insert(InventoryItem).values(id=uuid.uuid4(), couple_id=r[0].id, item_id=v.product.split(":", 1)[1],
                                                          source="purchase").on_conflict_do_nothing())
    await db.commit()
    r = await active_couple(db, u.id)
    if r:
        await emit(r[0].id, "premium", {})
    return e


@router.post("/verify")
async def verify_purchase(b: VerifyIn, u: User = Depends(current_user), db=Depends(get_db)):
    e = await _apply(db, u, b.platform, b.receipt)
    return {"ok": True, "product": e.product, "status": e.status}


class RestoreIn(BaseModel):
    platform: Literal["ios", "android"]
    receipts: list[str]


@router.post("/restore")
async def restore(b: RestoreIn, u: User = Depends(current_user), db=Depends(get_db)):
    out = []
    for rc in b.receipts[:50]:
        try:
            e = await _apply(db, u, b.platform, rc)
            out.append({"product": e.product, "status": e.status})
        except Exception as ex:  # noqa: BLE001
            out.append({"error": getattr(ex, "detail", {"code": "error"})})
    return {"restored": out}


class StoreEvent(BaseModel):
    original_tx: str
    type: Literal["renewed", "cancelled", "refunded", "expired", "revoked"]
    expires_at: str | None = None


@router.post("/webhook")
async def store_webhook(b: StoreEvent, x_store_secret: str = Header(default=""), db=Depends(get_db)):
    """Powiadomienia serwer-serwer (App Store Server Notifications v2 / Play RTDN) po zweryfikowaniu podpisu.
    W sandboxie: nagłówek X-Store-Secret = BZ_JWT_SECRET."""
    if x_store_secret != get_settings().jwt_secret:
        raise err(401, "unauthorized")
    e = (await db.execute(select(Entitlement).where(Entitlement.original_tx == b.original_tx))).scalar_one_or_none()
    if not e:
        raise err(404, "not_found")
    from datetime import datetime

    if b.type == "renewed":
        e.status = "active"
        e.expires_at = datetime.fromisoformat(b.expires_at) if b.expires_at else e.expires_at
    elif b.type == "cancelled":
        e.status, e.auto_renew = "cancelled", False  # działa do końca opłaconego okresu
    elif b.type in ("refunded", "revoked"):
        e.status = "refunded"
    elif b.type == "expired":
        e.status = "expired"
    e.updated_at = now()
    await db.commit()
    r = await active_couple(db, e.user_id)
    if r:
        await emit(r[0].id, "premium", {})
    return {"ok": True}
