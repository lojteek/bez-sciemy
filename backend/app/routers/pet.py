"""Wirtualny zwierzak pary. Bez kar za nieobecność: najedzenie/radość nie spadają poniżej 40 i nie odbierają postępów.
Ekwipunek synchronizowany, zakup/odblokowanie idempotentne; zakupy kosmetyczne oddzielone od nagród."""
import uuid
from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from ..bus import emit
from ..deps import Ctx, ctx, err
from ..models import InventoryItem, Pet, PetAction
from ..progress import award, level_for
from ..security import now

router = APIRouter(prefix="/pet", tags=["pet"])

# katalog: cena w monetach (nagrody za aktywność); purchase_only = tylko zakup w sklepie (kosmetyki płatne)
ITEMS = {
    "hat_beret": {"slot": "hat", "coins": 40, "level": 1},
    "hat_crown": {"slot": "hat", "coins": 120, "level": 5},
    "scarf_red": {"slot": "neck", "coins": 30, "level": 1},
    "glasses_round": {"slot": "face", "coins": 50, "level": 2},
    "bow_pink": {"slot": "hat", "coins": 25, "level": 1},
    "rug_lavender": {"slot": "floor", "coins": 60, "level": 2},
    "lamp_butter": {"slot": "lamp", "coins": 45, "level": 2},
    "plant_monstera": {"slot": "plant", "coins": 70, "level": 3},
    "frame_heart": {"slot": "wall", "coins": 35, "level": 1},
    "bed_cloud": {"slot": "bed", "coins": 90, "level": 4},
    # sezonowe: odblokowanie za monety tylko w trakcie wydarzenia (app/seasons.py), potem zostają
    "hat_party": {"slot": "hat", "coins": 20, "level": 1, "seasonal": "valentines"},
    "flower_crown": {"slot": "hat", "coins": 20, "level": 1, "seasonal": "spring"},
    "sunhat": {"slot": "hat", "coins": 20, "level": 1, "seasonal": "summer"},
    "scarf_leaf": {"slot": "neck", "coins": 20, "level": 1, "seasonal": "autumn"},
    "hat_winter": {"slot": "hat", "coins": 20, "level": 1, "seasonal": "winter"},
    "wall_stars": {"slot": "wall", "coins": 0, "purchase_only": True},
    "hat_tophat": {"slot": "hat", "coins": 0, "purchase_only": True},
}
STARTER = ["scarf_red"]
FOOD = {"apple": 10, "cookie": 15, "soup": 25}


def _decay(p: Pet) -> None:
    """Łagodny spadek liczony leniwie, z dolną granicą 40 — nieobecność nie karze."""
    p.fullness = max(40, min(100, p.fullness))
    p.joy = max(40, min(100, p.joy))


async def _pet(c: Ctx) -> Pet:
    p = (await c.db.execute(select(Pet).where(Pet.couple_id == c.couple.id))).scalar_one_or_none()
    if not p:
        await c.db.execute(insert(Pet).values(id=uuid.uuid4(), couple_id=c.couple.id, name="Pestka", species="chmurka", xp=0,
                                              fullness=70, joy=70, outfit={}, home={}, version=0).on_conflict_do_nothing())
        for it in STARTER:
            await c.db.execute(insert(InventoryItem).values(id=uuid.uuid4(), couple_id=c.couple.id, item_id=it, source="starter")
                               .on_conflict_do_nothing())
        await c.db.commit()
        p = (await c.db.execute(select(Pet).where(Pet.couple_id == c.couple.id))).scalar_one()
    return p


async def pet_out(c: Ctx, p: Pet) -> dict:
    inv = (await c.db.execute(select(InventoryItem).where(InventoryItem.couple_id == c.couple.id))).scalars().all()
    from ..garden.economy import coin_balance

    coins = await coin_balance(c.db, c.couple.id)  # portfel wspólny z ogródkiem
    lvl = level_for(p.xp)
    from ..seasons import active

    live = {ev["id"] for ev in active(c.today())}
    return {"name": p.name, "species": p.species, "level": lvl, "fullness": p.fullness, "joy": p.joy, "outfit": p.outfit,
            "home": p.home, "version": p.version, "coins": coins,
            "inventory": [{"id": i.item_id, "source": i.source} for i in inv],
            "shop": [{"id": k, **v, "owned": any(i.item_id == k for i in inv),
                      "locked": lvl["level"] < v.get("level", 1)} for k, v in ITEMS.items()
                     if not v.get("seasonal") or v["seasonal"] in live or any(i.item_id == k for i in inv)],
            "mood": "happy" if p.joy >= 70 else "calm"}


@router.get("")
async def get_pet(c: Ctx = Depends(ctx)):
    p = await _pet(c)
    _decay(p)
    return await pet_out(c, p)


class PetAct(BaseModel):
    act: Literal["feed", "play", "pet"]
    food: str | None = None
    idem: str = Field(min_length=8, max_length=64)


@router.post("/action")
async def act(b: PetAct, c: Ctx = Depends(ctx)):
    p = (await c.db.execute(select(Pet).where(Pet.couple_id == (await _pet(c)).couple_id).with_for_update())).scalar_one()
    dup = (await c.db.execute(select(PetAction.id).where(PetAction.idem_key == b.idem))).first()
    if dup:
        return await pet_out(c, p)
    recent = (await c.db.execute(select(PetAction).where(PetAction.couple_id == c.couple.id, PetAction.user_id == c.user.id,
                                                         PetAction.action == b.act, PetAction.created_at > now() - timedelta(minutes=30)))).scalars().all()
    c.db.add(PetAction(couple_id=c.couple.id, user_id=c.user.id, action=b.act, idem_key=b.idem))
    if b.act == "feed":
        p.fullness = min(100, p.fullness + FOOD.get(b.food or "apple", 10))
    elif b.act == "play":
        p.joy = min(100, p.joy + 12)
    else:
        p.joy = min(100, p.joy + 5)
    if len(recent) < 3:  # XP za opiekę z limitem, żeby nie farmić
        await award(c.db, c.couple.id, "pet", b.idem, 3, coins=1)
    p.version += 1
    await c.db.commit()
    await emit(c.couple.id, "pet", {"by": str(c.user.id), "act": b.act})
    return await pet_out(c, p)


class PetPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=24)
    outfit: dict | None = None
    home: dict | None = None
    version: int


@router.patch("")
async def patch(b: PetPatch, c: Ctx = Depends(ctx)):
    p = (await c.db.execute(select(Pet).where(Pet.couple_id == (await _pet(c)).couple_id).with_for_update())).scalar_one()
    if b.version != p.version:
        raise err(409, "version_conflict")  # obie osoby dekorują — optymistyczna blokada
    owned = set((await c.db.execute(select(InventoryItem.item_id).where(InventoryItem.couple_id == c.couple.id))).scalars().all())
    for field, val in (("outfit", b.outfit), ("home", b.home)):
        if val is not None:
            clean = {}
            for slot, item in val.items():
                if item is None:
                    continue
                if item not in owned or ITEMS.get(item, {}).get("slot") != slot:
                    raise err(400, "item_not_owned")
                clean[slot] = item
            setattr(p, field, clean)
    if b.name:
        p.name = b.name.strip()
    p.version += 1
    await c.db.commit()
    await emit(c.couple.id, "pet", {"by": str(c.user.id)})
    return await pet_out(c, p)


@router.post("/unlock/{item_id}")
async def unlock(item_id: str, c: Ctx = Depends(ctx)):
    """Odblokowanie za monety z aktywności (nie za pieniądze). Idempotentne."""
    meta = ITEMS.get(item_id)
    if not meta or meta.get("purchase_only"):
        raise err(404, "not_found")
    p = await _pet(c)
    from ..garden.economy import lock_garden

    await lock_garden(c.db, c.couple.id)  # blokada portfela: równoległe zakupy (zwierzak + ogródek) nie przekroczą salda
    out = await pet_out(c, p)
    if any(i["id"] == item_id for i in out["inventory"]):
        return out
    if meta.get("seasonal"):
        from ..seasons import active

        if meta["seasonal"] not in {ev["id"] for ev in active(c.today())}:
            raise err(403, "season_closed")
    if level_for(p.xp)["level"] < meta.get("level", 1):
        raise err(403, "level_required")
    if out["coins"] < meta["coins"]:
        raise err(402, "not_enough_coins")
    await c.db.execute(insert(InventoryItem).values(id=uuid.uuid4(), couple_id=c.couple.id, item_id=item_id, source="reward")
                       .on_conflict_do_nothing())
    await c.db.commit()
    await emit(c.couple.id, "pet", {})
    return await pet_out(c, p)


_ = award
