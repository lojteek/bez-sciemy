"""Wspólna opieka na żywo: pokoje, podgląd palca, blokady, rzut, wspólne czynności + bonus REST."""
import uuid

from app.petgame import catalog as PK
from app.petgame.live import LOCK_TTL, PetHub
from tests.test_petgame import adopt_pair, idem

C, A, B = "c1", "ua", "ub"


def types(out):
    return [(t, to) for t, _, to in out]


def test_room_presence_and_release_on_room_change():
    h = PetHub()
    assert types(h.room(C, A, "living", now=1)) == [("pet.room", None)]
    h.room(C, B, "living", now=1)
    assert h.lock(C, A, "toy:ball", True, now=2)[0][1]["on"] is True
    out = h.room(C, A, "kitchen", now=3)  # zmiana pokoju zwalnia zabawkę
    assert ("pet.lock", None) in types(out) and h.snapshot(C, now=3)["locks"] == {}
    assert h.snapshot(C)["rooms"][A]["room"] == "kitchen"
    assert h.room(C, A, "nope", now=4)[-1][1]["room"] is None  # nieznany pokój = poza grą


def test_hand_only_to_partner_in_same_room_and_throttled():
    h = PetHub()
    h.room(C, A, "living", now=0)
    h.room(C, B, "bath", now=0)
    assert h.hand(C, A, 0.5, 0.5, True, now=1) == []  # inny pokój
    h.room(C, B, "living", "play", now=1)
    out = h.hand(C, A, 1.7, -1, True, "ball", now=2)
    assert out == [("pet.hand", {"from": A, "x": 1.0, "y": 0.0, "on": True, "hold": "ball"}, B)]
    assert h.hand(C, A, 0.4, 0.4, True, now=2.01) == []  # ograniczenie częstotliwości
    assert h.hand(C, A, 0.4, 0.4, False, now=2.02)  # puszczenie palca zawsze dochodzi
    assert h.hand(C, "nobody", 0, 0, True, now=3) == []


def test_lock_first_wins_expires_and_only_owner_unlocks():
    h = PetHub()
    h.room(C, A, "living", now=0)
    h.room(C, B, "living", now=0)
    assert h.lock(C, A, "toy:ball", True, now=1)[0][2] is None
    deny = h.lock(C, B, "toy:ball", True, now=2)
    assert deny == [("pet.lock", {"item": "toy:ball", "by": A, "on": True, "denied": True}, B)]
    assert h.lock(C, B, "toy:ball", False, now=2) == []  # cudzej blokady nie zdejmie
    assert h.lock(C, B, "toy:ball", True, now=1 + LOCK_TTL + 0.1)[0][1].get("denied") is None  # wygasła
    assert h.leave(C, B, now=20)[0][0] == "pet.lock"  # rozłączenie zwalnia


def test_throw_relays_to_partner_and_clamps():
    h = PetHub()
    h.room(C, A, "living", now=0)
    assert h.throw(C, A, {"toy": "ball", "x": 0.5, "y": 0.1, "vx": 99, "vy": -2, "to_partner": True}) == []  # sam w pokoju
    h.room(C, B, "living", now=0)
    out = h.throw(C, A, {"toy": "ball", "x": 0.5, "y": 0.1, "vx": 99, "vy": "x", "to_partner": True})
    assert out == [("pet.throw", {"from": A, "toy": "ball", "x": 0.5, "y": 0.1, "vx": 6.0, "vy": 0.0, "to_partner": True}, B)]


def test_together_needs_both_same_room_window_and_cooldown():
    h = PetHub()
    h.room(C, A, "living", now=0)
    h.room(C, B, "kitchen", now=0)
    assert h.act(C, A, "pet", now=1) == [] and h.act(C, B, "pet", now=1.5) == []  # różne pokoje
    h.room(C, B, "living", now=2)
    assert h.act(C, B, "pet", now=2) == [("pet.together", {"kind": "pet", "room": "living", "at": 2}, None)]
    assert h.act(C, A, "pet", now=3) == []  # przerwa między wspólnymi chwilami
    assert h.act(C, A, "pet", now=30) == []  # B dawno nie głaskał
    assert h.together_recent(C, "pet", now=10) == 2 and h.together_recent(C, "pet", now=40) is None
    assert h.act(C, A, "hack", now=31) == []


async def test_together_bonus_once_per_moment_and_capped(pair):
    from app.routers.pet import apply_together

    a, b, _ = pair
    await adopt_pair(a, b)
    cid = uuid.UUID((await a.get("/couple"))["id"])
    b0 = await a.get("/pet")
    assert await apply_together(cid, "pet", 1000.2) is True
    p1 = await a.get("/pet")
    assert p1["needs"]["closeness"] >= b0["needs"]["closeness"] and p1["coins"] == b0["coins"] + PK.TOGETHER_COINS
    assert await apply_together(cid, "pet", 1000.7) is False  # ta sama wspólna chwila — bez drugiego bonusu
    for k in range(1, 12):  # kolejne chwile tego samego dnia: dzienny limit
        await apply_together(cid, "pet", 2000 + k * 30)
    ev = (await a.get("/pet/events"))["events"]
    assert sum(e["kind"] == "together" for e in ev) == PK.TOGETHER_DAILY
    assert all(e["user_id"] is None for e in ev if e["kind"] == "together")  # bez „kto zaczął”


async def test_two_phones_feed_at_once_serialized(pair):
    a, b, _ = pair
    await adopt_pair(a, b)
    import asyncio

    r1, r2 = await asyncio.gather(a.req("POST", "/pet/feed", json={"food": "water", "idem": idem()}),
                                  b.req("POST", "/pet/feed", json={"food": "water", "idem": idem()}))
    p = await a.get("/pet")
    ev = [e for e in (await a.get("/pet/events"))["events"] if e["kind"] == "fed"]
    assert len(ev) == 2 and p["needs"]["fullness"] <= 100
