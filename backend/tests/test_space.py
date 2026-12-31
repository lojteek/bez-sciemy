import io
import uuid
from datetime import UTC, date, datetime, timedelta

from PIL import Image
from sqlalchemy import select, update

from app import db as dbmod
from app.models import CalendarEvent, Job, Letter
from app.routers.space import occurrences


def idem():
    return uuid.uuid4().hex


def jpeg() -> bytes:
    b = io.BytesIO()
    Image.new("RGB", (64, 64), (200, 40, 30)).save(b, "JPEG")
    return b.getvalue()


async def upload(cl, kind="photo"):
    data, mime = (jpeg(), "image/jpeg") if kind == "photo" else (b"\x00\x00\x00 ftypM4A " + b"0" * 100, "audio/mp4")
    r = await cl.http.post("/media", headers=cl.h(), files={"file": ("f", data, mime)}, data={"kind": kind})
    assert r.status_code == 200, r.text
    return r.json()["id"]


async def premium(cl, tx="t1"):
    await cl.post("/premium/verify", {"platform": "ios", "receipt": f"sandbox:premium_year:{tx}"})


async def test_memories_albums_map_timeline_search(pair):
    a, b, c = pair
    mid = await upload(a)
    m = await a.post("/space/memories", {"title": "Pierwsza randka", "day": "2025-12-01", "album": "Początki", "media_id": mid,
                                         "milestone": True, "place_label": "Kraków", "lat": 50.06, "lng": 19.94})
    await b.post("/space/memories", {"title": "Morze", "day": "2026-07-10", "album": "Wakacje"})
    assert len((await b.get("/space/memories"))["items"]) == 2
    assert {x["name"] for x in (await a.get("/space/albums"))["albums"]} == {"Początki", "Wakacje"}
    pins = (await b.get("/space/map"))["pins"]
    assert len(pins) == 1 and pins[0]["place"] == "Kraków"
    tl = await a.get("/space/timeline")
    assert [y["year"] for y in tl["years"]] == ["2026", "2025"]
    assert (await a.get("/space/search", params={"q": "krak"}))["results"][0]["title"] == "Pierwsza randka"
    # obca osoba nie widzi ani nie edytuje
    await c.patch(f"/space/memories/{m['id']}", {"title": "x"}, expect=404)
    # cudzy plik nie może zostać podpięty
    other = await upload(c)
    await a.post("/space/memories", {"title": "z", "day": "2026-01-01", "media_id": other}, expect=404)
    await b.patch(f"/space/memories/{m['id']}", {"clear_place": True})
    assert (await a.get("/space/map"))["pins"] == []


def test_occurrences_edge_cases():
    leap = CalendarEvent(day=date(2024, 2, 29), repeat="yearly")
    assert occurrences(leap, date(2025, 1, 1), date(2025, 12, 31)) == [date(2025, 2, 28)]
    assert occurrences(leap, date(2028, 1, 1), date(2028, 12, 31)) == [date(2028, 2, 29)]
    m31 = CalendarEvent(day=date(2026, 1, 31), repeat="monthly")
    assert occurrences(m31, date(2026, 2, 1), date(2026, 4, 30)) == [date(2026, 2, 28), date(2026, 3, 31), date(2026, 4, 30)]
    wk = CalendarEvent(day=date(2026, 12, 1), repeat="weekly")
    assert occurrences(wk, date(2026, 12, 9), date(2026, 12, 22)) == [date(2026, 12, 15), date(2026, 12, 22)]
    once = CalendarEvent(day=date(2026, 5, 5), repeat="none")
    assert occurrences(once, date(2026, 6, 1), date(2026, 7, 1)) == []


async def test_calendar_reminder_job_and_virtual_events(pair):
    a, b, _ = pair
    await a.patch("/me", {"birthday": "1995-03-10"})
    await a.patch("/couple", {"relationship_start": "2024-03-20"})
    d = (date.today() + timedelta(days=10)).isoformat()
    e = await a.post("/space/calendar", {"title": "Wyjazd", "kind": "trip", "day": d, "remind_days": 2})
    async with dbmod.sessionmaker()() as s:
        jobs = (await s.execute(select(Job).where(Job.kind == "reminder"))).scalars().all()
        assert len(jobs) == 1 and jobs[0].payload["event_id"] == e["id"]
    items = (await b.get("/space/calendar", params={"from": f"{date.today().year}-01-01", "to": f"{date.today().year}-12-31"}))["items"]
    kinds = {i["kind"] for i in items}
    assert {"birthday", "anniversary"} <= kinds
    await a.patch(f"/space/calendar/{e['id']}", {"remind_days": None})
    async with dbmod.sessionmaker()() as s:
        assert (await s.execute(select(Job).where(Job.kind == "reminder", Job.status == "queued"))).scalars().all() == []
    await b.delete(f"/space/calendar/{e['id']}")
    await a.get("/space/calendar", params={"from": "2020-01-01", "to": "2030-01-01"}, expect=400)


async def test_gift_purchase_is_hidden_from_wisher(pair):
    a, b, _ = pair
    g = await a.post("/space/lists/gift", {"title": "Aparat"})
    await a.patch(f"/space/lists/item/{g['id']}", {"bought": True}, expect=400)  # nie można „kupić” sobie
    r = await b.patch(f"/space/lists/item/{g['id']}", {"bought": True})
    assert r["bought"] and r["bought_by_me"]
    mine = (await a.get("/space/lists/gift"))["items"][0]
    assert "bought" not in mine and "bought_by_me" not in mine
    await b.delete(f"/space/lists/item/{g['id']}", expect=403)


async def test_coupons_and_dreams(pair):
    a, b, _ = pair
    cp = await a.post("/space/lists/coupon", {"title": "Masaż 20 min"})
    assert cp["to_id"] == b.id
    await a.post(f"/space/lists/item/{cp['id']}/redeem", expect=403)
    r = await b.post(f"/space/lists/item/{cp['id']}/redeem")
    assert r["status"] == "redeemed"
    assert (await b.post(f"/space/lists/item/{cp['id']}/redeem"))["status"] == "redeemed"  # idempotentnie
    d = await b.post("/space/lists/dream", {"title": "Islandia"})
    r = await a.patch(f"/space/lists/item/{d['id']}", {"progress": 100})
    assert r["status"] == "done"


async def test_piggy_goals_and_split_balance(pair):
    a, b, _ = pair
    g = await a.post("/space/piggy/goals", {"title": "Wakacje", "target_minor": 100000})
    k = idem()
    await a.post("/space/piggy/entries", {"kind": "deposit", "amount_minor": 25000, "goal_id": g["id"], "idem": k})
    assert (await a.post("/space/piggy/entries", {"kind": "deposit", "amount_minor": 25000, "goal_id": g["id"], "idem": k}))["duplicate"]
    await b.post("/space/piggy/entries", {"kind": "expense", "amount_minor": 10000, "title": "Kolacja", "idem": idem()})
    await a.post("/space/piggy/entries", {"kind": "expense", "amount_minor": 3000, "idem": idem(), "split": {a.id: 100}})
    await a.post("/space/piggy/entries", {"kind": "expense", "amount_minor": 1, "idem": idem(), "split": {a.id: 50}}, expect=422)
    p = await b.get("/space/piggy")
    assert p["goals"][0]["saved_minor"] == 25000 and p["goals"][0]["progress"] == 25
    bal = p["balance"]["PLN"]
    assert bal[b.id] == 5000 and bal[a.id] == -5000  # B zapłacił za wspólną kolację; wydatek A tylko dla A
    await a.post("/space/piggy/entries", {"kind": "deposit", "amount_minor": 1, "goal_id": g["id"], "currency": "EUR", "idem": idem()}, expect=400)


async def test_manual(pair):
    a, b, _ = pair
    await a.req("PUT", "/space/manual", 200, json={"fields": {"comfort": "Herbata i koc", "stress": "Daj mi chwilę"}})
    await a.req("PUT", "/space/manual", 422, json={"fields": {"password": "x"}})
    m = await b.get("/space/manual")
    assert m["partner"]["comfort"] == "Herbata i koc" and m["me"] == {}


async def test_open_when_letters_are_sealed_until_opened(pair):
    a, b, _ = pair
    x = await a.post("/space/letters", {"kind": "open_when", "occasion": "Gdy tęsknisz", "body": "Pamiętaj o morzu"})
    seen = (await b.get("/space/letters"))["items"][0]
    assert seen["sealed"] and "body" not in seen and seen["occasion"] == "Gdy tęsknisz"
    # zapieczętowanej treści nie da się wyszukać
    assert (await b.get("/space/search", params={"q": "morzu"}))["results"] == []
    opened = await b.post(f"/space/letters/{x['id']}/open")
    assert opened["body"] == "Pamiętaj o morzu" and opened["opened_at"]
    assert (await a.get("/space/letters"))["items"][0]["opened_at"]
    await b.delete(f"/space/letters/{x['id']}", expect=403)


async def test_time_capsule_locked_for_both_and_free_limit(pair):
    a, b, _ = pair
    soon = (datetime.now(UTC) + timedelta(minutes=10)).isoformat()
    await a.post("/space/letters", {"kind": "capsule", "body": "Za rok", "deliver_at": soon}, expect=400)
    later = (datetime.now(UTC) + timedelta(days=365)).isoformat()
    cap = await a.post("/space/letters", {"kind": "capsule", "body": "Za rok", "deliver_at": later})
    assert cap["locked"] and "body" not in cap  # także autor nie podgląda
    await b.post(f"/space/letters/{cap['id']}/open", expect=423)
    await b.post("/space/letters", {"kind": "capsule", "body": "Druga", "deliver_at": later}, expect=402)
    await premium(a)
    await b.post("/space/letters", {"kind": "capsule", "body": "Druga", "deliver_at": later})  # Premium kupującego obejmuje parę
    async with dbmod.sessionmaker()() as s:
        await s.execute(update(Letter).where(Letter.id == uuid.UUID(cap["id"])).values(deliver_at=datetime.now(UTC) - timedelta(seconds=1)))
        await s.commit()
    opened = await b.post(f"/space/letters/{cap['id']}/open")
    assert opened["body"] == "Za rok"


async def test_voice_requires_own_audio(pair):
    a, b, c = pair
    await a.post("/space/letters", {"kind": "voice"}, expect=400)
    aud = await upload(a, "audio")
    v = await a.post("/space/letters", {"kind": "voice", "occasion": "Dobranoc", "media_id": aud})
    assert v["audio"]
    photo = await upload(a)
    await a.post("/space/letters", {"kind": "voice", "media_id": photo}, expect=404)


async def test_canvas_seq_idem_undo_clear(pair):
    a, b, _ = pair
    k = idem()
    s1 = await a.post("/space/canvas/main", {"pts": [0.1, 0.1, 0.2, 0.2], "idem": k})
    again = await a.post("/space/canvas/main", {"pts": [0.1, 0.1, 0.2, 0.2], "idem": k})
    assert s1["seq"] == again["seq"] == 1
    s2 = await b.post("/space/canvas/main", {"pts": [0.5, 0.5, 0.6, 0.6], "c": "#FF402D", "idem": idem()})
    assert s2["seq"] == 2
    await a.post("/space/canvas/main", {"pts": [1.5, 0.1], "idem": idem()}, expect=422)
    assert (await a.post("/space/canvas/main/undo"))["seq"] == 1
    cv = await b.get("/space/canvas/main")
    assert [s["undone"] for s in cv["strokes"]] == [True, False]
    assert len((await b.get("/space/canvas/main", params={"after": 1}))["strokes"]) == 1
    await b.post("/space/canvas/main/clear")
    assert (await a.get("/space/canvas/main"))["strokes"] == []


async def test_secret_photo_original_only_after_unlock(pair):
    a, b, c = pair
    mid = await upload(a)
    s = await a.post("/space/secret", {"media_id": mid, "task": "Zrób mi herbatę"})
    assert s["photo"] and s["preview"]
    seen = (await b.get("/space/secret"))["items"][0]
    assert seen["preview"] and "photo" not in seen
    await b.get(f"/media/{mid}", expect=404)  # oryginał niedostępny przez API plików
    await b.post(f"/space/secret/{s['id']}/unlock", expect=400)  # tylko nadawca odblokowuje
    await b.post(f"/space/secret/{s['id']}/claim")
    await a.post(f"/space/secret/{s['id']}/unlock")
    assert (await b.get("/space/secret"))["items"][0]["photo"]
    await a.post(f"/space/secret/{s['id']}/delete")
    assert (await b.get("/space/secret"))["items"] == []
    assert (await c.get("/space/secret"))["items"] == []


async def test_overview_counts(pair):
    a, b, _ = pair
    await a.post("/space/lists/coupon", {"title": "Śniadanie"})
    await a.post("/space/letters", {"kind": "note", "body": "Hej"})
    o = await b.get("/space")
    assert o["coupons"] == 1 and o["letters_unread"] == 1


# ---------- widżety ----------
async def test_widgets_free_limits_and_snapshot_privacy(pair):
    a, b, _ = pair
    cat = await a.get("/widgets/catalog")
    # 3 klasyczne + 5 podstawowych z nowych funkcji (Myślę o Tobie, ogródek) w planie darmowym
    assert sum(1 for k in cat["kinds"] if not k["locked"]) == 10  # + zwierzak i humor zwierzaka (E8)
    await a.post("/widgets", {"kind": "counter", "config": {"bg": "tomato", "size": "small", "names": True}})
    await a.post("/widgets", {"kind": "photo"}, expect=402)
    await a.post("/widgets", {"kind": "counter", "config": {"bg": "neon"}}, expect=422)
    await a.post("/widgets", {"kind": "question", "config": {"size": "lock"}}, expect=400)
    await b.post("/daily/question", {"text": "sekretna odpowiedź B"})
    snap = await a.get("/widgets/snapshot")
    assert "sekretna" not in str(snap)  # odpowiedź partnera nie trafia do widżetu przed odkryciem
    assert snap["question"]["partner_answered"] is True
    assert snap["photo"] is None and snap["drawing"] is None
    await b.post("/widgets/battery", {"level": 30})
    assert (await a.get("/widgets/snapshot"))["battery"]["partner"]["level"] == 30
    await premium(b, "w2")
    assert (await a.get("/widgets/catalog"))["premium"]
    await a.post("/widgets", {"kind": "photo"})
    assert len((await a.get("/widgets"))["items"]) == 2
    assert (await b.get("/widgets"))["items"] == []


# ---------- randki ----------
async def test_date_generator_limits_and_save(pair):
    a, b, _ = pair
    f = await a.get("/dates/filters")
    assert f["draws_left"] == 3
    seen = []
    for _ in range(3):
        r = await a.post("/dates/draw", {"place": "home"})
        assert "home" in r["card"]["tags"] or "out" not in r["card"]["tags"]
        seen.append(r["card"]["id"])
    assert (await b.get("/dates/filters"))["draws_left"] == 0  # limit wspólny dla pary
    await b.post("/dates/draw", {}, expect=402)
    await a.post("/dates/save", {"card_id": seen[0], "to": "later"})
    await a.post("/dates/save", {"card_id": seen[0], "to": "calendar"}, expect=400)
    await a.post("/dates/save", {"card_id": seen[0], "to": "calendar", "day": "2027-02-14", "time": "19:00"})
    assert (await b.get("/space/lists/later"))["items"]
    await premium(a, "d1")
    assert (await a.post("/dates/draw", {"budget": "free"}))["draws_left"] is None


# ---------- prywatność ----------
async def test_export_excludes_private_by_default_and_never_partner(pair):
    a, b, _ = pair
    await a.post("/daily/question", {"text": "moja prywatna A"})
    await b.post("/daily/question", {"text": "prywatna B"})
    await a.req("PUT", "/space/manual", 200, json={"fields": {"comfort": "koc"}})
    e = await a.get("/privacy/export")
    assert "moja prywatna A" not in str(e) and "koc" not in str(e) and "prywatna B" not in str(e)
    e2 = await a.get("/privacy/export", params={"include_private": True})
    assert "moja prywatna A" in str(e2) and "koc" in str(e2) and "prywatna B" not in str(e2)


async def test_delete_account_ends_couple_and_revokes(pair):
    a, b, _ = pair
    await a.post("/mood", {"expression": "joy", "message": "tajne"})
    await a.post("/privacy/delete-account", {"confirm": "nope"}, expect=400)
    await a.post("/privacy/delete-account", {"confirm": "DELETE"})
    await a.get("/me", expect=401)
    await b.post("/auth/refresh", {"refresh": a.refresh}, expect=401)
    assert (await b.get("/couple", expect=409))
    assert "tajne" not in str(await b.get("/privacy/export", params={"include_private": True}))


# ---------- statystyki ----------
async def test_stats_summary_numbers_only(pair):
    a, b, _ = pair
    await a.post("/reactions", {"kind": "kiss", "idem": idem()})
    await a.post("/space/memories", {"title": "Dziś", "day": date.today().isoformat(), "milestone": True})
    s = await b.get("/stats/summary", params={"period": "month"})
    assert s["reactions"][a.id]["kiss"] == 1 and s["memories"] == 1
    assert s["highlights"][0]["title"] == "Dziś"
    assert s["active_days"]["of"] >= 1
    await b.get("/stats/summary", params={"period": "month", "at": "2099-01"}, expect=400)
    await b.get("/stats/summary", params={"period": "week"}, expect=422)
    o = await a.get("/stats")
    assert "streak" in o and "level" in o


# ---------- worker ----------
async def test_worker_delivers_capsule_and_rolls_reminders(pair):
    from app.adapters.push import sent
    from app.worker import run_due

    a, b, _ = pair
    later = (datetime.now(UTC) + timedelta(days=30)).isoformat()
    await a.post("/space/letters", {"kind": "capsule", "body": "Tajemnica", "deliver_at": later})
    e = await a.post("/space/calendar", {"title": "Rocznica", "kind": "anniversary", "day": (date.today() + timedelta(days=5)).isoformat(),
                                        "repeat": "yearly", "remind_days": 1})
    assert await run_due() == 0
    async with dbmod.sessionmaker()() as s:
        await s.execute(update(Job).values(run_at=datetime.now(UTC) - timedelta(seconds=1)))
        await s.commit()
    sent.clear()
    assert await run_due() == 2
    assert all("Tajemnica" not in p["body"] for p in sent)
    async with dbmod.sessionmaker()() as s:
        nxt = (await s.execute(select(Job).where(Job.kind == "reminder", Job.status == "queued"))).scalars().all()
        assert len(nxt) == 1 and nxt[0].payload["event_id"] == e["id"]
        assert nxt[0].payload["on"][:4] == str(date.today().year + 1) or (date.today() + timedelta(days=5)).year > date.today().year


async def test_date_plan_budget_rain_and_swap(pair):
    a, b, _ = pair
    p = await a.post("/dates/plan", {"hours": 4, "place": "out", "budget": "50-150", "start": "17:30"})
    assert [i["slot"] for i in p["items"]] == ["start", "main", "food", "end"]
    assert p["items"][0]["start"] == "17:30" and p["cost"]["estimate"] and p["cost"]["max"] <= 150
    assert all(i["place"] == "out" for i in p["items"])
    for r in p["rain_plan"]:
        assert not r["outdoor"] and p["items"][r["replaces"]]["outdoor"]
    rainy = await a.post("/dates/plan", {"hours": 2, "weather": "rain", "budget": "none"})
    assert not any(i["outdoor"] for i in rainy["items"])
    ids = [i["id"] for i in p["items"]]
    sw = await a.post("/dates/plan/swap", {"hours": 4, "place": "out", "budget": "none", "current": ids, "idx": 1})
    new = [i["id"] for i in sw["items"]]
    assert new[0] == ids[0] and new[2:] == ids[2:] and new[1] != ids[1]
    await a.post("/dates/plan", {"budget": "custom"}, expect=422)
    third = await b.post("/dates/plan", {"budget": "custom", "budget_max": 0, "place": "home", "hours": 2})
    assert third["draws_left"] == 0 and third["cost"]["max"] == 0  # limit wspólny dla pary, swap go nie zużywa
    await a.post("/dates/plan", {}, expect=402)
