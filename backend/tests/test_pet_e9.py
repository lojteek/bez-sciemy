"""Zwierzak E9: balans rozwoju — nowa krzywa poziomów bez utraty postępu i pula „wypoczęty” dla rzadziej grających par."""
import importlib.util
import pathlib
import uuid
from datetime import timedelta

from sqlalchemy import select, update

from app import db as dbmod
from app.models import Pet
from app.petgame import catalog as K
from app.petgame import needs as N
from tests.test_petgame import adopt_pair, idem

MIG = pathlib.Path(__file__).parents[1] / "alembic/versions/9d3e4f506172_pet_e9_balance.py"


def _mig():
    spec = importlib.util.spec_from_file_location("mig_e9", MIG)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def test_migration_keeps_level_and_progress():
    m = _mig()
    assert m.NEW == K.LEVEL_XP  # migracja przelicza do krzywej, której używa aplikacja

    def lv(xp, curve):
        return max(i + 1 for i, t in enumerate(curve) if xp >= t)

    for xp in list(range(0, 6000, 7)) + [m.OLD[-1], m.OLD[-1] + 500]:
        new = m.convert(xp, m.OLD, m.NEW)
        assert lv(new, m.NEW) == lv(xp, m.OLD), xp
        back = m.convert(new, m.NEW, m.OLD)
        assert abs(back - xp) <= max(2, (m.OLD[min(49, lv(xp, m.OLD))] - m.OLD[lv(xp, m.OLD) - 1]) // 50)


def test_growth_takes_months_for_daily_care():
    daily = sum(v["xp"] * v["daily"] for v in K.CARE.values())  # sufit: wszystkie limity codziennie
    assert K.LEVEL_XP[24] / daily > 35  # dorosły nie wcześniej niż po ok. miesiącu nawet przy maksymalnej opiece
    assert K.LEVEL_XP[4] < 300  # pierwszy etap (mały) przychodzi szybko, także przy grze raz w tygodniu
    assert N.stage_of(25) == "adult"


async def _pet(couple_id):
    async with dbmod.sessionmaker()() as db:
        return (await db.execute(select(Pet).where(Pet.couple_id == couple_id))).scalar_one()


async def _shift_rested_on(couple_id, days):
    async with dbmod.sessionmaker()() as db:
        p = (await db.execute(select(Pet).where(Pet.couple_id == couple_id))).scalar_one()
        await db.execute(update(Pet).where(Pet.couple_id == couple_id).values(rested_on=p.rested_on - timedelta(days=days)))
        await db.commit()


async def test_rested_bonus_after_break_only(pair):
    a, b, _ = pair
    await adopt_pair(a, b)
    cid = uuid.UUID((await a.get("/couple"))["id"])
    await a.post("/pet/care", {"kind": "pet", "idem": idem(), "zone": "head"})
    p0 = await _pet(cid)
    assert p0.rested == 0 and p0.rested_on is not None
    # codzienna gra: wczorajsza opieka nie daje puli
    await _shift_rested_on(cid, 1)
    await a.post("/pet/care", {"kind": "pet", "idem": idem(), "zone": "head"})
    p1 = await _pet(cid)
    assert p1.rested == 0 and p1.care_xp == p0.care_xp + K.CARE["pet"]["xp"]
    # 4 dni przerwy → 3 pełne dni puli; kolejne czynności dostają podwójne XP, aż pula się skończy
    await _shift_rested_on(cid, 4)
    r = await a.post("/pet/care", {"kind": "play", "idem": idem(), "toy": "ball"})
    p2 = await _pet(cid)
    gain = K.CARE["play"]["xp"]
    assert p2.care_xp == p1.care_xp + 2 * gain
    assert p2.rested == 3 * K.REST_XP_PER_DAY - gain
    assert r["rested"] == p2.rested
    # duża przerwa: pula ma sufit
    await _shift_rested_on(cid, 30)
    await a.post("/pet/care", {"kind": "play", "idem": idem(), "toy": "ball"})
    assert (await _pet(cid)).rested == K.REST_XP_CAP - gain
