"""Wydarzenia sezonowe i motywy (wyłącznie wizualne)."""
import uuid

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from ..bus import emit
from ..deps import Ctx, ctx, err
from ..models import InventoryItem
from ..premium import couple_premium
from ..seasons import THEMES, active, event_out, upcoming

router = APIRouter(prefix="/seasons", tags=["seasons"])


async def _owned(c: Ctx) -> set[str]:
    rows = (await c.db.execute(select(InventoryItem.item_id).where(InventoryItem.couple_id == c.couple.id))).scalars().all()
    return set(rows)


async def themes_out(c: Ctx) -> list[dict]:
    owned, prem = await _owned(c), await couple_premium(c.db, c.couple.id)
    live = {ev["id"] for ev in active(c.today())}
    out = []
    for k, v in THEMES.items():
        req = v["requires"]
        if req is None:
            ok = True
        elif req == "premium":
            ok = prem
        else:
            ok = f"theme:{k}" in owned
        if req and req.startswith("season:") and not ok and req.split(":", 1)[1] not in live:
            continue  # motywów sezonowych spoza sezonu nie pokazujemy, chyba że zdobyte
        out.append({"id": k, "accent": v["accent"], "available": ok, "requires": req})
    return out


@router.get("")
async def seasons(c: Ctx = Depends(ctx)):
    d = c.today()
    owned = await _owned(c)
    return {"active": [{**event_out(ev, d), "claimed": f"theme:{ev['theme']}" in owned} for ev in active(d)],
            "upcoming": upcoming(d), "themes": await themes_out(c), "theme": c.user.theme or "classic",
            "note": "cosmetic_only"}


@router.post("/{event_id}/claim")
async def claim(event_id: str, c: Ctx = Depends(ctx)):
    """Odbiór motywu wydarzenia — za darmo, tylko w trakcie, idempotentnie, dla całej pary."""
    ev = next((e for e in active(c.today()) if e["id"] == event_id), None)
    if not ev:
        raise err(403, "season_closed")
    await c.db.execute(insert(InventoryItem).values(id=uuid.uuid4(), couple_id=c.couple.id, item_id=f"theme:{ev['theme']}",
                                                    source="season").on_conflict_do_nothing())
    await c.db.commit()
    await emit(c.couple.id, "pet", {})
    return await seasons(c)


class ThemeIn(BaseModel):
    theme: str


@router.post("/theme")
async def set_theme(b: ThemeIn, c: Ctx = Depends(ctx)):
    t = next((x for x in await themes_out(c) if x["id"] == b.theme), None)
    if not t:
        raise err(404, "not_found")
    if not t["available"]:
        raise err(402 if t["requires"] == "premium" else 403, "theme_locked")
    c.user.theme = b.theme
    await c.db.commit()
    return {"theme": b.theme}
