import uuid
from datetime import timedelta

from sqlalchemy import update

from app import db as dbmod
from app.adapters.push import sent
from app.models import Mood, PhotoDuet
from app.security import now


def idem():
    return uuid.uuid4().hex


async def test_mood_live_expiry_and_clear(pair):
    a, b, _ = pair
    await a.post("/mood", {"expression": "nope"}, expect=400)
    m = await a.post("/mood", {"expression": "joy", "message": "kawa!", "need": "hug", "hours": 3})
    assert m["active"]
    seen = await b.get("/mood")
    assert seen["partner"]["expression"] == "joy" and seen["partner"]["message"] == "kawa!"
    async with dbmod.sessionmaker()() as s:
        await s.execute(update(Mood).values(expires_at=now() - timedelta(minutes=1)))
        await s.commit()
    seen = await b.get("/mood")
    assert seen["partner"]["active"] is False and seen["partner"]["message"] == ""  # stary stan nie jest „aktualny”
    await a.post("/mood", {"expression": "calm"})
    await a.delete("/mood")
    assert (await b.get("/mood"))["partner"]["active"] is False
    assert len((await a.get("/mood"))["expressions"]) == 20


async def test_reactions_limit_hold_idem_and_safe_push(pair):
    a, b, _ = pair
    sent.clear()
    k = idem()
    await a.post("/reactions", {"kind": "kiss", "idem": k})
    await a.post("/reactions", {"kind": "kiss", "idem": k})  # powtórka
    assert len((await b.get("/reactions"))["items"]) == 1
    await a.post("/reactions", {"kind": "miss", "idem": idem(), "hold_ms": 100}, expect=400)
    await a.post("/reactions", {"kind": "miss", "idem": idem(), "hold_ms": 1200})
    assert all("kiss" not in p["body"].lower() and "buziak" not in p["body"].lower() for p in sent)
    assert any(p["link"] == "/today" for p in sent)
    # cisza nocna: brak push, ale skrzynka zapisana
    await b.patch("/me", {"notif": {"quiet_from": 0, "quiet_to": 24 if False else 23, "muted": ["reaction"]}})
    n = len(sent)
    await a.post("/reactions", {"kind": "heart", "idem": idem()})
    assert len(sent) == n


async def test_reaction_rate_limit(pair, monkeypatch):
    a, b, _ = pair
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "reaction_limit_per_hour", 3)
    for _ in range(3):
        await a.post("/reactions", {"kind": "heart", "idem": idem()})
    await a.post("/reactions", {"kind": "heart", "idem": idem()}, expect=429)


async def test_daily_question_async_reveal(pair):
    a, b, _ = pair
    qa = await a.get("/daily/question")
    qb = await b.get("/daily/question")
    assert qa["card"]["id"] == qb["card"]["id"] and qa["state"] == "open"
    w = await a.post("/daily/question", {"text": "Twój taniec w kuchni"})
    assert w["state"] == "waiting" and "partner" not in w
    sb = await b.get("/daily/question")
    assert sb["partner_answered"] and "partner" not in sb  # nie widać przed własną odpowiedzią
    r = await b.post("/daily/question", {"text": "Jak śpiewasz"})
    assert r["state"] == "reveal" and r["partner"]["text"] == "Twój taniec w kuchni"
    hist = await a.get("/daily/history/question")
    assert len(hist["items"]) == 1


async def test_today_dashboard(pair):
    a, b, _ = pair
    await a.patch("/couple", {"relationship_start": "2025-12-05"})
    t = await a.get("/today")
    assert t["couple"]["together"]["days"] > 0
    assert t["question"]["state"] == "open" and t["limits"]["rounds_left"] == 5
    assert t["next_event"]["kind"] == "anniversary"


async def test_streak_requires_both(pair):
    a, b, _ = pair
    await a.post("/mood", {"expression": "joy"})
    assert (await a.get("/today"))["streak"]["current"] == 0
    await b.post("/mood", {"expression": "calm"})
    assert (await a.get("/today"))["streak"]["current"] == 1


async def test_challenge30_pause_resume(pair):
    a, b, _ = pair
    await a.post("/challenge30/start")
    await a.post("/challenge30/start", expect=409)
    r = await a.post("/challenge30/done")
    assert r["challenge"]["done_days"] == [1]
    await b.post("/challenge30/done")  # druga osoba — bez podwójnego naliczania
    assert (await a.get("/challenge30"))["challenge"]["done_days"] == [1]
    await a.post("/challenge30/pause")
    assert (await b.get("/challenge30"))["challenge"]["status"] == "paused"
    await b.post("/challenge30/resume")


async def test_mission_hidden_until_both_guess(pair, monkeypatch):
    a, b, _ = pair
    ma = await a.get("/mission")
    mb = await b.get("/mission")
    assert ma["my_mission"]["id"] != mb["my_mission"]["id"]
    from app.deps import Ctx

    class Late:
        hour = 21

    monkeypatch.setattr(Ctx, "local_now", lambda self: Late())
    ma = await a.get("/mission")
    assert any(o["id"] == mb["my_mission"]["id"] for o in ma["guess_options"])
    assert "reveal" not in ma
    await a.post("/mission", {"act": "guess", "card_id": mb["my_mission"]["id"]})
    mb2 = await b.get("/mission")
    assert "reveal" not in mb2
    await b.post("/mission", {"act": "guess", "card_id": mb2["guess_options"][0]["id"]})
    fin = await a.get("/mission")
    assert fin["reveal"]["i_guessed_right"] is True


async def test_distance_consent_both_and_revocation(pair):
    a, b, c = pair
    await a.post("/distance", {"lat": 52.2297, "lng": 21.0122}, expect=403)
    await a.post("/distance", {"consent": True})
    d = await a.post("/distance", {"lat": 52.2297, "lng": 21.0122})
    assert d["km"] is None  # partner nie wyraził zgody
    await b.post("/distance", {"consent": True})
    d = await b.post("/distance", {"lat": 50.0647, "lng": 19.9450})
    assert 230 < d["km"] < 270 and d["updated_at"]
    await a.post("/distance", {"consent": False})
    assert (await b.get("/distance"))["km"] is None


async def test_forbidden_word_manual(pair):
    a, b, _ = pair
    f = await a.get("/forbidden")
    assert f["word"]["q"]
    await a.post("/forbidden/tally", {"who": b.id, "delta": 1})
    t = await b.post("/forbidden/tally", {"who": b.id, "delta": 1})
    assert t["tally"][b.id] == 2


async def test_makeup_reveal_after_both_confirm_and_abort(pair):
    a, b, _ = pair
    await a.post("/makeup/start")
    await a.post("/makeup/confirm", expect=409)
    await a.post("/makeup/answer", {"hurt": "spóźnienie", "need": "rozmowy", "better": "pisać wcześniej"})
    await a.post("/makeup/confirm")
    s = await b.get("/makeup")
    assert s["session"]["partner_answered"] and "partner" not in s["session"]
    await b.post("/makeup/answer", {"hurt": "ton", "need": "spokoju", "better": "słuchać"})
    s = await b.post("/makeup/confirm")
    assert s["session"]["status"] == "revealed" and s["session"]["partner"]["hurt"] == "spóźnienie"
    await a.post("/makeup/start")
    await a.post("/makeup/answer", {"hurt": "x", "need": "y", "better": "z"})
    s = await b.post("/makeup/abort")
    assert s["session"]["status"] == "aborted" and s["session"]["mine"] is None


async def test_photo_duet_both_required(pair, http):
    a, b, _ = pair
    import io

    from PIL import Image

    def jpg():
        buf = io.BytesIO()
        Image.new("RGB", (40, 40), (200, 50, 40)).save(buf, "JPEG")
        return buf.getvalue()

    async with dbmod.sessionmaker()() as s:
        await a.get("/duet")
        await s.execute(update(PhotoDuet).values(moment_at=now() - timedelta(minutes=1)))
        await s.commit()
    ma = await a.req("POST", "/media", files={"file": ("a.jpg", jpg(), "image/jpeg")}, data={"kind": "photo"})
    d = await a.post("/duet", {"media_id": ma["id"]})
    assert d["sent"] and "photos" not in d
    assert "photos" not in await b.get("/duet")
    mb = await b.req("POST", "/media", files={"file": ("b.jpg", jpg(), "image/jpeg")}, data={"kind": "photo"})
    d = await b.post("/duet", {"media_id": mb["id"], "collage_consent": True})
    assert len(d["photos"]) == 2 and not d["both_consent"]


async def test_exif_stripped(pair):
    a, _, c = pair
    import io

    from PIL import Image

    im = Image.new("RGB", (30, 30))
    exif = Image.Exif()
    exif[0x8825] = {2: (52.0, 13.0, 0.0)}  # GPS
    exif[0x010F] = "SecretCam"
    buf = io.BytesIO()
    im.save(buf, "JPEG", exif=exif)
    m = await a.req("POST", "/media", files={"file": ("e.jpg", buf.getvalue(), "image/jpeg")}, data={"kind": "photo"})
    raw = await a.http.get(m["url"].replace("http://localhost:8000", ""))
    assert raw.status_code == 200 and b"SecretCam" not in raw.content and Image.open(io.BytesIO(raw.content)).getexif() == {}
    await c.get(f"/media/{m['id']}", expect=404)  # izolacja
    bad = m["url"].replace("http://localhost:8000", "").replace("sig=", "sig=00")
    assert (await a.http.get(bad)).status_code == 403


async def test_pet_feed_idempotent_and_decorate(pair):
    a, b, _ = pair
    p = await a.get("/pet")
    assert p["name"] == "Pestka" and p["fullness"] >= 40
    k = idem()
    p1 = await a.post("/pet/action", {"act": "feed", "food": "cookie", "idem": k})
    p2 = await a.post("/pet/action", {"act": "feed", "food": "cookie", "idem": k})
    assert p1["fullness"] == p2["fullness"]
    await b.patch("/pet", {"outfit": {"neck": "scarf_red"}, "version": p2["version"]})
    await a.patch("/pet", {"outfit": {}, "version": p2["version"]}, expect=409)  # konflikt wersji
    await a.patch("/pet", {"outfit": {"hat": "hat_crown"}, "version": p2["version"] + 1}, expect=400)
    await a.post("/pet/unlock/wall_stars", expect=404)  # tylko zakup
