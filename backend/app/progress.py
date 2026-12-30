"""XP, poziomy, seria, odznaki, limity darmowe. Naliczanie idempotentne (unikalny ledger)."""
import uuid
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from .models import ActivityDay, Badge, Couple, Pet, UsageCounter, XpLedger

FREE_ROUNDS_PER_DAY = 5
FREE_DATES_PER_MONTH = 3
FREE_CAPSULES_ACTIVE = 1

# poziomy 1–15 bez zmian; 16–35 dodane dla rozbudowy ogródka (obszar 2 od poziomu 30)
LEVELS = [0, 50, 120, 220, 350, 520, 740, 1000, 1320, 1700, 2150, 2700, 3350, 4100, 5000,
          5950, 6950, 8000, 9100, 10250, 11450, 12700, 14000, 15350, 16750, 18200, 19700, 21250, 22850, 24500,
          26200, 27950, 29750, 31600, 33500]
LEVEL_UP_COINS = 20  # × nowy poziom
BADGE_COINS = 30


def level_for(xp: int) -> dict:
    lvl = 1
    for i, t in enumerate(LEVELS):
        if xp >= t:
            lvl = i + 1
    cur = LEVELS[lvl - 1]
    nxt = LEVELS[lvl] if lvl < len(LEVELS) else cur + 1000
    return {"level": lvl, "xp": xp, "from": cur, "to": nxt, "progress": round((xp - cur) / max(1, nxt - cur), 3)}


async def _couple_day(db: AsyncSession, couple_id: uuid.UUID) -> date:
    c = await db.get(Couple, couple_id)
    return datetime.now(ZoneInfo(c.tz if c else "UTC")).date()


async def award(db: AsyncSession, couple_id: uuid.UUID, source: str, source_id: str, amount: int, coins: int | None = None) -> bool:
    """Zwraca True, jeśli naliczono (False = już było — ochrona przed podwójnym naliczeniem)."""
    res = await db.execute(insert(XpLedger).values(id=uuid.uuid4(), couple_id=couple_id, source=source, source_id=source_id,
                                                   amount=amount, coins=amount // 5 if coins is None else coins)
                           .on_conflict_do_nothing(index_elements=["couple_id", "source", "source_id"]))
    if res.rowcount == 0:
        return False
    pet = (await db.execute(select(Pet).where(Pet.couple_id == couple_id))).scalar_one_or_none()
    if pet:
        before = level_for(pet.xp)["level"]
        pet.xp += amount
        for lvl in range(before + 1, level_for(pet.xp)["level"] + 1):  # monety za awans (jednorazowo na poziom)
            await db.execute(insert(XpLedger).values(id=uuid.uuid4(), couple_id=couple_id, source="level_up", source_id=str(lvl),
                                                     amount=0, coins=LEVEL_UP_COINS * lvl)
                             .on_conflict_do_nothing(index_elements=["couple_id", "source", "source_id"]))
    await _badges(db, couple_id)
    from .garden.catalog import AWARD_TO_WATER

    if source in AWARD_TO_WATER:
        from .garden.economy import grant_water

        await grant_water(db, couple_id, AWARD_TO_WATER[source], source_id)
    return True


async def total_xp(db: AsyncSession, couple_id: uuid.UUID) -> tuple[int, int]:
    r = (await db.execute(select(func.coalesce(func.sum(XpLedger.amount), 0), func.coalesce(func.sum(XpLedger.coins), 0))
                          .where(XpLedger.couple_id == couple_id))).one()
    return int(r[0]), int(r[1])


async def mark_active(db: AsyncSession, couple_id: uuid.UUID, user_id: uuid.UUID) -> None:
    day = await _couple_day(db, couple_id)
    await db.execute(insert(ActivityDay).values(id=uuid.uuid4(), couple_id=couple_id, user_id=user_id, day=day)
                     .on_conflict_do_nothing(index_elements=["couple_id", "user_id", "day"]))


async def streak(db: AsyncSession, couple_id: uuid.UUID) -> dict:
    """Seria = kolejne dni, w których OBOJE byli aktywni. Dzisiejszy brak nie zrywa serii (dzień trwa).
    Nagrody po przerwie zostają (ledger jest trwały), seria liczy się od nowa."""
    rows = (await db.execute(select(ActivityDay.day).where(ActivityDay.couple_id == couple_id).group_by(ActivityDay.day)
                             .having(func.count(func.distinct(ActivityDay.user_id)) >= 2))).scalars().all()
    days = set(rows)
    today = await _couple_day(db, couple_id)
    d = today if today in days else today - timedelta(days=1)
    n = 0
    while d in days:
        n += 1
        d -= timedelta(days=1)
    best, run, prev = 0, 0, None
    for x in sorted(days):
        run = run + 1 if prev and (x - prev).days == 1 else 1
        best = max(best, run)
        prev = x
    return {"current": n, "best": best, "today_done": today in days}


async def _badges(db: AsyncSession, couple_id: uuid.UUID) -> None:
    xp, _ = await total_xp(db, couple_id)
    rounds = (await db.execute(select(func.count()).where(XpLedger.couple_id == couple_id, XpLedger.source == "round"))).scalar_one()
    earned = []
    if rounds >= 1:
        earned.append("first_round")
    if rounds >= 50:
        earned.append("rounds_50")
    if xp >= 1000:
        earned.append("xp_1000")
    for b in earned:
        r = await db.execute(insert(Badge).values(id=uuid.uuid4(), couple_id=couple_id, badge=b)
                             .on_conflict_do_nothing(index_elements=["couple_id", "badge"]))
        if r.rowcount:  # osiągnięcie = monety (jednorazowo)
            await db.execute(insert(XpLedger).values(id=uuid.uuid4(), couple_id=couple_id, source="badge", source_id=b,
                                                     amount=0, coins=BADGE_COINS)
                             .on_conflict_do_nothing(index_elements=["couple_id", "source", "source_id"]))


async def _bump(db: AsyncSession, couple_id: uuid.UUID, key: str, by: int = 1) -> int:
    stmt = insert(UsageCounter).values(id=uuid.uuid4(), couple_id=couple_id, key=key, value=by)
    stmt = stmt.on_conflict_do_update(index_elements=["couple_id", "key"], set_={"value": UsageCounter.value + by})
    await db.execute(stmt)
    return (await db.execute(select(UsageCounter.value).where(UsageCounter.couple_id == couple_id, UsageCounter.key == key))).scalar_one()


async def _get(db: AsyncSession, couple_id: uuid.UUID, key: str) -> int:
    v = (await db.execute(select(UsageCounter.value).where(UsageCounter.couple_id == couple_id, UsageCounter.key == key))).scalar_one_or_none()
    return v or 0


async def take_round(db: AsyncSession, couple_id: uuid.UUID) -> bool:
    """Atomowo rezerwuje jedną darmową rundę (upsert blokuje wiersz licznika do commitu).
    False = limit wyczerpany; licznik zostaje bez zmian."""
    key = f"rounds:{await _couple_day(db, couple_id)}"
    if await _bump(db, couple_id, key) > FREE_ROUNDS_PER_DAY:
        await _bump(db, couple_id, key, -1)
        return False
    return True


async def rounds_left(db: AsyncSession, couple_id: uuid.UUID) -> int:
    return FREE_ROUNDS_PER_DAY - await _get(db, couple_id, f"rounds:{await _couple_day(db, couple_id)}")


async def date_draws_left(db: AsyncSession, couple_id: uuid.UUID) -> int:
    d = await _couple_day(db, couple_id)
    return FREE_DATES_PER_MONTH - await _get(db, couple_id, f"dates:{d:%Y-%m}")


async def count_date_draw(db: AsyncSession, couple_id: uuid.UUID) -> None:
    d = await _couple_day(db, couple_id)
    await _bump(db, couple_id, f"dates:{d:%Y-%m}")
