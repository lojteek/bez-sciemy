"""Ogródek: ekonomia po stronie serwera — czas + woda, podwójne kliknięcia, równoległe podlewanie i zakupy, limity wody."""
import asyncio
import uuid
from datetime import date, timedelta

import pytest
from sqlalchemy import select, update

from app import db as dbmod
from app.garden import catalog as K
from app.garden.economy import grant_water
from app.models import Entitlement, Garden
from app.routers import garden
from app.security import now


def idem():
    return uuid.uuid4().hex


@pytest.fixture
def clock(monkeypatch):
    st = {"t": now()}
    monkeypatch.setattr(garden, "clock", lambda: st["t"])
    return st


async def plant(cl, species="daisy"):
    g = await cl.post("/garden/plant", {"species": species, "idem": idem()})
    return next(p for p in g["plants"] if p["species"] == species and not p["archived"])


async def test_starter_pack_and_shared_view(pair):
    a, b, _ = pair
    g = await a.get("/garden")
    assert g["water"] == K.STARTER_WATER and g["coins"] >= K.STARTER_COINS and sum(g["seeds"].values()) == 3
    assert g["slots"]["1"] == 3 and g["pet"] is not None
    await a.get("/garden")  # pakiet startowy tylko raz
    gb = await b.get("/garden")
    assert gb["coins"] == g["coins"] and gb["water"] == g["water"]


async def test_growth_needs_time_and_water_no_tap_farming(pair, clock):
    a, b, _ = pair
    await a.get("/garden")
    p = await plant(a)
    g = await a.post("/garden/water", {"plant_id": p["id"], "idem": idem()})
    pp = next(x for x in g["plants"] if x["id"] == p["id"])
    assert pp["water_given"] == 5 and pp["stage"] == 0  # z wyprzedzeniem tylko 25% potrzeby
    await a.post("/garden/water", {"plant_id": p["id"], "idem": idem()}, expect=409)  # too_early
    k = idem()
    clock["t"] += timedelta(hours=12)
    g1 = await b.post("/garden/water", {"plant_id": p["id"], "idem": k})
    g2 = await b.post("/garden/water", {"plant_id": p["id"], "idem": k})  # to samo żądanie dwa razy
    assert g1["water"] == g2["water"]
    clock["t"] += timedelta(hours=13)
    while True:
        r = await a.http.post("/garden/water", json={"plant_id": p["id"], "idem": idem()}, headers=a.h())
        if r.status_code != 200:
            assert r.json()["detail"]["code"] == "plant_full"
            break
    g = await a.get("/garden")
    pp = next(x for x in g["plants"] if x["id"] == p["id"])
    assert pp["bloom"] and pp["stage_name"] == "bloom"
    before = g["coins"]
    g = await a.post(f"/garden/plants/{p['id']}/claim")
    assert g["coins"] == before + K.SPECIES["daisy"].coins
    g = await b.post(f"/garden/plants/{p['id']}/claim")
    assert g["coins"] == before + K.SPECIES["daisy"].coins  # nagroda tylko raz


async def test_plants_never_die_growth_pauses(pair, clock):
    a, _, _ = pair
    await a.get("/garden")
    p = await plant(a, "tulip")
    clock["t"] += timedelta(days=60)  # długa nieobecność
    g = await a.get("/garden")
    pp = next(x for x in g["plants"] if x["id"] == p["id"])
    assert pp["stage"] == 0 and pp["needs_water"] and not pp["archived"]  # stoi, ale żyje


async def test_concurrent_watering_same_plant(pair, clock):
    a, b, _ = pair
    await a.get("/garden")
    p = await plant(a, "sunflower")  # potrzeba 30
    clock["t"] += timedelta(days=3)
    rs = await asyncio.gather(*[(a if i % 2 else b).http.post("/garden/water", json={"plant_id": p["id"], "idem": idem()},
                                                              headers=(a if i % 2 else b).h()) for i in range(8)])
    ok = [r for r in rs if r.status_code == 200]
    g = await a.get("/garden")
    pp = next(x for x in g["plants"] if x["id"] == p["id"])
    assert pp["water_given"] == 30 and g["water"] == K.STARTER_WATER - 30 and len(ok) == 3


async def test_double_and_concurrent_purchases(pair):
    a, b, _ = pair
    g = await a.get("/garden")
    coins = g["coins"]
    k = idem()
    await a.post("/garden/buy", {"kind": "seed", "id": "tulip", "idem": k})
    g = await b.post("/garden/buy", {"kind": "seed", "id": "tulip", "idem": k})  # powtórka tego samego zakupu
    assert g["coins"] == coins - 15
    rs = await asyncio.gather(*[(a if i % 2 else b).http.post("/garden/buy", json={"kind": "seed", "id": "tulip", "idem": idem()},
                                                              headers=(a if i % 2 else b).h()) for i in range(12)])
    g = await a.get("/garden")
    assert g["coins"] >= 0 and g["coins"] < 15
    assert sum(r.status_code == 200 for r in rs) == (coins - 15) // 15
    assert all(r.json()["detail"]["code"] == "not_enough_coins" for r in rs if r.status_code != 200)


async def test_shared_wallet_with_pet_shop(pair):
    a, _, _ = pair
    g = await a.get("/garden")
    pet = await a.get("/pet")
    assert pet["coins"] == g["coins"]
    await a.post("/garden/buy", {"kind": "seed", "id": "daisy", "idem": idem()})
    assert (await a.get("/pet"))["coins"] == g["coins"] - 10


async def test_daily_water_caps(pair):
    a, _, _ = pair
    await a.get("/garden")
    async with dbmod.sessionmaker()() as db:
        cid = (await db.execute(select(Garden.couple_id))).scalar_one()
        got = 0
        for i in range(40):
            for src in K.WATER_SOURCES:
                got += await grant_water(db, cid, src, f"{src}:{i}")
        await db.commit()
        g = (await db.execute(select(Garden).where(Garden.couple_id == cid))).scalar_one()
    assert got == K.DAILY_WATER_MAX and g.water == K.STARTER_WATER + K.DAILY_WATER_MAX
    async with dbmod.sessionmaker()() as db:
        assert await grant_water(db, cid, "visit", "visit:0") == 0  # idempotencja


async def test_seed_of_day_never_stuck(pair):
    a, b, _ = pair
    g = await a.get("/garden")
    for sp in list(g["seeds"]):
        for _ in range(g["seeds"][sp]):
            await a.post("/garden/plant", {"species": sp, "idem": idem()})
    g = await a.post("/garden/seed-of-day", {"idem": idem()})
    g = await b.post("/garden/seed-of-day", {"idem": idem()})
    assert sum(g["seeds"].values()) == 1 and g["seed_of_day"]["claimed"]
    await a.post("/garden/plant", {"species": g["seed_of_day"]["species"], "idem": idem()}, expect=409)  # 3 miejsca zajęte


async def give_xp(xp):
    from app.progress import award

    async with dbmod.sessionmaker()() as db:
        cid = (await db.execute(select(Garden.couple_id))).scalar_one()
        await award(db, cid, "test", uuid.uuid4().hex, xp)
        await db.commit()


async def test_layout_collisions_and_versions(pair):
    a, b, _ = pair
    g = await a.get("/garden")
    await give_xp(60)  # poziom 2: ławka
    g = await a.post("/garden/buy", {"kind": "item", "id": "bench", "idem": idem()})
    bench = next(i for i in g["items"] if i["item_id"] == "bench")
    p = await plant(a)
    g = await a.get("/garden")
    v = g["version"]
    await a.patch("/garden/layout", {"version": v, "moves": [{"type": "plant", "id": p["id"], "x": bench["x"] + 1, "y": bench["y"]}]}, expect=409)
    await a.patch("/garden/layout", {"version": v, "moves": [{"type": "item", "id": bench["id"], "x": 7, "y": 0}]}, expect=409)  # poza siatką (szer. 2)
    g = await a.patch("/garden/layout", {"version": v, "moves": [{"type": "item", "id": bench["id"], "x": 5, "y": 5}]})
    await b.patch("/garden/layout", {"version": v, "moves": [{"type": "plant", "id": p["id"], "x": 0, "y": 6}]}, expect=409)  # stara wersja
    await b.patch("/garden/layout", {"version": g["version"], "moves": [{"type": "plant", "id": p["id"], "x": 0, "y": 6}, ]})
    await a.patch("/garden/layout", {"version": g["version"] + 1, "moves": [{"type": "plant", "id": p["id"], "area": 2, "x": 0, "y": 0}]}, expect=403)


async def test_relationship_tree_from_real_start(pair):
    a, b, c = pair
    await a.patch("/couple", {"relationship_start": (date.today() - timedelta(days=800)).isoformat()})
    t = await a.get("/garden/tree")
    assert t["stage"] == "big" and t["next"]["stage"] == "decorated"
    t = await b.post("/garden/tree/ornaments", {"kind": "note", "text": "Pierwsza kawa"})
    assert t["ornaments"][0]["text"] == "Pierwsza kawa"
    m = await a.post("/space/memories", {"title": "Morze", "day": date.today().isoformat()})
    t = await a.post("/garden/tree/ornaments", {"kind": "memory", "memory_id": m["id"]})
    assert any(o.get("link", "").endswith(m["id"]) for o in t["ornaments"])
    await c.post("/garden/tree/ornaments", {"kind": "memory", "memory_id": m["id"]}, expect=404)


async def test_premium_items_stay_after_expiry(pair):
    a, b, _ = pair
    await a.get("/garden")
    await a.post("/garden/buy", {"kind": "item", "id": "night_garden", "idem": idem()}, expect=402)
    await a.post("/premium/verify", {"platform": "ios", "receipt": "sandbox:premium_month:txG"})
    await a.post("/garden/buy", {"kind": "item", "id": "night_garden", "idem": idem()})
    await a.post("/garden/background", {"id": "night_garden"})
    async with dbmod.sessionmaker()() as db:
        await db.execute(update(Entitlement).values(expires_at=now() - timedelta(days=1), status="expired"))
        await db.commit()
    g = await b.get("/garden")
    assert not g["premium"] and g["background"] == "night_garden"
    assert any(i["item_id"] == "night_garden" for i in g["items"])
    await b.post("/garden/buy", {"kind": "item", "id": "pot_moon", "idem": idem()}, expect=402)


async def test_level_up_and_badges_give_coins(pair):
    a, _, _ = pair
    g = await a.get("/garden")
    async with dbmod.sessionmaker()() as db:
        from app.progress import award

        cid = (await db.execute(select(Garden.couple_id))).scalar_one()
        await award(db, cid, "test", "x", 400)
        await db.commit()
    g2 = await a.get("/garden")
    assert g2["level"]["level"] >= 5 and g2["coins"] > g["coins"] + 80


async def test_pet_find_once_a_day(pair):
    a, b, _ = pair
    await a.get("/garden")
    r1 = await a.post("/garden/pet-find", {"idem": idem()})
    r2 = await b.post("/garden/pet-find", {"idem": idem()})
    assert r1["found"] and "found" not in r2 and r2["pet"]["found_today"]
