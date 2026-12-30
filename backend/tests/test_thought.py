"""Myślę o Tobie: okno 5 min (granice 299/300/301 s), idempotencja, równoczesne kliknięcia, prywatność, rozłączenie."""
import asyncio
import uuid
from datetime import timedelta

import pytest
from sqlalchemy import func, select

from app import db as dbmod
from app.models import Notification, ThoughtMatch, ThoughtPing
from app.routers import thought
from app.security import now
from app.worker import run_due


@pytest.fixture
def clock(monkeypatch):
    state = {"t": now() - timedelta(minutes=30)}
    monkeypatch.setattr(thought, "clock", lambda: state["t"])
    return state


def idem():
    return uuid.uuid4().hex


async def notes(uid: str, key: str) -> int:
    async with dbmod.sessionmaker()() as db:
        return (await db.execute(select(func.count()).where(Notification.user_id == uuid.UUID(uid), Notification.title_key == key))).scalar_one()


def test_tiers():
    cases = {0: "mind", 5999: "mind", 6000: "sync", 30999: "sync", 31000: "telepathy", 60999: "telepathy", 61000: "waves",
             180999: "waves", 181000: "thought", 300000: "thought"}
    for ms, t in cases.items():
        assert thought.tier_for(ms) == t, ms


@pytest.mark.parametrize("sec,matched", [(299, True), (300, True), (301, False)])
async def test_window_boundaries(pair, clock, sec, matched):
    a, b, _ = pair
    r = await a.post("/thought", {"idem": idem()})
    assert r["state"] == "waiting"
    assert await notes(b.id, "thought_someone") == 0  # pierwsze kliknięcie nie powiadamia
    clock["t"] += timedelta(seconds=sec)
    r = await b.post("/thought", {"idem": idem()})
    if matched:
        assert r["state"] == "matched" and r["match"]["delta_ms"] == sec * 1000 and r["match"]["tier"] == "thought"
    else:
        assert r["state"] == "waiting"  # nowa próba B; A wygasła — bez dopasowania z przeszłości


async def test_identical_double_tap_is_idempotent(pair, clock):
    a, b, _ = pair
    k = idem()
    r1 = await a.post("/thought", {"idem": k})
    r2 = await a.post("/thought", {"idem": k})
    assert r1["state"] == r2["state"] == "waiting" and r2["duplicate"]
    r3 = await a.post("/thought", {"idem": idem()})  # drugi gest w trakcie oczekiwania: wciąż jedna próba
    assert r3["state"] == "waiting"
    async with dbmod.sessionmaker()() as db:
        assert (await db.execute(select(func.count()).select_from(ThoughtPing))).scalar_one() == 1
    clock["t"] += timedelta(seconds=4)
    m = await b.post("/thought", {"idem": idem()})
    assert m["state"] == "matched" and m["match"]["tier"] == "mind"
    again = await b.post("/thought", {"idem": idem()})
    assert again["state"] == "cooldown"  # bez seryjnych dopasowań


async def test_simultaneous_taps_one_match(pair, clock):
    a, b, _ = pair
    r = await asyncio.gather(a.post("/thought", {"idem": idem()}), b.post("/thought", {"idem": idem()}))
    states = sorted(x["state"] for x in r)
    assert states == ["matched", "waiting"]
    async with dbmod.sessionmaker()() as db:
        assert (await db.execute(select(func.count()).select_from(ThoughtMatch))).scalar_one() == 1


async def test_stale_offline_tap_rejected(pair, clock):
    a, b, _ = pair
    await a.post("/thought", {"idem": idem()})
    r = await b.post("/thought", {"idem": idem(), "age_ms": 3_600_000})  # kliknięcie sprzed godziny z kolejki offline
    assert r["state"] == "stale"
    async with dbmod.sessionmaker()() as db:
        assert (await db.execute(select(func.count()).select_from(ThoughtMatch))).scalar_one() == 0


async def test_expire_notifies_partner_softly_never_sender(pair, monkeypatch):
    a, b, _ = pair
    monkeypatch.setattr(thought, "clock", lambda: now() - timedelta(minutes=10))
    await a.post("/thought", {"idem": idem()})
    await run_due()
    assert await notes(b.id, "thought_someone") == 1
    assert await notes(a.id, "thought_someone") == 0
    await run_due()
    assert await notes(b.id, "thought_someone") == 1  # tylko raz
    st = await a.get("/thought/stats")
    assert st["total"] == 0 and "unmatched" not in str(st)  # nadawca nie widzi nieodwzajemnionych gestów
    s = await a.get("/thought")
    assert s["state"] == "idle"


async def test_disconnect_cancels_pending(pair, monkeypatch):
    a, b, _ = pair
    monkeypatch.setattr(thought, "clock", lambda: now() - timedelta(minutes=10))
    await a.post("/thought", {"idem": idem()})
    await b.post("/couple/disconnect", {"confirm": True})
    await run_due()
    assert await notes(b.id, "thought_someone") == 0
    async with dbmod.sessionmaker()() as db:
        st = (await db.execute(select(ThoughtPing.status))).scalars().all()
    assert st == ["cancelled"]


async def test_stats_timezone_and_isolation(pair, clock):
    a, b, c = pair
    await a.patch("/couple", {"tz": "America/Los_Angeles"})
    await a.post("/thought", {"idem": idem()})
    clock["t"] += timedelta(seconds=20)
    m = (await b.post("/thought", {"idem": idem()}))["match"]
    assert m["tier"] == "sync"
    async with dbmod.sessionmaker()() as db:
        row = (await db.execute(select(ThoughtMatch))).scalar_one()
    from zoneinfo import ZoneInfo

    assert row.local_hour == clock["t"].astimezone(ZoneInfo("America/Los_Angeles")).hour
    st = await b.get("/thought/stats")
    assert st["total"] == 1 and st["best_ms"] == 20000 and st["extended"] is None  # rozszerzone tylko Premium
    await c.post(f"/thought/matches/{m['id']}/save", expect=404)  # cudza para
    await a.post(f"/thought/matches/{m['id']}/save")
    assert (await b.get("/thought/stats"))["saved"][0]["id"] == m["id"]
    k = await a.post(f"/thought/matches/{m['id']}/kiss", {"idem": idem()})
    assert k["ok"]


async def test_premium_style_and_match_water(pair, clock):
    a, b, _ = pair
    await a.post("/thought/style", {"style": "gold"}, expect=402)
    await a.post("/premium/verify", {"platform": "ios", "receipt": "sandbox:premium_month:txT"})
    await a.post("/thought/style", {"style": "gold"})
    assert (await a.get("/thought"))["style"] == "gold"
    await a.post("/thought", {"idem": idem()})
    clock["t"] += timedelta(seconds=40)
    r = await b.post("/thought", {"idem": idem()})
    assert r["match"]["tier"] == "telepathy" and r["water"] == 5
    st = await a.get("/thought/stats")
    assert st["extended"]["month"] == 1 and st["extended"]["best_streak_days"] == 1


async def test_widget_snapshot_never_shows_partner_waiting(pair, clock):
    """Widżet pokazuje tylko własny oczekujący gest; drugi telefon nie może się z niego niczego dowiedzieć."""
    a, b, _ = pair
    await a.post("/thought", {"idem": idem()})
    sa, sb = await a.get("/widgets/snapshot"), await b.get("/widgets/snapshot")
    assert sa["thought"]["waiting"] is True
    assert sb["thought"] == {"waiting": False, "last": None}
    clock["t"] += timedelta(seconds=12)
    await b.post("/thought", {"idem": idem()})
    sb = await b.get("/widgets/snapshot")
    assert sb["thought"]["waiting"] is False and sb["thought"]["last"]["tier"] == "sync"
    assert sb["tree"]["stage_idx"] >= 0 and "garden" in sb and "garden_pet" in sb
    kinds = {k["id"]: k for k in (await a.get("/widgets/catalog"))["kinds"]}
    for k in ("thought", "garden", "plant", "tree", "garden_pet"):
        assert kinds[k]["locked"] is False
