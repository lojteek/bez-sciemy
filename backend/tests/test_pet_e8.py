"""Zwierzak E8: niespodzianka, powiadomienia (prezent, znalezisko), widżety zwierzaka, efekty Premium."""
import uuid

from sqlalchemy import select, update

from app import db as dbmod
from app.models import Notification, Pet
from app.petgame import shop as SH
from app.petgame import surprise as PSUR
from tests.test_petgame import adopt_pair, idem
from tests.test_petshop import boost


async def notes(user_client, key):
    uid = uuid.UUID(user_client.id)
    async with dbmod.sessionmaker()() as db:
        return (await db.execute(select(Notification).where(Notification.user_id == uid, Notification.title_key == key))).scalars().all()


async def test_surprise_once_and_only_on_surprise_days(pair, monkeypatch):
    a, b, _ = pair
    await adopt_pair(a, b)
    monkeypatch.setattr(PSUR, "available", lambda *_: False)
    assert (await a.get("/pet"))["surprise"] is None
    await a.post("/pet/surprise/open", {"idem": idem()}, expect=409)
    monkeypatch.setattr(PSUR, "available", lambda *_: True)
    p = await a.get("/pet")
    assert p["surprise"] and p["surprise"]["opened"] is False
    await b.get("/pet")  # druga osoba też widzi — powiadomienie tylko raz, do drugiej osoby
    assert len(await notes(b, "pet_surprise")) == 1 and len(await notes(a, "pet_surprise")) == 0
    c0 = p["coins"]
    r1 = await a.post("/pet/surprise/open", {"idem": idem()})
    r2 = await b.post("/pet/surprise/open", {"idem": idem()})  # drugi telefon chwilę później
    assert r1["gift"] and r2["gift"] is None and r2["surprise"]["opened"] is True
    g = r1["gift"]
    if "coins" in g:
        assert r2["coins"] == c0 + g["coins"]
    else:
        assert r2["pantry"].get(g["food"], 0) >= 2


async def test_toy_gift_push_once_a_day_and_not_for_clothes(pair):
    a, b, _ = pair
    await adopt_pair(a, b)
    await boost(a)
    toys = [k for k, v in SH.SHOP.items() if v["cat"] == "toy" and not v["premium"] and v["level"] <= 5][:2]
    await a.post("/pet/shop/buy", {"item": "hat_beret", "idem": idem()})
    assert await notes(b, "pet_gift") == []
    for t in toys:
        await a.post("/pet/shop/buy", {"item": t, "idem": idem()})
    assert len(await notes(b, "pet_gift")) == 1 and await notes(a, "pet_gift") == []


async def test_garden_find_tells_the_other_person(pair):
    a, b, _ = pair
    await adopt_pair(a, b)
    await a.get("/garden")
    g = await a.get("/garden")
    assert 0.3 <= g["pet"]["dig_spot"] <= 0.7
    await a.post("/garden/pet-find", {"idem": idem()})
    assert len(await notes(b, "pet_found")) == 1


async def test_pet_found_respects_muted_category(pair):
    a, b, _ = pair
    await adopt_pair(a, b)
    await b.patch("/me", {"notif": {"muted": ["pet"]}})
    await a.get("/garden")
    await a.post("/garden/pet-find", {"idem": idem()})
    assert all(not n.pushed for n in await notes(b, "pet_found"))


async def test_pet_widgets_follow_real_state_and_premium(pair):
    a, b, _ = pair
    kinds = {k["id"]: k for k in (await a.get("/widgets/catalog"))["kinds"]}
    assert kinds["pet"]["free"] and kinds["pet_mood"]["free"]
    assert kinds["pet_room"]["locked"] and kinds["pet_names"]["locked"]
    assert (await a.get("/widgets/snapshot"))["pet"] is None  # przed adopcją
    await adopt_pair(a, b)
    s = (await a.get("/widgets/snapshot"))["pet"]
    assert s["name"] and s["species"] in ("dog", "cat") and s["asleep"] is False and s["mood"] in ("happy", "calm", "hungry", "tired", "dirty", "bored", "lonely")
    cid = uuid.UUID((await a.get("/couple"))["id"])
    async with dbmod.sessionmaker()() as db:
        await db.execute(update(Pet).where(Pet.couple_id == cid).values(fullness=5))
        await db.commit()
    assert (await b.get("/widgets/snapshot"))["pet"]["mood"] == "hungry"  # widżet = stan w grze
    from datetime import UTC, datetime

    async with dbmod.sessionmaker()() as db:
        await db.execute(update(Pet).where(Pet.couple_id == cid).values(sleep_since=datetime.now(UTC)))
        await db.commit()
    s = (await a.get("/widgets/snapshot"))["pet"]
    assert s["asleep"] is True and s["mood"] == "sleeping"  # śpi w grze = śpi na widżecie


async def test_effects_premium_wear_and_stay_after_expiry(pair, http):
    a, b, _ = pair
    await adopt_pair(a, b)
    await boost(a)
    assert sum(1 for v in SH.SHOP.values() if v["cat"] == "effect") == 8
    p = await a.post("/pet/shop/buy", {"item": "fx_hearts", "idem": idem()})  # zwykły efekt za monety
    assert p["bought"] == "fx_hearts"
    assert (await a.post("/pet/wear", {"outfit": {"aura": "fx_hearts"}}))["outfit"]["aura"] == "fx_hearts"
    await a.post("/pet/wear", {"outfit": {"aura": "hat_beret"}}, expect=400)  # czapka to nie efekt
    await a.post("/pet/shop/buy", {"item": "fx_confetti", "idem": idem()}, expect=403)
    await a.post("/premium/verify", {"platform": "ios", "receipt": "sandbox:premium_month:fx1"})
    await b.post("/pet/shop/buy", {"item": "fx_confetti", "idem": idem()})
    from tests.test_premium import hook

    await hook(http, {"original_tx": "ios:fx1", "type": "refunded"})
    p = await a.post("/pet/wear", {"outfit": {"aura": "fx_confetti"}})
    assert p["premium"] is False and p["outfit"]["aura"] == "fx_confetti"  # kupione zostaje po wygaśnięciu


async def test_basic_care_never_premium(pair):
    a, b, _ = pair
    await adopt_pair(a, b)
    basic = [k for k, v in SH.SHOP.items() if v["premium"] and v["cat"] not in ("hat", "glasses", "clothes", "effect", "toy", "furniture", "decor", "wallpaper", "floor", "bed")]
    assert basic == []  # Premium są wyłącznie kosmetyki
