"""Niespodzianka od zwierzaka: co kilka dni w salonie czeka prezent do odpakowania (gestem w aplikacji).
Dzień i zawartość wynikają z daty i pary (bez losowania za pieniądze), nagroda tylko raz (XpLedger)."""
import hashlib
import uuid
from datetime import date, datetime

from ..config import get_settings

EVERY = 3  # średnio co tyle dni
MIN_DAYS = 2  # pierwszy prezent najwcześniej po tylu dniach od adopcji
COINS = (8, 12, 15, 20)
TREATS = ("cheese_cube", "apple", "salmon")


def _h(couple_id: uuid.UUID, day: date, salt: str) -> int:
    return int(hashlib.sha256(f"{salt}:{couple_id}:{day.isoformat()}".encode()).hexdigest()[:8], 16)


def available(couple_id: uuid.UUID, day: date, adopted_at: datetime | None) -> bool:
    if adopted_at is None:
        return False
    s = get_settings()
    if s.dev_pet_surprise and not s.is_prod:
        return True
    if (day - adopted_at.date()).days < MIN_DAYS:
        return False
    return _h(couple_id, day, "day") % EVERY == 0


def content(couple_id: uuid.UUID, day: date, foods: dict) -> dict:
    """Co jest w środku: monety albo przysmak do spiżarni (tylko z istniejącego jedzenia)."""
    h = _h(couple_id, day, "gift")
    treats = [f for f in TREATS if f in foods]
    if h % 2 and treats:
        return {"food": treats[(h // 2) % len(treats)], "n": 2}
    return {"coins": COINS[(h // 2) % len(COINS)]}
