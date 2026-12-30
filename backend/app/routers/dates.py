"""Generator randek: losowanie z filtrów (budżet, miejsce, czas, energia). Bez wymyślania realnych lokali,
prognoz pogody ani dostępności — pomysły są ogólne; para sama decyduje, gdzie. Darmowo 3 losowania / miesiąc."""
import random
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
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
