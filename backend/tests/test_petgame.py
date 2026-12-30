"""Gra zwierzaka: adopcja we dwoje, karmienie gestem (jedzenie znika dopiero po udanym podaniu), kąpiel, sen, ekonomia."""
import asyncio
import uuid
from datetime import datetime, timedelta, timezone

from app.petgame import catalog as K
from app.petgame import needs as N
from app.routers import pet as P
from app.security import now
from tests.conftest import signup


def idem():
    return uuid.uuid4().hex


DOG = {"species": "dog", "name": "Burek", "personality": "energetic", "look": {"fur": "chocolate", "ears": "up"}}
CAT = {"species": "cat", "name": "Mruczek", "personality": "lazy", "look": {"pattern": "calico"}}


async def adopt_pair(a, b, prop=DOG):
    await a.post("/pet/adopt", prop)
    return await b.post("/pet/adopt/accept", {"of": "partner"})


async def test_legacy_pet_needs_adoption_and_both_must_agree(pair):
    a, b, _ = pair
    p = await a.get("/pet")
    assert p["adopted"] is False and p["name"] == "Pestka"  # dawna Pestka: imię i postępy zostają
    await b.post("/pet/adopt/accept", {"of": "partner"}, expect=409)  # nic nie zaproponowano
    p = await a.post("/pet/adopt", DOG)
    assert p["adopted"] is False and str(a.user["id"]) in p["proposals"]  # tylko propozycja
    await a.post("/pet/adopt", {**DOG, "look": {"fur": "purple"}}, expect=400)
    await a.post("/pet/adopt", {**DOG, "personality": "angry"}, expect=400)
    p = await b.post("/pet/adopt/accept", {"of": "partner"})
    assert p["adopted"] and p["species"] == "dog" and p["name"] == "Burek" and p["look"]["fur"] == "chocolate"
    assert p["look"]["tail"] == "curl"  # brakujące cechy z domyślnego wyglądu
    assert p["stage"] == "baby" and p["pet_level"]["level"] == 1
    await a.post("/pet/adopt", CAT, expect=409)  # drugi zwierzak niemożliwy
    ev = await b.get("/pet/events")
    assert ev["events"][0]["kind"] == "adopted"


async def test_random_pick_between_two_proposals(pair):
    a, b, _ = pair
    await a.post("/pet/adopt", DOG)
    await b.post("/pet/adopt", CAT)
    p = await a.post("/pet/adopt/accept", {"of": "random"})
    assert p["species"] in ("dog", "cat") and p["name"] in ("Burek", "Mruczek")


async def test_solo_adopts_immediately(http):
    s = await signup(http, name="Solo")
    await s.post("/couple/invite")  # „Nie mam kodu — wchodzę”
    p = await s.post("/pet/adopt", CAT)
    assert p["adopted"] and p["species"] == "cat"


async def test_feed_consumes_only_on_success_and_full_refuses(pair):
    a, b, _ = pair
    p = await adopt_pair(a, b)
    start = p["pantry"]["chicken"]
    k = idem()
    p1 = await a.post("/pet/feed", {"food": "chicken", "idem": k})
    assert p1["result"] == "love" and p1["pantry"]["chicken"] == start - 1  # pies kocha mięso
    p2 = await a.post("/pet/feed", {"food": "chicken", "idem": k})  # ponowione żądanie
    assert p2["result"] == "duplicate" and p2["pantry"]["chicken"] == start - 1
    await a.post("/pet/feed", {"food": "salmon_roll", "idem": idem()}, expect=409)  # brak w spiżarni
    await a.post("/pet/feed", {"food": "nope", "idem": idem()}, expect=404)
    for _ in range(10):  # podstawowe jedzenie: darmowe i bez limitu
        r = await a.http.post("/pet/feed", json={"food": "kibble", "idem": idem()}, headers=a.h())
        if r.status_code == 409:
            assert r.json()["detail"]["code"] == "pet_full"
            break
    else:
        raise AssertionError("never full")
    full = await a.get("/pet")
    await a.post("/pet/feed", {"food": "apple", "idem": idem()}, expect=409)
    assert (await a.get("/pet"))["pantry"]["apple"] == full["pantry"]["apple"]  # odmowa nie zabiera jedzenia
    await a.post("/pet/feed", {"food": "water", "idem": idem()})  # pić można zawsze


async def test_cat_dislikes_veg_and_taste_logic():
    assert N.taste("cat", "carrot") == "dislike" and N.taste("cat", "salmon") == "love"
    assert N.taste("dog", "bone_biscuit") == "love" and N.taste("dog", "apple") == "like"
    assert len(K.FOOD) >= 50 and all(set(r) <= set(K.FOOD) for r in K.RECIPES.values())


async def test_simultaneous_feeding_is_serialized(pair):
    a, b, _ = pair
    p = await adopt_pair(a, b)
    n = p["pantry"]["apple"]
    r = await asyncio.gather(*[x.http.post("/pet/feed", json={"food": "apple", "idem": idem()}, headers=x.h()) for x in (a, b, a, b)])
    ok = sum(1 for x in r if x.status_code == 200)
    after = (await a.get("/pet"))["pantry"].get("apple", 0)
    assert after == max(0, n - ok) and ok <= n


async def test_bath_needs_real_coverage_and_time(pair):
    a, b, _ = pair
    await adopt_pair(a, b)
    await a.post("/pet/care", {"kind": "bath", "idem": idem(), "coverage": 0.4, "ms": 30000}, expect=422)
    await a.post("/pet/care", {"kind": "bath", "idem": idem(), "coverage": 0.95, "ms": 2000}, expect=422)
    p = await a.post("/pet/care", {"kind": "bath", "idem": idem(), "coverage": 0.92, "ms": 20000})
    assert p["needs"]["hygiene"] == 100 and p["reward"]["xp"] == K.CARE["bath"]["xp"]


async def test_sleep_regenerates_while_app_closed(pair, monkeypatch):
    a, b, _ = pair
    await adopt_pair(a, b)
    p = await a.post("/pet/care", {"kind": "sleep", "idem": idem()})
    assert p["asleep"] and p["mood"] == "sleeping"
    await a.post("/pet/care", {"kind": "play", "idem": idem(), "toy": "ball"}, expect=409)  # śpi
    e0 = p["needs"]["energy"]
    monkeypatch.setattr(P, "now", lambda: now() + timedelta(hours=3))
    p = await b.post("/pet/care", {"kind": "wake", "idem": idem()})
    assert not p["asleep"] and p["needs"]["energy"] >= min(100, e0 + 40) and p["reward"]["xp"] > 0


async def test_long_absence_is_rest_not_empty_bars():
    t0 = datetime(2027, 1, 1, tzinfo=timezone.utc)
    full = {n: 90 for n in N.NEEDS}
    after_day = N.advance(full, t0, t0 + timedelta(days=3))
    assert all(v >= K.REST_FLOOR for v in after_day.values())
    assert N.advance(full, t0, t0 - timedelta(hours=5)) == {n: 90 for n in N.NEEDS}  # zegar cofnięty: bez zmian
    # zwierzak nigdy nie spada do zera, nawet z niskiego stanu
    low = N.advance({n: 10 for n in N.NEEDS}, t0, t0 + timedelta(hours=7))
    assert all(v >= K.FLOOR for v in low.values())


def test_balance_simulation_daily_routines():
    """Symulacja: para zagląda 2× dziennie i robi podstawową opiekę — potrzeby trzymają się w zdrowym zakresie,
    a para grająca raz w tygodniu wraca do zwierzaka w stanie odpoczynku, nie pustego."""
    t = datetime(2027, 1, 1, 8, tzinfo=timezone.utc)
    s = {n: 70 for n in N.NEEDS}
    mins = []
    for _day in range(30):
        for gap in (10, 14):  # wizyty o 8:00 i 18:00
            s = N.advance(s, t, t + timedelta(hours=gap))
            t += timedelta(hours=gap)
            mins.append(min(s.values()))
            s = {"fullness": min(100, s["fullness"] + 40), "energy": min(100, s["energy"] + 30), "hygiene": min(100, s["hygiene"] + 20),
                 "fun": min(100, s["fun"] + 35), "closeness": min(100, s["closeness"] + 20)}
    assert min(mins) >= K.REST_FLOOR - 5
    weekly = N.advance({n: 80 for n in N.NEEDS}, t, t + timedelta(days=7))
    assert all(v >= K.REST_FLOOR for v in weekly.values())


async def test_level_curve_and_stages():
    assert N.level_of(0)["level"] == 1 and N.level_of(K.LEVEL_XP[-1] + 999)["level"] == 50
    assert [N.stage_of(x) for x in (1, 5, 12, 25, 40, 50)] == ["baby", "toddler", "young", "adult", "mature", "mature"]
    # przy opiece w ramach dziennych limitów pełny rozwój zajmuje miesiące, nie dni
    daily = sum(v["xp"] * v["daily"] for v in K.CARE.values())
    assert K.LEVEL_XP[-1] / daily > 30


async def test_buy_food_and_cooking_gate(pair):
    a, b, _ = pair
    await adopt_pair(a, b)
    await a.get("/garden")  # pakiet startowy wspólnego portfela
    coins = (await a.get("/pet"))["coins"]
    k = idem()
    p = await a.post("/pet/buy", {"food": "tuna", "qty": 2, "idem": k})
    assert p["pantry"]["tuna"] == 2 and p["coins"] == coins - 2 * K.FOOD["tuna"]["price"]
    p = await a.post("/pet/buy", {"food": "tuna", "qty": 2, "idem": k})  # podwójne kliknięcie: bez podwójnej płatności
    assert p["pantry"]["tuna"] == 2
    await a.post("/pet/buy", {"food": "kibble", "qty": 1, "idem": idem()}, expect=404)  # darmowe nie są w sklepie
    await a.post("/pet/buy", {"food": "beef_stew", "qty": 1, "idem": idem()}, expect=403)  # poziom
    await a.post("/pet/cook", {"recipe": "omelette", "idem": idem()}, expect=403)  # gotowanie od poziomu 7
    await a.post("/pet/buy", {"food": "salmon", "qty": 10, "idem": idem()}, expect=402)  # brak monet
