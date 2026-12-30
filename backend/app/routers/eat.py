"""Gdzie jemy? — wspólny wybór prawdziwej restauracji (swipe obojga, dopasowanie tylko przy wzajemnym TAK).

Prywatność: nigdy nie ujawniamy jednostronnych wyborów ani odrzuceń — ani w API, ani w zdarzeniach, ani w pushach.
Koszty: pula budowana partiami tylko gdy potrzebna; szczegóły i zdjęcia dopiero na żądanie; limity na parę i globalnie.
Treść kart (dane dostawcy) trzymamy tylko przez czas sesji; potem zostają same place_id.
"""
import hashlib
import random
import uuid
from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert

from ..bus import emit
from ..config import get_settings
from ..deps import Ctx, ctx, err, paired
from ..eat import ranking as R
from ..eat.providers import CUISINES, G_QUERY, Area, ProviderError, haversine_m, provider
from ..models import EatChoice, EatMatch, EatPrefs, EatReview, EatSession, EatVisit, Job, LocationShare, Media, Memory
from ..notify import notify
from ..premium import couple_premium
from ..progress import _bump, _get, award
from ..security import now

router = APIRouter(prefix="/eat", tags=["eat"])

SIZES = (10, 20, 40)
FREE_PER_WEEK = 1  # darmowo: jedna sesja tygodniowo po 10 kart (koszt Google ≤ ok. 0,65 USD / parę / mies.)
FREE_SIZE = 10
PREMIUM_PER_MONTH = 10  # limit przeciwdziałający nadużyciom i kosztom (docs/GDZIE_JEMY_KOSZTY.md)
RADII = (1000, 3000, 5000, 10000, 20000, 50000)
MIN_RATINGS = (3.5, 4.0, 4.3, 4.5, 4.7)
MIN_REVIEWS = (20, 50, 100, 500)
BASIC_FILTERS = {"radius_m", "city", "min_rating", "budget", "cuisines", "open_now"}
ADVANCED = ("min_reviews", "open_at", "reservable", "outdoor", "delivery", "takeout", "vegetarian", "wheelchair", "not_visited")
MAX_CALLS_PER_BATCH = 3
PHOTO_CAP, DETAIL_CAP = 150, 40
_photo_cache: dict[str, tuple[str, float]] = {}


def _month_key(c: Ctx) -> str:
    return f"eat_month:{c.today():%Y-%m}"


def _week_key(c: Ctx) -> str:
    y, w, _ = c.today().isocalendar()
    return f"eat:{y}-W{w:02d}"


def _err_provider(e: ProviderError):
    return err(503, {"quota": "provider_quota", "rate_limited": "provider_busy"}.get(e.code, "provider_unavailable"))


async def _fresh_share(c: Ctx, uid) -> LocationShare | None:
    r = (await c.db.execute(select(LocationShare).where(LocationShare.couple_id == c.couple.id, LocationShare.user_id == uid))).scalar_one_or_none()
    if r and r.consent and r.lat is not None and r.expires_at and r.expires_at > now():
        return r
    return None


@router.get("/config")
async def config(c: Ctx = Depends(ctx)):
    prem = await couple_premium(c.db, c.couple.id)
    prov = provider()
    cur = R.currency_for(c.couple.tz, c.user.locale)
    used_week = await _get(c.db, c.couple.id, _week_key(c))
    used_month = await _get(c.db, c.couple.id, _month_key(c))
    me = await _fresh_share(c, c.user.id)
    pa = await _fresh_share(c, c.partner_id) if c.partner_id else None
    return {
        "available": prov is not None, "provider": prov.name if prov else None, "demo": bool(prov and prov.name == "fixture"),
        "attribution": prov.attribution if prov else "", "premium": prem, "currency": cur, "budgets": R.BUDGETS.get(cur, R.BUDGETS["EUR"]),
        "radii": list(RADII), "min_ratings": list(MIN_RATINGS), "min_reviews": list(MIN_REVIEWS), "cuisines": list(CUISINES),
        "sizes": list(SIZES) if prem else [FREE_SIZE], "advanced": list(ADVANCED), "advanced_locked": not prem,
        "left": max(0, PREMIUM_PER_MONTH - used_month) if prem else max(0, FREE_PER_WEEK - used_week), "period": "month" if prem else "week",
        "locations": {"partner": pa is not None, "midpoint": bool(me and pa), "mine_shared": me is not None},
    }


class GeoIn(BaseModel):
    query: str = Field(min_length=2, max_length=120)


@router.post("/geocode")
async def geocode(b: GeoIn, c: Ctx = Depends(ctx)):
    prov = provider()
    if not prov:
        raise err(503, "provider_unavailable")
    if await _bump(c.db, c.couple.id, f"eat_calls:{c.today()}") > get_settings().places_couple_daily_calls:
        raise err(429, "eat_calls_limit")
    try:
        a = await prov.geocode(c.db, b.query, c.user.locale)
    except ProviderError as e:
        await c.db.commit()
        raise _err_provider(e) from e
    await c.db.commit()
    if not a:
        raise err(404, "place_not_found")
    return {"lat": a.lat, "lng": a.lng, "label": a.label, "radius_m": a.radius_m, "viewport": a.viewport}


class PrefsIn(BaseModel):
    exclude_cuisines: list[str] = Field(default_factory=list, max_length=23)
    exclude_places: list[str] = Field(default_factory=list, max_length=200)


async def _prefs(c: Ctx, uid) -> EatPrefs | None:
    return (await c.db.execute(select(EatPrefs).where(EatPrefs.couple_id == c.couple.id, EatPrefs.user_id == uid))).scalar_one_or_none()


@router.get("/prefs")
async def get_prefs(c: Ctx = Depends(ctx)):
    p = await _prefs(c, c.user.id)
    return {"exclude_cuisines": p.exclude_cuisines if p else [], "exclude_places": p.exclude_places if p else []}


@router.put("/prefs")
async def put_prefs(b: PrefsIn, c: Ctx = Depends(ctx)):
    """Wykluczenia jednej osoby. Partner ich nie widzi — działają tylko jako filtr wspólnej puli."""
    p = await _prefs(c, c.user.id)
    if not p:
        p = EatPrefs(couple_id=c.couple.id, user_id=c.user.id)
        c.db.add(p)
    p.exclude_cuisines = [x for x in b.exclude_cuisines if x in CUISINES]
    p.exclude_places = b.exclude_places
    await c.db.commit()
    return await get_prefs(c)


class Center(BaseModel):
    source: Literal["gps", "partner", "midpoint", "city", "map", "address"]
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    label: str = Field(default="", max_length=120)
    radius_m: int | None = Field(default=None, ge=500, le=60000)  # z geokodowania miasta
    viewport: dict | None = None


class OpenAt(BaseModel):
    weekday: int = Field(ge=0, le=6)  # 0 = niedziela
    hour: int = Field(ge=0, le=23)


class Filters(BaseModel):
    radius_m: int | None = None  # None przy całym mieście
    city: bool = False
    min_rating: float | None = None
    min_reviews: int | None = None
    budget: int | None = Field(default=None, ge=0, le=4)  # None = bez ograniczeń
    cuisines: list[str] = Field(default_factory=list, max_length=23)
    open_now: bool = False
    open_at: OpenAt | None = None
    reservable: bool = False
    outdoor: bool = False
    delivery: bool = False
    takeout: bool = False
    vegetarian: bool = False
    wheelchair: bool = False
    not_visited: bool = False


class SessionIn(BaseModel):
    center: Center
    filters: Filters = Field(default_factory=Filters)
    size: int = 20
    idem: str = Field(min_length=8, max_length=64)


async def _resolve_center(c: Ctx, ce: Center) -> dict:
    if ce.source in ("gps", "map", "city", "address"):
        if ce.lat is None or ce.lng is None:
            raise err(400, "center_required")
        return {"lat": ce.lat, "lng": ce.lng, "label": ce.label, "source": ce.source, "radius_m": ce.radius_m, "viewport": ce.viewport}
    pa = await _fresh_share(c, c.partner_id) if c.partner_id else None
    if not pa:
        raise err(403, "partner_location_consent")  # bez zgody partnera nie używamy jego lokalizacji
    if ce.source == "partner":
        return {"lat": pa.lat, "lng": pa.lng, "label": "", "source": "partner"}
    me = await _fresh_share(c, c.user.id)
    if not me:
        raise err(403, "my_location_consent")
    return {"lat": (me.lat + pa.lat) / 2, "lng": (me.lng + pa.lng) / 2, "label": "", "source": "midpoint"}


def _validate_filters(f: Filters, prem: bool) -> dict:
    d = f.model_dump()
    if f.radius_m is not None and f.radius_m not in RADII:
        raise err(400, "bad_radius")
    if f.min_rating is not None and f.min_rating not in MIN_RATINGS:
        raise err(400, "bad_rating")
    if f.min_reviews is not None and f.min_reviews not in MIN_REVIEWS:
        raise err(400, "bad_reviews")
    if any(x not in CUISINES for x in f.cuisines):
        raise err(400, "bad_cuisine")
    if not prem and any(d.get(k) for k in ADVANCED):
        raise err(402, "premium_required")
    if f.radius_m is None and not f.city:
        d["radius_m"] = 5000
    return d


async def _history(c: Ctx) -> dict:
    rows = (await c.db.execute(select(EatSession.pool).where(EatSession.couple_id == c.couple.id)
                               .order_by(EatSession.created_at.desc()).limit(6))).scalars().all()
    seen: dict[str, int] = {}
    for pool in rows:
        for p in pool or []:
            seen[p["id"]] = seen.get(p["id"], 0) + 1
    visits = (await c.db.execute(select(EatVisit).where(EatVisit.couple_id == c.couple.id))).scalars().all()
    visited = {v.place_id for v in visits if v.status == "visited"}
    loved = set((await c.db.execute(select(EatVisit.place_id).join(EatReview, EatReview.visit_id == EatVisit.id).where(
        EatVisit.couple_id == c.couple.id, EatReview.want_back.is_(True)))).scalars().all())
    return {"seen": seen, "visited": visited, "loved": loved}


async def _excluded(c: Ctx) -> dict:
    rows = (await c.db.execute(select(EatPrefs).where(EatPrefs.couple_id == c.couple.id))).scalars().all()
    return {"cuisines": {x for r in rows for x in r.exclude_cuisines}, "places": {x for r in rows for x in r.exclude_places}}


async def build_batch(c: Ctx, s: EatSession, want: int) -> int:
    """Dobiera do `want` nowych miejsc do wspólnej puli. Najwyżej MAX_CALLS_PER_BATCH wywołań dostawcy."""
    prov = provider()
    if not prov or want <= 0:
        return 0
    f = s.filters
    st = dict(s.pool_state or {})
    if "queries" not in st:
        cz = f.get("cuisines") or []
        st["queries"] = ([{"q": cu, "cuisine": cu, "token": None, "done": False} for cu in cz] if 0 < len(cz) <= 3
                         else [{"q": "restaurant", "cuisine": None, "token": None, "done": False}])
    center = s.center
    radius = f.get("radius_m") or center.get("radius_m") or 8000
    area = Area(center["lat"], center["lng"], center.get("label") or "", radius_m=radius,
                viewport=center.get("viewport") if f.get("city") else None)
    hist, excl = await _history(c), await _excluded(c)
    have = {p["id"] for p in s.pool}
    cur = R.currency_for(c.couple.tz, c.user.locale)
    opts = {"lang": c.user.locale, "min_rating": f.get("min_rating"), "open_now": f.get("open_now"),
            "atmosphere": any(f.get(k) for k in ("reservable", "outdoor", "delivery", "takeout", "vegetarian")),
            "hours": bool(f.get("open_at")), "wheelchair": f.get("wheelchair")}
    if f.get("budget") is not None:
        opts["price_levels"] = sorted(R.BAND_LEVELS[f["budget"]])
    cands: dict[str, dict] = {}
    calls, err_code = 0, None
    qi = int(st.get("qi", 0))
    while calls < MAX_CALLS_PER_BATCH and len(cands) < want * 2:
        open_q = [q for q in st["queries"] if not q["done"]]
        if not open_q:
            st["exhausted"] = True
            break
        q = open_q[qi % len(open_q)]
        qi += 1
        if await _bump(c.db, c.couple.id, f"eat_calls:{c.today()}") > get_settings().places_couple_daily_calls:
            err_code = "eat_calls_limit"
            break
        text = G_QUERY[q["cuisine"]][0] if q["cuisine"] else q["q"]
        try:
            places, tok = await prov.search(c.db, area, text, q["cuisine"], opts, q["token"])
        except ProviderError as e:
            err_code = e.code
            break
        calls += 1
        q["token"], q["done"] = tok, tok is None
        for pl in places:
            d = pl.to_dict()
            if d["id"] in have or d["id"] in cands:
                continue
            if not d["cuisine"] and q["cuisine"]:
                d["cuisine"] = q["cuisine"]
            dist = haversine_m((area.lat, area.lng), (d["lat"], d["lng"]))
            if not R.passes(d, f, dist, None if f.get("city") else radius, cur, excl, hist["visited"]):
                continue
            d["distance_m"] = round(dist)
            d["_score"] = R.score(d, dist, radius, f, hist)
            cands[d["id"]] = d
    st["qi"] = qi
    picked = R.select(list(cands.values()), want, f, hist)
    for p in picked:
        p.pop("_score", None)
    s.pool = [*s.pool, *picked]
    if err_code:
        st["last_error"] = err_code
    s.pool_state = st
    return len(picked)


async def _open_session(c: Ctx) -> EatSession | None:
    return (await c.db.execute(select(EatSession).where(EatSession.couple_id == c.couple.id, EatSession.status.in_(["invited", "active"]))
                               .order_by(EatSession.created_at.desc()).limit(1))).scalar_one_or_none()


@router.post("/sessions")
async def create(b: SessionIn, c: Ctx = Depends(paired)):
    dup = (await c.db.execute(select(EatSession).where(EatSession.couple_id == c.couple.id,
                                                       EatSession.pool_state["idem"].as_string() == b.idem))).scalar_one_or_none()
    if dup:
        return await state(dup.id, c)
    prov = provider()
    if not prov:
        raise err(503, "provider_unavailable")
    prem = await couple_premium(c.db, c.couple.id)
    if b.size not in SIZES or (not prem and b.size != FREE_SIZE):
        raise err(402 if b.size in SIZES else 400, "premium_required" if b.size in SIZES else "bad_size")
    f = _validate_filters(b.filters, prem)
    center = await _resolve_center(c, b.center)
    # limit sesji: free 1 / tydzień, Premium 10 / miesiąc (bezpiecznik kosztów)
    key, cap = (_month_key(c), PREMIUM_PER_MONTH) if prem else (_week_key(c), FREE_PER_WEEK)
    if await _bump(c.db, c.couple.id, key) > cap:
        raise err(402 if not prem else 429, "eat_session_limit")
    old = await _open_session(c)
    if old:
        old.status = "cancelled"
    t = now()
    s = EatSession(couple_id=c.couple.id, created_by=c.user.id, status="invited", provider=prov.name, center=center, filters=f,
                   size=b.size, pool=[], pool_state={"idem": b.idem}, expires_at=t + timedelta(hours=get_settings().places_session_ttl_h))
    c.db.add(s)
    await c.db.flush()
    await build_batch(c, s, min(10, b.size))
    if not s.pool:
        code = (s.pool_state or {}).get("last_error")
        await c.db.rollback()  # bez kart nie zużywamy limitu sesji
        if code:
            raise _err_provider(ProviderError(code)) if code != "eat_calls_limit" else err(429, code)
        raise err(404, "no_places", suggest_radius=R.next_radius(f.get("radius_m")))
    c.db.add(Job(kind="eat_expire", couple_id=c.couple.id, payload={"session_id": str(s.id)}, run_at=s.expires_at))
    await c.db.commit()
    await emit(c.couple.id, "eat", {"what": "invite", "session_id": str(s.id)})
    await notify(c.db, c.partner_id, c.couple.id, "eat", "eat_invite", "/eat", {"name": c.user.name})
    return await state(s.id, c)


async def _session(c: Ctx, sid: uuid.UUID) -> EatSession:
    s = await c.db.get(EatSession, sid)
    if not s or s.couple_id != c.couple.id:
        raise err(404, "not_found")
    return s


def _card(p: dict, prov_name: str) -> dict:
    return {k: v for k, v in p.items() if k != "periods"} | {"photo_count": len(p.get("photos") or [])}


async def _matches(c: Ctx, s: EatSession) -> list[dict]:
    rows = (await c.db.execute(select(EatMatch).where(EatMatch.session_id == s.id).order_by(EatMatch.created_at))).scalars().all()
    by = {p["id"]: p for p in s.pool}
    out = []
    for m in rows:
        p = by.get(m.place_id, {"id": m.place_id, "name": ""})
        out.append({"place": _card(p, s.provider), "super_both": m.super_both, "at": m.created_at.isoformat(),
                    "rank": (1 if m.super_both else 0, R.bayes(p.get("rating"), p.get("reviews") or 0))})
    out.sort(key=lambda x: x.pop("rank"), reverse=True)  # wspólny ranking: superlike obojga, potem ocena ważona
    return out


async def _progress(c: Ctx, s: EatSession, uid) -> int:
    return (await c.db.execute(select(func.count()).where(EatChoice.session_id == s.id, EatChoice.user_id == uid,
                                                          ~EatChoice.place_id.startswith("duel:")))).scalar_one()


@router.get("/sessions/current")
async def current(c: Ctx = Depends(ctx)):
    s = await _open_session(c)
    if not s:
        last = (await c.db.execute(select(EatSession).where(EatSession.couple_id == c.couple.id, EatSession.status == "done")
                                   .order_by(EatSession.created_at.desc()).limit(1))).scalar_one_or_none()
        return {"session": None, "last_done": await state(last.id, c) if last and last.expires_at > now() else None}
    return {"session": await state(s.id, c)}


@router.get("/sessions/{sid}")
async def state(sid: uuid.UUID, c: Ctx = Depends(ctx)):
    s = await _session(c, sid)
    mine = await _progress(c, s, c.user.id)
    theirs = await _progress(c, s, c.partner_id) if c.partner_id else 0
    total = len(s.pool)
    complete = bool(s.pool_state.get("exhausted")) or total >= s.size
    st = s.pool_state or {}
    duel = st.get("duel")
    return {
        "id": str(s.id), "status": s.status, "mine": s.created_by == c.user.id, "size": s.size, "total": total, "complete_pool": complete,
        "center": {k: s.center.get(k) for k in ("label", "source")}, "filters": s.filters, "provider": s.provider,
        "demo": s.provider == "fixture", "my_done": mine >= total and complete, "partner_done": bool(c.partner_id) and theirs >= total and complete,
        "my_count": mine, "matches": await _matches(c, s), "winner": s.winner,
        "final": st.get("final"),
        "duel": ({"a": duel["a"], "b": duel["b"], "voted": str(c.user.id) in duel.get("votes", {}), "winner": duel.get("winner")} if duel else None),
        "suggest_radius": R.next_radius(s.filters.get("radius_m")) if complete and total < s.size else None,
        "last_error": st.get("last_error"), "expires_at": s.expires_at.isoformat(),
    }


@router.post("/sessions/{sid}/accept")
async def accept(sid: uuid.UUID, c: Ctx = Depends(paired)):
    s = await _session(c, sid)
    if s.status == "invited":
        s.status, s.accepted_at = "active", now()
        await c.db.commit()
        await emit(c.couple.id, "eat", {"what": "accepted", "session_id": str(s.id)})
    return await state(s.id, c)


@router.post("/sessions/{sid}/decline")
async def decline(sid: uuid.UUID, c: Ctx = Depends(paired)):
    s = await _session(c, sid)
    if s.status in ("invited", "active"):
        s.status = "cancelled"
        await c.db.commit()
        await emit(c.couple.id, "eat", {"what": "closed", "session_id": str(s.id)})
    return {"ok": True}


@router.get("/sessions/{sid}/deck")
async def deck(sid: uuid.UUID, c: Ctx = Depends(paired)):
    s = await _session(c, sid)
    if s.status not in ("invited", "active"):
        return {"cards": [], "status": s.status}
    voted = set((await c.db.execute(select(EatChoice.place_id).where(EatChoice.session_id == s.id, EatChoice.user_id == c.user.id))).scalars())
    remaining = [i for i in R.order_for([p["id"] for p in s.pool], str(c.user.id), str(s.id)) if i not in voted]
    if len(remaining) < 5 and len(s.pool) < s.size and not s.pool_state.get("exhausted"):
        added = await build_batch(c, s, min(10, s.size - len(s.pool)))
        await c.db.commit()
        if added:
            voted_now = voted
            remaining = [i for i in R.order_for([p["id"] for p in s.pool], str(c.user.id), str(s.id)) if i not in voted_now]
    by = {p["id"]: p for p in s.pool}
    return {"cards": [_card(by[i], s.provider) for i in remaining[:6]], "left": len(remaining), "status": s.status,
            "attribution": getattr(provider(), "attribution", "")}


class VoteIn(BaseModel):
    place_id: str = Field(max_length=160)
    choice: Literal["yes", "no", "super"]


@router.post("/sessions/{sid}/vote")
async def vote(sid: uuid.UUID, b: VoteIn, c: Ctx = Depends(paired)):
    s = (await c.db.execute(select(EatSession).where(EatSession.id == sid, EatSession.couple_id == c.couple.id).with_for_update())).scalar_one_or_none()
    if not s:
        raise err(404, "not_found")
    if s.status not in ("invited", "active"):
        raise err(409, "session_closed")
    if b.place_id not in {p["id"] for p in s.pool}:
        raise err(400, "not_in_pool")
    if s.status == "invited" and s.created_by != c.user.id:
        s.status, s.accepted_at = "active", now()  # wejście do sesji = akceptacja zaproszenia
    r = await c.db.execute(insert(EatChoice).values(id=uuid.uuid4(), session_id=s.id, user_id=c.user.id, place_id=b.place_id, choice=b.choice)
                           .on_conflict_do_nothing(index_elements=["session_id", "user_id", "place_id"]))
    match = None
    if r.rowcount and b.choice != "no":
        other = (await c.db.execute(select(EatChoice.choice).where(EatChoice.session_id == s.id, EatChoice.user_id == c.partner_id,
                                                                    EatChoice.place_id == b.place_id))).scalar_one_or_none()
        if other in ("yes", "super"):
            sb = other == "super" and b.choice == "super"
            m = await c.db.execute(insert(EatMatch).values(id=uuid.uuid4(), session_id=s.id, couple_id=c.couple.id, place_id=b.place_id,
                                                           super_both=sb).on_conflict_do_nothing(index_elements=["session_id", "place_id"]))
            if m.rowcount:
                p = next(p for p in s.pool if p["id"] == b.place_id)
                match = {"place": _card(p, s.provider), "super_both": sb}
                await award(c.db, c.couple.id, "eat_match", f"{s.id}:{b.place_id}", 5, coins=1)
    await c.db.commit()
    if match:
        await emit(c.couple.id, "eat", {"what": "match", "session_id": str(s.id), "match": match})
        await notify(c.db, c.partner_id, c.couple.id, "eat", "eat_match", "/eat")
    else:
        # partner dostaje wyłącznie sygnał „coś się zmieniło” — bez wyboru i bez miejsca
        await emit(c.couple.id, "eat", {"what": "progress", "session_id": str(s.id)}, to=c.partner_id)
    return {"ok": True, "match": match, "duplicate": not r.rowcount}


@router.post("/sessions/{sid}/undo")
async def undo(sid: uuid.UUID, c: Ctx = Depends(paired)):
    s = await _session(c, sid)
    last = (await c.db.execute(select(EatChoice).where(EatChoice.session_id == s.id, EatChoice.user_id == c.user.id,
                                                       ~EatChoice.place_id.startswith("duel:"))
                               .order_by(EatChoice.created_at.desc()).limit(1))).scalar_one_or_none()
    if not last:
        raise err(409, "nothing_to_undo")
    matched = (await c.db.execute(select(EatMatch.id).where(EatMatch.session_id == s.id, EatMatch.place_id == last.place_id))).first()
    if matched:
        raise err(409, "already_matched")  # cofnięcie tylko przed dopasowaniem
    pid = last.place_id
    await c.db.delete(last)
    await c.db.commit()
    by = {p["id"]: p for p in s.pool}
    return {"ok": True, "card": _card(by[pid], s.provider) if pid in by else None}


class MoreIn(BaseModel):
    radius_m: int | None = None  # rozszerzenie promienia — tylko na wyraźne życzenie pary
    cuisine: str | None = None  # „losowa kuchnia”
    random_cuisine: bool = False


@router.post("/sessions/{sid}/more")
async def more(sid: uuid.UUID, b: MoreIn, c: Ctx = Depends(paired)):
    """Nowa pula w tej samej sesji (bez zużywania kolejnej sesji z limitu)."""
    s = await _session(c, sid)
    if s.status not in ("invited", "active"):
        raise err(409, "session_closed")
    f = dict(s.filters)
    if b.radius_m:
        if b.radius_m not in RADII:
            raise err(400, "bad_radius")
        f["radius_m"], f["city"] = b.radius_m, False
    if b.random_cuisine:
        ex = (await _excluded(c))["cuisines"]
        opts = [x for x in CUISINES if x not in ex and x not in (f.get("cuisines") or [])]
        b.cuisine = random.Random(f"{s.id}:{len(s.pool)}").choice(opts or list(CUISINES))
    if b.cuisine:
        if b.cuisine not in CUISINES:
            raise err(400, "bad_cuisine")
        f["cuisines"] = [b.cuisine]
    s.filters = f
    s.size = len(s.pool) + (s.size if s.size <= 40 else 40)
    st = dict(s.pool_state)
    st.pop("queries", None)
    st.pop("exhausted", None)
    st.pop("last_error", None)
    s.pool_state = st
    added = await build_batch(c, s, 10)
    await c.db.commit()
    await emit(c.couple.id, "eat", {"what": "pool", "session_id": str(s.id)})
    return {**await state(s.id, c), "added": added, "cuisine": b.cuisine}


class FinalIn(BaseModel):
    mode: Literal["random", "duel"]


@router.post("/sessions/{sid}/final")
async def final(sid: uuid.UUID, b: FinalIn, c: Ctx = Depends(paired)):
    s = (await c.db.execute(select(EatSession).where(EatSession.id == sid, EatSession.couple_id == c.couple.id).with_for_update())).scalar_one_or_none()
    if not s:
        raise err(404, "not_found")
    ms = await _matches(c, s)
    if len(ms) < 2:
        raise err(409, "need_two_matches")
    st = dict(s.pool_state)
    if b.mode == "random":
        rng = random.Random(int(hashlib.sha256(f"{s.id}:{len(ms)}".encode()).hexdigest()[:8], 16))
        st["final"] = {"mode": "random", "winner": rng.choice(ms)["place"]["id"]}
    else:
        if not await couple_premium(c.db, c.couple.id):
            raise err(402, "premium_required")
        if not st.get("duel") or st["duel"].get("winner"):
            st["duel"] = {"a": ms[0]["place"]["id"], "b": ms[1]["place"]["id"], "votes": {}}
    s.pool_state = st
    await c.db.commit()
    await emit(c.couple.id, "eat", {"what": "final", "session_id": str(s.id)})
    return await state(s.id, c)


class DuelIn(BaseModel):
    place_id: str


@router.post("/sessions/{sid}/duel")
async def duel_vote(sid: uuid.UUID, b: DuelIn, c: Ctx = Depends(paired)):
    s = (await c.db.execute(select(EatSession).where(EatSession.id == sid, EatSession.couple_id == c.couple.id).with_for_update())).scalar_one_or_none()
    if not s or not (s.pool_state or {}).get("duel"):
        raise err(404, "not_found")
    st = dict(s.pool_state)
    d = dict(st["duel"])
    if b.place_id not in (d["a"], d["b"]):
        raise err(400, "bad_choice")
    votes = dict(d.get("votes", {}))
    votes[str(c.user.id)] = b.place_id
    d["votes"] = votes
    if len(votes) == 2 and not d.get("winner"):
        vals = list(votes.values())
        # zgodny wybór wygrywa; przy remisie wygrywa miejsce wyżej we wspólnym rankingu (bez ujawniania, kto co wybrał)
        d["winner"], d["agreed"] = (vals[0], True) if vals[0] == vals[1] else (d["a"], False)
    st["duel"] = d
    s.pool_state = st
    await c.db.commit()
    await emit(c.couple.id, "eat", {"what": "duel", "session_id": str(s.id)})
    out = await state(s.id, c)
    if d.get("winner"):
        out["duel"]["agreed"] = d.get("agreed")
    return out


class GoIn(BaseModel):
    place_id: str
    day: str | None = None  # YYYY-MM-DD, domyślnie dziś


def _visit_out(v: EatVisit, mine: EatReview | None, partner_reviewed: bool, avg: float | None) -> dict:
    return {"id": str(v.id), "place_id": v.place_id, "name": v.name, "city": v.city, "cuisine": v.cuisine, "status": v.status,
            "planned_for": v.planned_for.isoformat() if v.planned_for else None, "visited_on": v.visited_on.isoformat() if v.visited_on else None,
            "demo": v.source == "fixture", "memory_id": str(v.memory_id) if v.memory_id else None,
            "my_review": ({"rating": mine.rating, "comment": mine.comment, "dish": mine.dish, "cost_minor": mine.cost_minor,
                           "currency": mine.currency, "want_back": mine.want_back} if mine else None),
            "partner_reviewed": partner_reviewed, "rating_avg": avg}


async def _new_visit(c: Ctx, s: EatSession, pid: str, status: str) -> EatVisit:
    p = next((p for p in s.pool if p["id"] == pid), None)
    if not p:
        raise err(400, "not_in_pool")
    v = (await c.db.execute(select(EatVisit).where(EatVisit.couple_id == c.couple.id, EatVisit.session_id == s.id,
                                                   EatVisit.place_id == pid))).scalar_one_or_none()
    if v:
        if status == "planned" and v.status == "saved":
            v.status = "planned"
        return v
    city = (p.get("address") or "").split(",")[-1].strip()
    v = EatVisit(couple_id=c.couple.id, session_id=s.id, place_id=pid, name=p["name"][:120], city=city[:80], cuisine=p.get("cuisine") or "",
                 status=status, source=s.provider, lat=p["lat"], lng=p["lng"], geo_at=now(), planned_for=c.today() if status == "planned" else None)
    c.db.add(v)
    await c.db.flush()
    return v


@router.post("/sessions/{sid}/go")
async def go(sid: uuid.UUID, b: GoIn, c: Ctx = Depends(paired)):
    """„Jedziemy tutaj” — tylko dla wspólnego dopasowania. Po kilku godzinach oboje dostają „Jak było?”."""
    s = (await c.db.execute(select(EatSession).where(EatSession.id == sid, EatSession.couple_id == c.couple.id).with_for_update())).scalar_one_or_none()
    if not s:
        raise err(404, "not_found")
    if not (await c.db.execute(select(EatMatch.id).where(EatMatch.session_id == s.id, EatMatch.place_id == b.place_id))).first():
        raise err(409, "not_a_match")
    v = await _new_visit(c, s, b.place_id, "planned")
    s.status, s.winner = "done", b.place_id
    exists = (await c.db.execute(select(Job.id).where(Job.kind == "eat_review", Job.payload["visit_id"].as_string() == str(v.id)))).first()
    if not exists:
        c.db.add(Job(kind="eat_review", couple_id=c.couple.id, payload={"visit_id": str(v.id)}, run_at=now() + timedelta(hours=3)))
    await award(c.db, c.couple.id, "eat_go", str(s.id), 10)
    await c.db.commit()
    await emit(c.couple.id, "eat", {"what": "go", "session_id": str(s.id), "visit_id": str(v.id)})
    return {"visit": _visit_out(v, None, False, None), "session": await state(s.id, c)}


class SaveIn(BaseModel):
    session_id: uuid.UUID
    place_id: str


@router.post("/saved")
async def save_for_later(b: SaveIn, c: Ctx = Depends(paired)):
    s = await _session(c, b.session_id)
    if not (await c.db.execute(select(EatMatch.id).where(EatMatch.session_id == s.id, EatMatch.place_id == b.place_id))).first():
        raise err(409, "not_a_match")  # zapisujemy tylko wspólne wybory — nic jednostronnego
    v = await _new_visit(c, s, b.place_id, "saved")
    await c.db.commit()
    await emit(c.couple.id, "eat", {"what": "saved"})
    return _visit_out(v, None, False, None)


@router.get("/sessions/{sid}/places/{pid}")
async def place_details(sid: uuid.UUID, pid: str, c: Ctx = Depends(ctx)):
    """Pełna karta lokalu: szczegóły pobierane leniwie (dopiero po otwarciu) i raz na sesję."""
    s = await _session(c, sid)
    idx = next((i for i, p in enumerate(s.pool) if p["id"] == pid), None)
    if idx is None:
        raise err(404, "not_found")
    p = s.pool[idx]
    prov = provider()
    st = dict(s.pool_state)
    if prov and prov.name == s.provider and not p.get("_detailed") and st.get("details", 0) < DETAIL_CAP and s.provider != "fixture":
        try:
            d = await prov.details(c.db, pid, c.user.locale)
        except ProviderError:
            d = None
        st["details"] = st.get("details", 0) + 1
        if d:
            full = d.to_dict()
            full["distance_m"] = p.get("distance_m")
            full["cuisine"] = p.get("cuisine") or full["cuisine"]
            full["_detailed"] = True
            pool = list(s.pool)
            pool[idx] = full
            s.pool, p = pool, full
        s.pool_state = st
        await c.db.commit()
    out = dict(p)
    out.pop("_detailed", None)
    out.pop("periods", None)
    return {**out, "attribution": prov.attribution if prov else ""}


@router.get("/sessions/{sid}/photo")
async def photo(sid: uuid.UUID, ref: str, w: int = 800, c: Ctx = Depends(ctx)):
    """Adres zdjęcia (bez klucza API w odpowiedzi). Tylko dla zdjęć z puli tej sesji — serwer nie jest otwartym proxy."""
    import time

    s = await _session(c, sid)
    ok = any(ref == ph["ref"] for p in s.pool for ph in (p.get("photos") or []))
    if not ok:
        raise err(404, "not_found")
    hit = _photo_cache.get(f"{ref}:{w}")
    if hit and hit[1] > time.time():
        return {"url": hit[0]}
    st = dict(s.pool_state)
    if st.get("photos", 0) >= PHOTO_CAP:
        raise err(429, "photo_limit")
    prov = provider()
    try:
        url = await prov.photo_url(c.db, ref, max(200, min(1200, w))) if prov else None
    except ProviderError as e:
        await c.db.commit()
        raise _err_provider(e) from e
    st["photos"] = st.get("photos", 0) + 1
    s.pool_state = st
    await c.db.commit()
    if not url:
        raise err(404, "not_found")
    _photo_cache[f"{ref}:{w}"] = (url, time.time() + 50 * 60)
    return {"url": url}


# ---------- historia, „Jak było?”, statystyki ----------
async def _visits(c: Ctx) -> list[dict]:
    vs = (await c.db.execute(select(EatVisit).where(EatVisit.couple_id == c.couple.id).order_by(EatVisit.created_at.desc()))).scalars().all()
    out = []
    for v in vs:
        revs = (await c.db.execute(select(EatReview).where(EatReview.visit_id == v.id))).scalars().all()
        mine = next((r for r in revs if r.user_id == c.user.id), None)
        partner = [r for r in revs if r.user_id != c.user.id]
        avg = round(sum(r.rating for r in revs) / len(revs), 1) if len(revs) == 2 else None  # średnia dopiero po obu ocenach
        out.append(_visit_out(v, mine, bool(partner), avg))
    return out


@router.get("/visits")
async def visits(c: Ctx = Depends(ctx)):
    prem = await couple_premium(c.db, c.couple.id)
    items = await _visits(c)
    return {"items": items if prem else items[:10], "more_locked": (not prem) and len(items) > 10, "premium": prem}


class ReviewIn(BaseModel):
    visited: bool = True
    rating: int | None = Field(default=None, ge=1, le=5)
    comment: str = Field(default="", max_length=280)
    dish: str = Field(default="", max_length=80)
    cost_minor: int | None = Field(default=None, ge=0, le=10_000_000)
    currency: str = Field(default="", max_length=3)
    media_id: uuid.UUID | None = None
    want_back: bool | None = None


@router.post("/visits/{vid}/review")
async def review(vid: uuid.UUID, b: ReviewIn, c: Ctx = Depends(ctx)):
    v = (await c.db.execute(select(EatVisit).where(EatVisit.id == vid, EatVisit.couple_id == c.couple.id).with_for_update())).scalar_one_or_none()
    if not v:
        raise err(404, "not_found")
    if not b.visited:
        if v.status != "visited":
            v.status = "skipped"
        await c.db.commit()
        await emit(c.couple.id, "eat", {"what": "visit"})
        return _visit_out(v, None, False, None)
    if b.rating is None:
        raise err(400, "rating_required")
    if b.media_id:
        m = await c.db.get(Media, b.media_id)
        if not m or m.couple_id != c.couple.id:
            raise err(404, "not_found")
    r = (await c.db.execute(select(EatReview).where(EatReview.visit_id == v.id, EatReview.user_id == c.user.id))).scalar_one_or_none()
    if not r:
        r = EatReview(visit_id=v.id, user_id=c.user.id, rating=b.rating)
        c.db.add(r)
    r.rating, r.comment, r.dish, r.cost_minor, r.currency = b.rating, b.comment.strip(), b.dish.strip(), b.cost_minor, b.currency.upper()
    r.media_id, r.want_back = b.media_id, b.want_back
    if v.status != "visited":
        # dopiero potwierdzenie wizyty (nie samo polubienie) trafia na oś czasu i mapę
        v.status, v.visited_on = "visited", c.today()
        geo_ok = v.source == "fixture" or (v.geo_at and v.geo_at > now() - timedelta(days=30))
        mem = Memory(couple_id=c.couple.id, author_id=c.user.id, title=v.name, body=b.dish.strip(), day=c.today(), album="restaurants",
                     media_id=b.media_id, place_label=", ".join(x for x in (v.name, v.city) if x)[:120],
                     lat=v.lat if geo_ok and v.source == "fixture" else None, lng=v.lng if geo_ok and v.source == "fixture" else None)
        c.db.add(mem)
        await c.db.flush()
        v.memory_id = mem.id
        await award(c.db, c.couple.id, "memory", str(mem.id), 5)
        await award(c.db, c.couple.id, "eat_visit", str(v.id), 10, coins=3)
    await c.db.commit()
    await emit(c.couple.id, "eat", {"what": "visit"})
    await emit(c.couple.id, "space", {"what": "memories"})
    return next(x for x in await _visits(c) if x["id"] == str(v.id))


@router.delete("/visits/{vid}")
async def del_visit(vid: uuid.UUID, c: Ctx = Depends(ctx)):
    v = await c.db.get(EatVisit, vid)
    if not v or v.couple_id != c.couple.id:
        raise err(404, "not_found")
    await c.db.execute(delete(EatReview).where(EatReview.visit_id == v.id))
    await c.db.delete(v)
    await c.db.commit()
    await emit(c.couple.id, "eat", {"what": "visit"})
    return {"ok": True}


@router.get("/stats")
async def stats(c: Ctx = Depends(ctx)):
    prem = await couple_premium(c.db, c.couple.id)
    items = await _visits(c)
    visited = [v for v in items if v["status"] == "visited"]
    cz: dict[str, int] = {}
    for v in visited:
        if v["cuisine"]:
            cz[v["cuisine"]] = cz.get(v["cuisine"], 0) + 1
    rated = [v for v in visited if v["rating_avg"] is not None]
    best = max(rated, key=lambda v: v["rating_avg"], default=None)
    matches = (await c.db.execute(select(func.count()).select_from(EatMatch).where(EatMatch.couple_id == c.couple.id))).scalar_one()
    out = {"visited": len(visited), "favorite_cuisine": max(cz, key=lambda k: cz[k]) if cz else None,
           "best": {"name": best["name"], "rating": best["rating_avg"]} if best else None, "matches": matches,
           "cities": len({v["city"] for v in visited if v["city"]}), "premium": prem}
    if prem:
        sessions = (await c.db.execute(select(func.count()).select_from(EatSession).where(EatSession.couple_id == c.couple.id))).scalar_one()
        mine_costs = [v["my_review"]["cost_minor"] for v in visited if v["my_review"] and v["my_review"]["cost_minor"]]
        out["detailed"] = {"sessions": sessions, "cuisines": cz, "want_back": [v["name"] for v in visited if v["my_review"] and v["my_review"]["want_back"]],
                           "my_avg_cost_minor": round(sum(mine_costs) / len(mine_costs)) if mine_costs else None,
                           "by_month": _by_month(visited)}
    return out


def _by_month(visited: list[dict]) -> dict:
    out: dict[str, int] = {}
    for v in visited:
        k = (v["visited_on"] or "")[:7]
        if k:
            out[k] = out.get(k, 0) + 1
    return dict(sorted(out.items()))


# ---------- zadania w tle ----------
async def review_job(db, visit_id: uuid.UUID) -> None:
    from ..deps import active_couple

    v = await db.get(EatVisit, visit_id)
    if not v or v.status not in ("planned",):
        return
    s = await db.get(EatSession, v.session_id) if v.session_id else None
    uid = s.created_by if s else None
    if not uid:
        return
    r = await active_couple(db, uid)
    if not r or r[0].id != v.couple_id:
        return
    for u in [uid, r[1]]:
        if u:
            await notify(db, u, v.couple_id, "eat", "eat_review", f"/eat/visit/{v.id}")


async def expire_session_job(db, session_id: uuid.UUID) -> None:
    """Po czasie sesji usuwamy treść kart dostawcy — zostają tylko identyfikatory (dozwolone do przechowywania)."""
    s = (await db.execute(select(EatSession).where(EatSession.id == session_id).with_for_update())).scalar_one_or_none()
    if not s:
        return
    if s.status in ("invited", "active"):
        s.status = "expired"
    s.pool = [{"id": p["id"]} for p in s.pool]
    await db.commit()


async def purge_geo(db) -> int:
    """Współrzędne lokali Google najwyżej 30 dni (warunki Google Maps Platform)."""
    from sqlalchemy import update

    r = await db.execute(update(EatVisit).where(EatVisit.source == "google", EatVisit.geo_at < now() - timedelta(days=30))
                         .values(lat=None, lng=None, geo_at=None))
    return r.rowcount
