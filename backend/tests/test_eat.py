"""Gdzie jemy?: sesje dwóch osób, wyłącznie wzajemne TAK, limity, brak zgody na lokalizację, awaria i brak wyników."""
import uuid
from datetime import timedelta

import pytest
from sqlalchemy import func, select, update

from app import db as dbmod
from app.eat import providers as P
from app.eat import ranking as R
from app.routers import eat as E
from app.models import Job, Memory, Notification
from app.security import now
from app.worker import run_due

WAW = {"source": "gps", "lat": 52.2297, "lng": 21.0122, "label": "Warszawa"}


def idem():
    return uuid.uuid4().hex


@pytest.fixture(autouse=True)
def fixture_provider():
    P.set_provider(P.FixtureProvider())
    yield
    P.set_provider(None)


async def new_session(cl, **kw):
    body = {"center": WAW, "filters": {"radius_m": 5000}, "size": 10, "idem": idem()} | kw
    return await cl.post("/eat/sessions", body)


async def deck(cl, sid):
    return (await cl.get(f"/eat/sessions/{sid}/deck"))["cards"]


async def swipe_all(cl, sid, choose):
    out = []
    while True:
        cards = await deck(cl, sid)
        if not cards:
            return out
        for c in cards:
            r = await cl.post(f"/eat/sessions/{sid}/vote", {"place_id": c["id"], "choice": choose(c)})
            out.append(r)


def test_ranking_rules():
    assert R.bayes(5.0, 3) < R.bayes(4.8, 1000)
    a = R.order_for([str(i) for i in range(20)], "u1", "s")
    b = R.order_for([str(i) for i in range(20)], "u2", "s")
    assert sorted(a) == sorted(b) and a != b
    chains = [{"id": str(i), "name": f"McDonald's {i}", "cuisine": "burger", "_score": 5} for i in range(10)]
    local = [{"id": f"l{i}", "name": f"Bistro {i}", "cuisine": c, "_score": 4} for i, c in enumerate(["polish", "italian", "thai"] * 4)]
    sel = R.select(chains + local, 10, {}, {})
    assert sum(1 for p in sel if R.chain_key(p["name"])) == 1  # nie same sieciówki
    assert len({p["cuisine"] for p in sel}) >= 3
    assert R.budget_ok({"price_range": {"from": 40, "to": 60, "currency": "PLN"}}, 2, "PLN")
    assert not R.budget_ok({"price_range": {"from": 250, "to": 300, "currency": "PLN"}}, 1, "PLN")
    assert R.budget_ok({"price_level": None}, 0, "PLN")  # brak danych o cenie nie wyklucza
    p = {"periods": [{"open": {"day": 5, "hour": 18, "minute": 0}, "close": {"day": 6, "hour": 2, "minute": 0}}]}
    assert R.open_at(p, 6, 1) and not R.open_at(p, 6, 3) and R.open_at({}, 1, 1) is None


async def test_only_mutual_yes_is_revealed(pair):
    a, b, _ = pair
    cfg = await a.get("/eat/config")
    assert cfg["available"] and cfg["demo"] and cfg["sizes"] == [10] and cfg["left"] == 1 and cfg["period"] == "week"
    s = await new_session(a)
    sid = s["id"]
    assert s["status"] == "invited" and s["total"] == 10
    async with dbmod.sessionmaker()() as db:
        n = (await db.execute(select(func.count()).where(Notification.title_key == "eat_invite"))).scalar_one()
    assert n == 1
    cards = await deck(b, sid)
    assert sorted(c["id"] for c in cards[:5]) == sorted(c["id"] for c in (await deck(a, sid))[:5])  # ten sam zestaw, inna kolejność
    await swipe_all(a, sid, lambda c: "yes")
    st = await a.get(f"/eat/sessions/{sid}")
    assert st["my_done"] and not st["partner_done"] and st["matches"] == []
    likes = set()

    def b_choice(c):
        if len(likes) < 2:
            likes.add(c["id"])
            return "yes"
        return "no"
    rs = await swipe_all(b, sid, b_choice)
    assert sum(1 for r in rs if r["match"]) == 2
    st = await a.get(f"/eat/sessions/{sid}")
    assert {m["place"]["id"] for m in st["matches"]} == likes and st["partner_done"]
    assert "choice" not in str(st) and "no" not in [v for v in st.values() if isinstance(v, str)]


async def test_superlike_both_and_undo(pair):
    a, b, _ = pair
    sid = (await new_session(a))["id"]
    c1, c2 = (await deck(a, sid))[:2]
    await a.post(f"/eat/sessions/{sid}/vote", {"place_id": c1["id"], "choice": "super"})
    r = await b.post(f"/eat/sessions/{sid}/vote", {"place_id": c1["id"], "choice": "super"})
    assert r["match"]["super_both"]
    await a.post(f"/eat/sessions/{sid}/undo", expect=409)  # już dopasowane
    await a.post(f"/eat/sessions/{sid}/vote", {"place_id": c2["id"], "choice": "no"})
    u = await a.post(f"/eat/sessions/{sid}/undo")
    assert u["card"]["id"] == c2["id"]
    r = await a.post(f"/eat/sessions/{sid}/vote", {"place_id": c2["id"], "choice": "yes"})
    dup = await a.post(f"/eat/sessions/{sid}/vote", {"place_id": c2["id"], "choice": "yes"})
    assert dup["duplicate"]


async def test_free_limits_and_premium_gates(pair):
    a, b, _ = pair
    await a.post("/eat/sessions", {"center": WAW, "size": 20, "idem": idem()}, expect=402)
    await a.post("/eat/sessions", {"center": WAW, "filters": {"radius_m": 5000, "outdoor": True}, "size": 10, "idem": idem()}, expect=402)
    k = idem()
    s1 = await a.post("/eat/sessions", {"center": WAW, "size": 10, "idem": k})
    s1b = await a.post("/eat/sessions", {"center": WAW, "size": 10, "idem": k})  # podwójne kliknięcie
    assert s1["id"] == s1b["id"]
    assert (await a.get("/eat/config"))["left"] == 0  # darmowo: 1 sesja tygodniowo (wspólna dla pary)
    r = await b.http.post("/eat/sessions", json={"center": WAW, "size": 10, "idem": idem()}, headers=b.h())
    assert r.status_code == 402 and r.json()["detail"]["code"] == "eat_session_limit"
    await a.post("/premium/verify", {"platform": "ios", "receipt": "sandbox:premium_month:txE"})
    s = await a.post("/eat/sessions", {"center": WAW, "filters": {"radius_m": 10000}, "size": 40, "idem": idem()})
    assert s["total"] <= 10  # pula budowana partiami — reszta dopiero, gdy potrzebna
    await swipe_all(a, s["id"], lambda c: "no")
    st = await a.get(f"/eat/sessions/{s['id']}")
    assert st["total"] > 10
    adv = await a.post("/eat/sessions", {"center": WAW, "filters": {"radius_m": 10000, "outdoor": True}, "size": 20, "idem": idem()})
    assert adv["filters"]["outdoor"]
    cfg = await a.get("/eat/config")
    assert cfg["period"] == "month" and cfg["left"] == E.PREMIUM_PER_MONTH - 2
    for _ in range(cfg["left"]):
        await new_session(a)
    r = await a.http.post("/eat/sessions", json={"center": WAW, "size": 10, "idem": idem()}, headers=a.h())
    assert r.status_code == 429 and r.json()["detail"]["code"] == "eat_session_limit"  # Premium: bezpiecznik miesięczny


async def test_location_consent(pair):
    a, b, _ = pair
    await a.post("/eat/sessions", {"center": {"source": "partner"}, "size": 10, "idem": idem()}, expect=403)
    await a.post("/eat/sessions", {"center": {"source": "midpoint"}, "size": 10, "idem": idem()}, expect=403)
    await b.post("/distance", {"consent": True, "lat": 52.2, "lng": 21.0})
    await a.post("/eat/sessions", {"center": {"source": "midpoint"}, "size": 10, "idem": idem()}, expect=403)  # brak mojej zgody
    s = await a.post("/eat/sessions", {"center": {"source": "partner"}, "size": 10, "idem": idem()})
    assert s["center"]["source"] == "partner"
    await a.post("/distance", {"consent": True, "lat": 52.4, "lng": 21.2})
    assert (await a.get("/eat/config"))["locations"]["midpoint"]
    # bez GPS: miasto wpisane ręcznie
    g = await a.post("/eat/geocode", {"query": "Kraków"})
    assert round(g["lat"]) == 50


async def test_no_places_and_provider_outage_do_not_burn_quota(pair):
    a, _, _ = pair
    P.set_provider(P.FixtureProvider(per_query=0))
    r = await a.http.post("/eat/sessions", json={"center": WAW, "filters": {"radius_m": 1000}, "size": 10, "idem": idem()}, headers=a.h())
    assert r.status_code == 404 and r.json()["detail"]["code"] == "no_places" and r.json()["detail"]["suggest_radius"] == 3000
    f = P.FixtureProvider()
    f.fail = "unavailable"
    P.set_provider(f)
    r = await a.http.post("/eat/sessions", json={"center": WAW, "size": 10, "idem": idem()}, headers=a.h())
    assert r.status_code == 503 and r.json()["detail"]["code"] == "provider_unavailable"
    P.set_provider(P.FixtureProvider())
    assert (await a.get("/eat/config"))["left"] == 1


async def test_more_pool_expand_and_random_cuisine(pair):
    a, b, _ = pair
    sid = (await new_session(a, filters={"radius_m": 1000}))["id"]
    await swipe_all(a, sid, lambda c: "no")
    await swipe_all(b, sid, lambda c: "no")
    st = await a.get(f"/eat/sessions/{sid}")
    assert st["matches"] == [] and st["my_done"] and st["partner_done"]
    r = await a.post(f"/eat/sessions/{sid}/more", {"radius_m": 3000})
    assert r["added"] > 0 and r["filters"]["radius_m"] == 3000
    r = await b.post(f"/eat/sessions/{sid}/more", {"random_cuisine": True})
    assert r["cuisine"] in P.CUISINES
    assert (await a.get("/eat/config"))["left"] == 0  # jedna sesja mimo kolejnych pul


async def test_final_go_review_history_map(pair):
    a, b, c = pair
    sid = (await new_session(a))["id"]
    await swipe_all(a, sid, lambda c: "yes")
    picked = []

    def bc(card):
        if len(picked) < 3:
            picked.append(card["id"])
            return "yes"
        return "no"
    await swipe_all(b, sid, bc)
    await a.post(f"/eat/sessions/{sid}/final", {"mode": "duel"}, expect=402)
    st = await a.post(f"/eat/sessions/{sid}/final", {"mode": "random"})
    winner = st["final"]["winner"]
    assert winner in picked
    await c.get(f"/eat/sessions/{sid}", expect=404)
    await a.post(f"/eat/sessions/{sid}/go", {"place_id": "demo:nope"}, expect=409)
    g = await a.post(f"/eat/sessions/{sid}/go", {"place_id": winner})
    vid = g["visit"]["id"]
    assert g["visit"]["status"] == "planned" and g["session"]["status"] == "done"
    async with dbmod.sessionmaker()() as db:
        await db.execute(update(Job).where(Job.kind == "eat_review").values(run_at=now() - timedelta(minutes=1)))
        await db.commit()
    await run_due()
    async with dbmod.sessionmaker()() as db:
        assert (await db.execute(select(func.count()).where(Notification.title_key == "eat_review"))).scalar_one() == 2
        assert (await db.execute(select(func.count()).select_from(Memory))).scalar_one() == 0  # samo „jedziemy” to nie wizyta
    v = await a.post(f"/eat/visits/{vid}/review", {"rating": 5, "comment": "pyszne", "dish": "pierogi", "want_back": True})
    assert v["status"] == "visited" and v["my_review"]["rating"] == 5 and v["rating_avg"] is None
    vb = (await b.get("/eat/visits"))["items"][0]
    assert vb["partner_reviewed"] and vb["my_review"] is None and "pyszne" not in str(vb)  # prywatna ocena
    await b.post(f"/eat/visits/{vid}/review", {"rating": 3})
    vb = (await b.get("/eat/visits"))["items"][0]
    assert vb["rating_avg"] == 4.0
    pins = (await a.get("/space/map"))["pins"]
    assert len(pins) == 1
    stt = await a.get("/eat/stats")
    assert stt["visited"] == 1 and stt["matches"] == 3 and stt["best"]["rating"] == 4.0 and stt["cities"] == 1
    tl = await a.get("/space/timeline")
    assert any(i.get("title") for y in tl["years"] for i in y["items"])


async def test_duel_premium(pair):
    a, b, _ = pair
    await a.post("/premium/verify", {"platform": "ios", "receipt": "sandbox:premium_month:txD"})
    sid = (await new_session(a))["id"]
    await swipe_all(a, sid, lambda c: "yes")
    await swipe_all(b, sid, lambda c: "yes")
    st = await a.post(f"/eat/sessions/{sid}/final", {"mode": "duel"})
    d = st["duel"]
    await a.post(f"/eat/sessions/{sid}/duel", {"place_id": d["a"]})
    st = await a.get(f"/eat/sessions/{sid}")
    assert st["duel"]["voted"] and not st["duel"]["winner"]
    assert not (await b.get(f"/eat/sessions/{sid}"))["duel"]["voted"]
    st = await b.post(f"/eat/sessions/{sid}/duel", {"place_id": d["b"]})
    assert st["duel"]["winner"] == d["a"] and st["duel"]["agreed"] is False


async def test_disconnect_cancels_and_expiry_strips_content(pair, monkeypatch):
    a, b, _ = pair
    monkeypatch.setattr(E, "FREE_PER_WEEK", 2)
    sid = (await new_session(a))["id"]
    async with dbmod.sessionmaker()() as db:
        await db.execute(update(Job).where(Job.kind == "eat_expire").values(run_at=now() - timedelta(minutes=1)))
        await db.commit()
    await run_due()
    from app.models import EatSession

    async with dbmod.sessionmaker()() as db:
        s = (await db.execute(select(EatSession))).scalar_one()
        assert s.status == "expired" and all(set(p) == {"id"} for p in s.pool)
    sid2 = (await new_session(b))["id"]
    await a.post("/couple/disconnect")
    async with dbmod.sessionmaker()() as db:
        s = await db.get(EatSession, uuid.UUID(sid2))
        assert s.status == "cancelled" and s.pool == []
    assert sid


async def test_google_adapter_field_mask_key_and_errors():
    """Bez sieci i bez kosztów: podstawiony transport HTTP. Klucz tylko w nagłówku, maski pól, mapowanie błędów, licznik."""
    import httpx

    from app.models import ApiUsage

    seen = []

    def handler(req: httpx.Request):
        seen.append(req)
        if "fail" in req.url.path:
            return httpx.Response(503)
        if req.url.path.endswith(":searchText"):
            return httpx.Response(200, json={"places": [{
                "id": "ChIJ1", "displayName": {"text": "Bar Mleczny"}, "primaryType": "polish_restaurant", "types": ["restaurant"],
                "location": {"latitude": 52.23, "longitude": 21.01}, "rating": 4.6, "userRatingCount": 812,
                "priceLevel": "PRICE_LEVEL_INEXPENSIVE", "photos": [{"name": "places/ChIJ1/photos/AB", "authorAttributions": [
                    {"displayName": "Jan", "uri": "https://maps.google.com/contrib/1"}]}], "businessStatus": "OPERATIONAL"}],
                "nextPageToken": "tok2"})
        if req.url.path.endswith("/media"):
            return httpx.Response(200, json={"photoUri": "https://lh3.googleusercontent.com/x"})
        return httpx.Response(429)

    g = P.GooglePlacesProvider("SECRET", httpx.AsyncClient(transport=httpx.MockTransport(handler)))
    async with dbmod.sessionmaker()() as db:
        area = P.Area(52.23, 21.01, "Warszawa", 3000)
        places, tok = await g.search(db, area, "restaurant", "polish", {"lang": "pl", "min_rating": 4.3, "price_levels": [1, 2]}, None)
        assert tok == "tok2" and places[0].name == "Bar Mleczny" and places[0].price_level == 1
        assert places[0].photos[0]["authors"][0]["name"] == "Jan"
        req = seen[0]
        assert req.headers["X-Goog-Api-Key"] == "SECRET" and "SECRET" not in str(req.url)
        assert "places.rating" in req.headers["X-Goog-FieldMask"] and "reviews" not in req.headers["X-Goog-FieldMask"]
        import json as _j

        body = _j.loads(req.content)
        assert body["minRating"] == 4.0 and body["locationBias"]["circle"]["radius"] == 3000
        assert await g.photo_url(db, "places/ChIJ1/photos/AB", 800) == "https://lh3.googleusercontent.com/x"
        assert await g.photo_url(db, "https://evil/x", 800) is None
        with pytest.raises(P.ProviderError) as e:
            await g.details(db, "x", "pl")
        assert e.value.code == "rate_limited"
        await db.commit()
        rows = (await db.execute(select(ApiUsage))).scalars().all()
        assert {r.sku: r.calls for r in rows} == {"search_enterprise": 1, "photo": 1, "details_enterprise_atmosphere": 1}


async def test_global_daily_cap(monkeypatch):
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "places_daily_call_cap", 1)
    async with dbmod.sessionmaker()() as db:
        await P.count_call(db, "google", "x")
        with pytest.raises(P.ProviderError):
            await P.count_call(db, "google", "x")
