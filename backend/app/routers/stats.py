"""Statystyki i podsumowania miesięczne/roczne. Wyłącznie liczby z mianownikami — bez ocen ani diagnoz związku."""
import calendar as cal
from collections import Counter
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select

from ..deps import Ctx, ctx, err
from ..models import (
    ActivityDay,
    Badge,
    DailyAnswer,
    DailyItem,
    GameRound,
    GameSession,
    ListItem,
    Memory,
    Mood,
    Reaction,
)
from ..progress import level_for, streak, total_xp

router = APIRouter(prefix="/stats", tags=["stats"])


def _bounds(c: Ctx, start: date, end: date) -> tuple[datetime, datetime]:
    tz = ZoneInfo(c.couple.tz)
    return (datetime.combine(start, time.min, tz).astimezone(UTC),
            datetime.combine(end + timedelta(days=1), time.min, tz).astimezone(UTC))


async def _period(c: Ctx, start: date, end: date) -> dict:
    a, b = _bounds(c, start, end)
    cid = c.couple.id
    games = (await c.db.execute(select(GameSession).where(GameSession.couple_id == cid, GameSession.status == "finished",
                                                          GameSession.finished_at >= a, GameSession.finished_at < b))).scalars().all()
    modes = Counter(g.mode for g in games)
    compared = sum((g.summary or {}).get("compared", 0) for g in games)
    matches = sum((g.summary or {}).get("matches", 0) for g in games)
    rounds = (await c.db.execute(select(func.count()).select_from(GameRound).join(GameSession, GameSession.id == GameRound.session_id)
                                 .where(GameSession.couple_id == cid, GameRound.status == "revealed",
                                        GameRound.revealed_at >= a, GameRound.revealed_at < b))).scalar_one()
    reacts = (await c.db.execute(select(Reaction.from_id, Reaction.kind, func.count()).where(
        Reaction.couple_id == cid, Reaction.created_at >= a, Reaction.created_at < b).group_by(Reaction.from_id, Reaction.kind))).all()
    by_user: dict[str, dict[str, int]] = {}
    for uid, kind, n in reacts:
        by_user.setdefault(str(uid), {})[kind] = n
    moods = (await c.db.execute(select(Mood.expression, func.count()).where(Mood.couple_id == cid, Mood.set_at >= a, Mood.set_at < b)
                                .group_by(Mood.expression))).all()
    both_daily = (await c.db.execute(select(func.count()).select_from(
        select(DailyItem.id).join(DailyAnswer, DailyAnswer.item_id == DailyItem.id)
        .where(DailyItem.couple_id == cid, DailyItem.kind == "question", DailyItem.day >= start, DailyItem.day <= end)
        .group_by(DailyItem.id).having(func.count(DailyAnswer.id) >= 2).subquery()))).scalar_one()
    days = (end - start).days + 1
    active = (await c.db.execute(select(func.count(func.distinct(ActivityDay.day))).where(
        ActivityDay.couple_id == cid, ActivityDay.day >= start, ActivityDay.day <= end))).scalar_one()
    mems = (await c.db.execute(select(func.count()).select_from(Memory).where(Memory.couple_id == cid, Memory.day >= start,
                                                                              Memory.day <= end))).scalar_one()
    coupons = (await c.db.execute(select(func.count()).select_from(ListItem).where(
        ListItem.couple_id == cid, ListItem.list == "coupon", ListItem.status == "redeemed",
        ListItem.updated_at >= a, ListItem.updated_at < b))).scalar_one()
    return {
        "from": start.isoformat(), "to": end.isoformat(), "days": days,
        "active_days": {"n": active, "of": days},
        "games": {"n": len(games), "rounds": rounds, "modes": dict(modes.most_common()),
                  "matches": {"n": matches, "of": compared}},
        "daily_questions_both": {"n": both_daily, "of": days},
        "reactions": by_user,
        "moods": dict(sorted(moods, key=lambda x: -x[1])),
        "memories": mems,
        "coupons_redeemed": coupons,
    }


@router.get("")
async def overview(c: Ctx = Depends(ctx)):
    today = c.today()
    start = c.couple.relationship_start or c.couple.created_at.date()
    xp, coins = await total_xp(c.db, c.couple.id)
    badges = (await c.db.execute(select(Badge.badge).where(Badge.couple_id == c.couple.id))).scalars().all()
    since = c.couple.created_at.astimezone(ZoneInfo(c.couple.tz)).date()
    return {"days_together": (today - start).days if c.couple.relationship_start else None,
            "streak": await streak(c.db, c.couple.id), "level": level_for(xp), "coins": coins, "badges": list(badges),
            "all_time": await _period(c, since, today)}


@router.get("/summary")
async def summary(period: str = Query(pattern=r"^(month|year)$"), at: str | None = None, c: Ctx = Depends(ctx)):
    today = c.today()
    try:
        if period == "month":
            y, m = (int(x) for x in (at or f"{today:%Y-%m}").split("-"))
            start, end = date(y, m, 1), date(y, m, cal.monthrange(y, m)[1])
        else:
            y = int(at or today.year)
            start, end = date(y, 1, 1), date(y, 12, 31)
    except ValueError as e:
        raise err(400, "period_invalid") from e
    end = min(end, today)
    if end < start:
        raise err(400, "period_in_future")
    p = await _period(c, start, end)
    hl = (await c.db.execute(select(Memory).where(Memory.couple_id == c.couple.id, Memory.day >= start, Memory.day <= end)
                             .order_by(Memory.milestone.desc(), Memory.day.desc()).limit(5))).scalars().all()
    p["highlights"] = [{"title": m.title, "day": m.day.isoformat(), "milestone": m.milestone} for m in hl]
    p["period"] = period
    return p
