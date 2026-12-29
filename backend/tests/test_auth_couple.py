from datetime import date

from tests.conftest import Client, signup


async def test_email_login_and_refresh_rotation(http):
    a = await signup(http)
    me = await a.get("/me")
    assert me["user"]["name"] == "Ania" and me["couple_id"] is None
    r = await a.post("/auth/refresh", {"refresh": a.refresh})
    await a.post("/auth/refresh", {"refresh": a.refresh}, expect=401)  # rotacja: stary token nieważny
    assert r["access"]


async def test_bad_code_attempts(http):
    from app.routers.auth import dev_outbox

    c = Client(http)
    await c.post("/auth/email/start", {"email": "x@example.com"})
    for _ in range(5):
        await c.post("/auth/email/verify", {"email": "x@example.com", "code": "000000" if dev_outbox["x@example.com"] != "000000" else "111111"}, expect=400)
    await c.post("/auth/email/verify", {"email": "x@example.com", "code": dev_outbox["x@example.com"]}, expect=429)


async def test_provider_dev_tokens(http):
    c = Client(http)
    t = await c.post("/auth/apple", {"id_token": "dev:apple-sub-1:a@example.com", "locale": "en"})
    assert t["new_user"] is True
    t2 = await c.post("/auth/apple", {"id_token": "dev:apple-sub-1:a@example.com"})
    assert t2["new_user"] is False and t2["user"]["id"] == t["user"]["id"]  # ponowna instalacja = to samo konto
    await c.post("/auth/google", {"id_token": "garbage"}, expect=401)


async def test_pairing_flow(http):
    a = await signup(http, name="Wojtek")
    b = await signup(http, name="Ola")
    inv = await a.post("/couple/invite")
    assert len(inv["code"]) == 6 and inv["link"].startswith("https://")
    pre = await b.post("/couple/join/preview", {"code": inv["code"].lower()})
    assert pre["inviter"]["name"] == "Wojtek"
    await a.post("/couple/join", {"code": inv["code"]}, expect=400)  # własny kod
    cp = await b.post("/couple/join", {"code": inv["code"]})
    assert cp["partner"]["name"] == "Wojtek"
    await b.post("/couple/join", {"code": inv["code"]}, expect=410)  # zużyty
    ca = await a.get("/couple")
    assert ca["partner"]["name"] == "Ola" and ca["id"] == cp["id"]


async def test_link_token_and_expiry(http):
    from datetime import timedelta

    from sqlalchemy import update

    from app import db as dbmod
    from app.models import PairInvite
    from app.security import now

    a = await signup(http)
    b = await signup(http)
    inv = await a.post("/couple/invite")
    async with dbmod.sessionmaker()() as s:
        await s.execute(update(PairInvite).values(expires_at=now() - timedelta(seconds=1)))
        await s.commit()
    await b.post("/couple/join", {"token": inv["link"]}, expect=410)
    inv2 = await a.post("/couple/invite")  # nowy kod unieważnia stary
    await b.post("/couple/join", {"token": inv["link"]}, expect=410)
    await b.post("/couple/join", {"token": inv2["link"]})


async def test_third_person_cannot_join_full_couple(pair, http):
    a, b, c = pair
    inv = await a.post("/couple/invite", expect=409)  # już w parze
    d = await signup(http)
    await d.get("/couple", expect=409)


async def test_counter_and_patch(pair):
    a, b, _ = pair
    await a.patch("/couple", {"relationship_start": "2099-01-01"}, expect=400)
    cp = await a.patch("/couple", {"relationship_start": "2025-01-31", "counter_mode": "ymd"})
    assert cp["together"]["days"] >= 0 and cp["counter_mode"] == "ymd"


def test_together_math():
    from app.routers.couple import together

    assert together(date(2024, 1, 31), date(2024, 2, 29)) == {"days": 29, "y": 0, "m": 1, "d": 0}  # koniec miesiąca przycięty
    assert together(date(2024, 1, 31), date(2024, 3, 1)) == {"days": 30, "y": 0, "m": 1, "d": 1}
    assert together(date(2020, 2, 29), date(2021, 2, 28)) == {"days": 365, "y": 1, "m": 0, "d": 0}
    assert together(date(2025, 12, 5), date(2027, 2, 14)) == {"days": 436, "y": 1, "m": 2, "d": 9}
    assert together(None, date(2025, 1, 1)) == {"days": None}


async def test_disconnect_new_couple_inherits_nothing(pair, http):
    a, b, _ = pair
    old = (await a.get("/couple"))["id"]
    await a.patch("/couple", {"relationship_start": "2024-05-05"})
    await b.post("/couple/disconnect")
    await a.get("/couple", expect=409)
    inv = await a.post("/couple/invite")
    n = await signup(http)
    cp = await n.post("/couple/join", {"code": inv["code"]})
    assert cp["id"] != old and cp["relationship_start"] is None


async def test_block_and_report(pair):
    a, b, _ = pair
    await a.post("/couple/block", {"report": True, "reason": "harassment"})
    await b.get("/couple", expect=409)
    inv = await b.post("/couple/invite")
    await a.post("/couple/join", {"code": inv["code"]}, expect=403)


async def test_solo_mode(http):
    a = await signup(http)
    cp = await a.post("/couple/start")
    assert cp["partner"] is None
    await a.post("/games", {"mode": "who"}, expect=409)  # gra wymaga partnera


async def test_demo_accounts(http):
    c = Client(http)
    t = await c.post("/auth/demo", {"who": "wojtek"})
    c.token = t["access"]
    cp = await c.get("/couple")
    assert cp["partner"]["name"] == "Ola"
