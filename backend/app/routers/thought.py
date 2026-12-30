"""Myślę o Tobie: dwa niezależne kliknięcia w ciągu 5 minut = dopasowanie.

- czas wyznacza serwer (clock), klient nie podaje znacznika czasu;
- pierwsze kliknięcie NIE powiadamia partnera — dopiero po zamknięciu okna (zadanie thought_expire),
  żeby druga osoba nie klikała w odpowiedzi na powiadomienie;
- nadawca nigdy nie dowiaduje się, że gest nie został odwzajemniony; nie liczymy nieodwzajemnionych gestów;
- kliknięcia obojga są serializowane blokadą wiersza pary (jednoczesne kliknięcia → jedno dopasowanie);
- jedno kliknięcie uczestniczy najwyżej w jednym dopasowaniu (unikalne first_ping/second_ping);
- kliknięcie z kolejki offline starsze niż STALE_MS jest odrzucane (brak fałszywych dopasowań).
"""
import uuid
from datetime import datetime, timedelta
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import func, select, update

from ..bus import emit
from ..deps import Ctx, ctx, err, paired
from ..models import Couple, Job, ThoughtMatch, ThoughtPing
from ..premium import couple_premium
from ..progress import award
from ..security import now

router = APIRouter(prefix="/thought", tags=["thought"])

WINDOW_MS = 300_000  # 5 minut, włącznie
COOLDOWN = timedelta(minutes=10)
DAILY_TAPS = 40
STALE_MS = 20_000
TIERS = ((5, "mind"), (30, "sync"), (60, "telepathy"), (180, "waves"), (300, "thought"))
STYLES_FREE = ("classic",)
STYLES = ("classic", "blush", "night", "sketch", "gold")

clock = now  # podmieniany w testach (granice 299/300/301 s, zmiana czasu)


def tier_for(delta_ms: int) -> str:
    sec = delta_ms // 1000
    for lim, name in TIERS:
        if sec <= lim:
            return name
    return "thought"


def _match_out(m: ThoughtMatch) -> dict:
    return {"id": str(m.id), "delta_ms": m.delta_ms, "tier": m.tier, "at": m.created_at.isoformat(), "saved": m.saved}


class TapIn(BaseModel):
    idem: str = Field(min_length=8, max_length=64)
    age_ms: int = Field(default=0, ge=0, le=86_400_000)  # ile czekało w kolejce offline (mierzone przez klienta)


async def _last_match(c: Ctx) -> ThoughtMatch | None:
    return (await c.db.execute(select(ThoughtMatch).where(ThoughtMatch.couple_id == c.couple.id)
                               .order_by(ThoughtMatch.created_at.desc()).limit(1))).scalar_one_or_none()


async def _state(c: Ctx, t: datetime) -> dict:
    mine = (await c.db.execute(select(ThoughtPing).where(ThoughtPing.user_id == c.user.id, ThoughtPing.couple_id == c.couple.id,
                                                         ThoughtPing.status == "pending"))).scalar_one_or_none()
    last = await _last_match(c)
    out: dict = {"state": "idle", "server_now": t.isoformat(), "last_match": _match_out(last) if last else None,
                 "style": (c.couple.settings or {}).get("thought_style", {}).get(str(c.user.id), "classic")}
    if last and last.created_at > t - COOLDOWN:
        out["state"], out["until"] = "cooldown", (last.created_at + COOLDOWN).isoformat()
    elif mine and mine.created_at >= t - timedelta(milliseconds=WINDOW_MS):
        out["state"], out["until"] = "waiting", (mine.created_at + timedelta(milliseconds=WINDOW_MS)).isoformat()
    return out


@router.get("")
async def get_state(c: Ctx = Depends(ctx)):
    p = await c.partner()
    return {**await _state(c, clock()), "partner": {"name": p.name} if p else None, "premium": await couple_premium(c.db, c.couple.id)}


@router.post("")
async def tap(b: TapIn, c: Ctx = Depends(paired)):
    if b.age_ms > STALE_MS:
        return {"state": "stale"}  # gest sprzed długiego offline — nie tworzymy dopasowania „z przeszłości”
    # serializacja kliknięć obojga partnerów
    await c.db.execute(select(Couple.id).where(Couple.id == c.couple.id).with_for_update())
    dup = (await c.db.execute(select(ThoughtPing).where(ThoughtPing.idem_key == b.idem))).scalar_one_or_none()
    t = clock()
    if dup:
        if dup.user_id != c.user.id:
            raise err(409, "idem_conflict")
        if dup.match_id:
            m = await c.db.get(ThoughtMatch, dup.match_id)
            return {"state": "matched", "match": _match_out(m), "duplicate": True}
        return {**await _state(c, t), "duplicate": True}
    st = await _state(c, t)
    if st["state"] in ("cooldown", "waiting"):
        return st  # jedna aktywna próba na osobę; po dopasowaniu chwila przerwy
    taps = (await c.db.execute(select(func.count()).where(ThoughtPing.user_id == c.user.id,
                                                          ThoughtPing.created_at > t - timedelta(hours=24)))).scalar_one()
    if taps >= DAILY_TAPS:
        return {"state": "limit"}
    # moje przeterminowane oczekiwanie (worker jeszcze nie zdążył) — zamykamy, powiadomi worker
    await c.db.execute(update(ThoughtPing).where(ThoughtPing.user_id == c.user.id, ThoughtPing.status == "pending")
                       .values(status="expired"))
    other = (await c.db.execute(select(ThoughtPing).where(ThoughtPing.user_id == c.partner_id, ThoughtPing.couple_id == c.couple.id,
                                                          ThoughtPing.status == "pending").with_for_update())).scalar_one_or_none()
    me = ThoughtPing(id=uuid.uuid4(), couple_id=c.couple.id, user_id=c.user.id, idem_key=b.idem, created_at=t)
    if other and other.created_at < t - timedelta(milliseconds=WINDOW_MS):
        other.status = "expired"  # okno partnera minęło — to nie jest dopasowanie
        other = None
    if not other:
        c.db.add(me)
        await c.db.flush()
        c.db.add(Job(kind="thought_expire", couple_id=c.couple.id, payload={"ping_id": str(me.id)},
                     run_at=t + timedelta(milliseconds=WINDOW_MS + 1000)))
        await c.db.commit()
        return {"state": "waiting", "until": (t + timedelta(milliseconds=WINDOW_MS)).isoformat(), "server_now": t.isoformat()}
    delta = max(0, round((t - other.created_at).total_seconds() * 1000))
    local = t.astimezone(ZoneInfo(c.couple.tz))
    m = ThoughtMatch(id=uuid.uuid4(), couple_id=c.couple.id, first_ping=other.id, second_ping=me.id, delta_ms=delta, tier=tier_for(delta),
                     local_day=local.date(), local_hour=local.hour, created_at=t)
    c.db.add(me)
    c.db.add(m)
    await c.db.flush()
    me.status, me.match_id = "matched", m.id
    other.status, other.match_id = "matched", m.id
    await c.db.execute(update(Job).where(Job.kind == "thought_expire", Job.status == "queued",
                                         Job.payload["ping_id"].as_string() == str(other.id)).values(status="cancelled"))
    await award(c.db, c.couple.id, "thought", str(m.id), 5, coins=1)
    from ..garden.economy import grant_water

    water = await grant_water(c.db, c.couple.id, "thought", str(m.id))
    await c.db.commit()
    out = _match_out(m)
    await emit(c.couple.id, "thought", {"match": out, "water": water})
    from ..notify import notify

    # pierwsza osoba mogła już zamknąć aplikację — wspólny sukces to dobra wiadomość, bez presji
    await notify(c.db, other.user_id, c.couple.id, "thought", "thought_match", "/thought")
    return {"state": "matched", "match": out, "water": water}


@router.get("/stats")
async def stats(c: Ctx = Depends(ctx)):
    """Wyłącznie wspólne dopasowania. Bez rankingu „kto częściej” i bez nieodwzajemnionych gestów."""
    prem = await couple_premium(c.db, c.couple.id)
    rows = (await c.db.execute(select(ThoughtMatch).where(ThoughtMatch.couple_id == c.couple.id)
                               .order_by(ThoughtMatch.created_at.desc()))).scalars().all()
    today = c.today()
    week0 = today - timedelta(days=today.weekday())
    hours = [m.local_hour for m in rows]

    def part(h: int) -> str:
        return "morning" if 5 <= h < 12 else "afternoon" if 12 <= h < 18 else "evening" if 18 <= h < 23 else "night"

    parts: dict[str, int] = {}
    for h in hours:
        parts[part(h)] = parts.get(part(h), 0) + 1
    days = sorted({m.local_day for m in rows})
    best_run, run, prev = 0, 0, None
    for d in days:
        run = run + 1 if prev and (d - prev).days == 1 else 1
        best_run, prev = max(best_run, run), d
    basic = {"total": len(rows), "best_ms": min((m.delta_ms for m in rows), default=None),
             "week": sum(1 for m in rows if m.local_day >= week0)}
    extended = {"month": sum(1 for m in rows if m.local_day.year == today.year and m.local_day.month == today.month),
                "top_daypart": max(parts, key=lambda k: parts[k]) if parts else None, "best_streak_days": best_run,
                "history": [_match_out(m) for m in rows[:50]]}
    return {**basic, "premium": prem, "extended": extended if prem else None,
            "recent": [_match_out(m) for m in rows[:3]], "saved": [_match_out(m) for m in rows if m.saved][:30]}


async def _own_match(c: Ctx, mid: uuid.UUID) -> ThoughtMatch:
    m = await c.db.get(ThoughtMatch, mid)
    if not m or m.couple_id != c.couple.id:
        raise err(404, "not_found")
    return m


@router.post("/matches/{mid}/save")
async def save(mid: uuid.UUID, c: Ctx = Depends(ctx)):
    m = await _own_match(c, mid)
    m.saved = True
    await c.db.commit()
    await emit(c.couple.id, "thought", {})
    return _match_out(m)


class KissIn(BaseModel):
    idem: str = Field(min_length=8, max_length=64)


@router.post("/matches/{mid}/kiss")
async def kiss(mid: uuid.UUID, b: KissIn, c: Ctx = Depends(paired)):
    await _own_match(c, mid)
    from .closeness import ReactionIn, react

    return await react(ReactionIn(kind="kiss", idem=b.idem), c)


class StyleIn(BaseModel):
    style: Literal["classic", "blush", "night", "sketch", "gold"]


@router.post("/style")
async def set_style(b: StyleIn, c: Ctx = Depends(ctx)):
    if b.style not in STYLES_FREE and not await couple_premium(c.db, c.couple.id):
        raise err(402, "premium_required")
    s = dict(c.couple.settings or {})
    st = dict(s.get("thought_style", {}))
    st[str(c.user.id)] = b.style
    s["thought_style"] = st
    c.couple.settings = s
    await c.db.commit()
    return {"style": b.style}


async def expire_job(db, ping_id: uuid.UUID) -> None:
    """Zadanie po zamknięciu okna: delikatne powiadomienie partnera (raz), nadawca nie dostaje żadnej informacji."""
    from ..deps import active_couple
    from ..notify import notify

    p = (await db.execute(select(ThoughtPing).where(ThoughtPing.id == ping_id).with_for_update())).scalar_one_or_none()
    if not p or p.status in ("matched", "cancelled") or p.notified:
        return
    p.status, p.notified = "expired", True
    await db.flush()
    r = await active_couple(db, p.user_id)
    if not r or r[0].id != p.couple_id or not r[1]:
        await db.commit()
        return  # para rozłączona albo bez partnera
    await notify(db, r[1], p.couple_id, "thought", "thought_someone", "/thought")
