"""Etapy rozwoju (E6): tempo potrzeb zależne od etapu, zdarzenie „grow” z powiadomieniem, sztuczki odblokowywane etapami."""
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update

from app import db as dbmod
from app.adapters import push as PU
from app.models import Pet, PetEvent
from app.petgame import catalog as K
from app.petgame import needs as N
from app.petgame import shop as SH
from tests.test_petgame import adopt_pair, idem

T0 = datetime(2026, 1, 1, 12, tzinfo=UTC)
FULL = {n: 90 for n in N.NEEDS}


def test_stage_changes_needs_pace():
    after = {st: N.advance(FULL, T0, T0 + timedelta(hours=6), "curious", stage=st) for st in ("baby", "adult", "mature")}
    assert after["baby"]["energy"] < after["adult"]["energy"] < after["mature"]["energy"]  # maluch szybciej się męczy
    assert after["baby"]["fullness"] < after["adult"]["fullness"]
    young = N.advance(FULL, T0, T0 + timedelta(hours=6), "curious", stage="young")
    assert young["fun"] < after["adult"]["fun"]  # młody szybciej się nudzi
    assert N.advance(FULL, T0, T0 + timedelta(hours=6)) == after["adult"]  # domyślnie dorosły
    # charakter i etap łączą się (leniwy maluch męczy się wolniej niż ciekawski maluch)
    assert N.advance(FULL, T0, T0 + timedelta(hours=6), "lazy", stage="baby")["energy"] > after["baby"]["energy"]


def test_tricks_unlock_by_stage():
    edges = [lv for lv, _ in K.STAGES]
    for sp, tricks in SH.TRICKS.items():
        stages = {N.stage_of(lv) for lv in tricks.values()}
        assert {"baby", "toddler", "young", "adult"} <= stages, sp  # każdy etap coś odblokowuje
        assert sum(1 for lv in tricks.values() if lv < edges[1]) == 3, sp  # maluch: trzy podstawy


async def _set_xp(a, xp):
    cid = uuid.UUID((await a.get("/couple"))["id"])
    async with dbmod.sessionmaker()() as db:
        await db.execute(update(Pet).where(Pet.couple_id == cid).values(care_xp=xp))
        await db.commit()
    return cid


async def test_growing_into_new_stage_records_event_and_notifies_both(pair):
    a, b, _ = pair
    await adopt_pair(a, b)
    cid = await _set_xp(a, K.LEVEL_XP[4] - 1)  # tuż przed poziomem 5 (mały)
    PU.sent.clear()
    r = await a.post("/pet/care", {"kind": "pet", "idem": idem(), "zone": "head"})
    assert r["reward"]["grew"] == "toddler" and r["stage"] == "toddler"
    async with dbmod.sessionmaker()() as db:
        ev = (await db.execute(select(PetEvent).where(PetEvent.couple_id == cid, PetEvent.kind == "grow"))).scalars().all()
    assert len(ev) == 1 and ev[0].data["stage"] == "toddler" and ev[0].user_id is None
    grew = [m for m in PU.sent if m["category"] == "pet_grew"]
    assert len(grew) == 2 and grew[0]["link"] == "/us/pet" and "etap" in grew[0]["body"]  # obie osoby, bez imion
    hist = await b.get("/pet/events")
    assert any(e["kind"] == "grow" for e in hist["events"])
    # dalsza opieka na tym samym etapie nie powtarza zdarzenia
    r = await b.post("/pet/care", {"kind": "brush", "idem": idem()})
    assert r["reward"].get("grew") is None


async def test_level_up_inside_stage_is_not_growth(pair):
    a, b, _ = pair
    await adopt_pair(a, b)
    await _set_xp(a, K.LEVEL_XP[5] - 1)  # 5 → 6, ten sam etap
    r = await a.post("/pet/care", {"kind": "pet", "idem": idem(), "zone": "head"})
    assert r["reward"]["level_up"] == 6 and r["reward"]["grew"] is None
