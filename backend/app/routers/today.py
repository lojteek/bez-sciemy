"""Ekran Dziś: jedno zapytanie z wszystkim, co potrzebne na pierwszy ekran (bez przeładowania)."""
from datetime import date

from fastapi import APIRouter, Depends
from sqlalchemy import select

from ..deps import Ctx, ctx
from ..models import CalendarEvent, GameSession, Pet
from ..premium import couple_premium
from ..progress import date_draws_left, level_for, rounds_left, streak, total_xp
from .closeness import daily_item, daily_state, latest_mood, mood_out
from .couple import couple_out

router = APIRouter(tags=["today"])


def next_occurrence(e: CalendarEvent, today: date) -> date | None:
    d = e.day
    if e.repeat == "none":
        return d if d >= today else None
    if e.repeat == "yearly":
        for y in (today.year, today.year + 1):
            try:
                cand = d.replace(year=y)
            except ValueError:  # 29.02 w roku nieprzestępnym
                cand = date(y, 2, 28)
            if cand >= today and cand >= d:
                return cand
        return None
    if e.repeat == "monthly":
        from .couple import add_months

        m = 0
        while True:
            cand = add_months(d, m)
            if cand >= today:
                return cand
            m += 1
    if e.repeat == "weekly":
        if d >= today:
            return d
        return today + __import__("datetime").timedelta(days=(7 - (today - d).days % 7) % 7)
    return None


async def upcoming(c: Ctx, limit: int = 1) -> list[dict]:
    t = c.today()
    evs = (await c.db.execute(select(CalendarEvent).where(CalendarEvent.couple_id == c.couple.id))).scalars().all()
    items = []
    for e in evs:
        n = next_occurrence(e, t)
        if n:
            items.append({"id": str(e.id), "title": e.title, "kind": e.kind, "date": n.isoformat(), "in_days": (n - t).days})
    # rocznica związku jako wydarzenie automatyczne
    if c.couple.relationship_start:
        n = next_occurrence(CalendarEvent(day=c.couple.relationship_start, repeat="yearly", title="", kind="anniversary"), t)
        if n and n != c.couple.relationship_start:
            items.append({"id": "anniversary", "title": "", "kind": "anniversary", "date": n.isoformat(), "in_days": (n - t).days,
                          "auto": True})
    return sorted(items, key=lambda x: x["in_days"])[:limit]


@router.get("/today")
async def today(c: Ctx = Depends(ctx)):
    prem = await couple_premium(c.db, c.couple.id)
    q = await daily_state(c, await daily_item(c, "question"))
    ch = await daily_state(c, await daily_item(c, "challenge"))
    xp, coins = await total_xp(c.db, c.couple.id)
    pet = (await c.db.execute(select(Pet).where(Pet.couple_id == c.couple.id))).scalar_one_or_none()
    games = (await c.db.execute(select(GameSession).where(GameSession.couple_id == c.couple.id, GameSession.status.in_(["lobby", "active"]))
                                .order_by(GameSession.updated_at.desc()).limit(3))).scalars().all()
    return {
        "couple": await couple_out(c),
        "moods": {"me": mood_out(await latest_mood(c, c.user.id)),
                  "partner": mood_out(await latest_mood(c, c.partner_id)) if c.partner_id else None},
        "question": q, "challenge": ch,
        "streak": await streak(c.db, c.couple.id),
        "level": level_for(xp), "coins": coins,
        "pet": {"name": pet.name, "level": level_for(pet.xp)["level"]} if pet else None,
        "next_event": (await upcoming(c, 1) or [None])[0],
        "active_games": [{"id": str(g.id), "mode": g.mode, "status": g.status, "current": g.current, "length": g.length} for g in games],
        "premium": prem,
        "limits": None if prem else {"rounds_left": max(0, await rounds_left(c.db, c.couple.id)),
                                     "date_draws_left": max(0, await date_draws_left(c.db, c.couple.id))},
    }
