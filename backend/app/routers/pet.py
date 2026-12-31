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
from ..models import InventoryItem, Pet, PetAction, PetEvent, XpLedger
from ..notify import notify
from ..petgame import catalog as PK
from ..petgame import needs as PN
from ..petgame import shop as SH
from ..petgame import surprise as PS
from ..premium import couple_premium
from ..progress import _bump, award, level_for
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
    """Potrzeby liczone leniwie od needs_at (patrz petgame/needs.py); nieobecność nie karze."""
    t = now()
    if p.needs_at is None:
        p.needs_at = t
        return
    cur = {"fullness": p.fullness, "energy": p.energy, "hygiene": p.hygiene, "fun": p.joy, "closeness": p.closeness}
    n = PN.advance(cur, p.needs_at, t, p.personality, asleep=p.sleep_since is not None, stage=PN.stage_of(PN.level_of(p.care_xp)["level"]))
    p.fullness, p.energy, p.hygiene, p.joy, p.closeness = n["fullness"], n["energy"], n["hygiene"], n["fun"], n["closeness"]
    if t > p.needs_at:
        p.needs_at = t


def _needs(p: Pet) -> dict:
    return {"fullness": p.fullness, "energy": p.energy, "hygiene": p.hygiene, "fun": p.joy, "closeness": p.closeness}


async def _locked(c: Ctx) -> Pet:
    await _pet(c)
    p = (await c.db.execute(select(Pet).where(Pet.couple_id == c.couple.id).with_for_update())).scalar_one()
    _decay(p)
    return p


def _adopted(p: Pet) -> bool:
    return p.species in PK.SPECIES


async def _care_reward(c: Ctx, p: Pet, kind: str, idem: str) -> dict:
    """XP opieki (rozwój zwierzaka) + XP pary, w dziennym limicie na rodzaj czynności."""
    meta = PK.CARE[kind]
    used = await _bump(c.db, c.couple.id, f"petcare:{kind}:{c.today()}")
    if used > meta["daily"]:
        return {"xp": 0, "coins": 0}
    before = PN.level_of(p.care_xp)["level"]
    grew = None
    today = c.today()
    if p.rested_on is None:
        p.rested_on = today
    elif p.rested_on < today:  # dzień przerwy po ostatniej opiece dopisuje pulę (bez pierwszego, więc codzienna gra nic nie zmienia)
        gap = (today - p.rested_on).days - 1
        p.rested = min(PK.REST_XP_CAP, p.rested + max(0, gap) * PK.REST_XP_PER_DAY)
        p.rested_on = today
    bonus = min(p.rested, meta["xp"])
    p.rested -= bonus
    p.care_xp += meta["xp"] + bonus
    after = PN.level_of(p.care_xp)["level"]
    await award(c.db, c.couple.id, "pet", idem, meta["xp"], coins=meta["coins"])  # XP pary bez premii — premia tylko rozwija zwierzaka
    for lv in range(before + 1, after + 1):  # nagroda za poziom zwierzaka — jednorazowo
        await award(c.db, c.couple.id, "pet_level", str(lv), 0, coins=5 + lv)
        await _event(c, "level", {"level": lv, "reward": PK.REWARDS.get(lv)}, user=False)
        if PN.stage_of(lv) != PN.stage_of(lv - 1):  # nowy etap rozwoju: wpis w historii i powiadomienie dla obu osób
            await _event(c, "grow", {"stage": PN.stage_of(lv), "level": lv}, user=False)
            grew = PN.stage_of(lv)
    return {"xp": meta["xp"] + bonus, "rested_bonus": bonus, "coins": meta["coins"], "level_up": after if after > before else None, "grew": grew}


async def grew_push(c: Ctx, rew: dict | None) -> None:
    """Po zapisie opieki (notify sam zatwierdza transakcję, więc dopiero po commit): powiadomienie o nowym etapie."""
    if not rew or not rew.get("grew"):
        return
    from ..notify import notify
    for uid in {c.user.id, c.partner_id} - {None}:
        await notify(c.db, uid, c.couple.id, "pet", "pet_grew", "/us/pet")


async def apply_together(couple_id: uuid.UUID, kind: str, at: float) -> bool:
    """Wspólna czynność na dwóch telefonach (wykryta przez kanał na żywo) — bonus przyznaje serwer od razu,
    raz na wspólną chwilę i najwyżej PK.TOGETHER_DAILY razy dziennie. Bez rankingu: bonus dostaje wspólny
    zwierzak i wspólny portfel, a w historii nie ma, kto „zaczął”."""
    from sqlalchemy import func

    from ..db import sessionmaker
    from ..models import XpLedger

    async with sessionmaker()() as db:
        p = (await db.execute(select(Pet).where(Pet.couple_id == couple_id).with_for_update())).scalar_one_or_none()
        if not p or not _adopted(p) or p.sleep_since is not None:
            return False
        day0 = now().replace(hour=0, minute=0, second=0, microsecond=0)
        n = (await db.execute(select(func.count()).select_from(XpLedger).where(
            XpLedger.couple_id == couple_id, XpLedger.source == "pet_together", XpLedger.created_at >= day0))).scalar_one()
        if n >= PK.TOGETHER_DAILY or not await award(db, couple_id, "pet_together", f"{kind}:{int(at)}", 0, coins=PK.TOGETHER_COINS):
            await db.rollback()
            return False
        p.closeness = PN.clamp(p.closeness + PK.TOGETHER_CLOSENESS)
        p.joy = PN.clamp(p.joy + 3)
        p.version += 1
        db.add(PetEvent(couple_id=couple_id, user_id=None, kind="together", data={"kind": kind}))
        await db.commit()
    await emit(couple_id, "pet", {"act": "together", "kind": kind})
    return True


async def _event(c: Ctx, kind: str, data: dict, user: bool = True) -> None:
    c.db.add(PetEvent(couple_id=c.couple.id, user_id=c.user.id if user else None, kind=kind, data=data))


async def _idem(c: Ctx, key: str, action: str) -> bool:
    """True = to żądanie już było (ponowione kliknięcie / zerwane połączenie)."""
    if (await c.db.execute(select(PetAction.id).where(PetAction.idem_key == key))).first():
        return True
    c.db.add(PetAction(couple_id=c.couple.id, user_id=c.user.id, action=action[:16], idem_key=key))
    return False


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
    plv = PN.level_of(p.care_xp)
    asleep = p.sleep_since is not None
    n = _needs(p)
    owned = {i.item_id for i in inv}
    pantry = {k: v for k, v in (p.pantry or {}).items() if v > 0 and k in PK.FOOD}
    game = {
        "adopted": _adopted(p), "species": p.species if _adopted(p) else None, "personality": p.personality,
        "look": {**PK.DEFAULT_LOOK.get(p.species, {}), **(p.look or {})} if _adopted(p) else {},
        "adopted_at": p.adopted_at.isoformat() if p.adopted_at else None,
        "needs": n, "mood": PN.mood(n, asleep), "asleep": asleep, "sleep_since": p.sleep_since.isoformat() if asleep else None,
        "pet_level": plv, "rested": p.rested, "stage": PN.stage_of(plv["level"]), "rewards": {str(k): v for k, v in PK.REWARDS.items()},
        "pantry": pantry, "free_food": [k for k, v in PK.FOOD.items() if v["price"] == 0],
        "foods": {k: {**v} for k, v in PK.FOOD.items()}, "recipes": PK.RECIPES, "cook_level": PK.COOK_LEVEL,
        "tricks": {k: v for k, v in (p.tricks or {}).items() if not k.startswith("_")},
        "trick_list": SH.TRICKS.get(p.species, {}) if _adopted(p) else {}, "proposals": p.adopt or {},
        "decor": p.decor or {}, "decor_version": p.decor_version, "looks": p.looks or [],
        "catalog": [{"id": k, **v, "owned": k in owned} for k, v in SH.SHOP.items()],
        "premium": await couple_premium(c.db, c.couple.id),
        "surprise": await _surprise_state(c, p),
    }
    return {**game, "name": p.name, "level": lvl, "fullness": p.fullness, "joy": p.joy, "outfit": SH.normalize_outfit(p.outfit),
            "home": p.home, "version": p.version, "coins": coins,
            "inventory": [{"id": i.item_id, "source": i.source} for i in inv],
            "shop": [{"id": k, **v, "owned": any(i.item_id == k for i in inv),
                      "locked": lvl["level"] < v.get("level", 1)} for k, v in ITEMS.items()
                     if not v.get("seasonal") or v["seasonal"] in live or any(i.item_id == k for i in inv)],
            "legacy_mood": "happy" if p.joy >= 70 else "calm"}


async def _surprise_state(c: Ctx, p: Pet) -> dict | None:
    day = c.today()
    if not _adopted(p) or not PS.available(c.couple.id, day, p.adopted_at):
        return None
    opened = (await c.db.execute(select(XpLedger.id).where(XpLedger.couple_id == c.couple.id, XpLedger.source == "pet_surprise",
                                                           XpLedger.source_id == day.isoformat()))).first() is not None
    return {"day": day.isoformat(), "opened": opened}


@router.get("")
async def get_pet(c: Ctx = Depends(ctx)):
    p = await _locked(c)
    await c.db.commit()
    out = await pet_out(c, p)
    s = out.get("surprise")
    # pierwsze wejście w dniu niespodzianki: druga osoba dostaje jedno powiadomienie (z ciszą nocną i wyciszeniem)
    if s and not s["opened"] and c.partner_id and await _bump(c.db, c.couple.id, f"psur:{s['day']}") == 1:
        await c.db.commit()
        await notify(c.db, c.partner_id, c.couple.id, "pet", "pet_surprise", "/us/pet?room=living", {"name": p.name})
    return out


class Open(BaseModel):
    idem: str = Field(min_length=8, max_length=64)


@router.post("/surprise/open")
async def surprise_open(b: Open, c: Ctx = Depends(ctx)):
    """Odpakowanie prezentu (gest w salonie). Ponowione żądanie i drugi telefon nie dają drugiej nagrody."""
    p = await _locked(c)
    day = c.today()
    if not _adopted(p) or not PS.available(c.couple.id, day, p.adopted_at):
        raise err(409, "no_surprise")
    gift = PS.content(c.couple.id, day, PK.FOOD)
    if await award(c.db, c.couple.id, "pet_surprise", day.isoformat(), 0, coins=gift.get("coins", 0)):
        if "food" in gift:
            pantry = dict(p.pantry or {})
            pantry[gift["food"]] = pantry.get(gift["food"], 0) + gift["n"]
            p.pantry = pantry
        p.joy = min(100, p.joy + 4)
        p.version += 1
        await _event(c, "surprise", gift)
        got = gift
    else:
        got = None  # już otwarte (druga osoba albo ponowione żądanie)
    await c.db.commit()
    await emit(c.couple.id, "pet", {"by": str(c.user.id), "act": "surprise"})
    return {**await pet_out(c, p), "gift": got}


@router.get("/events")
async def events(c: Ctx = Depends(ctx)):
    rows = (await c.db.execute(select(PetEvent).where(PetEvent.couple_id == c.couple.id).order_by(PetEvent.created_at.desc()).limit(30))).scalars().all()
    return {"events": [{"kind": e.kind, "data": e.data, "user_id": str(e.user_id) if e.user_id else None, "at": e.created_at.isoformat()} for e in rows]}


# ---------------- adopcja: obie osoby proponują, druga akceptuje (albo losowanie między propozycjami) ----------------
class Proposal(BaseModel):
    species: Literal["dog", "cat"]
    name: str = Field(min_length=1, max_length=24)
    personality: str
    look: dict = Field(default_factory=dict)


def _clean_look(species: str, look: dict) -> dict:
    allowed = PK.LOOK[species]
    out = dict(PK.DEFAULT_LOOK[species])
    for k, v in look.items():
        if k not in allowed or v not in allowed[k]:
            raise err(400, "bad_look")
        out[k] = v
    return out


async def _do_adopt(c: Ctx, p: Pet, prop: dict) -> None:
    p.species, p.name, p.personality, p.look = prop["species"], prop["name"], prop["personality"], prop["look"]
    p.adopted_at = now()
    p.adopt = {}
    p.needs_at = now()
    p.fullness, p.energy, p.hygiene, p.joy, p.closeness = 70, 85, 80, 75, 70
    p.pantry = {**PK.STARTER_PANTRY, **(p.pantry or {})}
    p.version += 1
    await _event(c, "adopted", {"species": p.species, "name": p.name})


@router.post("/adopt")
async def propose(b: Proposal, c: Ctx = Depends(ctx)):
    if b.personality not in PK.PERSONALITIES:
        raise err(400, "bad_personality")
    p = await _locked(c)
    if _adopted(p):
        raise err(409, "already_adopted")
    prop = {"species": b.species, "name": b.name.strip(), "personality": b.personality, "look": _clean_look(b.species, b.look)}
    if not c.partner_id:  # w pojedynkę adopcja od razu (partner dołączy do tego samego zwierzaka)
        await _do_adopt(c, p, prop)
    else:
        p.adopt = {**(p.adopt or {}), str(c.user.id): prop}
        p.version += 1
    await c.db.commit()
    await emit(c.couple.id, "pet", {"by": str(c.user.id), "act": "adopt"})
    return await pet_out(c, p)


class Accept(BaseModel):
    of: Literal["partner", "random"]


@router.post("/adopt/accept")
async def accept(b: Accept, c: Ctx = Depends(ctx)):
    p = await _locked(c)
    if _adopted(p):
        return await pet_out(c, p)
    props = p.adopt or {}
    theirs = props.get(str(c.partner_id)) if c.partner_id else None
    if not theirs:
        raise err(409, "no_proposal")
    if b.of == "random":
        mine = props.get(str(c.user.id))
        if not mine:
            raise err(409, "no_proposal")
        import secrets

        theirs = secrets.choice([mine, theirs])  # losowanie po stronie serwera — nikt nie „wylosuje sobie” wyniku
    await _do_adopt(c, p, theirs)
    await c.db.commit()
    await emit(c.couple.id, "pet", {"by": str(c.user.id), "act": "adopt"})
    return await pet_out(c, p)


# ---------------- kuchnia: karmienie gestem kończy się tym wywołaniem (dopiero wtedy jedzenie znika) ----------------
class Feed(BaseModel):
    food: str
    idem: str = Field(min_length=8, max_length=64)


@router.post("/feed")
async def feed(b: Feed, c: Ctx = Depends(ctx)):
    meta = PK.FOOD.get(b.food)
    if not meta:
        raise err(404, "not_found")
    p = await _locked(c)
    if not _adopted(p):
        raise err(409, "not_adopted")
    if await _idem(c, b.idem, "feed"):
        await c.db.commit()
        return {**await pet_out(c, p), "result": "duplicate"}
    if p.sleep_since is not None:
        raise err(409, "pet_asleep")
    if meta["kind"] != "drink" and p.fullness >= PK.FULL:
        raise err(409, "pet_full")  # odmawia — jedzenie zostaje w spiżarni
    if meta["price"] > 0:
        have = (p.pantry or {}).get(b.food, 0)
        if have <= 0:
            raise err(409, "no_food")
        p.pantry = {**p.pantry, b.food: have - 1}
    taste = PN.taste(p.species, b.food)
    k = {"love": 1.3, "like": 1.0, "meh": 0.8, "dislike": 0.5}[taste]
    p.fullness = PN.clamp(p.fullness + meta["full"] * (1 if taste != "dislike" else 0.7))
    p.energy = PN.clamp(p.energy + meta["energy"])
    p.joy = PN.clamp(p.joy + meta["mood"] * k - (3 if taste == "dislike" else 0))
    p.version += 1
    rew = await _care_reward(c, p, "feed", b.idem)
    await _event(c, "fed", {"food": b.food, "taste": taste})
    await c.db.commit()
    await grew_push(c, rew)
    await emit(c.couple.id, "pet", {"by": str(c.user.id), "act": "feed", "food": b.food})
    return {**await pet_out(c, p), "result": taste, "reward": rew}


class Buy(BaseModel):
    food: str
    qty: int = Field(ge=1, le=10)
    idem: str = Field(min_length=8, max_length=64)


@router.post("/buy")
async def buy(b: Buy, c: Ctx = Depends(ctx)):
    meta = PK.FOOD.get(b.food)
    if not meta or meta["price"] == 0:
        raise err(404, "not_found")
    from ..garden.economy import lock_garden, spend

    await lock_garden(c.db, c.couple.id)  # wspólny portfel: równoległe zakupy nie zejdą poniżej zera
    p = await _locked(c)
    if PN.level_of(p.care_xp)["level"] < meta["level"]:
        raise err(403, "level_required")
    ok = await spend(c.db, c.couple.id, "pet_food", b.idem, meta["price"] * b.qty)
    if ok is False:
        raise err(402, "not_enough_coins")
    if ok:
        p.pantry = {**(p.pantry or {}), b.food: (p.pantry or {}).get(b.food, 0) + b.qty}
        p.version += 1
        await _event(c, "bought", {"food": b.food, "qty": b.qty})
    await c.db.commit()
    await emit(c.couple.id, "pet", {"by": str(c.user.id), "act": "buy"})
    return await pet_out(c, p)


class Cook(BaseModel):
    recipe: str
    idem: str = Field(min_length=8, max_length=64)


@router.post("/cook")
async def cook(b: Cook, c: Ctx = Depends(ctx)):
    rec = PK.RECIPES.get(b.recipe)
    if not rec:
        raise err(404, "not_found")
    p = await _locked(c)
    if PN.level_of(p.care_xp)["level"] < PK.COOK_LEVEL:
        raise err(403, "level_required")
    if await _idem(c, b.idem, "cook"):
        await c.db.commit()
        return await pet_out(c, p)
    pantry = dict(p.pantry or {})
    for ing, n in rec.items():
        if PK.FOOD[ing]["price"] > 0 and pantry.get(ing, 0) < n:
            raise err(409, "missing_ingredients")
    for ing, n in rec.items():
        if PK.FOOD[ing]["price"] > 0:
            pantry[ing] -= n
    pantry[b.recipe] = pantry.get(b.recipe, 0) + 1
    p.pantry = pantry
    p.version += 1
    rew = await _care_reward(c, p, "cook", b.idem)
    await _event(c, "cooked", {"recipe": b.recipe})
    await c.db.commit()
    await grew_push(c, rew)
    await emit(c.couple.id, "pet", {"by": str(c.user.id), "act": "cook"})
    return await pet_out(c, p)


# ---------------- opieka wykonywana gestami; serwer sprawdza warunki (np. kąpiel: pokrycie i czas) ----------------
class Care(BaseModel):
    kind: Literal["pet", "bath", "brush", "play", "sleep", "wake"]
    idem: str = Field(min_length=8, max_length=64)
    coverage: float | None = Field(default=None, ge=0, le=1)
    ms: int | None = Field(default=None, ge=0, le=3_600_000)
    toy: str | None = Field(default=None, max_length=24)
    zone: Literal["head", "belly", "back", "chin"] | None = None


@router.post("/care")
async def care(b: Care, c: Ctx = Depends(ctx)):
    p = await _locked(c)
    if not _adopted(p):
        raise err(409, "not_adopted")
    if await _idem(c, b.idem, b.kind):
        await c.db.commit()
        return await pet_out(c, p)
    rew = None
    if b.kind == "sleep":
        if p.sleep_since is None:
            p.sleep_since = now()
            await _event(c, "sleep", {})
    elif b.kind == "wake":
        if p.sleep_since is not None:
            slept = (now() - p.sleep_since).total_seconds()
            p.sleep_since = None
            if slept >= 1800:  # nagroda dopiero za prawdziwą drzemkę
                rew = await _care_reward(c, p, "sleep", b.idem)
            await _event(c, "wake", {"min": int(slept // 60)})
    else:
        if p.sleep_since is not None and b.kind != "pet":
            raise err(409, "pet_asleep")
        if b.kind == "bath":
            if (b.coverage or 0) < PK.BATH_MIN_COVERAGE or (b.ms or 0) < PK.BATH_MIN_MS:
                raise err(422, "bath_incomplete")
            p.hygiene = 100
            p.joy = PN.clamp(p.joy + 4)
        elif b.kind == "brush":
            p.hygiene = PN.clamp(p.hygiene + 8)
            p.closeness = PN.clamp(p.closeness + 4)
        elif b.kind == "pet":
            fav = {"cuddly": 1.5, "shy": 1.2}.get(p.personality, 1.0)
            p.closeness = PN.clamp(p.closeness + 6 * fav)
            p.joy = PN.clamp(p.joy + 2)
        elif b.kind == "play":
            if p.energy < 15:
                raise err(409, "pet_tired")
            fav = 1.4 if b.toy in PK.SPECIES[p.species]["fav_toys"] else 1.0
            p.joy = PN.clamp(p.joy + 9 * fav)
            p.energy = PN.clamp(p.energy - 4)
            p.hygiene = PN.clamp(p.hygiene - 2)
        rew = await _care_reward(c, p, b.kind, b.idem)
        if b.kind in ("bath", "play"):
            await _event(c, b.kind, {"toy": b.toy} if b.toy else {})
    p.version += 1
    await c.db.commit()
    await grew_push(c, rew)
    await emit(c.couple.id, "pet", {"by": str(c.user.id), "act": b.kind})
    return {**await pet_out(c, p), "reward": rew}


class PetAct(BaseModel):
    act: Literal["feed", "play", "pet"]
    food: str | None = None
    idem: str = Field(min_length=8, max_length=64)


@router.post("/action")
async def act(b: PetAct, c: Ctx = Depends(ctx)):
    p = await _locked(c)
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
        p.closeness = min(100, p.closeness + 4)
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
