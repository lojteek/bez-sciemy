"""Zakupy: weryfikacja serwerowa, przywracanie, anulowanie, zwrot, wygaśnięcie, rozłączenie pary.
Uprawnienie należy do kupującego; partner korzysta tylko w aktywnej parze."""
import base64
import hmac
import json
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, Header, Request
from pydantic import BaseModel, Field
from sqlalchemy import select

from ..adapters import appstore, play
from ..adapters.purchases import (
    PRODUCTS,
    InvalidReceipt,
    NotConfigured,
    Verified,
    apple_status,
    apple_transaction,
    play_product,
    play_subscription,
    store_product,
    verify,
)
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
            "products": [{"id": k, "store_id": store_product(k), "type": v["type"], "suggested_price": v["suggested"]}
                         for k, v in PRODUCTS.items()],
            # klient przekazuje to sklepowi (appAccountToken / obfuscatedAccountId), serwer sprawdza przy weryfikacji
            "account_token": str(u.id)}


class VerifyIn(BaseModel):
    platform: Literal["ios", "android"]
    receipt: str = Field(min_length=1, max_length=20000)
    product_id: str | None = Field(default=None, max_length=200)  # Android: ID produktu Play


def _account_ok(v: Verified, u: User) -> bool:
    return not v.account or v.account.replace("-", "").lower() == u.id.hex


async def _store(db, v: Verified, platform: str, user_id: uuid.UUID | None) -> Entitlement | None:
    """Zapis stanu uprawnienia. user_id=None: aktualizacja z powiadomienia sklepu (tylko istniejące)."""
    e = (await db.execute(select(Entitlement).where(Entitlement.original_tx == v.original_tx))).scalar_one_or_none()
    if not e and v.replaces:  # Play: zmiana planu wydaje nowy token, poprzedni wskazany w linkedPurchaseToken
        e = (await db.execute(select(Entitlement).where(Entitlement.original_tx == v.replaces))).scalar_one_or_none()
        if e:
            e.original_tx = v.original_tx
    if e and user_id and e.user_id != user_id:
        raise err(409, "receipt_owned_by_other")  # uprawnienie zostaje przy kupującym
    if not e:
        if not user_id:
            return None
        e = Entitlement(user_id=user_id, product=v.product, platform=platform, original_tx=v.original_tx)
        db.add(e)
    e.product, e.status, e.expires_at, e.auto_renew, e.updated_at = v.product, v.status, v.expires_at, v.auto_renew, now()
    return e


async def _apply(db, u: User, platform: str, receipt: str, product_id: str | None = None) -> Entitlement:
    if not compute(get_settings())["purchases"]:
        raise err(503, "feature_off")
    try:
        v = await verify(platform, receipt, product_id)
    except NotConfigured as ex:
        raise err(503, "store_not_configured") from ex
    except InvalidReceipt as ex:
        raise err(400, "receipt_invalid") from ex
    if not _account_ok(v, u):
        raise err(409, "receipt_owned_by_other")
    e = await _store(db, v, platform, u.id)
    assert e is not None
    if v.product.startswith("cosmetic:") and v.status == "active":
        r = await active_couple(db, u.id)
        if r:
            from sqlalchemy.dialects.postgresql import insert

            await db.execute(insert(InventoryItem).values(id=uuid.uuid4(), couple_id=r[0].id, item_id=v.product.split(":", 1)[1],
                                                          source="purchase").on_conflict_do_nothing())
    await db.commit()
    await _notify(db, e.user_id)
    return e


async def _notify(db, user_id: uuid.UUID) -> None:
    r = await active_couple(db, user_id)
    if r:
        await emit(r[0].id, "premium", {})


@router.post("/verify")
async def verify_purchase(b: VerifyIn, u: User = Depends(current_user), db=Depends(get_db)):
    e = await _apply(db, u, b.platform, b.receipt, b.product_id)
    return {"ok": True, "product": e.product, "status": e.status}


class RestoreItem(BaseModel):
    receipt: str = Field(min_length=1, max_length=20000)
    product_id: str | None = Field(default=None, max_length=200)


class RestoreIn(BaseModel):
    platform: Literal["ios", "android"]
    receipts: list[str | RestoreItem] = Field(max_length=50)


@router.post("/restore")
async def restore(b: RestoreIn, u: User = Depends(current_user), db=Depends(get_db)):
    out: list[dict] = []
    uid = u.id
    for rc in b.receipts:
        item = rc if isinstance(rc, RestoreItem) else RestoreItem(receipt=rc)
        try:
            e = await _apply(db, u, b.platform, item.receipt, item.product_id)
            out.append({"product": e.product, "status": e.status})
        except Exception as ex:  # noqa: BLE001
            await db.rollback()  # unieważnia obiekty sesji — użytkownika wczytujemy ponownie dla kolejnych paragonów
            u = await db.get(User, uid) or u
            out.append({"error": getattr(ex, "detail", {"code": "error"})})
    return {"restored": out}


# ---------------- powiadomienia sklepów (serwer-serwer) ----------------
class AppleNotification(BaseModel):
    signedPayload: str = Field(max_length=100000)


@router.post("/notifications/apple")
async def apple_notification(b: AppleNotification, db=Depends(get_db)):
    """App Store Server Notifications V2. Stan liczymy z podpisanej transakcji, nie z samego typu zdarzenia."""
    try:
        n = appstore.verify_jws(b.signedPayload)
    except appstore.AppleJWSError as ex:
        raise err(401, "unauthorized") from ex
    data = n.get("data") or {}
    if n.get("notificationType") == "TEST" or not data.get("signedTransactionInfo"):
        return {"ok": True}
    try:
        tx = apple_transaction(data["signedTransactionInfo"])
        renewal = appstore.verify_jws(data["signedRenewalInfo"]) if data.get("signedRenewalInfo") else None
    except (InvalidReceipt, appstore.AppleJWSError) as ex:
        raise err(400, "receipt_invalid") from ex
    status, exp, auto = apple_status(tx, renewal)
    try:
        from ..adapters.purchases import internal_product

        product = internal_product(tx.get("productId", ""))
    except InvalidReceipt:
        return {"ok": True}
    e = await _store(db, Verified(product, f"ios:{tx['originalTransactionId']}", status, exp, auto), "ios", None)
    await db.commit()
    if e:
        await _notify(db, e.user_id)
    return {"ok": True, "known": bool(e)}


@router.post("/notifications/google")
async def google_notification(request: Request, authorization: str = Header(default=""), db=Depends(get_db)):
    """Real-time Developer Notifications przez push Pub/Sub. Treść traktujemy jako sygnał — stan pobieramy z API."""
    try:
        play.verify_pubsub(authorization)
    except play.PlayError as ex:
        raise err(401, "unauthorized") from ex
    body = await request.json()
    try:
        msg = json.loads(base64.b64decode(body["message"]["data"]))
    except Exception:  # noqa: BLE001
        return {"ok": True}  # zła wiadomość: potwierdzamy, żeby Pub/Sub nie ponawiał w nieskończoność
    if msg.get("packageName") != get_settings().play_package:
        return {"ok": True}
    v: Verified | None = None
    try:
        if sn := msg.get("subscriptionNotification"):
            v = await play_subscription(sn["purchaseToken"])
        elif on := msg.get("oneTimeProductNotification"):
            v = await play_product(on["sku"], on["purchaseToken"])
        elif vn := msg.get("voidedPurchaseNotification"):
            e = (await db.execute(select(Entitlement).where(Entitlement.original_tx == f"android:{vn['purchaseToken']}"))).scalar_one_or_none()
            if e:
                e.status, e.auto_renew, e.updated_at = "refunded", False, now()
                await db.commit()
                await _notify(db, e.user_id)
            return {"ok": True}
    except InvalidReceipt:
        return {"ok": True}
    except NotConfigured as ex:
        raise err(503, "store_not_configured") from ex  # Pub/Sub ponowi
    if not v:
        return {"ok": True}
    e = await _store(db, v, "android", None)
    await db.commit()
    if e:
        await _notify(db, e.user_id)
    return {"ok": True, "known": bool(e)}


class StoreEvent(BaseModel):
    original_tx: str
    type: Literal["renewed", "cancelled", "refunded", "expired", "revoked"]
    expires_at: str | None = None


@router.post("/webhook")
async def store_webhook(b: StoreEvent, x_store_secret: str = Header(default=""), db=Depends(get_db)):
    """Tylko dev/test: symulacja zdarzeń sklepu dla adaptera sandbox. W produkcji: /notifications/apple|google."""
    s = get_settings()
    if s.is_prod or s.purchases_backend != "sandbox":
        raise err(404, "not_found")
    secret = s.store_webhook_secret or s.jwt_secret
    if not hmac.compare_digest(x_store_secret.encode(), secret.encode()):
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
    await _notify(db, e.user_id)
    return {"ok": True}
