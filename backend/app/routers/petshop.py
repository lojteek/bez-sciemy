"""Sklep, garderoba, wystrój pokoi i sztuczki zwierzaka (etap 4).

Wszystko liczy serwer: cena, wymagany poziom zwierzaka, Premium, saldo wspólnego portfela (blokada wiersza ogródka —
równoległe zakupy obu osób nie zejdą poniżej zera), idempotencja zakupu i nagród. Animacje są tylko w aplikacji.
"""
import random
import uuid
from datetime import timedelta

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from ..bus import emit
from ..deps import Ctx, ctx, err
from ..garden.economy import lock_garden, spend
from ..models import InventoryItem, Pet
from ..notify import notify
from ..petgame import needs as PN
from ..petgame import shop as SH
from ..premium import couple_premium
from ..progress import _bump
from ..security import now
from .pet import _adopted, _care_reward, _event, _idem, _locked, _pet, grew_push, pet_out

router = APIRouter(prefix="/pet", tags=["pet"])


async def _owned(c: Ctx) -> set[str]:
    return set((await c.db.execute(select(InventoryItem.item_id).where(InventoryItem.couple_id == c.couple.id))).scalars().all())


def _need_adopted(p: Pet) -> None:
    if not _adopted(p):
        raise err(409, "not_adopted")


# ---------------------------------------------------------------- sklep
class Buy(BaseModel):
    item: str = Field(max_length=48)
    idem: str = Field(min_length=8, max_length=64)


@router.post("/shop/buy")
async def buy_item(b: Buy, c: Ctx = Depends(ctx)):
    meta = SH.SHOP.get(b.item)
    if not meta:
        raise err(404, "not_found")
    p = await _pet(c)
    _need_adopted(p)
    await lock_garden(c.db, c.couple.id)  # jeden portfel dla zwierzaka i ogródka — kolejkuje równoległe zakupy
    if b.item in await _owned(c):
        return {**await pet_out(c, p), "bought": None}  # już jest (drugi telefon kupił chwilę wcześniej)
    if PN.level_of(p.care_xp)["level"] < meta["level"]:
        raise err(403, "level_required")
    if meta["premium"] and not await couple_premium(c.db, c.couple.id):
        raise err(403, "premium_required")
    res = await spend(c.db, c.couple.id, "petshop", b.item, meta["price"])
    if res is False:
        raise err(402, "not_enough_coins")
    await c.db.execute(insert(InventoryItem).values(id=uuid.uuid4(), couple_id=c.couple.id, item_id=b.item, source="shop")
                       .on_conflict_do_nothing())
    await _event(c, "buy", {"item": b.item})
    await c.db.commit()
    await emit(c.couple.id, "pet", {"by": str(c.user.id), "act": "buy", "item": b.item})
    # nowa zabawka: druga osoba dostaje najwyżej jedno takie powiadomienie dziennie
    if meta["cat"] == "toy" and c.partner_id and await _bump(c.db, c.couple.id, f"pgift:{c.today()}") == 1:
        await c.db.commit()
        await notify(c.db, c.partner_id, c.couple.id, "pet", "pet_gift", "/us/pet?room=living", {"name": c.user.name})
    return {**await pet_out(c, p), "bought": b.item}


# ---------------------------------------------------------------- garderoba
class Wear(BaseModel):
    outfit: dict[str, str | None]  # częściowa zmiana: {slot: item | null}
    replace: bool = False  # True = cały strój (losowanie, zapisana stylizacja)


def _clean_outfit(val: dict[str, str | None], owned: set[str]) -> dict[str, str | None]:
    out: dict[str, str | None] = {}
    for slot, item in val.items():
        if slot not in SH.WEAR_SLOTS:
            raise err(400, "bad_slot")
        if item is None:
            out[slot] = None
            continue
        if item not in owned or SH.wear_slot(item) != slot:
            raise err(400, "item_not_owned")
        out[slot] = item
    # kostium zajmuje tułów; kokardka i czapka mogą być razem, ale kostium z peleryną/skrzydłami nie zderza się z plecakiem
    return out


@router.post("/wear")
async def wear(b: Wear, c: Ctx = Depends(ctx)):
    p = await _locked(c)
    _need_adopted(p)
    clean = _clean_outfit(b.outfit, await _owned(c))
    cur = {} if b.replace else SH.normalize_outfit(p.outfit)
    for slot, item in clean.items():
        if item is None:
            cur.pop(slot, None)
        else:
            cur[slot] = item
    p.outfit = cur  # sloty łączone, więc dwie osoby ubierające różne części nie nadpisują się
    p.version += 1
    await c.db.commit()
    await emit(c.couple.id, "pet", {"by": str(c.user.id), "act": "wear"})
    return await pet_out(c, p)


class LookIn(BaseModel):
    name: str = Field(min_length=1, max_length=24)
    outfit: dict[str, str | None]
    propose: bool = False  # propozycja dla drugiej osoby („wspólne wybieranie”)


MAX_LOOKS = 12


@router.post("/looks")
async def save_look(b: LookIn, c: Ctx = Depends(ctx)):
    p = await _locked(c)
    _need_adopted(p)
    clean = {k: v for k, v in _clean_outfit(b.outfit, await _owned(c)).items() if v}
    if not clean:
        raise err(400, "empty_look")
    looks = list(p.looks or [])
    if len(looks) >= MAX_LOOKS:
        raise err(409, "looks_full")
    looks.append({"id": uuid.uuid4().hex[:10], "name": b.name.strip(), "outfit": clean, "fav": False,
                  "by": str(c.user.id), "propose": b.propose, "at": now().isoformat()})
    p.looks = looks
    if b.propose:
        await _event(c, "look_propose", {"name": b.name.strip()})
    await c.db.commit()
    await emit(c.couple.id, "pet", {"by": str(c.user.id), "act": "look"})
    return await pet_out(c, p)


class LookPatch(BaseModel):
    fav: bool | None = None
    name: str | None = Field(default=None, min_length=1, max_length=24)


def _find_look(p: Pet, look_id: str) -> int:
    for i, lk in enumerate(p.looks or []):
        if lk.get("id") == look_id:
            return i
    raise err(404, "not_found")


@router.patch("/looks/{look_id}")
async def patch_look(look_id: str, b: LookPatch, c: Ctx = Depends(ctx)):
    p = await _locked(c)
    looks = [dict(x) for x in (p.looks or [])]
    i = _find_look(p, look_id)
    if b.fav is not None:
        looks[i]["fav"] = b.fav
    if b.name:
        looks[i]["name"] = b.name.strip()
    p.looks = looks
    await c.db.commit()
    await emit(c.couple.id, "pet", {"by": str(c.user.id), "act": "look"})
    return await pet_out(c, p)


@router.post("/looks/{look_id}/wear")
async def wear_look(look_id: str, c: Ctx = Depends(ctx)):
    p = await _locked(c)
    looks = [dict(x) for x in (p.looks or [])]
    i = _find_look(p, look_id)
    owned = await _owned(c)
    p.outfit = {s: it for s, it in looks[i]["outfit"].items() if it in owned and SH.wear_slot(it) == s}
    if looks[i].get("propose") and looks[i].get("by") != str(c.user.id):
        looks[i]["propose"] = False  # propozycja przyjęta — zostaje jako zwykła stylizacja
        p.looks = looks
        await _event(c, "look_accept", {"name": looks[i]["name"]})
    p.version += 1
    await c.db.commit()
    await emit(c.couple.id, "pet", {"by": str(c.user.id), "act": "wear"})
    return await pet_out(c, p)


@router.delete("/looks/{look_id}")
async def delete_look(look_id: str, c: Ctx = Depends(ctx)):
    p = await _locked(c)
    i = _find_look(p, look_id)
    p.looks = [x for j, x in enumerate(p.looks or []) if j != i]
    await c.db.commit()
    await emit(c.couple.id, "pet", {"by": str(c.user.id), "act": "look"})
    return await pet_out(c, p)


# ---------------------------------------------------------------- wystrój pokoi
class Placed(BaseModel):
    id: str = Field(max_length=48)
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    flip: bool = False


class Decor(BaseModel):
    room: str
    version: int
    wall: str | None = None
    floor: str | None = None
    bed: str | None = None
    items: list[Placed] | None = None
    reset: list[str] = []  # pola do przywrócenia domyślnych: wall/floor/bed


@router.post("/decor")
async def decor(b: Decor, c: Ctx = Depends(ctx)):
    if b.room not in SH.ROOMS:
        raise err(400, "bad_room")
    p = await _locked(c)
    _need_adopted(p)
    if b.version != p.decor_version:
        raise err(409, "version_conflict")  # obie osoby dekorują naraz: druga dostaje świeży stan i powtarza
    owned = await _owned(c)
    rooms = {k: dict(v) for k, v in (p.decor or {}).items()}
    room = dict(rooms.get(b.room, {}))

    def check(item: str | None, cat: str) -> None:
        if item is not None and (item not in owned or SH.SHOP.get(item, {}).get("cat") != cat):
            raise err(400, "item_not_owned")

    check(b.wall, "wallpaper")
    check(b.floor, "floor")
    check(b.bed, "bed")
    if b.bed and b.room != "bedroom":
        raise err(400, "bed_only_bedroom")
    for f in ("wall", "floor", "bed"):
        v = getattr(b, f)
        if v:
            room[f] = v
        if f in b.reset:
            room.pop(f, None)
    if b.items is not None:
        if len(b.items) > SH.MAX_PLACED:
            raise err(400, "too_many_items")
        ids = [it.id for it in b.items]
        if len(set(ids)) != len(ids):
            raise err(400, "duplicate_item")  # każdy przedmiot jest jeden — stoi w jednym miejscu
        for it in b.items:
            if it.id not in owned or SH.SHOP.get(it.id, {}).get("slot") != "place":
                raise err(400, "item_not_owned")
        room["items"] = [it.model_dump() for it in b.items]
        for other, data in rooms.items():  # przeniesienie z innego pokoju
            if other != b.room and data.get("items"):
                rooms[other] = {**data, "items": [x for x in data["items"] if x["id"] not in ids]}
    rooms[b.room] = room
    p.decor = rooms
    p.decor_version += 1
    await _event(c, "decor", {"room": b.room})
    await c.db.commit()
    await emit(c.couple.id, "pet", {"by": str(c.user.id), "act": "decor", "room": b.room})
    return await pet_out(c, p)


# ---------------------------------------------------------------- sztuczki
class TrickTry(BaseModel):
    trick: str = Field(max_length=16)
    idem: str = Field(min_length=8, max_length=64)


def _trick_meta(p: Pet, trick: str) -> int:
    req = SH.TRICKS.get(p.species, {}).get(trick)
    if req is None:
        raise err(404, "not_found")
    if PN.level_of(p.care_xp)["level"] < req:
        raise err(403, "level_required")
    return req


@router.post("/trick/try")
async def trick_try(b: TrickTry, c: Ctx = Depends(ctx)):
    """Gracz wykonał gest komendy. Serwer losuje, czy zwierzak ją wykonał (szansa rośnie z opanowaniem)."""
    p = await _locked(c)
    _need_adopted(p)
    _trick_meta(p, b.trick)
    if p.sleep_since is not None:
        raise err(409, "pet_asleep")
    tricks = dict(p.tricks or {})
    pend = dict(tricks.get("_pending") or {})
    if await _idem(c, b.idem, "trick_try"):
        await c.db.commit()
        return {**await pet_out(c, p), "trick": {"id": b.trick, "ok": pend.get("trick") == b.trick, "mastery": tricks.get(b.trick, 0)}}
    m = int(tricks.get(b.trick, 0))
    ok = m >= 100 or random.random() < SH.trick_chance(m, p.personality)
    if ok:
        pend = {"trick": b.trick, "at": now().isoformat(), "by": str(c.user.id)}
        tricks["_pending"] = pend
    p.tricks = tricks
    await c.db.commit()
    return {**await pet_out(c, p), "trick": {"id": b.trick, "ok": ok, "mastery": m}}


@router.post("/trick/treat")
async def trick_treat(b: TrickTry, c: Ctx = Depends(ctx)):
    """Smakołyk podany po udanej próbie: dopiero on utrwala sztuczkę (opanowanie i nagroda)."""
    p = await _locked(c)
    _need_adopted(p)
    _trick_meta(p, b.trick)
    tricks = dict(p.tricks or {})
    if await _idem(c, b.idem, "trick_treat"):
        await c.db.commit()
        return {**await pet_out(c, p), "trick": {"id": b.trick, "gain": 0, "mastery": tricks.get(b.trick, 0)}}
    pend = tricks.get("_pending") or {}
    from datetime import datetime

    fresh = pend.get("trick") == b.trick and now() - datetime.fromisoformat(pend["at"]) <= timedelta(seconds=SH.TRICK_PENDING_S)
    if not fresh:
        raise err(409, "no_success")  # nagroda tylko za faktycznie wykonaną sztuczkę
    tricks.pop("_pending", None)
    from ..progress import _bump

    m = int(tricks.get(b.trick, 0))
    gain = 0
    used = await _bump(c.db, c.couple.id, f"trick:{b.trick}:{c.today()}")
    if m < 100 and used <= SH.TRICK_DAILY:
        gain = min(100 - m, SH.trick_gain(m))
        tricks[b.trick] = m + gain
        if m + gain >= 100:
            await _event(c, "trick_mastered", {"trick": b.trick})
    p.tricks = tricks
    p.joy = min(100, p.joy + 3)
    p.closeness = min(100, p.closeness + 2)
    reward = await _care_reward(c, p, "trick", f"trick:{b.idem}")
    p.version += 1
    await c.db.commit()
    await grew_push(c, reward)
    await emit(c.couple.id, "pet", {"by": str(c.user.id), "act": "trick"})
    return {**await pet_out(c, p), "trick": {"id": b.trick, "gain": gain, "mastery": tricks.get(b.trick, 0)}, "reward": reward}
