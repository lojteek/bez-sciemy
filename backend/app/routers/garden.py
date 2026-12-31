"""Wspólny ogródek pary. Cała ekonomia (woda, monety, wzrost, nagrody) liczona po stronie serwera.

Rośliny nie umierają; bez wody wzrost się zatrzymuje. Każda akcja ma klucz idempotencji.
Podlewanie i zakupy blokują wiersz ogródka (FOR UPDATE) — dwa telefony nie podleją ponad limit
ani nie wydadzą tych samych monet dwa razy.
"""
import hashlib
import math
import uuid
from datetime import datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert

from ..adapters.storage import storage
from ..bus import emit
from ..deps import Ctx, ctx, err
from ..garden import catalog as K
from ..garden.economy import coin_balance, ensure_garden, grant_water, lock_garden, spend, water_today
from ..models import CalendarEvent, Garden, GardenAction, GardenItem, Media, Memory, Pet, Plant, TreeOrnament, XpLedger
from ..premium import couple_premium
from ..progress import award, level_for
from ..security import now

router = APIRouter(prefix="/garden", tags=["garden"])
clock = now  # podmieniany w testach (zmiana czasu systemowego nie ma wpływu — liczy serwer)


# ---------- wzrost ----------
def progress_of(p: Plant, t: datetime) -> dict:
    sp = K.SPECIES[p.species]
    time_frac = min(1.0, max(0.0, (t - p.planted_at).total_seconds() / (sp.hours * 3600)))
    water_frac = min(1.0, p.water_given / sp.water)
    prog = min(time_frac, water_frac)
    stage = 4 if prog >= 1 else min(3, int(prog * 4))
    # podlewanie z wyprzedzeniem ograniczone: najwyżej o ćwierć zapotrzebowania przed czasem
    water_room = max(0, math.ceil(sp.water * min(1.0, time_frac + 0.25)) - p.water_given)
    ready_at = p.planted_at + timedelta(hours=sp.hours)
    return {"progress": round(prog, 3), "time": round(time_frac, 3), "water": round(water_frac, 3), "stage": stage,
            "stage_name": K.STAGES[stage], "water_room": water_room, "needs_water": water_frac < 1 and water_frac <= time_frac,
            "ready_at": ready_at.isoformat(), "bloom": prog >= 1}


async def _level(c: Ctx) -> int:
    p = (await c.db.execute(select(Pet).where(Pet.couple_id == c.couple.id))).scalar_one_or_none()
    return level_for(p.xp if p else 0)["level"]


def _slots(level: int) -> dict:
    return {"1": K.slots_for(level), "2": K.AREA2_SLOTS if level >= K.AREA2_LEVEL else 0}


def _day_key(t: datetime, c: Ctx) -> str:
    return c.today().isoformat()


def _occupied(plants: list[Plant], items: list[GardenItem], area: int, skip: tuple[str, str] | None = None) -> set[tuple[int, int]]:
    cells: set[tuple[int, int]] = set()
    for p in plants:
        if p.area == area and p.x is not None and not p.archived and skip != ("plant", str(p.id)):
            cells.add((p.x, p.y))
    for i in items:
        it = K.ITEMS.get(i.item_id)
        if not it or it.kind != "deco" or i.area != area or i.x is None or skip == ("item", str(i.id)):
            continue
        for dx in range(it.w):
            for dy in range(it.h):
                cells.add((i.x + dx, i.y + dy))
    return cells


def _fits(x: int, y: int, w: int, h: int, occ: set[tuple[int, int]]) -> bool:
    if x < 0 or y < 0 or x + w > K.GRID["w"] or y + h > K.GRID["h"]:
        return False
    return all((x + dx, y + dy) not in occ for dx in range(w) for dy in range(h))


def _free_cell(occ: set[tuple[int, int]], w: int = 1, h: int = 1) -> tuple[int, int] | None:
    for y in range(K.GRID["h"]):
        for x in range(K.GRID["w"]):
            if _fits(x, y, w, h, occ):
                return x, y
    return None


async def _rows(c: Ctx) -> tuple[list[Plant], list[GardenItem]]:
    plants = (await c.db.execute(select(Plant).where(Plant.couple_id == c.couple.id).order_by(Plant.planted_at))).scalars().all()
    items = (await c.db.execute(select(GardenItem).where(GardenItem.couple_id == c.couple.id).order_by(GardenItem.created_at))).scalars().all()
    return list(plants), list(items)


async def _act(c: Ctx, action: str, idem: str, target: str = "") -> bool:
    """Rejestruje akcję. False = duplikat (ten sam klucz idempotencji)."""
    r = await c.db.execute(insert(GardenAction).values(id=uuid.uuid4(), couple_id=c.couple.id, user_id=c.user.id, action=action,
                                                       target=target, idem_key=idem, local_day=c.today())
                           .on_conflict_do_nothing(index_elements=["idem_key"]))
    return bool(r.rowcount)


async def _count(c: Ctx, action: str, user=None) -> int:
    q = select(func.count()).where(GardenAction.couple_id == c.couple.id, GardenAction.local_day == c.today(), GardenAction.action == action)
    if user:
        q = q.where(GardenAction.user_id == user)
    return (await c.db.execute(q)).scalar_one()


async def _tasks(c: Ctx) -> list[dict]:
    day = c.today().isoformat()
    waters = await _count(c, "water")
    visitors = (await c.db.execute(select(func.count(func.distinct(GardenAction.user_id))).where(
        GardenAction.couple_id == c.couple.id, GardenAction.local_day == c.today(), GardenAction.action == "visit"))).scalar_one()
    out = []
    for tid, target, val in (("water3", 3, waters), ("both_visit", 2 if c.partner_id else 1, visitors)):
        done = (await c.db.execute(select(XpLedger.id).where(XpLedger.couple_id == c.couple.id, XpLedger.source == "garden_task",
                                                             XpLedger.source_id == f"{day}:{tid}"))).first() is not None
        out.append({"id": tid, "progress": min(val, target), "target": target, "coins": K.TASKS[tid], "done": done})
    return out


async def _check_tasks(c: Ctx) -> None:
    day = c.today().isoformat()
    for t in await _tasks(c):
        if not t["done"] and t["progress"] >= t["target"]:
            await award(c.db, c.couple.id, "garden_task", f"{day}:{t['id']}", 5, coins=t["coins"])


def _pet_activity(c: Ctx, plants: list[Plant], items: list[GardenItem], recent_water: GardenAction | None, both_here: bool, t: datetime) -> dict:
    """Istniejący zwierzak pary w ogródku — zachowanie wynika ze stanu (bez losowości płatnej i bez kar)."""
    hour = c.local_now().hour
    house = next((i for i in items if i.item_id == "pet_house" and i.x is not None), None)
    blooming = [p for p in plants if not p.archived and p.x is not None and progress_of(p, t)["bloom"]]
    if recent_water:
        tgt = next((p for p in plants if str(p.id) == recent_water.target), None)
        return {"activity": "cheer", "x": tgt.x if tgt else 1, "y": tgt.y if tgt else 1, "area": tgt.area if tgt else 1}
    if hour >= 22 or hour < 6:
        if house:
            return {"activity": "sleep_house", "x": house.x, "y": house.y, "area": house.area}
        return {"activity": "sleep_tree", "x": 0, "y": 0, "area": 1}
    if both_here:
        return {"activity": "happy", "x": K.GRID["w"] // 2, "y": K.GRID["h"] - 1, "area": 1}
    if blooming:
        bucket = int(t.timestamp() // 600)
        p = blooming[bucket % len(blooming)]
        return {"activity": "sniff", "x": p.x, "y": p.y, "area": p.area}
    return {"activity": "walk", "x": (int(t.timestamp() // 300)) % K.GRID["w"], "y": K.GRID["h"] - 1, "area": 1}


async def garden_out(c: Ctx) -> dict:
    t = clock()
    g = (await c.db.execute(select(Garden).where(Garden.couple_id == c.couple.id))).scalar_one()
    plants, items = await _rows(c)
    level = await _level(c)
    prem = await couple_premium(c.db, c.couple.id)
    owned = {i.item_id for i in items}
    pet = (await c.db.execute(select(Pet).where(Pet.couple_id == c.couple.id))).scalar_one_or_none()
    recent_water = (await c.db.execute(select(GardenAction).where(GardenAction.couple_id == c.couple.id, GardenAction.action == "water",
                                                                  GardenAction.created_at > t - timedelta(minutes=3))
                                       .order_by(GardenAction.created_at.desc()).limit(1))).scalar_one_or_none()
    here = (await c.db.execute(select(func.count(func.distinct(GardenAction.user_id))).where(
        GardenAction.couple_id == c.couple.id, GardenAction.action.in_(["visit", "seen"]),
        GardenAction.created_at > t - timedelta(minutes=5)))).scalar_one()
    day = c.today()
    pet_found = (await c.db.execute(select(GardenAction.id).where(GardenAction.couple_id == c.couple.id, GardenAction.action == "pet_find",
                                                                  GardenAction.local_day == day))).first() is not None
    seed_day = (await c.db.execute(select(GardenAction.id).where(GardenAction.couple_id == c.couple.id, GardenAction.action == "seed_day",
                                                                 GardenAction.local_day == day))).first() is not None
    claimed = set((await c.db.execute(select(XpLedger.source_id).where(XpLedger.couple_id == c.couple.id, XpLedger.source == "plant"))).scalars())
    season = None
    from ..seasons import active

    evs = active(day)
    if evs:
        season = evs[0]["id"]
    return {
        "version": g.version, "water": g.water, "water_cap": g.water_cap, "coins": await coin_balance(c.db, c.couple.id),
        "water_today": await water_today(c.db, c.couple.id, day), "water_daily_max": K.DAILY_WATER_MAX, "pour": K.POUR,
        "level": level_for(pet.xp if pet else 0), "slots": _slots(level), "grid": K.GRID, "premium": prem,
        "background": g.background, "local_hour": c.local_now().hour, "season": season,
        "seeds": {k: v for k, v in (g.seeds or {}).items() if v > 0},
        "plants": [{"id": str(p.id), "species": p.species, "rarity": K.SPECIES[p.species].rarity, "name": p.name, "area": p.area,
                    "x": p.x, "y": p.y, "pot": p.pot, "archived": p.archived, "memory_id": str(p.memory_id) if p.memory_id else None,
                    "planted_at": p.planted_at.isoformat(), "water_given": p.water_given, "water_total": K.SPECIES[p.species].water,
                    "claimed": str(p.id) in claimed, **progress_of(p, t)} for p in plants],
        "items": [{"id": str(i.id), "item_id": i.item_id, "kind": K.ITEMS[i.item_id].kind, "area": i.area, "x": i.x, "y": i.y,
                   "w": K.ITEMS[i.item_id].w, "h": K.ITEMS[i.item_id].h} for i in items if i.item_id in K.ITEMS],
        "shop": {
            "seeds": [{"id": s.id, "rarity": s.rarity, "price": s.price, "level": s.level, "hours": s.hours, "water": s.water,
                       "coins": s.coins, "xp": s.xp, "premium": s.premium,
                       "locked": level < s.level or (s.premium and not prem)} for s in K.SPECIES.values()],
            "items": [{"id": i.id, "kind": i.kind, "price": i.coins, "level": i.level, "w": i.w, "h": i.h, "premium": i.premium,
                       "seasonal": i.seasonal, "owned": i.id in owned,
                       "locked": level < i.level or (i.premium and not prem) or bool(i.seasonal and i.seasonal not in {e["id"] for e in evs})}
                      for i in K.ITEMS.values() if not i.seasonal or i.seasonal in {e["id"] for e in evs} or i.id in owned],
        },
        "tasks": await _tasks(c),
        "pet": ({"name": pet.name, "species": pet.species, "outfit": pet.outfit, "found_today": pet_found, "dig_spot": dig_spot(c.couple.id, day),
                 **_pet_activity(c, plants, items, recent_water, here >= 2, t)} if pet else None),
        "seed_of_day": {"species": K.BASIC[day.toordinal() % len(K.BASIC)], "claimed": seed_day},
        "visited_today": await _count(c, "visit", c.user.id) > 0,
    }


@router.get("")
async def get_garden(c: Ctx = Depends(ctx)):
    await ensure_garden(c.db, c.couple.id)
    from .pet import _pet

    await _pet(c)  # ogródek zawsze ze zwierzakiem pary (bez drugiego zwierzaka)
    await c.db.execute(insert(GardenAction).values(id=uuid.uuid4(), couple_id=c.couple.id, user_id=c.user.id, action="seen",
                                                   target="", idem_key=f"seen:{c.user.id}:{int(clock().timestamp() // 120)}",
                                                   local_day=c.today()).on_conflict_do_nothing(index_elements=["idem_key"]))
    await c.db.commit()
    return await garden_out(c)


class Idem(BaseModel):
    idem: str = Field(min_length=8, max_length=64)


async def _done(c: Ctx, what: str, extra: dict | None = None) -> dict:
    await c.db.commit()
    await emit(c.couple.id, "garden", {"what": what, "by": str(c.user.id), **(extra or {})})
    return await garden_out(c)


@router.post("/visit")
async def visit(b: Idem, c: Ctx = Depends(ctx)):
    """Dzienne wejście: woda dla pary (raz dziennie) + drobne monety dla osoby wchodzącej po raz pierwszy tego dnia."""
    await lock_garden(c.db, c.couple.id)
    first_me = await _count(c, "visit", c.user.id) == 0
    if not await _act(c, "visit", b.idem):
        return await garden_out(c)
    day = c.today().isoformat()
    water = await grant_water(c.db, c.couple.id, "visit", day)
    if first_me:
        await award(c.db, c.couple.id, "garden_visit", f"{day}:{c.user.id}", 2, coins=K.VISIT_COINS)
    await _check_tasks(c)
    return await _done(c, "visit", {"water": water})


class BuyIn(BaseModel):
    kind: Literal["seed", "item"]
    id: str
    qty: int = Field(default=1, ge=1, le=5)
    idem: str = Field(min_length=8, max_length=64)


@router.post("/buy")
async def buy(b: BuyIn, c: Ctx = Depends(ctx)):
    g = await lock_garden(c.db, c.couple.id)
    level = await _level(c)
    prem = await couple_premium(c.db, c.couple.id)
    if b.kind == "seed":
        sp = K.SPECIES.get(b.id)
        if not sp:
            raise err(404, "not_found")
        if level < sp.level:
            raise err(403, "level_required")
        if sp.premium and not prem:
            raise err(402, "premium_required")
        price = sp.price * b.qty
    else:
        it = K.ITEMS.get(b.id)
        if not it:
            raise err(404, "not_found")
        if level < it.level:
            raise err(403, "level_required")
        if it.premium and not prem:
            raise err(402, "premium_required")
        if it.seasonal:
            from ..seasons import active

            if it.seasonal not in {e["id"] for e in active(c.today())}:
                raise err(403, "season_closed")
        if it.kind in ("pot", "background") and (await c.db.execute(select(GardenItem.id).where(
                GardenItem.couple_id == c.couple.id, GardenItem.item_id == it.id))).first():
            return await garden_out(c)  # styl doniczki/tło kupuje się raz
        price = it.coins * b.qty
    ok = await spend(c.db, c.couple.id, f"garden_{b.kind}", b.idem, price)
    if ok is None:
        return await garden_out(c)  # powtórzone żądanie — bez drugiego obciążenia
    if ok is False:
        raise err(402, "not_enough_coins")
    if b.kind == "seed":
        seeds = dict(g.seeds or {})
        seeds[b.id] = seeds.get(b.id, 0) + b.qty
        g.seeds = seeds
    else:
        plants, items = await _rows(c)
        for _ in range(b.qty if K.ITEMS[b.id].kind == "deco" else 1):
            pos = None
            if K.ITEMS[b.id].kind == "deco":
                it = K.ITEMS[b.id]
                pos = _free_cell(_occupied(plants, items, 1), it.w, it.h)
            gi = GardenItem(couple_id=c.couple.id, item_id=b.id, area=1, x=pos[0] if pos else None, y=pos[1] if pos else None,
                            source="premium" if K.ITEMS[b.id].premium else "coins")
            c.db.add(gi)
            items.append(gi)
    g.version += 1
    return await _done(c, "buy")


@router.post("/seed-of-day")
async def seed_of_day(b: Idem, c: Ctx = Depends(ctx)):
    """Darmowe podstawowe nasiono raz dziennie — para nigdy nie utknie bez monet."""
    g = await lock_garden(c.db, c.couple.id)
    if await _count(c, "seed_day") > 0:
        return await garden_out(c)
    if not await _act(c, "seed_day", b.idem):
        return await garden_out(c)
    sid = K.BASIC[c.today().toordinal() % len(K.BASIC)]
    seeds = dict(g.seeds or {})
    seeds[sid] = seeds.get(sid, 0) + 1
    g.seeds = seeds
    g.version += 1
    return await _done(c, "seed")


class PlantIn(BaseModel):
    species: str
    area: int = Field(default=1, ge=1, le=2)
    x: int | None = Field(default=None, ge=0, le=20)
    y: int | None = Field(default=None, ge=0, le=20)
    name: str = Field(default="", max_length=24)
    idem: str = Field(min_length=8, max_length=64)


@router.post("/plant")
async def plant(b: PlantIn, c: Ctx = Depends(ctx)):
    g = await lock_garden(c.db, c.couple.id)
    if not await _act(c, "plant", b.idem):
        return await garden_out(c)
    if b.species not in K.SPECIES or (g.seeds or {}).get(b.species, 0) < 1:
        raise err(400, "no_seed")
    level = await _level(c)
    plants, items = await _rows(c)
    used = sum(1 for p in plants if not p.archived and p.area == b.area)
    if used >= _slots(level)[str(b.area)]:
        raise err(409, "no_free_slot")
    occ = _occupied(plants, items, b.area)
    if b.x is not None and b.y is not None:
        if not _fits(b.x, b.y, 1, 1, occ):
            raise err(409, "cell_taken")
        pos = (b.x, b.y)
    else:
        pos = _free_cell(occ)
        if not pos:
            raise err(409, "no_free_cell")
    seeds = dict(g.seeds)
    seeds[b.species] -= 1
    g.seeds = seeds
    c.db.add(Plant(couple_id=c.couple.id, species=b.species, name=b.name.strip(), area=b.area, x=pos[0], y=pos[1],
                   planted_by=c.user.id, planted_at=clock()))
    g.version += 1
    return await _done(c, "plant")


class WaterIn(BaseModel):
    plant_id: uuid.UUID
    idem: str = Field(min_length=8, max_length=64)


@router.post("/water")
async def water(b: WaterIn, c: Ctx = Depends(ctx)):
    g = await lock_garden(c.db, c.couple.id)
    p = (await c.db.execute(select(Plant).where(Plant.id == b.plant_id, Plant.couple_id == c.couple.id).with_for_update())).scalar_one_or_none()
    if not p or p.archived:
        raise err(404, "not_found")
    if not await _act(c, "water", b.idem, str(p.id)):
        return await garden_out(c)
    t = clock()
    pr = progress_of(p, t)
    if pr["water"] >= 1:
        raise err(409, "plant_full")
    if pr["water_room"] <= 0:
        raise err(409, "too_early")  # nie da się „przeklikać” wzrostu — roślina potrzebuje czasu
    if g.water <= 0:
        raise err(402, "no_water")
    pour = min(K.POUR, pr["water_room"], g.water)
    p.water_given += pour
    g.water -= pour
    g.version += 1
    if progress_of(p, t)["bloom"] and not p.bloomed_at:
        p.bloomed_at = t
    await _check_tasks(c)
    return await _done(c, "water", {"plant": str(p.id), "pour": pour})


@router.post("/plants/{pid}/claim")
async def claim(pid: uuid.UUID, c: Ctx = Depends(ctx)):
    await lock_garden(c.db, c.couple.id)
    p = (await c.db.execute(select(Plant).where(Plant.id == pid, Plant.couple_id == c.couple.id))).scalar_one_or_none()
    if not p:
        raise err(404, "not_found")
    if not progress_of(p, clock())["bloom"]:
        raise err(409, "not_bloomed")
    sp = K.SPECIES[p.species]
    got = await award(c.db, c.couple.id, "plant", str(p.id), sp.xp, coins=sp.coins)
    return await _done(c, "claim", {"coins": sp.coins if got else 0, "xp": sp.xp if got else 0})


class PlantPatch(BaseModel):
    name: str | None = Field(default=None, max_length=24)
    pot: str | None = None
    memory_id: uuid.UUID | None = None
    clear_memory: bool = False


@router.patch("/plants/{pid}")
async def plant_patch(pid: uuid.UUID, b: PlantPatch, c: Ctx = Depends(ctx)):
    g = await lock_garden(c.db, c.couple.id)
    p = (await c.db.execute(select(Plant).where(Plant.id == pid, Plant.couple_id == c.couple.id))).scalar_one_or_none()
    if not p:
        raise err(404, "not_found")
    if b.name is not None:
        p.name = b.name.strip()
    if b.pot is not None:
        it = K.ITEMS.get(b.pot)
        owned = (await c.db.execute(select(GardenItem.id).where(GardenItem.couple_id == c.couple.id, GardenItem.item_id == b.pot))).first()
        if not it or it.kind != "pot" or not owned:
            raise err(400, "item_not_owned")
        p.pot = b.pot
    if b.memory_id:
        m = await c.db.get(Memory, b.memory_id)
        if not m or m.couple_id != c.couple.id:
            raise err(404, "not_found")
        p.memory_id = m.id
    if b.clear_memory:
        p.memory_id = None
    g.version += 1
    return await _done(c, "plant_edit")


@router.post("/plants/{pid}/archive")
async def archive(pid: uuid.UUID, c: Ctx = Depends(ctx)):
    """Przeniesienie do kolekcji (zwalnia miejsce). Nic nie przepada — roślina zostaje w kolekcji."""
    g = await lock_garden(c.db, c.couple.id)
    p = (await c.db.execute(select(Plant).where(Plant.id == pid, Plant.couple_id == c.couple.id))).scalar_one_or_none()
    if not p:
        raise err(404, "not_found")
    if not progress_of(p, clock())["bloom"]:
        raise err(409, "not_bloomed")
    p.archived, p.x, p.y = True, None, None
    g.version += 1
    return await _done(c, "archive")


class Move(BaseModel):
    type: Literal["plant", "item"]
    id: uuid.UUID
    area: int = Field(default=1, ge=1, le=2)
    x: int | None = Field(default=None, ge=0, le=20)  # None = do schowka (tylko dekoracje)
    y: int | None = Field(default=None, ge=0, le=20)


class LayoutIn(BaseModel):
    version: int
    moves: list[Move] = Field(max_length=60)


@router.patch("/layout")
async def layout(b: LayoutIn, c: Ctx = Depends(ctx)):
    """Tryb edycji: przesunięcia na siatce. Kolizje i granice sprawdza serwer; konflikt wersji przy edycji obojga."""
    g = await lock_garden(c.db, c.couple.id)
    if b.version != g.version:
        raise err(409, "version_conflict")
    level = await _level(c)
    plants, items = await _rows(c)
    pmap = {str(p.id): p for p in plants}
    imap = {str(i.id): i for i in items}
    for mv in b.moves:
        if mv.area == 2 and level < K.AREA2_LEVEL:
            raise err(403, "level_required")
        if mv.type == "plant":
            obj = pmap.get(str(mv.id))
            if not obj or obj.archived or mv.x is None or mv.y is None:
                raise err(400, "bad_move")
            if obj.area != mv.area and sum(1 for p in plants if not p.archived and p.area == mv.area) >= _slots(level)[str(mv.area)]:
                raise err(409, "no_free_slot")
            w = h = 1
        else:
            obj = imap.get(str(mv.id))
            if not obj or K.ITEMS[obj.item_id].kind != "deco":
                raise err(400, "bad_move")
            w, h = K.ITEMS[obj.item_id].w, K.ITEMS[obj.item_id].h
        if mv.x is not None and mv.y is not None:
            occ = _occupied(plants, items, mv.area, skip=(mv.type, str(mv.id)))
            if not _fits(mv.x, mv.y, w, h, occ):
                raise err(409, "collision", id=str(mv.id))
        obj.area, obj.x, obj.y = mv.area, mv.x, mv.y
    g.version += 1
    return await _done(c, "layout")


class BgIn(BaseModel):
    id: str


@router.post("/background")
async def background(b: BgIn, c: Ctx = Depends(ctx)):
    g = await lock_garden(c.db, c.couple.id)
    it = K.ITEMS.get(b.id)
    owned = (await c.db.execute(select(GardenItem.id).where(GardenItem.couple_id == c.couple.id, GardenItem.item_id == b.id))).first()
    if not it or it.kind != "background" or not owned:
        raise err(400, "item_not_owned")  # po wygaśnięciu Premium posiadane tła zostają
    g.background = b.id
    g.version += 1
    return await _done(c, "background")


def dig_spot(couple_id, day) -> float:
    """Miejsce dzisiejszego kopania w ogródku zwierzaka (0–1 szerokości sceny): stałe w ciągu dnia, jedno dla pary."""
    return round(0.3 + (int(hashlib.sha256(f"dig:{couple_id}:{day}".encode()).hexdigest()[:4], 16) % 40) / 100, 2)


@router.post("/pet-find")
async def pet_find(b: Idem, c: Ctx = Depends(ctx)):
    """Zwierzak raz dziennie znajduje drobiazg. Wynik wyznaczony z daty (nie losowanie za pieniądze)."""
    g = await lock_garden(c.db, c.couple.id)
    if await _count(c, "pet_find") > 0 or not await _act(c, "pet_find", b.idem):
        return await garden_out(c)
    day = c.today()
    roll = int(hashlib.sha256(f"{c.couple.id}:{day}".encode()).hexdigest()[:6], 16) % 3
    found: dict = {}
    if roll == 0:
        found["water"] = await grant_water(c.db, c.couple.id, "pet_find", day.isoformat())
    elif roll == 1:
        await award(c.db, c.couple.id, "pet_find", day.isoformat(), 2, coins=6)
        found["coins"] = 6
    else:
        sid = K.BASIC[(day.toordinal() + 2) % len(K.BASIC)]
        seeds = dict(g.seeds or {})
        seeds[sid] = seeds.get(sid, 0) + 1
        g.seeds = seeds
        found["seed"] = sid
    g.version += 1
    out = await _done(c, "pet_find", found)
    pet = (await c.db.execute(select(Pet).where(Pet.couple_id == c.couple.id))).scalar_one_or_none()
    if pet and c.partner_id:  # druga osoba dowiaduje się o znalezisku (kategoria „zwierzak”, z ciszą nocną)
        from ..notify import notify

        await notify(c.db, c.partner_id, c.couple.id, "pet", "pet_found", "/us/pet?room=garden", {"name": pet.name})
    return {**out, "found": found}


# ---------- drzewo związku ----------
async def tree_out(c: Ctx) -> dict:
    start = c.couple.relationship_start or c.couple.created_at.date()
    days = max(0, (c.today() - start).days)
    idx, stage = K.tree_stage(days)
    nxt = K.TREE[idx + 1] if idx + 1 < len(K.TREE) else None
    orn = (await c.db.execute(select(TreeOrnament).where(TreeOrnament.couple_id == c.couple.id).order_by(TreeOrnament.slot))).scalars().all()
    out = []
    for o in orn:
        item: dict = {"id": str(o.id), "kind": o.kind, "slot": o.slot, "text": o.text}
        if o.memory_id:
            m = await c.db.get(Memory, o.memory_id)
            if m:
                med = await c.db.get(Media, m.media_id) if m.media_id else None
                item.update({"memory_id": str(m.id), "title": m.title, "day": m.day.isoformat(),
                             "photo": storage().url(med.key) if med else None, "link": f"/us/memory/{m.id}"})
        if o.event_id:
            e = await c.db.get(CalendarEvent, o.event_id)
            if e:
                item.update({"title": e.title, "day": e.day.isoformat(), "link": "/us/calendar"})
        out.append(item)
    return {"days": days, "start": start.isoformat(), "start_known": bool(c.couple.relationship_start), "stage": stage, "stage_idx": idx,
            "next": {"stage": nxt[1], "in_days": nxt[0] - days} if nxt else None, "slots": K.ornament_slots(idx), "ornaments": out}


@router.get("/tree")
async def tree(c: Ctx = Depends(ctx)):
    return await tree_out(c)


class OrnIn(BaseModel):
    kind: Literal["memory", "date", "note"]
    memory_id: uuid.UUID | None = None
    event_id: uuid.UUID | None = None
    text: str = Field(default="", max_length=80)


@router.post("/tree/ornaments")
async def add_ornament(b: OrnIn, c: Ctx = Depends(ctx)):
    await lock_garden(c.db, c.couple.id)
    t = await tree_out(c)
    used = {o["slot"] for o in t["ornaments"]}
    free = [s for s in range(t["slots"]) if s not in used]
    if not free:
        raise err(409, "tree_full")
    o = TreeOrnament(couple_id=c.couple.id, author_id=c.user.id, kind=b.kind, slot=free[0], text=b.text.strip())
    if b.kind == "memory":
        m = await c.db.get(Memory, b.memory_id) if b.memory_id else None
        if not m or m.couple_id != c.couple.id:
            raise err(404, "not_found")
        o.memory_id = m.id
    elif b.kind == "date":
        e = await c.db.get(CalendarEvent, b.event_id) if b.event_id else None
        if not e or e.couple_id != c.couple.id:
            raise err(404, "not_found")
        o.event_id = e.id
    elif not o.text:
        raise err(400, "text_required")
    c.db.add(o)
    await c.db.commit()
    await emit(c.couple.id, "garden", {"what": "tree"})
    return await tree_out(c)


@router.delete("/tree/ornaments/{oid}")
async def del_ornament(oid: uuid.UUID, c: Ctx = Depends(ctx)):
    o = await c.db.get(TreeOrnament, oid)
    if not o or o.couple_id != c.couple.id:
        raise err(404, "not_found")
    await c.db.delete(o)
    await c.db.commit()
    await emit(c.couple.id, "garden", {"what": "tree"})
    return await tree_out(c)
