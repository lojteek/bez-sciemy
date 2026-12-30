"""Weryfikacja zakupów po stronie serwera. Nigdy nie przyznajemy uprawnienia bez weryfikacji.

sandbox (tylko dev/test): deterministyczny weryfikator — paragon 'sandbox:<product>:<tx>[:<state>]'.
stores (produkcja):
- iOS: `receipt` = JWS transakcji StoreKit 2 (`Purchase.purchaseToken` w expo-iap), weryfikacja łańcucha Apple
  (`appstore.py`), kontrola bundle ID, środowiska i appAccountToken (= id konta, które kupiło).
- Android: `receipt` = purchaseToken Play, `product_id` = ID produktu; stan pobierany z Google Play Developer API
  (`play.py`), kontrola nazwy pakietu i obfuscatedExternalAccountId (= id konta).
Identyfikatory produktów w sklepach są takie same jak w PRODUCTS; kosmetyki: 'cosmetic_<id>' ↔ 'cosmetic:<id>'.
"""
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from ..config import get_settings
from . import appstore, play

PRODUCTS: dict[str, dict] = {
    # ceny proponowane — w aplikacji zawsze pokazujemy cenę ze sklepu
    "premium_month": {"period_days": 30, "suggested": "19,99 zł", "type": "subs"},
    "premium_year": {"period_days": 365, "suggested": "89,99 zł", "type": "subs"},
    "premium_life": {"period_days": None, "suggested": "179,99 zł", "type": "in-app"},
}
COSMETIC_PREFIX = "cosmetic:"
STORE_COSMETIC_PREFIX = "cosmetic_"


class NotConfigured(Exception):
    pass


class InvalidReceipt(Exception):
    pass


class WrongAccount(Exception):
    """Zakup związany ze sklepem innego konta (appAccountToken / obfuscatedExternalAccountId)."""


@dataclass
class Verified:
    product: str
    original_tx: str
    status: str  # active|cancelled|refunded|expired
    expires_at: datetime | None
    auto_renew: bool
    account: str | None = None  # id konta zapisane przy zakupie (jeśli sklep je przekazał)
    replaces: str | None = None  # Play: linkedPurchaseToken po zmianie planu


def internal_product(store_id: str) -> str:
    if store_id.startswith(STORE_COSMETIC_PREFIX):
        return COSMETIC_PREFIX + store_id[len(STORE_COSMETIC_PREFIX):]
    if store_id in PRODUCTS:
        return store_id
    raise InvalidReceipt("unknown_product")


def store_product(product: str) -> str:
    return STORE_COSMETIC_PREFIX + product[len(COSMETIC_PREFIX):] if product.startswith(COSMETIC_PREFIX) else product


def product_type(product: str) -> str:
    return PRODUCTS.get(product, {}).get("type", "in-app")


def _ms(v) -> datetime | None:
    return datetime.fromtimestamp(int(v) / 1000, UTC) if v else None


def configured(platform: str, s=None) -> bool:
    s = s or get_settings()
    if s.purchases_backend == "sandbox":
        return not s.is_prod
    if s.purchases_backend != "stores":
        return False
    return bool(s.appstore_bundle_id) if platform == "ios" else bool(s.play_service_account_json.strip())


# ---------------- App Store ----------------
def apple_status(tx: dict, renewal: dict | None = None) -> tuple[str, datetime | None, bool]:
    """Stan uprawnienia wyliczony z podpisanej transakcji (i informacji o odnowieniu)."""
    exp = _ms(tx.get("expiresDate"))
    auto = bool(renewal.get("autoRenewStatus", 1)) if renewal else tx.get("type") == "Auto-Renewable Subscription"
    if renewal and renewal.get("gracePeriodExpiresDate"):
        exp = max(filter(None, [exp, _ms(renewal["gracePeriodExpiresDate"])]))
    if tx.get("revocationDate"):
        return "refunded", exp, False
    if exp and exp <= datetime.now(UTC):
        return "expired", exp, auto
    if exp and not auto:
        return "cancelled", exp, False  # działa do końca opłaconego okresu
    return "active", exp, auto


def apple_transaction(jws: str) -> dict:
    s = get_settings()
    try:
        tx = appstore.verify_jws(jws)
    except appstore.AppleJWSError as e:
        raise InvalidReceipt(str(e)) from e
    if tx.get("bundleId") != s.appstore_bundle_id:
        raise InvalidReceipt("bundle")
    if tx.get("environment") not in {x.strip() for x in s.appstore_environments.split(",")}:
        raise InvalidReceipt("environment")
    return tx


def _verify_apple(jws: str) -> Verified:
    tx = apple_transaction(jws)
    product = internal_product(tx.get("productId", ""))
    status, exp, auto = apple_status(tx)
    return Verified(product, f"ios:{tx['originalTransactionId']}", status, exp, auto, account=tx.get("appAccountToken"))


# ---------------- Google Play ----------------
SUB_STATES = {
    "SUBSCRIPTION_STATE_ACTIVE": "active",
    "SUBSCRIPTION_STATE_IN_GRACE_PERIOD": "active",
    "SUBSCRIPTION_STATE_CANCELED": "cancelled",  # do końca okresu
    "SUBSCRIPTION_STATE_ON_HOLD": "expired",
    "SUBSCRIPTION_STATE_PAUSED": "expired",
    "SUBSCRIPTION_STATE_EXPIRED": "expired",
}


async def play_subscription(token: str) -> Verified:
    try:
        d = await play.subscription(token)
    except play.PlayNotFound as e:
        raise InvalidReceipt("play_not_found") from e
    except play.PlayError as e:
        raise NotConfigured(str(e)) from e
    state = d.get("subscriptionState", "")
    if state not in SUB_STATES:  # PENDING, PENDING_PURCHASE_CANCELED, UNSPECIFIED: płatność niezakończona
        raise InvalidReceipt("play_pending")
    items = d.get("lineItems") or []
    if not items:
        raise InvalidReceipt("play_empty")
    li = max(items, key=lambda x: x.get("expiryTime", ""))
    exp = datetime.fromisoformat(li["expiryTime"].replace("Z", "+00:00")) if li.get("expiryTime") else None
    status = SUB_STATES[state]
    if status in ("active", "cancelled") and exp and exp <= datetime.now(UTC):
        status = "expired"
    auto = bool((li.get("autoRenewingPlan") or {}).get("autoRenewEnabled"))
    acc = (d.get("externalAccountIdentifiers") or {}).get("obfuscatedExternalAccountId")
    product = internal_product(li.get("productId", ""))
    if d.get("acknowledgementState") == "ACKNOWLEDGEMENT_STATE_PENDING" and status == "active":
        try:
            await play.acknowledge("subs", li["productId"], token)
        except play.PlayError:
            pass  # klient też potwierdza (finishTransaction); kolejna weryfikacja spróbuje ponownie
    linked = d.get("linkedPurchaseToken")
    return Verified(product, f"android:{token}", status, exp, auto, account=acc,
                    replaces=f"android:{linked}" if linked else None)


async def play_product(product_id: str, token: str) -> Verified:
    product = internal_product(product_id)
    try:
        d = await play.product(product_id, token)
    except play.PlayNotFound as e:
        raise InvalidReceipt("play_not_found") from e
    except play.PlayError as e:
        raise NotConfigured(str(e)) from e
    ps = d.get("purchaseState")
    if ps == 2 or ps is None:
        raise InvalidReceipt("play_pending")
    status = "active" if ps == 0 else "refunded"
    if ps == 0 and d.get("acknowledgementState") == 0:
        try:
            await play.acknowledge("in-app", product_id, token)
        except play.PlayError:
            pass
    return Verified(product, f"android:{token}", status, None, False, account=d.get("obfuscatedExternalAccountId"))


async def _verify_play(token: str, product_id: str | None) -> Verified:
    if not product_id:
        raise InvalidReceipt("product_id_required")
    if product_type(internal_product(product_id)) == "subs":
        v = await play_subscription(token)
        if v.product != internal_product(product_id):
            raise InvalidReceipt("product_mismatch")
        return v
    return await play_product(product_id, token)


# ---------------- wejście ----------------
def _verify_sandbox(platform: str, receipt: str) -> Verified:
    parts = receipt.split(":")
    if len(parts) < 3 or parts[0] != "sandbox":
        raise InvalidReceipt()
    product, tx = parts[1], parts[2]
    state = parts[3] if len(parts) > 3 else "active"
    if product not in PRODUCTS and not product.startswith(COSMETIC_PREFIX):
        raise InvalidReceipt()
    days = PRODUCTS.get(product, {}).get("period_days")
    now = datetime.now(UTC)
    exp = None if days is None else now + timedelta(days=days)
    if state == "expired":
        exp = now - timedelta(days=1)
    return Verified(product, f"{platform}:{tx}", state if state != "expired" else "expired", exp, state == "active")


async def verify(platform: str, receipt: str, product_id: str | None = None) -> Verified:
    s = get_settings()
    if s.purchases_backend == "sandbox":
        if s.is_prod:
            raise NotConfigured()
        return _verify_sandbox(platform, receipt)
    if not configured(platform):
        raise NotConfigured()
    if platform == "ios":
        return _verify_apple(receipt)
    return await _verify_play(receipt, product_id)
