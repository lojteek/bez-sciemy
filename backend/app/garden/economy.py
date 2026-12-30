"""Ekonomia ogródka po stronie serwera: portfel monet wspólny ze sklepem zwierzaka, woda z limitami.

Zasady:
- monety = suma coins w xp_ledger − przedmioty zwierzaka kupione za monety − coin_spends (ogródek);
- każde wydanie blokuje wiersz Garden (FOR UPDATE), więc równoległe zakupy nie zejdą poniżej zera;
- woda: idempotentny water_ledger, limit dzienny źródła i łączny DAILY_WATER_MAX, magazyn WATER_CAP.
"""
import uuid
from datetime import date, datetime
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from ..models import CoinSpend, Couple, Garden, GardenItem, InventoryItem, WaterLedger, XpLedger
from . import catalog as K


async def couple_day(db: AsyncSession, couple_id: uuid.UUID) -> date:
    c = await db.get(Couple, couple_id)
    return datetime.now(ZoneInfo(c.tz if c else "UTC")).date()


async def ensure_garden(db: AsyncSession, couple_id: uuid.UUID) -> None:
    """Tworzy ogródek z pakietem startowym dokładnie raz (unikalny couple_id + ledger)."""
    res = await db.execute(insert(Garden).values(id=uuid.uuid4(), couple_id=couple_id, water=K.STARTER_WATER, water_cap=K.WATER_CAP,
                                                 seeds=dict(K.STARTER_SEEDS), background="meadow", version=0)
                           .on_conflict_do_nothing(index_elements=["couple_id"]))
    if res.rowcount:
        await db.execute(insert(XpLedger).values(id=uuid.uuid4(), couple_id=couple_id, source="garden_start", source_id="start",
                                                 amount=0, coins=K.STARTER_COINS)
                         .on_conflict_do_nothing(index_elements=["couple_id", "source", "source_id"]))
        for it in K.STARTER_ITEMS:
            await db.execute(insert(GardenItem).values(id=uuid.uuid4(), couple_id=couple_id, item_id=it, source="starter"))


async def lock_garden(db: AsyncSession, couple_id: uuid.UUID) -> Garden:
    await ensure_garden(db, couple_id)
    return (await db.execute(select(Garden).where(Garden.couple_id == couple_id).with_for_update())).scalar_one()


async def coin_balance(db: AsyncSession, couple_id: uuid.UUID) -> int:
    from ..routers.pet import ITEMS as PET_ITEMS

    earned = (await db.execute(select(func.coalesce(func.sum(XpLedger.coins), 0)).where(XpLedger.couple_id == couple_id))).scalar_one()
    pet_items = (await db.execute(select(InventoryItem.item_id).where(InventoryItem.couple_id == couple_id,
                                                                       InventoryItem.source == "reward"))).scalars().all()
    pet_spent = sum(PET_ITEMS.get(i, {}).get("coins", 0) for i in pet_items)
    garden_spent = (await db.execute(select(func.coalesce(func.sum(CoinSpend.coins), 0)).where(CoinSpend.couple_id == couple_id))).scalar_one()
    return int(earned) - pet_spent - int(garden_spent)


async def spend(db: AsyncSession, couple_id: uuid.UUID, source: str, source_id: str, coins: int) -> bool | None:
    """Wydaje monety. Wywołuj po lock_garden(). True = wydano, None = już było (idempotencja), False = brak środków."""
    dup = (await db.execute(select(CoinSpend.id).where(CoinSpend.couple_id == couple_id, CoinSpend.source == source,
                                                       CoinSpend.source_id == source_id))).first()
    if dup:
        return None
    if coins > 0 and await coin_balance(db, couple_id) < coins:
        return False
    db.add(CoinSpend(couple_id=couple_id, source=source, source_id=source_id, coins=coins))
    await db.flush()
    return True


async def water_today(db: AsyncSession, couple_id: uuid.UUID, day: date, source: str | None = None) -> int:
    q = select(func.coalesce(func.sum(WaterLedger.amount), 0)).where(WaterLedger.couple_id == couple_id, WaterLedger.local_day == day)
    if source:
        q = q.where(WaterLedger.source == source)
    return int((await db.execute(q)).scalar_one())


async def grant_water(db: AsyncSession, couple_id: uuid.UUID, source: str, source_id: str) -> int:
    """Nalicza wodę za aktywność. Zwraca przyznaną ilość (0 = limit, pełny magazyn lub już naliczone)."""
    if source not in K.WATER_SOURCES:
        return 0
    amount, cap = K.WATER_SOURCES[source]
    g = await lock_garden(db, couple_id)
    dup = (await db.execute(select(WaterLedger.id).where(WaterLedger.couple_id == couple_id, WaterLedger.source == source,
                                                         WaterLedger.source_id == source_id))).first()
    if dup:
        return 0
    day = await couple_day(db, couple_id)
    left_src = cap - await water_today(db, couple_id, day, source)
    left_all = K.DAILY_WATER_MAX - await water_today(db, couple_id, day)
    give = max(0, min(amount, left_src, left_all, g.water_cap - g.water))
    db.add(WaterLedger(couple_id=couple_id, source=source, source_id=source_id, amount=give, local_day=day))
    g.water += give
    g.version += 1
    await db.flush()
    return give
