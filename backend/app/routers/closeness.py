"""Codzienna bliskość: nastroje, reakcje, pytanie i wyzwanie dnia, wyzwanie 30 dni, tajna misja,
zakazane słowo, odległość (zgoda), duet zdjęć, Pogódźmy się."""
import hashlib
import math
import random
import uuid
from datetime import date, datetime, timedelta
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert

from ..bus import emit
from ..deps import Ctx, ctx, err, paired
from ..games.content import by_deck, card_view
from ..models import (
    Challenge30,
    DailyAnswer,
    DailyItem,
    LocationShare,
    Makeup,
    Media,
    Mood,
    PhotoDuet,
    Reaction,
)
from ..notify import notify
from ..progress import award, mark_active
from ..security import now

router = APIRouter(tags=["closeness"])

EXPRESSIONS = ["joy", "inlove", "tired", "sad", "angry", "jealous", "excited", "longing", "stressed", "calm",
               "need_closeness", "need_space", "need_hug", "playful", "grateful", "proud", "anxious", "bored",
               "sick", "sleepy"]
NEEDS = ["talk", "space", "hug", "closeness", "food", "rest", "fun"]
REACTIONS = ["kiss", "hug", "heart", "miss"]


# ---------- nastroje ----------
def mood_out(m: Mood | None) -> dict | None:
    if not m:
        return None
    active = m.cleared_at is None and m.expires_at > now()
    return {"expression": m.expression, "message": m.message if active else "", "need": m.need if active else None,
            "set_at": m.set_at.isoformat(), "expires_at": m.expires_at.isoformat(), "active": active}


async def latest_mood(c: Ctx, uid) -> Mood | None:
    return (await c.db.execute(select(Mood).where(Mood.couple_id == c.couple.id, Mood.user_id == uid)
                               .order_by(Mood.set_at.desc()).limit(1))).scalar_one_or_none()


class MoodIn(BaseModel):
    expression: str
    message: str = Field(default="", max_length=140)
    need: str | None = None
    hours: Literal[3, 6, 12, 24] = 12


@router.post("/mood")
async def set_mood(b: MoodIn, c: Ctx = Depends(ctx)):
    if b.expression not in EXPRESSIONS:
        raise err(400, "expression_invalid")
    if b.need and b.need not in NEEDS:
        raise err(400, "need_invalid")
    m = Mood(user_id=c.user.id, couple_id=c.couple.id, expression=b.expression, message=b.message.strip(), need=b.need,
             set_at=now(), expires_at=now() + timedelta(hours=b.hours))
    c.db.add(m)
    await mark_active(c.db, c.couple.id, c.user.id)
    await c.db.commit()
    await emit(c.couple.id, "mood", {"user_id": str(c.user.id)})  # klient pobiera świeży stan
    if c.partner_id:
        await notify(c.db, c.partner_id, c.couple.id, "mood", "mood_updated", "/today")
    return mood_out(m)


@router.delete("/mood")
async def clear_mood(c: Ctx = Depends(ctx)):
    m = await latest_mood(c, c.user.id)
    if m and m.cleared_at is None:
        m.cleared_at = now()
        await c.db.commit()
        await emit(c.couple.id, "mood", {"user_id": str(c.user.id)})
    return {"ok": True}


@router.get("/mood")
async def moods(c: Ctx = Depends(ctx)):
    return {"me": mood_out(await latest_mood(c, c.user.id)),
            "partner": mood_out(await latest_mood(c, c.partner_id)) if c.partner_id else None,
            "expressions": EXPRESSIONS, "needs": NEEDS}


# ---------- reakcje ----------
class ReactionIn(BaseModel):
    kind: Literal["kiss", "hug", "heart", "miss"]
    idem: str = Field(min_length=8, max_length=64)
    hold_ms: int | None = Field(default=None, ge=0, le=20000)


@router.post("/reactions")
async def react(b: ReactionIn, c: Ctx = Depends(paired)):
    from ..config import get_settings

    dup = (await c.db.execute(select(Reaction.id).where(Reaction.idem_key == b.idem))).first()
    if dup:
        return {"ok": True, "duplicate": True}
    if b.kind == "miss" and (b.hold_ms or 0) < 600:
        raise err(400, "hold_required")  # „Tęsknię” wymaga przytrzymania
    hour_ago = now() - timedelta(hours=1)
    n = (await c.db.execute(select(func.count()).where(Reaction.from_id == c.user.id, Reaction.created_at > hour_ago))).scalar_one()
    if n >= get_settings().reaction_limit_per_hour:
        raise err(429, "reaction_limit")
    c.db.add(Reaction(couple_id=c.couple.id, from_id=c.user.id, to_id=c.partner_id, kind=b.kind, idem_key=b.idem))
    await mark_active(c.db, c.couple.id, c.user.id)
    await c.db.commit()
    await emit(c.couple.id, "reaction", {"kind": b.kind, "from": str(c.user.id), "from_name": c.user.name, "incoming": True}, to=c.partner_id)
    await notify(c.db, c.partner_id, c.couple.id, "reaction", f"reaction_{b.kind}", "/today")
    return {"ok": True}


@router.get("/reactions")
async def reactions(c: Ctx = Depends(ctx), limit: int = 30):
    rows = (await c.db.execute(select(Reaction).where(Reaction.couple_id == c.couple.id).order_by(Reaction.created_at.desc())
                               .limit(min(limit, 100)))).scalars().all()
    return {"items": [{"kind": r.kind, "from": str(r.from_id), "at": r.created_at.isoformat()} for r in rows]}


# ---------- pytanie i wyzwanie dnia ----------
def _seeded(couple_id: uuid.UUID, day: date, kind: str) -> random.Random:
    return random.Random(int(hashlib.sha256(f"{couple_id}:{day}:{kind}".encode()).hexdigest()[:12], 16))


async def daily_item(c: Ctx, kind: str, day: date | None = None) -> DailyItem:
    """Jedno pytanie/wyzwanie dziennie według strefy pary. Bez powtórek w historii pary."""
    day = day or c.today()
    it = (await c.db.execute(select(DailyItem).where(DailyItem.couple_id == c.couple.id, DailyItem.day == day,
                                                     DailyItem.kind == kind))).scalar_one_or_none()
    if it:
        return it
    deck = {"question": "daily", "challenge": "challenge", "forbidden": "forbidden"}[kind]
    used = set((await c.db.execute(select(DailyItem.card_id).where(DailyItem.couple_id == c.couple.id, DailyItem.kind == kind))).scalars().all())
    pool = [x["id"] for x in by_deck().get(deck, [])]
    fresh = [x for x in pool if x not in used] or pool
    cid = _seeded(c.couple.id, day, kind).choice(sorted(fresh))
    await c.db.execute(insert(DailyItem).values(id=uuid.uuid4(), couple_id=c.couple.id, day=day, kind=kind, card_id=cid, data={})
                       .on_conflict_do_nothing(index_elements=["couple_id", "day", "kind"]))
    await c.db.commit()
    return (await c.db.execute(select(DailyItem).where(DailyItem.couple_id == c.couple.id, DailyItem.day == day,
                                                       DailyItem.kind == kind))).scalar_one()


async def daily_state(c: Ctx, it: DailyItem) -> dict:
    ans = (await c.db.execute(select(DailyAnswer).where(DailyAnswer.item_id == it.id))).scalars().all()
    mine = next((a for a in ans if a.user_id == c.user.id), None)
    theirs = next((a for a in ans if a.user_id != c.user.id), None)
    both = bool(mine and theirs)
    state = "reveal" if both else ("waiting" if mine else "open")
    out = {"id": str(it.id), "day": it.day.isoformat(), "kind": it.kind, "card": card_view(it.card_id, c.user.locale),
           "state": state, "mine": mine.answer if mine else None, "partner_answered": bool(theirs)}
    if both:
        out["partner"] = theirs.answer  # tylko po odpowiedzi obojga
    return out


@router.get("/daily/{kind}")
async def get_daily(kind: Literal["question", "challenge"], c: Ctx = Depends(ctx)):
    return await daily_state(c, await daily_item(c, kind))


class DailyIn(BaseModel):
    text: str | None = Field(default=None, max_length=1000)
    done: bool | None = None


@router.post("/daily/{kind}")
async def answer_daily(kind: Literal["question", "challenge"], b: DailyIn, c: Ctx = Depends(ctx)):
    it = await daily_item(c, kind)
    if it.day != c.today():
        raise err(409, "day_changed")
    if kind == "question" and not (b.text and b.text.strip()):
        raise err(400, "answer_invalid")
    ans = {"text": b.text.strip()} if kind == "question" else {"done": True, "text": (b.text or "").strip()}
    res = await c.db.execute(insert(DailyAnswer).values(id=uuid.uuid4(), item_id=it.id, user_id=c.user.id, answer=ans)
                             .on_conflict_do_nothing(index_elements=["item_id", "user_id"]))
    if res.rowcount:
        await award(c.db, c.couple.id, f"daily_{kind}", f"{it.id}:{c.user.id}", 10)
        await mark_active(c.db, c.couple.id, c.user.id)
    await c.db.commit()
    st = await daily_state(c, it)
    await emit(c.couple.id, "daily", {"kind": kind, "state_changed": True})
    if c.partner_id and st["state"] == "waiting":
        await notify(c.db, c.partner_id, c.couple.id, "daily", "daily_partner_answered", "/today")
    return st


@router.get("/daily/history/{kind}")
async def daily_history(kind: Literal["question", "challenge"], c: Ctx = Depends(ctx), limit: int = 30):
    items = (await c.db.execute(select(DailyItem).where(DailyItem.couple_id == c.couple.id, DailyItem.kind == kind)
                                .order_by(DailyItem.day.desc()).limit(min(limit, 100)))).scalars().all()
    return {"items": [await daily_state(c, it) for it in items]}


# ---------- wyzwanie 30 dni ----------
def ch30_out(ch: Challenge30 | None, today: date, locale: str) -> dict | None:
    if not ch:
        return None
    deck = sorted(x["id"] for x in by_deck().get("challenge30", []))
    elapsed = (today - ch.started_on).days - ch.paused_days - ((today - ch.paused_at).days if ch.paused_at else 0)
    day_no = max(1, min(30, elapsed + 1))
    task = card_view(deck[(day_no - 1) % len(deck)], locale) if deck else None
    return {"status": ch.status, "day": day_no, "done_days": ch.done_days, "task": task, "started_on": ch.started_on.isoformat()}


@router.get("/challenge30")
async def ch30(c: Ctx = Depends(ctx)):
    ch = (await c.db.execute(select(Challenge30).where(Challenge30.couple_id == c.couple.id, Challenge30.status.in_(["active", "paused"])))).scalar_one_or_none()
    return {"challenge": ch30_out(ch, c.today(), c.user.locale)}


@router.post("/challenge30/{act}")
async def ch30_act(act: Literal["start", "pause", "resume", "done", "stop"], c: Ctx = Depends(ctx)):
    ch = (await c.db.execute(select(Challenge30).where(Challenge30.couple_id == c.couple.id, Challenge30.status.in_(["active", "paused"])))).scalar_one_or_none()
    t = c.today()
    if act == "start":
        if ch:
            raise err(409, "already_running")
        ch = Challenge30(couple_id=c.couple.id, started_on=t)
        c.db.add(ch)
    elif not ch:
        raise err(404, "not_found")
    elif act == "pause" and ch.status == "active":
        ch.status, ch.paused_at = "paused", t
    elif act == "resume" and ch.status == "paused":
        ch.paused_days += (t - ch.paused_at).days if ch.paused_at else 0
        ch.status, ch.paused_at = "active", None
    elif act == "done" and ch.status == "active":
        day_no = ch30_out(ch, t, c.user.locale)["day"]
        if day_no not in ch.done_days:
            ch.done_days = sorted(ch.done_days + [day_no])
            await award(c.db, c.couple.id, "ch30", f"{ch.id}:{day_no}", 15)
        if len(ch.done_days) >= 30:
            ch.status = "done"
            from ..models import Badge

            await c.db.execute(insert(Badge).values(id=uuid.uuid4(), couple_id=c.couple.id, badge="challenge30").on_conflict_do_nothing())
    elif act == "stop":
        ch.status = "stopped"
    else:
        raise err(409, "action_invalid")
    await c.db.commit()
    await emit(c.couple.id, "challenge30", {})
    return {"challenge": ch30_out(ch, t, c.user.locale) if ch.status in ("active", "paused", "done") else None}


# ---------- tajna misja ----------
async def _mission(c: Ctx) -> DailyItem:
    day = c.today()
    it = (await c.db.execute(select(DailyItem).where(DailyItem.couple_id == c.couple.id, DailyItem.day == day,
                                                     DailyItem.kind == "mission"))).scalar_one_or_none()
    if it:
        return it
    pool = sorted(x["id"] for x in by_deck().get("mission", []))
    rng = _seeded(c.couple.id, day, "mission")
    picks = rng.sample(pool, k=min(len(pool), 6))
    members = sorted(str(m) for m in c.members)
    data = {"assign": {members[0]: picks[0], **({members[1]: picks[1]} if len(members) > 1 else {})},
            "decoys": {members[0]: picks[2:4], **({members[1]: picks[4:6]} if len(members) > 1 else {})}, "guesses": {}, "done": {}}
    await c.db.execute(insert(DailyItem).values(id=uuid.uuid4(), couple_id=c.couple.id, day=day, kind="mission", card_id="mission", data=data)
                       .on_conflict_do_nothing(index_elements=["couple_id", "day", "kind"]))
    await c.db.commit()
    return (await c.db.execute(select(DailyItem).where(DailyItem.couple_id == c.couple.id, DailyItem.day == day,
                                                       DailyItem.kind == "mission"))).scalar_one()


def _mission_view(it: DailyItem, c: Ctx, evening: bool) -> dict:
    me, p = str(c.user.id), str(c.partner_id) if c.partner_id else None
    d = it.data
    out: dict = {"day": it.day.isoformat(), "my_mission": card_view(d["assign"][me], c.user.locale), "evening": evening,
                 "my_done": d["done"].get(me, False), "my_guess": d["guesses"].get(me), "partner_guessed": bool(p and p in d["guesses"])}
    if p and evening and p in d["assign"]:
        opts = sorted([d["assign"][p]] + d["decoys"][p])
        out["guess_options"] = [card_view(x, c.user.locale) for x in opts]
    if p and me in d["guesses"] and p in d["guesses"]:  # odkrycie po zgadnięciu obojga
        out["reveal"] = {"partner_mission": card_view(d["assign"][p], c.user.locale), "partner_done": d["done"].get(p, False),
                         "i_guessed_right": d["guesses"][me] == d["assign"][p], "partner_guessed_right": d["guesses"][p] == d["assign"][me]}
    return out


@router.get("/mission")
async def mission(c: Ctx = Depends(paired)):
    it = await _mission(c)
    return _mission_view(it, c, c.local_now().hour >= 18)


class MissionIn(BaseModel):
    act: Literal["done", "guess"]
    card_id: str | None = None


@router.post("/mission")
async def mission_act(b: MissionIn, c: Ctx = Depends(paired)):
    it = (await c.db.execute(select(DailyItem).where(DailyItem.id == (await _mission(c)).id).with_for_update())).scalar_one()
    d = {k: dict(v) if isinstance(v, dict) else v for k, v in it.data.items()}
    me, p = str(c.user.id), str(c.partner_id)
    if b.act == "done":
        d["done"][me] = True
    else:
        if c.local_now().hour < 18:
            raise err(409, "too_early")  # zgadywanie wieczorem
        if me in d["guesses"]:
            raise err(409, "already_answered")
        opts = [d["assign"][p]] + d["decoys"][p]
        if b.card_id not in opts:
            raise err(400, "answer_invalid")
        d["guesses"][me] = b.card_id
        if b.card_id == d["assign"][p]:
            await award(c.db, c.couple.id, "mission", f"{it.id}:{me}", 15)
    it.data = d
    await c.db.commit()
    await emit(c.couple.id, "mission", {})
    return _mission_view(it, c, c.local_now().hour >= 18)


# ---------- zakazane słowo (rozliczane ręcznie, bez mikrofonu) ----------
@router.get("/forbidden")
async def forbidden(c: Ctx = Depends(ctx)):
    it = await daily_item(c, "forbidden")
    t = it.data.get("tally", {})
    return {"word": card_view(it.card_id, c.user.locale), "tally": t, "day": it.day.isoformat()}


class TallyIn(BaseModel):
    who: uuid.UUID
    delta: Literal[-1, 1]


@router.post("/forbidden/tally")
async def tally(b: TallyIn, c: Ctx = Depends(paired)):
    if b.who not in c.members:
        raise err(400, "answer_invalid")
    it = await daily_item(c, "forbidden")
    it = (await c.db.execute(select(DailyItem).where(DailyItem.id == it.id).with_for_update())).scalar_one()
    t = dict(it.data.get("tally", {}))
    t[str(b.who)] = max(0, t.get(str(b.who), 0) + b.delta)
    it.data = {**it.data, "tally": t}
    await c.db.commit()
    await emit(c.couple.id, "forbidden", {})
    return {"tally": t}


# ---------- przybliżona odległość: niezależna, odwoływalna zgoda obu osób ----------
def coarse(v: float) -> float:
    return round(v * 50) / 50  # siatka ~2 km — nigdy dokładna pozycja


def haversine(a: tuple[float, float], b: tuple[float, float]) -> float:
    la1, lo1, la2, lo2 = map(math.radians, (*a, *b))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(h))


class LocIn(BaseModel):
    consent: bool | None = None
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)


async def _loc(c: Ctx, uid) -> LocationShare | None:
    return (await c.db.execute(select(LocationShare).where(LocationShare.couple_id == c.couple.id, LocationShare.user_id == uid))).scalar_one_or_none()


@router.post("/distance")
async def set_location(b: LocIn, c: Ctx = Depends(paired)):
    row = await _loc(c, c.user.id)
    if not row:
        row = LocationShare(couple_id=c.couple.id, user_id=c.user.id)
        c.db.add(row)
    if b.consent is not None:
        row.consent = b.consent
        if not b.consent:  # odwołanie = natychmiastowe usunięcie pozycji
            row.lat = row.lng = row.updated_at = row.expires_at = None
    if b.lat is not None and b.lng is not None:
        if not row.consent:
            raise err(403, "consent_required")
        row.lat, row.lng = coarse(b.lat), coarse(b.lng)  # nadpisanie — brak historii
        row.updated_at, row.expires_at = now(), now() + timedelta(hours=6)
    await c.db.commit()
    await emit(c.couple.id, "distance", {})
    return await distance(c)


@router.get("/distance")
async def distance(c: Ctx = Depends(paired)):
    me, p = await _loc(c, c.user.id), await _loc(c, c.partner_id)
    out = {"my_consent": bool(me and me.consent), "partner_consent": bool(p and p.consent), "km": None, "updated_at": None}
    if me and p and me.consent and p.consent and me.lat is not None and p.lat is not None \
            and me.expires_at > now() and p.expires_at > now():
        km = haversine((me.lat, me.lng), (p.lat, p.lng))
        out["km"] = max(1, round(km)) if km >= 1 else "<2"
        out["updated_at"] = min(me.updated_at, p.updated_at).isoformat()  # widoczna aktualność
    return out


# ---------- codzienny duet zdjęć ----------
async def _duet(c: Ctx) -> PhotoDuet:
    day = c.today()
    d = (await c.db.execute(select(PhotoDuet).where(PhotoDuet.couple_id == c.couple.id, PhotoDuet.day == day))).scalar_one_or_none()
    if d:
        return d
    s = c.couple.settings or {}
    start_h, end_h = int(s.get("duet_from", 10)), int(s.get("duet_to", 20))
    rng = _seeded(c.couple.id, day, "duet")
    local = datetime(day.year, day.month, day.day, rng.randint(start_h, max(start_h, end_h - 1)), rng.randint(0, 59),
                     tzinfo=ZoneInfo(c.couple.tz))
    await c.db.execute(insert(PhotoDuet).values(id=uuid.uuid4(), couple_id=c.couple.id, day=day, moment_at=local, photos={}, collage_consent=[])
                       .on_conflict_do_nothing(index_elements=["couple_id", "day"]))
    await c.db.commit()
    return (await c.db.execute(select(PhotoDuet).where(PhotoDuet.couple_id == c.couple.id, PhotoDuet.day == day))).scalar_one()


async def _duet_view(c: Ctx, d: PhotoDuet) -> dict:
    from ..serial import media_url

    me, p = str(c.user.id), str(c.partner_id) if c.partner_id else None
    open_ = now() >= d.moment_at
    out = {"day": d.day.isoformat(), "moment_at": d.moment_at.isoformat() if open_ else None, "open": open_,
           "sent": me in d.photos, "partner_sent": bool(p and p in d.photos), "collage_consent": me in d.collage_consent,
           "both_consent": len(d.collage_consent) >= 2}
    if p and me in d.photos and p in d.photos:  # oba zdjęcia widoczne dopiero po wysłaniu obu
        out["photos"] = {}
        for uid, mid in d.photos.items():
            m = await c.db.get(Media, uuid.UUID(mid))
            out["photos"][uid] = media_url(m.key) if m else None
    return out


@router.get("/duet")
async def duet(c: Ctx = Depends(paired)):
    return await _duet_view(c, await _duet(c))


class DuetIn(BaseModel):
    media_id: uuid.UUID | None = None
    collage_consent: bool | None = None


@router.post("/duet")
async def duet_send(b: DuetIn, c: Ctx = Depends(paired)):
    d = await _duet(c)
    d = (await c.db.execute(select(PhotoDuet).where(PhotoDuet.id == d.id).with_for_update())).scalar_one()
    me = str(c.user.id)
    if b.media_id:
        if now() < d.moment_at:
            raise err(409, "too_early")
        m = await c.db.get(Media, b.media_id)
        if not m or m.owner_id != c.user.id:
            raise err(404, "not_found")
        if me not in d.photos:
            d.photos = {**d.photos, me: str(m.id)}
            await award(c.db, c.couple.id, "duet", f"{d.id}:{me}", 10)
    if b.collage_consent is not None:
        cc = set(d.collage_consent)
        (cc.add if b.collage_consent else cc.discard)(me)
        d.collage_consent = sorted(cc)
    await c.db.commit()
    await emit(c.couple.id, "duet", {})
    return await _duet_view(c, d)


# ---------- Pogódźmy się ----------
class MakeupIn(BaseModel):
    hurt: str = Field(min_length=1, max_length=1000)
    need: str = Field(min_length=1, max_length=1000)
    better: str = Field(min_length=1, max_length=1000)


def _makeup_view(m: Makeup, c: Ctx) -> dict:
    me, p = str(c.user.id), str(c.partner_id) if c.partner_id else None
    out = {"id": str(m.id), "status": m.status, "mine": m.answers.get(me), "partner_answered": bool(p and p in m.answers),
           "confirmed": me in m.confirmed, "partner_confirmed": bool(p and p in m.confirmed)}
    if m.status == "revealed":
        out["partner"] = m.answers.get(p)
    return out


async def _open_makeup(c: Ctx) -> Makeup | None:
    return (await c.db.execute(select(Makeup).where(Makeup.couple_id == c.couple.id, Makeup.status == "open").with_for_update())).scalar_one_or_none()


@router.get("/makeup")
async def makeup(c: Ctx = Depends(paired)):
    m = await _open_makeup(c)
    if not m:
        last = (await c.db.execute(select(Makeup).where(Makeup.couple_id == c.couple.id).order_by(Makeup.created_at.desc()).limit(1))).scalar_one_or_none()
        return {"session": _makeup_view(last, c) if last else None}
    return {"session": _makeup_view(m, c)}


@router.post("/makeup/start")
async def makeup_start(c: Ctx = Depends(paired)):
    m = await _open_makeup(c)
    if not m:
        m = Makeup(couple_id=c.couple.id, started_by=c.user.id, answers={}, confirmed=[])
        c.db.add(m)
        await c.db.commit()
        await notify(c.db, c.partner_id, c.couple.id, "default", "makeup_started", "/us/makeup")
    return {"session": _makeup_view(m, c)}


@router.post("/makeup/answer")
async def makeup_answer(b: MakeupIn, c: Ctx = Depends(paired)):
    m = await _open_makeup(c)
    if not m:
        raise err(404, "not_found")
    m.answers = {**m.answers, str(c.user.id): b.model_dump()}
    await c.db.commit()
    await emit(c.couple.id, "makeup", {})
    return {"session": _makeup_view(m, c)}


@router.post("/makeup/{act}")
async def makeup_act(act: Literal["confirm", "abort"], c: Ctx = Depends(paired)):
    m = await _open_makeup(c)
    if not m:
        raise err(404, "not_found")
    if act == "abort":
        m.status = "aborted"  # każda osoba może przerwać; odpowiedzi nie zostaną ujawnione
        m.answers = {}
    else:
        if str(c.user.id) not in m.answers:
            raise err(409, "answer_first")
        m.confirmed = sorted(set(m.confirmed) | {str(c.user.id)})
        if len(m.confirmed) >= 2 and len(m.answers) >= 2:
            m.status = "revealed"
    await c.db.commit()
    await emit(c.couple.id, "makeup", {})
    return {"session": _makeup_view(m, c)}
