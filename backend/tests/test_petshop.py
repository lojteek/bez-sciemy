"""Sklep zwierzaka (E4): katalog, zakup z wspólnego portfela, Premium, garderoba, stylizacje, wystrój, sztuczki."""
import asyncio
import uuid

from sqlalchemy import update

from app import db as dbmod
from app.models import Pet, XpLedger
from app.petgame import shop as SH
from app.routers import petshop as PS
from tests.test_petgame import adopt_pair, idem


async def boost(a, coins=2000, care_xp=40000):
    """Monety (jak z aktywności) i wysoki poziom zwierzaka — bez czekania tygodniami."""
    cid = uuid.UUID((await a.get("/couple"))["id"])
    async with dbmod.sessionmaker()() as db:
        db.add(XpLedger(couple_id=cid, source="test", source_id=idem(), amount=0, coins=coins))
        await db.execute(update(Pet).where(Pet.couple_id == cid).values(care_xp=care_xp))
        await db.commit()


def test_catalog_minimums():
    from collections import Counter

    have = Counter(v["cat"] for v in SH.SHOP.values())
    for cat, n in SH.MINIMUM.items():
        assert have[cat] >= n, cat
    for k, v in SH.SHOP.items():
        assert v["price"] > 0 and 1 <= v["level"] <= 50, k
        if v["cat"] in ("hat", "glasses", "clothes"):
            assert v["slot"] in SH.WEAR_SLOTS, k


async def test_buy_once_level_premium_and_coins(pair):
    a, b, _ = pair
    await adopt_pair(a, b)
    p = await a.get("/pet")
    assert len(p["catalog"]) == len(SH.SHOP)
    await a.post("/pet/shop/buy", {"item": "hat_crown", "idem": idem()}, expect=403)  # poziom 6
    await a.get("/garden")  # pakiet startowy portfela
    await boost(a, coins=300)
    c0 = (await a.get("/pet"))["coins"]
    await a.post("/pet/shop/buy", {"item": "hat_tiara", "idem": idem()}, expect=403)  # Premium
    # dwa telefony kupują to samo w tej samej chwili: jedna płatność, jeden przedmiot
    r1, r2 = await asyncio.gather(a.post("/pet/shop/buy", {"item": "hat_crown", "idem": idem()}),
                                  b.post("/pet/shop/buy", {"item": "hat_crown", "idem": idem()}))
    assert {r1["bought"], r2["bought"]} == {"hat_crown", None}
    p = await a.get("/pet")
    assert p["coins"] == c0 - SH.SHOP["hat_crown"]["price"]
    assert sum(1 for i in p["inventory"] if i["id"] == "hat_crown") == 1
    await a.post("/pet/shop/buy", {"item": "bed_canopy", "idem": idem()})
    await a.post("/pet/shop/buy", {"item": "hat_wizard", "idem": idem()}, expect=402)  # zostało za mało
    await a.post("/pet/shop/buy", {"item": "nope", "idem": idem()}, expect=404)


async def test_premium_unlocks_and_items_stay(pair, http):
    a, b, _ = pair
    await adopt_pair(a, b)
    await boost(a)
    await a.post("/premium/verify", {"platform": "ios", "receipt": "sandbox:premium_month:shop1"})
    p = await b.post("/pet/shop/buy", {"item": "hat_tiara", "idem": idem()})  # Premium pary działa dla obu
    assert p["bought"] == "hat_tiara"
    await b.post("/pet/wear", {"outfit": {"head": "hat_tiara"}})
    from tests.test_premium import hook

    await hook(http, {"original_tx": "ios:shop1", "type": "refunded"})  # Premium wygasło
    p = await b.get("/pet")
    assert p["premium"] is False and p["outfit"]["head"] == "hat_tiara"  # kupione zostaje
    await a.post("/pet/wear", {"outfit": {"head": None}})
    assert (await a.post("/pet/wear", {"outfit": {"head": "hat_tiara"}}))["outfit"]["head"] == "hat_tiara"
    await a.post("/pet/shop/buy", {"item": "hat_propeller", "idem": idem()}, expect=403)  # nowe Premium już nie


async def test_wear_slots_merge_and_validation(pair):
    a, b, _ = pair
    await adopt_pair(a, b)
    await boost(a)
    for it in ("hat_beret", "gl_heart", "tee_heart", "shoes_boots"):
        await a.post("/pet/shop/buy", {"item": it, "idem": idem()})
    await a.post("/pet/wear", {"outfit": {"head": "hat_beret"}})
    p = await b.post("/pet/wear", {"outfit": {"face": "gl_heart", "body": "tee_heart"}})  # druga osoba — inne sloty
    assert p["outfit"] == {"head": "hat_beret", "face": "gl_heart", "body": "tee_heart"}
    await a.post("/pet/wear", {"outfit": {"head": "gl_heart"}}, expect=400)  # okulary nie na głowę
    await a.post("/pet/wear", {"outfit": {"head": "hat_crown"}}, expect=400)  # nieposiadane
    p = await a.post("/pet/wear", {"outfit": {"head": None}})
    assert "head" not in p["outfit"]
    p = await a.post("/pet/wear", {"outfit": {"feet": "shoes_boots"}, "replace": True})
    assert p["outfit"] == {"feet": "shoes_boots"}


async def test_legacy_outfit_is_normalized(pair):
    a, b, _ = pair
    await adopt_pair(a, b)
    cid = uuid.UUID((await a.get("/couple"))["id"])
    async with dbmod.sessionmaker()() as db:
        await db.execute(update(Pet).where(Pet.couple_id == cid).values(outfit={"hat": "bow_pink", "neck": "scarf_red", "x": 1}))
        await db.commit()
    assert (await a.get("/pet"))["outfit"] == {"bow": "bow_pink", "neck": "scarf_red"}


async def test_looks_save_propose_accept_fav(pair):
    a, b, _ = pair
    await adopt_pair(a, b)
    await boost(a)
    for it in ("hat_cap", "tee_mint"):
        await a.post("/pet/shop/buy", {"item": it, "idem": idem()})
    p = await a.post("/pet/looks", {"name": "Spacer", "outfit": {"head": "hat_cap", "body": "tee_mint"}, "propose": True})
    lk = p["looks"][0]
    assert lk["propose"] and lk["name"] == "Spacer"
    await a.post("/pet/looks", {"name": "Pusty", "outfit": {}}, expect=400)
    p = await b.post(f"/pet/looks/{lk['id']}/wear")  # druga osoba przyjmuje propozycję
    assert p["outfit"] == {"head": "hat_cap", "body": "tee_mint"} and not p["looks"][0]["propose"]
    p = await b.patch(f"/pet/looks/{lk['id']}", {"fav": True})
    assert p["looks"][0]["fav"]
    p = await a.delete(f"/pet/looks/{lk['id']}")
    assert p["looks"] == []


async def test_decor_version_ownership_and_move(pair):
    a, b, _ = pair
    await adopt_pair(a, b)
    await boost(a)
    for it in ("wp_dots", "fl_oak", "bed_basket", "f_armchair", "frame_heart"):
        await a.post("/pet/shop/buy", {"item": it, "idem": idem()})
    v = (await a.get("/pet"))["decor_version"]
    p = await a.post("/pet/decor", {"room": "living", "version": v, "wall": "wp_dots", "floor": "fl_oak",
                                    "items": [{"id": "f_armchair", "x": 0.2, "y": 0.7}, {"id": "frame_heart", "x": 0.5, "y": 0.2}]})
    assert p["decor"]["living"]["wall"] == "wp_dots" and len(p["decor"]["living"]["items"]) == 2
    # druga osoba z nieaktualną wersją dostaje konflikt, a nie nadpisuje
    await b.post("/pet/decor", {"room": "living", "version": v, "items": []}, expect=409)
    v = p["decor_version"]
    await a.post("/pet/decor", {"room": "living", "version": v, "bed": "bed_basket"}, expect=400)  # łóżko tylko w sypialni
    await a.post("/pet/decor", {"room": "living", "version": v, "items": [{"id": "f_piano", "x": 0.1, "y": 0.5}]}, expect=400)
    await a.post("/pet/decor", {"room": "living", "version": v, "items": [{"id": "f_armchair", "x": 0.1, "y": 0.5}] * 2}, expect=400)
    p = await b.post("/pet/decor", {"room": "bedroom", "version": v, "bed": "bed_basket", "items": [{"id": "f_armchair", "x": 0.8, "y": 0.8}]})
    assert [i["id"] for i in p["decor"]["living"]["items"]] == ["frame_heart"]  # fotel przeniesiony
    assert p["decor"]["bedroom"]["bed"] == "bed_basket"
    p = await b.post("/pet/decor", {"room": "living", "version": p["decor_version"], "reset": ["wall"]})
    assert "wall" not in p["decor"]["living"]


async def test_tricks_need_success_then_treat(pair, monkeypatch):
    a, b, _ = pair
    await adopt_pair(a, b)
    await a.post("/pet/trick/try", {"trick": "high_five", "idem": idem()}, expect=403)  # od etapu dorosłego (poziom 25)
    await a.post("/pet/trick/treat", {"trick": "sit", "idem": idem()}, expect=409)  # nic nie wykonał
    monkeypatch.setattr(PS.random, "random", lambda: 0.99)  # nie wyszło
    r = await a.post("/pet/trick/try", {"trick": "sit", "idem": idem()})
    assert r["trick"]["ok"] is False
    await a.post("/pet/trick/treat", {"trick": "sit", "idem": idem()}, expect=409)
    monkeypatch.setattr(PS.random, "random", lambda: 0.0)
    r = await a.post("/pet/trick/try", {"trick": "sit", "idem": idem()})
    assert r["trick"]["ok"] is True
    k = idem()
    r = await b.post("/pet/trick/treat", {"trick": "sit", "idem": k})  # smakołyk może podać druga osoba
    gain = r["trick"]["gain"]
    assert gain == SH.trick_gain(0) and r["tricks"]["sit"] == gain and r["reward"]["xp"] > 0
    r = await b.post("/pet/trick/treat", {"trick": "sit", "idem": k})  # powtórzone żądanie — bez podwójnej nagrody
    assert r["tricks"]["sit"] == gain
    # opanowanie rośnie do 100 i dalej sztuczka zawsze wychodzi
    m = gain
    for _ in range(SH.TRICK_DAILY - 1):
        await a.post("/pet/trick/try", {"trick": "sit", "idem": idem()})
        m = (await a.post("/pet/trick/treat", {"trick": "sit", "idem": idem()}))["tricks"]["sit"]
    await a.post("/pet/trick/try", {"trick": "sit", "idem": idem()})
    r = await a.post("/pet/trick/treat", {"trick": "sit", "idem": idem()})
    assert r["tricks"]["sit"] == m and r["trick"]["gain"] == 0  # dzienny limit postępu
    assert "_pending" not in r["tricks"]


def test_trick_curve_reaches_mastery():
    m, n = 0, 0
    while m < 100:
        m = min(100, m + SH.trick_gain(m))
        n += 1
    assert 10 <= n <= 20
    assert SH.trick_chance(0, "lazy") < SH.trick_chance(0, "curious") < SH.trick_chance(80, "curious")
