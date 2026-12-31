"""Widżety: projekty użytkownika i zwięzła migawka danych, którą aplikacja zapisuje do App Group / DataStore,
skąd czytają ją natywne widżety (WidgetKit, Glance). Migawka nie zawiera prywatnych odpowiedzi ani dokładnej lokalizacji."""
import uuid
from datetime import UTC, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select

from ..adapters.storage import storage
from ..bus import emit
from ..deps import Ctx, ctx, err
from ..models import CanvasStroke, Letter, Media, Memory, Reaction, User, WidgetDesign
from ..premium import couple_premium
from ..progress import streak
from .closeness import daily_item, daily_state, latest_mood, mood_out
from .today import upcoming

router = APIRouter(prefix="/widgets", tags=["widgets"])

# 3 podstawowe widżety w planie darmowym, pozostałe w Premium
KINDS = {
    "counter": {"free": True, "sizes": ["small", "medium", "lock"]},
    "mood": {"free": True, "sizes": ["small", "medium", "lock"]},
    "question": {"free": True, "sizes": ["medium", "large"]},
    "heart": {"free": False, "sizes": ["small", "lock"]},
    "countdown": {"free": False, "sizes": ["small", "medium", "lock"]},
    "streak": {"free": False, "sizes": ["small", "lock"]},
    "photo": {"free": False, "sizes": ["small", "medium", "large"]},
    "note": {"free": False, "sizes": ["small", "medium"]},
    "battery": {"free": False, "sizes": ["small", "lock"]},
    "eyes": {"free": False, "sizes": ["small", "medium"]},
    "distance": {"free": False, "sizes": ["small", "lock"]},
    "memories": {"free": False, "sizes": ["medium", "large"]},
    "drawing": {"free": False, "sizes": ["small", "medium", "large"]},
    # nowe: Myślę o Tobie i ogródek — podstawowe wersje w planie darmowym
    "thought": {"free": True, "sizes": ["small", "lock"]},
    "garden": {"free": True, "sizes": ["medium", "large"]},
    "plant": {"free": True, "sizes": ["small", "lock"]},
    "tree": {"free": True, "sizes": ["small", "medium"]},
    "garden_pet": {"free": True, "sizes": ["small", "medium"]},
    # zwierzak (E8): podstawowy i nastrój za darmo, zwierzak w pokoju i z imionami pary w Premium
    "pet": {"free": True, "sizes": ["small", "medium"]},
    "pet_mood": {"free": True, "sizes": ["small", "lock"]},
    "pet_room": {"free": False, "sizes": ["medium", "large"]},
    "pet_names": {"free": False, "sizes": ["small", "medium"]},
}
BGS = ("cream", "ink", "tomato", "powder", "butter", "lavender")


class DesignIn(BaseModel):
    kind: str
    name: str = Field(default="", max_length=40)
    config: dict = Field(default_factory=dict)

    @field_validator("kind")
    @classmethod
    def _k(cls, v):
        if v not in KINDS:
            raise ValueError("unknown widget kind")
        return v

    @field_validator("config")
    @classmethod
    def _c(cls, v):
        allowed = {"bg", "size", "names", "photo_media_id", "counter_mode", "eyes", "font", "event_id"}
        if set(v) - allowed:
            raise ValueError("unknown config keys")
        if "bg" in v and v["bg"] not in BGS:
            raise ValueError("bad bg")
        return v


def _design_out(d: WidgetDesign) -> dict:
    return {"id": str(d.id), "kind": d.kind, "name": d.name, "config": d.config, "version": d.version,
            "updated_at": d.updated_at.isoformat()}


@router.get("/catalog")
async def catalog(c: Ctx = Depends(ctx)):
    prem = await couple_premium(c.db, c.couple.id)
    return {"kinds": [{"id": k, **v, "locked": not (v["free"] or prem)} for k, v in KINDS.items()], "backgrounds": list(BGS), "premium": prem}


@router.get("")
async def designs(c: Ctx = Depends(ctx)):
    rows = (await c.db.execute(select(WidgetDesign).where(WidgetDesign.user_id == c.user.id, WidgetDesign.couple_id == c.couple.id,
                                                          WidgetDesign.kind.in_(list(KINDS)))
                               .order_by(WidgetDesign.updated_at.desc()))).scalars().all()
    return {"items": [_design_out(d) for d in rows]}


@router.post("")
async def design_add(b: DesignIn, c: Ctx = Depends(ctx)):
    if not KINDS[b.kind]["free"] and not await couple_premium(c.db, c.couple.id):
        raise err(402, "premium_required")
    if b.config.get("size") and b.config["size"] not in KINDS[b.kind]["sizes"]:
        raise err(400, "size_unsupported")
    d = WidgetDesign(user_id=c.user.id, couple_id=c.couple.id, kind=b.kind, name=b.name, config=b.config)
    c.db.add(d)
    await c.db.commit()
    return _design_out(d)


@router.patch("/{did}")
async def design_edit(did: uuid.UUID, b: DesignIn, c: Ctx = Depends(ctx)):
    d = (await c.db.execute(select(WidgetDesign).where(WidgetDesign.id == did, WidgetDesign.user_id == c.user.id).with_for_update())).scalar_one_or_none()
    if not d:
        raise err(404, "not_found")
    d.kind, d.name, d.config = b.kind, b.name, b.config
    d.version += 1
    d.updated_at = datetime.now(UTC)
    await c.db.commit()
    return _design_out(d)


@router.delete("/{did}")
async def design_del(did: uuid.UUID, c: Ctx = Depends(ctx)):
    d = (await c.db.execute(select(WidgetDesign).where(WidgetDesign.id == did, WidgetDesign.user_id == c.user.id))).scalar_one_or_none()
    if not d:
        raise err(404, "not_found")
    await c.db.delete(d)
    await c.db.commit()
    return {"ok": True}


# --- stan prosty: bateria towarzyska i notatka (wewnętrzne rekordy kind=_battery) ---
class BatteryIn(BaseModel):
    level: int = Field(ge=0, le=100)


@router.post("/battery")
async def battery(b: BatteryIn, c: Ctx = Depends(ctx)):
    d = (await c.db.execute(select(WidgetDesign).where(WidgetDesign.user_id == c.user.id, WidgetDesign.couple_id == c.couple.id,
                                                       WidgetDesign.kind == "_battery").with_for_update())).scalar_one_or_none()
    if not d:
        d = WidgetDesign(user_id=c.user.id, couple_id=c.couple.id, kind="_battery", config={})
        c.db.add(d)
    d.config = {"level": b.level, "at": datetime.now(UTC).isoformat()}
    d.updated_at = datetime.now(UTC)
    await c.db.commit()
    await emit(c.couple.id, "widget", {"what": "battery"})
    return d.config


async def _battery(c: Ctx, uid) -> dict | None:
    d = (await c.db.execute(select(WidgetDesign).where(WidgetDesign.user_id == uid, WidgetDesign.couple_id == c.couple.id,
                                                       WidgetDesign.kind == "_battery"))).scalar_one_or_none()
    return d.config if d else None


@router.get("/snapshot")
async def snapshot(c: Ctx = Depends(ctx)):
    """Dane dla wszystkich widżetów jednym zapytaniem. Aplikacja zapisuje je lokalnie i odświeża timeline."""
    prem = await couple_premium(c.db, c.couple.id)
    me = c.user
    p: User | None = await c.partner()
    q = await daily_state(c, await daily_item(c, "question"))
    last_r = (await c.db.execute(select(Reaction).where(Reaction.couple_id == c.couple.id, Reaction.to_id == me.id)
                                 .order_by(Reaction.created_at.desc()).limit(1))).scalar_one_or_none()
    note = (await c.db.execute(select(Letter).where(Letter.couple_id == c.couple.id, Letter.kind == "note", Letter.from_id != me.id)
                               .order_by(Letter.created_at.desc()).limit(1))).scalar_one_or_none()
    photo_mem = (await c.db.execute(select(Memory).where(Memory.couple_id == c.couple.id, Memory.media_id.is_not(None))
                                    .order_by(Memory.day.desc()).limit(1))).scalar_one_or_none()
    photo = None
    if photo_mem:
        m = await c.db.get(Media, photo_mem.media_id)
        photo = {"url": storage().url(m.key) if m else None, "title": photo_mem.title}
    today = c.today()
    otd = (await c.db.execute(select(Memory).where(Memory.couple_id == c.couple.id))).scalars().all()
    otd = [m for m in otd if m.day.month == today.month and m.day.day == today.day and m.day.year != today.year]
    strokes = (await c.db.execute(select(CanvasStroke).where(CanvasStroke.couple_id == c.couple.id, CanvasStroke.canvas == "main",
                                                             CanvasStroke.undone.is_(False)).order_by(CanvasStroke.seq.desc()).limit(80))).scalars().all()
    dist = None
    if p:
        from .closeness import distance

        d = await distance(c)
        dist = {"km": d["km"], "updated_at": d["updated_at"]} if d["km"] is not None else None
    ev = await upcoming(c, 1)
    return {
        "generated_at": datetime.now(UTC).isoformat(),
        "valid_until": (datetime.now(UTC) + timedelta(minutes=30)).isoformat(),
        "premium": prem,
        "names": {"me": me.name, "partner": p.name if p else None},
        "counter": {"start": c.couple.relationship_start.isoformat() if c.couple.relationship_start else None,
                    "mode": c.couple.counter_mode},
        "mood": {"me": mood_out(await latest_mood(c, me.id)), "partner": mood_out(await latest_mood(c, p.id)) if p else None},
        # tylko stan, bez treści odpowiedzi partnera przed odkryciem
        "question": {"q": (q.get("card") or {}).get("q"), "state": q["state"], "partner_answered": q["partner_answered"]},
        "heart": {"kind": last_r.kind, "at": last_r.created_at.isoformat()} if last_r else None,
        "countdown": ev[0] if ev else None,
        "streak": await streak(c.db, c.couple.id),
        "photo": photo if prem else None,
        "note": {"text": note.body[:140], "at": note.created_at.isoformat()} if note and prem else None,
        "battery": {"me": await _battery(c, me.id), "partner": await _battery(c, p.id) if p else None},
        "eyes": {"me": me.eyes or {}, "partner": p.eyes if p else {}},
        "distance": dist,
        "memories": [{"title": m.title, "year": m.day.year} for m in otd[:3]],
        "drawing": [{"pts": s.stroke["pts"][:200], "c": s.stroke.get("c"), "w": s.stroke.get("w")} for s in reversed(strokes)] if prem else None,
        **(await _garden_snap(c)),
        "pet": await _pet_snap(c),
    }


async def _pet_snap(c: Ctx) -> dict | None:
    """Stan zwierzaka dla widżetów: ten sam co w grze (nastrój z potrzeb, sen, etap), bez historii i bez portfela."""
    from ..models import Pet
    from ..petgame import needs as PN
    from .pet import _adopted, _needs

    p = (await c.db.execute(select(Pet).where(Pet.couple_id == c.couple.id))).scalar_one_or_none()
    if not p or not _adopted(p):
        return None
    n = _needs(p)
    asleep = p.sleep_since is not None
    hour = c.local_now().hour
    return {"name": p.name, "species": p.species, "stage": PN.stage_of(PN.level_of(p.care_xp)["level"]), "mood": PN.mood(n, asleep),
            "asleep": asleep, "night": hour >= 22 or hour < 6, "needs": {k: int(v) for k, v in n.items()}}


async def _garden_snap(c: Ctx) -> dict:
    """Myślę o Tobie (tylko własny stan i ostatnie wspólne spotkanie — nigdy oczekujący gest drugiej osoby) i ogródek."""
    from ..garden import catalog as K
    from ..models import Garden, Pet, Plant, ThoughtMatch, ThoughtPing
    from .garden import progress_of, tree_out
    from .thought import clock

    t = clock()
    mine = (await c.db.execute(select(ThoughtPing).where(ThoughtPing.user_id == c.user.id, ThoughtPing.status == "pending"))).scalar_one_or_none()
    last = (await c.db.execute(select(ThoughtMatch).where(ThoughtMatch.couple_id == c.couple.id).order_by(ThoughtMatch.created_at.desc()).limit(1))).scalar_one_or_none()
    g = (await c.db.execute(select(Garden).where(Garden.couple_id == c.couple.id))).scalar_one_or_none()
    plants = (await c.db.execute(select(Plant).where(Plant.couple_id == c.couple.id, Plant.archived.is_(False)).order_by(Plant.planted_at))).scalars().all()
    pet = (await c.db.execute(select(Pet).where(Pet.couple_id == c.couple.id))).scalar_one_or_none()
    tr = await tree_out(c) if c.partner_id else None
    pl = [{"id": str(p.id), "species": p.species, "name": p.name, **{k: v for k, v in progress_of(p, t).items() if k in ("stage", "stage_name", "progress", "needs_water", "bloom")}}
          for p in plants[:8] if p.species in K.SPECIES]
    return {
        "thought": {"waiting": bool(mine and (t - mine.created_at).total_seconds() * 1000 <= 300_000),
                    "last": {"tier": last.tier, "delta_ms": last.delta_ms, "at": last.created_at.isoformat()} if last else None},
        "garden": {"water": g.water, "water_cap": g.water_cap, "plants": pl, "bloom": sum(1 for p in pl if p["bloom"])} if g else None,
        "tree": {"stage": tr["stage"], "stage_idx": tr["stage_idx"], "days": tr["days"]} if tr else None,
        "garden_pet": {"name": pet.name, "species": pet.species} if pet else None,
    }


class NoteIn(BaseModel):
    text: str = Field(min_length=1, max_length=140)


@router.post("/note")
async def widget_note(b: NoteIn, c: Ctx = Depends(ctx)):
    """Krótka notatka na widżet partnera (zapisywana jako list typu note)."""
    x = Letter(couple_id=c.couple.id, from_id=c.user.id, kind="note", body=b.text)
    c.db.add(x)
    await c.db.commit()
    await emit(c.couple.id, "widget", {"what": "note"})
    return {"ok": True}


Size = Literal["small", "medium", "large", "lock"]
