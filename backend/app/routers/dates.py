"""Generator randek: losowanie z filtrów (budżet, miejsce, czas, energia). Bez wymyślania realnych lokali,
prognoz pogody ani dostępności — pomysły są ogólne; para sama decyduje, gdzie. Darmowo 3 losowania / miesiąc."""
import json
import os
import random
from datetime import date
from datetime import datetime as _dt
from datetime import timedelta as _td
from functools import lru_cache
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import select

from ..deps import Ctx, ctx, err
from ..games.content import by_deck, card_view
from ..models import CalendarEvent, CardHistory, ListItem
from ..premium import couple_premium
from ..progress import count_date_draw, date_draws_left

router = APIRouter(prefix="/dates", tags=["dates"])

BUDGET = {"free": {"free"}, "low": {"free", "cheap"}, "any": None}


class DrawIn(BaseModel):
    place: Literal["home", "out", "any"] = "any"
    budget: Literal["free", "low", "any"] = "any"
    cat: str | None = Field(default=None, max_length=24)
    exclude: list[str] = Field(default_factory=list, max_length=50)


def _match(card: dict, b: DrawIn) -> bool:
    tags = set(card.get("tags") or [])
    if b.place != "any" and b.place not in tags and ({"home", "out"} & tags):
        return False
    allowed = BUDGET[b.budget]
    if allowed is not None and not (tags & allowed):
        return False
    if b.cat and card.get("cat") != b.cat:
        return False
    return card["id"] not in b.exclude


@router.get("/filters")
async def filters(c: Ctx = Depends(ctx)):
    prem = await couple_premium(c.db, c.couple.id)
    cats = sorted({x.get("cat") for x in by_deck().get("dates", [])})
    return {"place": ["any", "home", "out"], "budget": ["any", "low", "free"], "cats": cats,
            "draws_left": None if prem else max(0, await date_draws_left(c.db, c.couple.id))}


@router.post("/draw")
async def draw(b: DrawIn, c: Ctx = Depends(ctx)):
    prem = await couple_premium(c.db, c.couple.id)
    if not prem and await date_draws_left(c.db, c.couple.id) <= 0:
        raise err(402, "date_limit")
    pool = [x for x in by_deck().get("dates", []) if _match(x, b)]
    if not pool:
        raise err(404, "no_content")
    used = {r[0] for r in (await c.db.execute(select(CardHistory.card_id).where(CardHistory.couple_id == c.couple.id,
                                                                                CardHistory.card_id.like("dates-%")))).all()}
    fresh = [x for x in pool if x["id"] not in used] or pool
    pick = random.SystemRandom().choice(fresh)
    if not prem:
        await count_date_draw(c.db, c.couple.id)
    c.db.add(CardHistory(couple_id=c.couple.id, card_id=pick["id"]))
    await c.db.commit()
    v = card_view(pick["id"], c.user.locale)
    return {"card": {**v, "tags": pick.get("tags", [])},
            "draws_left": None if prem else max(0, await date_draws_left(c.db, c.couple.id)),
            "note": "ideas_only"}


class SaveIn(BaseModel):
    card_id: str = Field(max_length=40)
    to: Literal["calendar", "later"]
    day: date | None = None
    time: str | None = Field(default=None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$")


@router.post("/save")
async def save(b: SaveIn, c: Ctx = Depends(ctx)):
    if not b.card_id.startswith("dates-"):
        raise err(400, "card_invalid")
    title = card_view(b.card_id, c.user.locale).get("q") or ""
    if not title:
        raise err(404, "not_found")
    if b.to == "calendar":
        if not b.day:
            raise err(400, "day_required")
        e = CalendarEvent(couple_id=c.couple.id, created_by=c.user.id, kind="date", title=title[:120], day=b.day, time=b.time,
                          remind_days=1)
        c.db.add(e)
        await c.db.flush()
        from .space import _schedule_reminder

        await _schedule_reminder(c, e)
        await c.db.commit()
        return {"ok": True, "event_id": str(e.id)}
    i = ListItem(couple_id=c.couple.id, owner_id=c.user.id, list="later", title=title[:160], note="")
    c.db.add(i)
    await c.db.commit()
    return {"ok": True, "item_id": str(i.id)}


# ---------------------------------------------------------------------------
# Plan randki z godzinami, kosztami szacunkowymi, zamianą elementu i planem na deszcz.
# Lokalny katalog content/dateplan.json — działa bez zewnętrznych usług. Pogoda to deklaracja pary, nie prognoza.

BUDGETS = {"0-50": (0, 50), "50-150": (50, 150), "150-300": (150, 300), "none": (0, None)}
SLOTS = {2: ["start", "main", "end"], 3: ["start", "main", "food"], 4: ["start", "main", "food", "end"],
         6: ["start", "main", "food", "main", "end"]}


@lru_cache
def plan_catalog() -> list[dict]:
    cards = os.environ.get("BZ_CONTENT")
    root = Path(cards).resolve().parents[1] if cards else Path(__file__).resolve().parents[3] / "content"
    return json.loads((root / "dateplan.json").read_text("utf-8"))


class PlanIn(BaseModel):
    start: str = Field(default="18:00", pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    hours: Literal[2, 3, 4, 6] = 3
    place: Literal["home", "out", "mix"] = "mix"
    budget: Literal["0-50", "50-150", "150-300", "none", "custom"] = "50-150"
    budget_max: int | None = Field(default=None, ge=0, le=100000)
    energy: Literal["any", "calm", "active"] = "any"
    weather: Literal["any", "dry", "rain"] = "any"  # deklaracja pary: „zakładamy deszcz” — bez prognoz
    exclude: list[str] = Field(default_factory=list, max_length=100)

    @model_validator(mode="after")
    def _custom(self):
        if self.budget == "custom" and self.budget_max is None:
            raise ValueError("budget_max required for custom budget")
        return self

    def cap(self) -> int | None:
        return self.budget_max if self.budget == "custom" else BUDGETS[self.budget][1]


def _ok(e: dict, b: PlanIn, rainy: bool = False) -> bool:
    if b.place != "mix" and e["place"] != b.place:
        return False
    if b.energy != "any" and e["energy"] != b.energy:
        return False
    if (b.weather == "rain" or rainy) and e["outdoor"]:
        return False
    return e["id"] not in b.exclude


def _item(e: dict, at: _dt, locale: str) -> dict:
    end = at + _td(minutes=e["minutes"])
    t = e["t"].get(locale) or e["t"]["en"]
    return {"id": e["id"], "slot": e["slot"], "title": t, "start": at.strftime("%H:%M"), "end": end.strftime("%H:%M"),
            "minutes": e["minutes"], "cost": e["cost"], "outdoor": e["outdoor"], "place": e["place"]}


def build_plan(b: PlanIn, locale: str, rng: random.Random, fixed: dict[int, str] | None = None) -> dict:
    cat = {e["id"]: e for e in plan_catalog()}
    slots = SLOTS[b.hours]
    cap = b.cap()
    best = None
    for _ in range(300):
        chosen: list[dict] = []
        for i, s in enumerate(slots):
            if fixed and i in fixed:
                chosen.append(cat[fixed[i]])
                continue
            pool = [e for e in cat.values() if e["slot"] == s and _ok(e, b) and e not in chosen]
            if not pool:
                break
            chosen.append(rng.choice(pool))
        if len(chosen) != len(slots):
            continue
        lo, hi = sum(e["cost"][0] for e in chosen), sum(e["cost"][1] for e in chosen)
        if cap is None or hi <= cap:
            best = chosen
            break
        if best is None or hi < sum(e["cost"][1] for e in best):
            best = chosen  # najtańsza znaleziona — z ostrzeżeniem
    if not best:
        raise err(404, "no_plan")
    at = _dt.strptime(b.start, "%H:%M")
    items = []
    for e in best:
        items.append(_item(e, at, locale))
        at += _td(minutes=e["minutes"] + 10)  # 10 min na przejście
    lo, hi = sum(e["cost"][0] for e in best), sum(e["cost"][1] for e in best)
    # plan na deszcz: zamienniki pod dachem dla punktów na zewnątrz
    rain = []
    for i, e in enumerate(best):
        if e["outdoor"]:
            alt = [x for x in cat.values() if x["slot"] == e["slot"] and _ok(x, b, rainy=True) and x not in best]
            if alt:
                a = rng.choice(alt)
                rain.append({"replaces": i, **_item(a, _dt.strptime(items[i]["start"], "%H:%M"), locale)})
    return {"items": items, "cost": {"min": lo, "max": hi, "currency": "PLN", "estimate": True},
            "over_budget": cap is not None and hi > cap, "rain_plan": rain, "inputs": b.model_dump(), "note": "ideas_only"}


@router.post("/plan")
async def plan(b: PlanIn, c: Ctx = Depends(ctx)):
    prem = await couple_premium(c.db, c.couple.id)
    if not prem and await date_draws_left(c.db, c.couple.id) <= 0:
        raise err(402, "date_limit")
    p = build_plan(b, c.user.locale, random.SystemRandom())
    if not prem:
        await count_date_draw(c.db, c.couple.id)
        await c.db.commit()
    p["draws_left"] = None if prem else max(0, await date_draws_left(c.db, c.couple.id))
    return p


class SwapIn(PlanIn):
    current: list[str] = Field(min_length=1, max_length=6)
    idx: int = Field(ge=0, le=5)


@router.post("/plan/swap")
async def plan_swap(b: SwapIn, c: Ctx = Depends(ctx)):
    """Zamiana jednego elementu — bez zużywania losowania. Pozostałe punkty zostają."""
    if len(b.current) != len(SLOTS[b.hours]) or b.idx >= len(b.current):
        raise err(400, "plan_invalid")
    cat = {e["id"] for e in plan_catalog()}
    if set(b.current) - cat:
        raise err(400, "plan_invalid")
    fixed = {i: x for i, x in enumerate(b.current) if i != b.idx}
    b2 = b.model_copy(update={"exclude": list({*b.exclude, b.current[b.idx]})})
    return build_plan(b2, c.user.locale, random.SystemRandom(), fixed)
