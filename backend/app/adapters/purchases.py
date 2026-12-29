"""Weryfikacja zakupów po stronie serwera.

sandbox: deterministyczny weryfikator do testów — paragon 'sandbox:<product>:<tx>[:<state>]'.
stores: App Store Server API (JWS transakcji) + Google Play Developer API — wymagają kluczy,
bez nich zwracają NotConfigured (nigdy nie przyznajemy uprawnienia bez weryfikacji)."""
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from ..config import get_settings

PRODUCTS = {
    # ceny proponowane — w aplikacji zawsze pokazujemy cenę ze sklepu
    "premium_month": {"period_days": 30, "suggested": "19,99 zł"},
    "premium_year": {"period_days": 365, "suggested": "89,99 zł"},
    "premium_life": {"period_days": None, "suggested": "179,99 zł"},
}
COSMETIC_PREFIX = "cosmetic:"


class NotConfigured(Exception):
    pass


class InvalidReceipt(Exception):
    pass


@dataclass
class Verified:
    product: str
    original_tx: str
    status: str  # active|cancelled|refunded|expired
    expires_at: datetime | None
    auto_renew: bool


def verify(platform: str, receipt: str) -> Verified:
    s = get_settings()
    if s.purchases_backend == "sandbox":
        if s.is_prod:
            raise NotConfigured()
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
        return Verified(product, f"{platform}:{tx}", state if state != "expired" else "expired", exp,
                        state == "active")
    raise NotConfigured()  # TODO(sklepy): App Store Server API / Play Developer API — wymaga kluczy
