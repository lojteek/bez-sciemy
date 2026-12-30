"""Sekcja „My”: oś czasu, albumy, mapa, kalendarz, listy (marzenia, prezenty, kupony, na później), skarbonka i wydatki,
instrukcja obsługi, prywatne radio, listy „Otwórz, kiedy…”, kapsuła czasu, wspólne płótno, sekretne zdjęcie, wyszukiwarka."""
import calendar as cal
import hashlib
import uuid
from collections import defaultdict
from datetime import UTC, date, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import delete, func, or_, select

from ..adapters.storage import blurred, storage
from ..bus import emit
from ..deps import Ctx, ctx, err, paired
from ..models import (
    CalendarEvent,
    CanvasStroke,
    Job,
    Letter,
    ListItem,
    Manual,
    Media,
    Memory,
    MoneyEntry,
    PiggyGoal,
    SecretPhoto,
)
from ..notify import notify
from ..premium import couple_premium
from ..progress import award

router = APIRouter(prefix="/space", tags=["space"])


def now() -> datetime:
    return datetime.now(UTC)


def idem_key(uid: uuid.UUID, k: str) -> str:
    return hashlib.sha256(f"{uid}:{k}".encode()).hexdigest()


async def _own_media(c: Ctx, mid: uuid.UUID | None, kinds: tuple[str, ...] = ("photo",)) -> Media | None:
    if not mid:
        return None
    m = await c.db.get(Media, mid)
    if not m or m.couple_id != c.couple.id or m.kind not in kinds:
        raise err(404, "media_not_found")
    return m


async def _url(c: Ctx, mid: uuid.UUID | None) -> str | None:
    if not mid:
        return None
    m = await c.db.get(Media, mid)
    return storage().url(m.key) if m and m.couple_id == c.couple.id else None


async def _get(c: Ctx, model, oid: uuid.UUID, lock: bool = False):
    q = select(model).where(model.id == oid, model.couple_id == c.couple.id)
    if lock:
        q = q.with_for_update()
    o = (await c.db.execute(q)).scalar_one_or_none()
    if not o:
        raise err(404, "not_found")
    return o


# ======================= Wspomnienia, albumy, mapa, oś czasu =======================
class MemoryIn(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    body: str = Field(default="", max_length=4000)
    day: date
    album: str = Field(default="", max_length=60)
    media_id: uuid.UUID | None = None
    milestone: bool = False
    place_label: str = Field(default="", max_length=120)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    in_quiz: bool = True


class MemoryPatch(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=120)
    body: str | None = Field(default=None, max_length=4000)
    day: date | None = None
    album: str | None = Field(default=None, max_length=60)
    media_id: uuid.UUID | None = None
    milestone: bool | None = None
    place_label: str | None = Field(default=None, max_length=120)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    in_quiz: bool | None = None
    clear_place: bool = False


async def _mem_out(c: Ctx, m: Memory) -> dict:
    return {"id": str(m.id), "title": m.title, "body": m.body, "day": m.day.isoformat(), "album": m.album,
            "photo": await _url(c, m.media_id), "media_id": str(m.media_id) if m.media_id else None,
            "milestone": m.milestone, "place_label": m.place_label, "lat": m.lat, "lng": m.lng, "in_quiz": m.in_quiz,
            "author_id": str(m.author_id), "mine": m.author_id == c.user.id}


@router.get("/memories")
async def memories(c: Ctx = Depends(ctx), album: str | None = None, milestone: bool | None = None,
                   limit: int = Query(100, le=500), before: date | None = None):
    q = select(Memory).where(Memory.couple_id == c.couple.id)
    if album is not None:
        q = q.where(Memory.album == album)
    if milestone is not None:
        q = q.where(Memory.milestone.is_(milestone))
    if before:
        q = q.where(Memory.day < before)
    rows = (await c.db.execute(q.order_by(Memory.day.desc(), Memory.created_at.desc()).limit(limit))).scalars().all()
    return {"items": [await _mem_out(c, m) for m in rows]}


@router.post("/memories")
async def memory_add(b: MemoryIn, c: Ctx = Depends(ctx)):
    await _own_media(c, b.media_id)
    m = Memory(couple_id=c.couple.id, author_id=c.user.id, **b.model_dump())
    c.db.add(m)
    await c.db.flush()
    await award(c.db, c.couple.id, "memory", str(m.id), 5)
    await c.db.commit()
    await emit(c.couple.id, "space", {"what": "memories"})
    return await _mem_out(c, m)


@router.patch("/memories/{mid}")
async def memory_edit(mid: uuid.UUID, b: MemoryPatch, c: Ctx = Depends(ctx)):
    m = await _get(c, Memory, mid, lock=True)
    data = b.model_dump(exclude_unset=True)
    if "media_id" in data:
        await _own_media(c, b.media_id)
    if data.pop("clear_place", False):
        m.place_label, m.lat, m.lng = "", None, None
    for k, v in data.items():
        setattr(m, k, v)
    await c.db.commit()
    await emit(c.couple.id, "space", {"what": "memories"})
    return await _mem_out(c, m)


@router.delete("/memories/{mid}")
async def memory_del(mid: uuid.UUID, c: Ctx = Depends(ctx)):
    m = await _get(c, Memory, mid)
    await c.db.delete(m)
    await c.db.commit()
    await emit(c.couple.id, "space", {"what": "memories"})
    return {"ok": True}


@router.get("/albums")
async def albums(c: Ctx = Depends(ctx)):
    rows = (await c.db.execute(select(Memory.album, func.count(), func.max(Memory.day))
                               .where(Memory.couple_id == c.couple.id).group_by(Memory.album))).all()
    out = []
    for name, n, last in sorted(rows, key=lambda r: r[2], reverse=True):
        cover = (await c.db.execute(select(Memory.media_id).where(Memory.couple_id == c.couple.id, Memory.album == name,
                                                                  Memory.media_id.is_not(None))
                                    .order_by(Memory.day.desc()).limit(1))).scalar_one_or_none()
        out.append({"name": name, "count": n, "last": last.isoformat(), "cover": await _url(c, cover)})
    return {"albums": out}


@router.get("/map")
async def map_pins(c: Ctx = Depends(ctx)):
    """Pinezki wspólnych miejsc wpisanych przez parę — nie lokalizacja urządzeń."""
    rows = (await c.db.execute(select(Memory).where(Memory.couple_id == c.couple.id, Memory.lat.is_not(None))
                               .order_by(Memory.day))).scalars().all()
    pins = [{"id": str(m.id), "title": m.title, "place": m.place_label, "lat": m.lat, "lng": m.lng,
             "day": m.day.isoformat()} for m in rows]
    from ..models import EatVisit

    # potwierdzone wizyty „Gdzie jemy?” (współrzędne Google najwyżej 30 dni — potem tylko na liście)
    have = {m.id for m in rows}
    visits = (await c.db.execute(select(EatVisit).where(EatVisit.couple_id == c.couple.id, EatVisit.status == "visited",
                                                        EatVisit.lat.is_not(None)))).scalars().all()
    pins += [{"id": str(v.memory_id or v.id), "title": v.name, "place": v.city, "lat": v.lat, "lng": v.lng, "kind": "eat",
              "day": (v.visited_on or v.created_at.date()).isoformat()} for v in visits if v.memory_id not in have]
    return {"pins": pins}


@router.get("/timeline")
async def timeline(c: Ctx = Depends(ctx)):
    mems = (await c.db.execute(select(Memory).where(Memory.couple_id == c.couple.id).order_by(Memory.day.desc()))).scalars().all()
    items = [{"type": "memory", **(await _mem_out(c, m))} for m in mems]
    if c.couple.relationship_start:
        items.append({"type": "start", "day": c.couple.relationship_start.isoformat(), "title": "start"})
    items.sort(key=lambda x: x["day"], reverse=True)
    years: dict[str, list] = defaultdict(list)
    for it in items:
        years[it["day"][:4]].append(it)
    today = c.today()
    on_this_day = [it for it in items if it["type"] == "memory" and it["day"][5:] == today.isoformat()[5:] and it["day"][:4] != str(today.year)]
    return {"years": [{"year": y, "items": v} for y, v in sorted(years.items(), reverse=True)], "on_this_day": on_this_day}


# ======================= Kalendarz =======================
KINDS = ("anniversary", "birthday", "trip", "date", "plan", "other")


class EventIn(BaseModel):
    kind: Literal["anniversary", "birthday", "trip", "date", "plan", "other"] = "plan"
    title: str = Field(min_length=1, max_length=120)
    day: date
    time: str | None = Field(default=None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    repeat: Literal["none", "yearly", "monthly", "weekly"] = "none"
    remind_days: int | None = Field(default=None, ge=0, le=60)
    note: str = Field(default="", max_length=500)


class EventPatch(BaseModel):
    kind: Literal["anniversary", "birthday", "trip", "date", "plan", "other"] | None = None
    title: str | None = Field(default=None, min_length=1, max_length=120)
    day: date | None = None
    time: str | None = Field(default=None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    repeat: Literal["none", "yearly", "monthly", "weekly"] | None = None
    remind_days: int | None = Field(default=None, ge=0, le=60)
    note: str | None = Field(default=None, max_length=500)


def occurrences(e: CalendarEvent, start: date, end: date) -> list[date]:
    """Wystąpienia w [start, end]. Rocznica 29.02 w latach nieprzestępnych → 28.02; miesięczna 31 → ostatni dzień."""
    out: list[date] = []
    if e.repeat == "none":
        return [e.day] if start <= e.day <= end else []
    if e.repeat == "weekly":
        d = e.day if e.day >= start else e.day + timedelta(days=((start - e.day).days + 6) // 7 * 7)
        while d <= end:
            out.append(d)
            d += timedelta(days=7)
        return out
    if e.repeat == "monthly":
        y, mth = max(start, e.day).year, max(start, e.day).month
        while date(y, mth, 1) <= end:
            d = date(y, mth, min(e.day.day, cal.monthrange(y, mth)[1]))
            if start <= d <= end and d >= e.day:
                out.append(d)
            y, mth = (y + 1, 1) if mth == 12 else (y, mth + 1)
        return out
    for y in range(max(start.year, e.day.year), end.year + 1):
        d = date(y, e.day.month, min(e.day.day, cal.monthrange(y, e.day.month)[1]))
        if start <= d <= end and d >= e.day:
            out.append(d)
    return out


def _ev_out(e: CalendarEvent, on: date | None = None) -> dict:
    return {"id": str(e.id), "kind": e.kind, "title": e.title, "day": (on or e.day).isoformat(), "origin": e.day.isoformat(),
            "time": e.time, "repeat": e.repeat, "remind_days": e.remind_days, "note": e.note}


async def _schedule_reminder(c: Ctx, e: CalendarEvent) -> None:
    await c.db.execute(delete(Job).where(Job.kind == "reminder", Job.couple_id == c.couple.id, Job.status == "queued",
                                         Job.payload["event_id"].astext == str(e.id)))
    if e.remind_days is None:
        return
    today = c.today()
    nxt = occurrences(e, today, today + timedelta(days=400))
    for d in nxt:
        at = d - timedelta(days=e.remind_days)
        if at >= today:
            c.db.add(Job(kind="reminder", couple_id=c.couple.id, payload={"event_id": str(e.id), "on": d.isoformat()},
                         run_at=datetime.combine(at, datetime.min.time(), tzinfo=UTC) + timedelta(hours=8)))
            break


@router.get("/calendar")
async def calendar_list(c: Ctx = Depends(ctx), start: date | None = Query(None, alias="from"), end: date | None = Query(None, alias="to")):
    start = start or c.today().replace(day=1)
    end = end or start + timedelta(days=62)
    if (end - start).days > 400:
        raise err(400, "range_too_long")
    rows = (await c.db.execute(select(CalendarEvent).where(CalendarEvent.couple_id == c.couple.id))).scalars().all()
    items = [_ev_out(e, d) for e in rows for d in occurrences(e, start, end)]
    # urodziny z profili i rocznica związku jako wydarzenia wirtualne
    from ..models import User

    for uid in c.members:
        u = await c.db.get(User, uid)
        if u and u.birthday:
            fake = CalendarEvent(id=uuid.UUID(int=0), kind="birthday", title=u.name, day=u.birthday, repeat="yearly", note="")
            items += [{**_ev_out(fake, d), "id": f"bday:{uid}", "virtual": True} for d in occurrences(fake, start, end)]
    if c.couple.relationship_start:
        fake = CalendarEvent(id=uuid.UUID(int=0), kind="anniversary", title="", day=c.couple.relationship_start, repeat="yearly", note="")
        items += [{**_ev_out(fake, d), "id": "anniversary", "virtual": True} for d in occurrences(fake, start, end) if d != fake.day]
    items.sort(key=lambda x: (x["day"], x["time"] or ""))
    return {"items": items, "from": start.isoformat(), "to": end.isoformat()}


@router.post("/calendar")
async def calendar_add(b: EventIn, c: Ctx = Depends(ctx)):
    e = CalendarEvent(couple_id=c.couple.id, created_by=c.user.id, **b.model_dump())
    c.db.add(e)
    await c.db.flush()
    await _schedule_reminder(c, e)
    await c.db.commit()
    await emit(c.couple.id, "space", {"what": "calendar"})
    if c.partner_id:
        await notify(c.db, c.partner_id, c.couple.id, "calendar", "calendar_added", "/us/calendar")
    return _ev_out(e)


@router.patch("/calendar/{eid}")
async def calendar_edit(eid: uuid.UUID, b: EventPatch, c: Ctx = Depends(ctx)):
    e = await _get(c, CalendarEvent, eid, lock=True)
    for k, v in b.model_dump(exclude_unset=True).items():
        setattr(e, k, v)
    await _schedule_reminder(c, e)
    await c.db.commit()
    await emit(c.couple.id, "space", {"what": "calendar"})
    return _ev_out(e)


@router.delete("/calendar/{eid}")
async def calendar_del(eid: uuid.UUID, c: Ctx = Depends(ctx)):
    e = await _get(c, CalendarEvent, eid)
    await c.db.execute(delete(Job).where(Job.kind == "reminder", Job.couple_id == c.couple.id, Job.status == "queued",
                                         Job.payload["event_id"].astext == str(e.id)))
    await c.db.delete(e)
    await c.db.commit()
    await emit(c.couple.id, "space", {"what": "calendar"})
    return {"ok": True}


# ======================= Listy: marzenia, prezenty, kupony, na później =======================
LISTS = ("dream", "gift", "coupon", "later")


class ItemIn(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    note: str = Field(default="", max_length=500)


class ItemPatch(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=160)
    note: str | None = Field(default=None, max_length=500)
    progress: int | None = Field(default=None, ge=0, le=100)
    status: Literal["open", "done"] | None = None
    bought: bool | None = None  # prezenty: oznaczenie „kupione” — niewidoczne dla osoby, która chce prezent


def _item_out(i: ListItem, c: Ctx) -> dict:
    d = {"id": str(i.id), "list": i.list, "title": i.title, "note": i.note, "progress": i.progress, "status": i.status,
         "owner_id": str(i.owner_id), "mine": i.owner_id == c.user.id, "to_id": str(i.to_id) if i.to_id else None,
         "updated_at": i.updated_at.isoformat()}
    if i.list == "gift" and i.owner_id != c.user.id:
        d["bought"] = i.bought_by is not None
        d["bought_by_me"] = i.bought_by == c.user.id
    return d


@router.get("/lists/{lst}")
async def list_get(lst: Literal["dream", "gift", "coupon", "later"], c: Ctx = Depends(ctx)):
    rows = (await c.db.execute(select(ListItem).where(ListItem.couple_id == c.couple.id, ListItem.list == lst)
                               .order_by(ListItem.status, ListItem.created_at.desc()))).scalars().all()
    return {"items": [_item_out(i, c) for i in rows]}


@router.post("/lists/{lst}")
async def list_add(lst: Literal["dream", "gift", "coupon", "later"], b: ItemIn, c: Ctx = Depends(ctx)):
    to = None
    if lst == "coupon":
        if not c.partner_id:
            raise err(409, "waiting_for_partner")
        to = c.partner_id
    i = ListItem(couple_id=c.couple.id, owner_id=c.user.id, list=lst, title=b.title, note=b.note, to_id=to)
    c.db.add(i)
    await c.db.commit()
    await emit(c.couple.id, "space", {"what": "lists", "list": lst})
    if lst == "coupon":
        await notify(c.db, c.partner_id, c.couple.id, "coupon", "coupon_new", "/us/lists/coupon")
    return _item_out(i, c)


@router.patch("/lists/item/{iid}")
async def list_edit(iid: uuid.UUID, b: ItemPatch, c: Ctx = Depends(ctx)):
    i = await _get(c, ListItem, iid, lock=True)
    data = b.model_dump(exclude_unset=True)
    if "bought" in data:
        if i.list != "gift" or i.owner_id == c.user.id:
            raise err(400, "action_invalid")
        if data.pop("bought"):
            if i.bought_by and i.bought_by != c.user.id:
                raise err(409, "already_bought")
            i.bought_by = c.user.id
        elif i.bought_by == c.user.id:
            i.bought_by = None
    if i.list == "coupon" and data and i.owner_id != c.user.id and set(data) - {"status"}:
        raise err(403, "not_owner")
    for k, v in data.items():
        setattr(i, k, v)
    if i.list == "dream" and i.progress == 100 and i.status == "open":
        i.status = "done"
    i.updated_at = now()
    await c.db.commit()
    # dla prezentów emitujemy bez szczegółów, by nie zdradzić zakupu
    await emit(c.couple.id, "space", {"what": "lists", "list": i.list})
    return _item_out(i, c)


@router.post("/lists/item/{iid}/redeem")
async def coupon_redeem(iid: uuid.UUID, c: Ctx = Depends(paired)):
    i = await _get(c, ListItem, iid, lock=True)
    if i.list != "coupon" or i.to_id != c.user.id:
        raise err(403, "not_recipient")
    if i.status == "redeemed":
        return _item_out(i, c)
    i.status, i.updated_at = "redeemed", now()
    await award(c.db, c.couple.id, "coupon", str(i.id), 5)
    await c.db.commit()
    await emit(c.couple.id, "space", {"what": "lists", "list": "coupon"})
    await notify(c.db, i.owner_id, c.couple.id, "coupon", "coupon_redeemed", "/us/lists/coupon")
    return _item_out(i, c)


@router.delete("/lists/item/{iid}")
async def list_del(iid: uuid.UUID, c: Ctx = Depends(ctx)):
    i = await _get(c, ListItem, iid)
    if i.owner_id != c.user.id and i.list in ("gift", "coupon"):
        raise err(403, "not_owner")
    await c.db.delete(i)
    await c.db.commit()
    await emit(c.couple.id, "space", {"what": "lists", "list": i.list})
    return {"ok": True}


# ======================= Skarbonka i wspólne wydatki =======================
class GoalIn(BaseModel):
    title: str = Field(min_length=1, max_length=80)
    target_minor: int = Field(gt=0, le=10**10)
    currency: str = Field(default="PLN", pattern=r"^[A-Z]{3}$")


class MoneyIn(BaseModel):
    kind: Literal["deposit", "expense"]
    amount_minor: int = Field(gt=0, le=10**9)
    currency: str = Field(default="PLN", pattern=r"^[A-Z]{3}$")
    goal_id: uuid.UUID | None = None
    title: str = Field(default="", max_length=120)
    split: dict[str, int] | None = None  # {user_id: udział w %}; domyślnie po równo
    idem: str = Field(min_length=8, max_length=64)

    @field_validator("split")
    @classmethod
    def _split(cls, v):
        if v is not None and (sum(v.values()) != 100 or any(x < 0 for x in v.values())):
            raise ValueError("split must sum to 100")
        return v


@router.get("/piggy")
async def piggy(c: Ctx = Depends(ctx)):
    goals = (await c.db.execute(select(PiggyGoal).where(PiggyGoal.couple_id == c.couple.id).order_by(PiggyGoal.created_at))).scalars().all()
    entries = (await c.db.execute(select(MoneyEntry).where(MoneyEntry.couple_id == c.couple.id)
                                  .order_by(MoneyEntry.created_at.desc()))).scalars().all()
    saved: dict[uuid.UUID, int] = defaultdict(int)
    # saldo wydatków: dodatnie = ta osoba zapłaciła więcej niż jej udział
    balance: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    for e in entries:
        if e.kind == "deposit" and e.goal_id:
            saved[e.goal_id] += e.amount_minor
        elif e.kind == "expense":
            members = [str(m) for m in c.members]
            split = e.split or {m: 100 // len(members) + (100 % len(members) if i == 0 else 0) for i, m in enumerate(members)}
            balance[e.currency][str(e.user_id)] += e.amount_minor
            for uid, share in split.items():
                balance[e.currency][uid] -= round(e.amount_minor * share / 100)
    return {
        "goals": [{"id": str(g.id), "title": g.title, "target_minor": g.target_minor, "currency": g.currency,
                   "saved_minor": saved[g.id], "progress": min(100, round(100 * saved[g.id] / g.target_minor))} for g in goals],
        "entries": [{"id": str(e.id), "kind": e.kind, "amount_minor": e.amount_minor, "currency": e.currency, "title": e.title,
                     "goal_id": str(e.goal_id) if e.goal_id else None, "user_id": str(e.user_id), "split": e.split,
                     "at": e.created_at.isoformat()} for e in entries[:200]],
        "balance": {cur: dict(v) for cur, v in balance.items()},
    }


@router.post("/piggy/goals")
async def goal_add(b: GoalIn, c: Ctx = Depends(ctx)):
    g = PiggyGoal(couple_id=c.couple.id, **b.model_dump())
    c.db.add(g)
    await c.db.commit()
    await emit(c.couple.id, "space", {"what": "piggy"})
    return {"id": str(g.id)}


@router.delete("/piggy/goals/{gid}")
async def goal_del(gid: uuid.UUID, c: Ctx = Depends(ctx)):
    g = await _get(c, PiggyGoal, gid)
    await c.db.execute(delete(MoneyEntry).where(MoneyEntry.goal_id == g.id))
    await c.db.delete(g)
    await c.db.commit()
    await emit(c.couple.id, "space", {"what": "piggy"})
    return {"ok": True}


@router.post("/piggy/entries")
async def money_add(b: MoneyIn, c: Ctx = Depends(ctx)):
    ex = (await c.db.execute(select(MoneyEntry).where(MoneyEntry.idem_key == idem_key(c.user.id, b.idem)))).scalar_one_or_none()
    if ex:
        return {"id": str(ex.id), "duplicate": True}
    if b.goal_id:
        g = await _get(c, PiggyGoal, b.goal_id)
        if g.currency != b.currency:
            raise err(400, "currency_mismatch")
    if b.split and set(b.split) - {str(m) for m in c.members}:
        raise err(400, "split_invalid")
    e = MoneyEntry(couple_id=c.couple.id, user_id=c.user.id, goal_id=b.goal_id, kind=b.kind, amount_minor=b.amount_minor,
                   currency=b.currency, split=b.split or {}, title=b.title, idem_key=idem_key(c.user.id, b.idem))
    c.db.add(e)
    await c.db.commit()
    await emit(c.couple.id, "space", {"what": "piggy"})
    return {"id": str(e.id)}


@router.delete("/piggy/entries/{eid}")
async def money_del(eid: uuid.UUID, c: Ctx = Depends(ctx)):
    e = await _get(c, MoneyEntry, eid)
    if e.user_id != c.user.id:
        raise err(403, "not_owner")
    await c.db.delete(e)
    await c.db.commit()
    await emit(c.couple.id, "space", {"what": "piggy"})
    return {"ok": True}


# ======================= Instrukcja obsługi =======================
MANUAL_FIELDS = ("love_language", "bad_day", "comfort", "stress", "apology", "favorites", "dislikes", "surprise",
                 "space", "energy", "food", "notes")


class ManualIn(BaseModel):
    fields: dict[str, str]

    @field_validator("fields")
    @classmethod
    def _f(cls, v):
        bad = set(v) - set(MANUAL_FIELDS)
        if bad:
            raise ValueError(f"unknown fields {sorted(bad)}")
        if any(len(x) > 600 for x in v.values()):
            raise ValueError("too long")
        return v


@router.get("/manual")
async def manual(c: Ctx = Depends(ctx)):
    rows = (await c.db.execute(select(Manual).where(Manual.couple_id == c.couple.id))).scalars().all()
    by = {str(m.user_id): m.fields for m in rows}
    return {"fields": list(MANUAL_FIELDS), "me": by.get(str(c.user.id), {}),
            "partner": by.get(str(c.partner_id), {}) if c.partner_id else None}


@router.put("/manual")
async def manual_put(b: ManualIn, c: Ctx = Depends(ctx)):
    m = (await c.db.execute(select(Manual).where(Manual.couple_id == c.couple.id, Manual.user_id == c.user.id)
                            .with_for_update())).scalar_one_or_none()
    if not m:
        m = Manual(couple_id=c.couple.id, user_id=c.user.id, fields={})
        c.db.add(m)
    m.fields = {k: v.strip() for k, v in b.fields.items() if v.strip()}
    m.updated_at = now()
    await c.db.commit()
    await emit(c.couple.id, "space", {"what": "manual"})
    return {"ok": True, "me": m.fields}


# ======================= Prywatne radio, „Otwórz, kiedy…”, kapsuła czasu, notatka =======================
class LetterIn(BaseModel):
    kind: Literal["voice", "open_when", "capsule", "note"]
    occasion: str = Field(default="", max_length=80)
    body: str = Field(default="", max_length=8000)
    media_id: uuid.UUID | None = None
    deliver_at: datetime | None = None


async def _letter_out(c: Ctx, x: Letter) -> dict:
    mine = x.from_id == c.user.id
    locked = x.kind == "capsule" and x.deliver_at and x.deliver_at > now()
    sealed = x.kind == "open_when" and not x.opened_at and not mine
    d = {"id": str(x.id), "kind": x.kind, "occasion": x.occasion, "mine": mine, "from_id": str(x.from_id),
         "deliver_at": x.deliver_at.isoformat() if x.deliver_at else None, "opened_at": x.opened_at.isoformat() if x.opened_at else None,
         "created_at": x.created_at.isoformat(), "locked": bool(locked), "sealed": bool(sealed)}
    # kapsuła przed terminem: treść niewidoczna dla obojga (także autora) — bez podpowiedzi
    if not locked and not sealed:
        d["body"] = x.body
        d["audio"] = await _url(c, x.media_id)
    return d


@router.get("/letters")
async def letters(c: Ctx = Depends(ctx), kind: str | None = None):
    q = select(Letter).where(Letter.couple_id == c.couple.id)
    if kind:
        q = q.where(Letter.kind == kind)
    rows = (await c.db.execute(q.order_by(Letter.created_at.desc()).limit(300))).scalars().all()
    return {"items": [await _letter_out(c, x) for x in rows]}


@router.post("/letters")
async def letter_add(b: LetterIn, c: Ctx = Depends(ctx)):
    if b.kind == "voice":
        if not b.media_id:
            raise err(400, "audio_required")
        await _own_media(c, b.media_id, ("audio",))
    elif not b.body.strip():
        raise err(400, "body_required")
    if b.kind == "open_when" and not b.occasion.strip():
        raise err(400, "occasion_required")
    deliver = None
    if b.kind == "capsule":
        if not b.deliver_at or b.deliver_at <= now() + timedelta(hours=1):
            raise err(400, "deliver_at_invalid")
        if b.deliver_at > now() + timedelta(days=365 * 25):
            raise err(400, "deliver_at_invalid")
        if not await couple_premium(c.db, c.couple.id):
            active = (await c.db.execute(select(func.count()).select_from(Letter).where(
                Letter.couple_id == c.couple.id, Letter.kind == "capsule", Letter.deliver_at > now()))).scalar_one()
            if active >= 1:
                raise err(402, "capsule_limit")
        deliver = b.deliver_at
    x = Letter(couple_id=c.couple.id, from_id=c.user.id, kind=b.kind, occasion=b.occasion.strip(), body=b.body,
               media_id=b.media_id, deliver_at=deliver)
    c.db.add(x)
    await c.db.flush()
    if deliver:
        c.db.add(Job(kind="capsule", couple_id=c.couple.id, run_at=deliver, payload={"letter_id": str(x.id)}))
    await c.db.commit()
    await emit(c.couple.id, "space", {"what": "letters"})
    if c.partner_id and b.kind in ("voice", "open_when", "note"):
        await notify(c.db, c.partner_id, c.couple.id, "letter", f"letter_{b.kind}", "/us/letters")
    return await _letter_out(c, x)


@router.post("/letters/{lid}/open")
async def letter_open(lid: uuid.UUID, c: Ctx = Depends(ctx)):
    x = await _get(c, Letter, lid, lock=True)
    if x.kind == "capsule" and x.deliver_at and x.deliver_at > now():
        raise err(423, "capsule_locked")
    if x.from_id != c.user.id and not x.opened_at:
        x.opened_at = now()
        await c.db.commit()
        await emit(c.couple.id, "space", {"what": "letters"})
    return await _letter_out(c, x)


@router.delete("/letters/{lid}")
async def letter_del(lid: uuid.UUID, c: Ctx = Depends(ctx)):
    x = await _get(c, Letter, lid)
    if x.from_id != c.user.id:
        raise err(403, "not_owner")
    await c.db.execute(delete(Job).where(Job.kind == "capsule", Job.payload["letter_id"].astext == str(x.id)))
    await c.db.delete(x)
    await c.db.commit()
    await emit(c.couple.id, "space", {"what": "letters"})
    return {"ok": True}


# ======================= Wspólne płótno =======================
class StrokeIn(BaseModel):
    pts: list[float] = Field(min_length=2, max_length=1200)
    c: str = Field(default="#141414", pattern=r"^#[0-9A-Fa-f]{6}$")
    w: float = Field(default=0.012, gt=0, le=0.08)
    idem: str = Field(min_length=8, max_length=64)

    @field_validator("pts")
    @classmethod
    def _pts(cls, v):
        if len(v) % 2 or any(x < 0 or x > 1 for x in v):
            raise ValueError("points must be pairs within 0..1")
        return v


def _stroke_out(s: CanvasStroke) -> dict:
    return {"seq": s.seq, "user_id": str(s.user_id), "undone": s.undone, **s.stroke}


@router.get("/canvas/{name}")
async def canvas(name: str, c: Ctx = Depends(ctx), after: int = 0):
    rows = (await c.db.execute(select(CanvasStroke).where(CanvasStroke.couple_id == c.couple.id, CanvasStroke.canvas == name[:40],
                                                          CanvasStroke.seq > after).order_by(CanvasStroke.seq).limit(3000))).scalars().all()
    return {"strokes": [_stroke_out(s) for s in rows], "seq": rows[-1].seq if rows else after}


@router.post("/canvas/{name}")
async def canvas_add(name: str, b: StrokeIn, c: Ctx = Depends(ctx)):
    key = idem_key(c.user.id, b.idem)
    ex = (await c.db.execute(select(CanvasStroke).where(CanvasStroke.idem_key == key))).scalar_one_or_none()
    if ex:
        return _stroke_out(ex)
    from ..models import Couple

    await c.db.execute(select(Couple.id).where(Couple.id == c.couple.id).with_for_update())  # serializacja seq
    seq = (await c.db.execute(select(func.coalesce(func.max(CanvasStroke.seq), 0)).where(
        CanvasStroke.couple_id == c.couple.id, CanvasStroke.canvas == name[:40]))).scalar_one() + 1
    s = CanvasStroke(couple_id=c.couple.id, canvas=name[:40], user_id=c.user.id, seq=seq,
                     stroke={"pts": [round(x, 4) for x in b.pts], "c": b.c, "w": b.w}, idem_key=key)
    c.db.add(s)
    await c.db.commit()
    await emit(c.couple.id, "canvas", {"name": name[:40], "stroke": _stroke_out(s)})
    return _stroke_out(s)


@router.post("/canvas/{name}/undo")
async def canvas_undo(name: str, c: Ctx = Depends(ctx)):
    s = (await c.db.execute(select(CanvasStroke).where(CanvasStroke.couple_id == c.couple.id, CanvasStroke.canvas == name[:40],
                                                       CanvasStroke.user_id == c.user.id, CanvasStroke.undone.is_(False))
                            .order_by(CanvasStroke.seq.desc()).limit(1).with_for_update())).scalar_one_or_none()
    if not s:
        return {"ok": False}
    s.undone = True
    await c.db.commit()
    await emit(c.couple.id, "canvas", {"name": name[:40], "undo": s.seq})
    return {"ok": True, "seq": s.seq}


@router.post("/canvas/{name}/clear")
async def canvas_clear(name: str, c: Ctx = Depends(ctx)):
    await c.db.execute(delete(CanvasStroke).where(CanvasStroke.couple_id == c.couple.id, CanvasStroke.canvas == name[:40]))
    await c.db.commit()
    await emit(c.couple.id, "canvas", {"name": name[:40], "clear": True})
    return {"ok": True}


# ======================= Sekretne zdjęcie =======================
class SecretIn(BaseModel):
    media_id: uuid.UUID
    task: str = Field(min_length=1, max_length=200)


async def _secret_out(c: Ctx, s: SecretPhoto) -> dict:
    mine = s.from_id == c.user.id
    d = {"id": str(s.id), "task": s.task, "status": s.status, "mine": mine, "created_at": s.created_at.isoformat(),
         "preview": await _url(c, s.blur_id)}
    # oryginał: zawsze dla nadawcy; dla odbiorcy wyłącznie po odblokowaniu
    if s.status != "deleted" and (mine or s.status == "unlocked"):
        m = await c.db.get(Media, s.original_id) if s.original_id else None
        d["photo"] = storage().url(m.key) if m else None
    return d


@router.get("/secret")
async def secrets(c: Ctx = Depends(ctx)):
    rows = (await c.db.execute(select(SecretPhoto).where(SecretPhoto.couple_id == c.couple.id, SecretPhoto.status != "deleted")
                               .order_by(SecretPhoto.created_at.desc()).limit(50))).scalars().all()
    return {"items": [await _secret_out(c, s) for s in rows]}


@router.post("/secret")
async def secret_add(b: SecretIn, c: Ctx = Depends(paired)):
    m = await c.db.get(Media, b.media_id)
    if not m or m.owner_id != c.user.id or m.kind != "photo":
        raise err(404, "media_not_found")
    data = storage().get(m.key)
    bkey = storage().put(blurred(data), "jpg")
    bm = Media(owner_id=c.user.id, couple_id=c.couple.id, key=bkey, mime="image/jpeg", size=0, kind="blur")
    m.kind = "blur_original"  # oryginał niedostępny przez /media/{id} dla partnera
    c.db.add(bm)
    await c.db.flush()
    s = SecretPhoto(couple_id=c.couple.id, from_id=c.user.id, original_id=m.id, blur_id=bm.id, task=b.task)
    c.db.add(s)
    await c.db.commit()
    await emit(c.couple.id, "space", {"what": "secret"})
    await notify(c.db, c.partner_id, c.couple.id, "secret", "secret_new", "/us/secret")
    return await _secret_out(c, s)


@router.post("/secret/{sid}/{act}")
async def secret_act(sid: uuid.UUID, act: Literal["claim", "unlock", "decline", "delete"], c: Ctx = Depends(ctx)):
    s = await _get(c, SecretPhoto, sid, lock=True)
    mine = s.from_id == c.user.id
    if act == "claim" and not mine and s.status == "locked":
        s.status = "claimed"  # odbiorca: „zadanie wykonane”
        target = s.from_id
    elif act in ("unlock", "decline") and mine and s.status in ("locked", "claimed"):
        s.status = "unlocked" if act == "unlock" else ("locked" if s.status == "claimed" else s.status)
        target = c.partner_id
    elif act == "delete" and mine:
        s.status = "deleted"
        for mid in (s.original_id, s.blur_id):
            m = await c.db.get(Media, mid) if mid else None
            if m:
                storage().delete(m.key)
                await c.db.delete(m)
        s.original_id = s.blur_id = None
        target = None
    else:
        raise err(400, "action_invalid")
    await c.db.commit()
    await emit(c.couple.id, "space", {"what": "secret"})
    if target:
        await notify(c.db, target, c.couple.id, "secret", f"secret_{act}", "/us/secret")
    return await _secret_out(c, s) if s.status != "deleted" else {"ok": True}


# ======================= Wyszukiwarka =======================
@router.get("/search")
async def search(q: str = Query(min_length=2, max_length=60), c: Ctx = Depends(ctx)):
    like = f"%{q.strip()}%"
    out: list[dict] = []
    mems = (await c.db.execute(select(Memory).where(Memory.couple_id == c.couple.id, or_(
        Memory.title.ilike(like), Memory.body.ilike(like), Memory.place_label.ilike(like), Memory.album.ilike(like))).limit(20))).scalars().all()
    out += [{"type": "memory", "id": str(m.id), "title": m.title, "sub": m.day.isoformat(), "link": f"/us/memory/{m.id}"} for m in mems]
    evs = (await c.db.execute(select(CalendarEvent).where(CalendarEvent.couple_id == c.couple.id, or_(
        CalendarEvent.title.ilike(like), CalendarEvent.note.ilike(like))).limit(20))).scalars().all()
    out += [{"type": "event", "id": str(e.id), "title": e.title, "sub": e.day.isoformat(), "link": "/us/calendar"} for e in evs]
    items = (await c.db.execute(select(ListItem).where(ListItem.couple_id == c.couple.id, or_(
        ListItem.title.ilike(like), ListItem.note.ilike(like))).limit(20))).scalars().all()
    out += [{"type": "list", "id": str(i.id), "title": i.title, "sub": i.list, "link": f"/us/lists/{i.list}"} for i in items]
    lets = (await c.db.execute(select(Letter).where(Letter.couple_id == c.couple.id, Letter.kind.in_(["open_when", "note"]),
                                                    or_(Letter.occasion.ilike(like), Letter.body.ilike(like))).limit(20))).scalars().all()
    for x in lets:
        # zapieczętowane listy partnera nie wyszukują się po treści
        if x.from_id != c.user.id and not x.opened_at and q.lower() not in x.occasion.lower():
            continue
        out.append({"type": "letter", "id": str(x.id), "title": x.occasion or x.kind, "sub": x.kind, "link": "/us/letters"})
    return {"results": out}


# ======================= Przegląd sekcji (kafelki „My”) =======================
@router.get("")
async def overview(c: Ctx = Depends(ctx)):
    async def cnt(model, *w):
        return (await c.db.execute(select(func.count()).select_from(model).where(model.couple_id == c.couple.id, *w))).scalar_one()

    today = c.today()
    nxt = (await calendar_list(c, today, today + timedelta(days=366)))["items"]
    last = (await c.db.execute(select(Memory).where(Memory.couple_id == c.couple.id).order_by(Memory.day.desc()).limit(1))).scalar_one_or_none()
    unread = (await c.db.execute(select(func.count()).select_from(Letter).where(
        Letter.couple_id == c.couple.id, Letter.from_id != c.user.id, Letter.opened_at.is_(None),
        or_(Letter.deliver_at.is_(None), Letter.deliver_at <= now())))).scalar_one()
    return {
        "memories": await cnt(Memory),
        "last_memory": await _mem_out(c, last) if last else None,
        "next_event": nxt[0] if nxt else None,
        "dreams": await cnt(ListItem, ListItem.list == "dream", ListItem.status == "open"),
        "gifts": await cnt(ListItem, ListItem.list == "gift"),
        "coupons": await cnt(ListItem, ListItem.list == "coupon", ListItem.to_id == c.user.id, ListItem.status == "open"),
        "later": await cnt(ListItem, ListItem.list == "later", ListItem.status == "open"),
        "letters_unread": unread,
        "capsules": await cnt(Letter, Letter.kind == "capsule", Letter.deliver_at > now()),
        "secrets": await cnt(SecretPhoto, SecretPhoto.status.in_(["locked", "claimed"])),
        "pins": await cnt(Memory, Memory.lat.is_not(None)),
    }
