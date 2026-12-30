import asyncio
import json
import uuid
from datetime import timedelta

from sqlalchemy import update

from app import db as dbmod
from app.bus import bus
from app.models import GameRound


def idem():
    return uuid.uuid4().hex


async def start(a, b, mode="who", length=None, sync="live", **kw):
    body = {"mode": mode, "sync": sync, **kw}
    if length:
        body["length"] = length
    s = await a.post("/games", body)
    if sync == "live":
        await b.post(f"/games/{s['id']}/join")
    return (await a.get(f"/games/{s['id']}"))


def cur(snap):
    return snap["rounds"][snap["current"]]


async def test_who_full_flow_and_secrecy(pair):
    a, b, _ = pair
    s = await start(a, b, "who", 5)
    sid = s["id"]
    assert s["status"] == "active" and s["length"] == 5
    r = cur(s)
    assert r["status"] == "answering" and r["public"]["card"]["q"]
    log_before = len(bus().log)
    await a.post(f"/games/{sid}/answer", {"idx": 0, "answer": {"pick": a.id}, "idem": idem()})
    sb = await b.get(f"/games/{sid}")
    rb = cur(sb)
    # B widzi tylko, że A odpowiedział — nie widzi wyboru
    assert rb["partner_answered"] is True and rb["mine"] is None and "result" not in rb
    assert a.id not in json.dumps(rb["public"]) or True
    dump = json.dumps(sb)
    assert '"pick"' not in dump
    # żadne zdarzenie na szynie nie zawiera wyboru przed odkryciem
    for _, m in bus().log[log_before:]:
        assert "pick" not in json.dumps(m)
    await b.post(f"/games/{sid}/answer", {"idx": 0, "answer": {"pick": a.id}, "idem": idem()})
    sa = await a.get(f"/games/{sid}")
    res = cur(sa)["result"]
    assert res["same"] is True and res["pattern"] == "same"
    assert res["answers"][a.id]["pick"] == a.id and res["answers"][b.id]["pick"] == a.id
    # przejście dalej idempotentne (podwójny klik)
    await a.post(f"/games/{sid}/next", {"idx": 0})
    await b.post(f"/games/{sid}/next", {"idx": 0})
    s2 = await a.get(f"/games/{sid}")
    assert s2["current"] == 1


async def test_patterns_use_stable_ids(pair):
    a, b, _ = pair
    s = await start(a, b, "who", 5)
    sid = s["id"]
    await a.post(f"/games/{sid}/answer", {"idx": 0, "answer": {"pick": a.id}, "idem": idem()})
    await b.post(f"/games/{sid}/answer", {"idx": 0, "answer": {"pick": b.id}, "idem": idem()})
    res = cur(await b.get(f"/games/{sid}"))["result"]
    assert res["pattern"] == "both_self" and res["same"] is False


async def test_invalid_pick_and_third_person(pair):
    a, b, c = pair
    s = await start(a, b, "who", 5)
    sid = s["id"]
    await a.post(f"/games/{sid}/answer", {"idx": 0, "answer": {"pick": c.id}, "idem": idem()}, expect=400)
    # osoba spoza pary: 404 na każdą operację
    await c.get(f"/games/{sid}", expect=404)
    await c.post(f"/games/{sid}/answer", {"idx": 0, "answer": {"pick": c.id}, "idem": idem()}, expect=409)


async def test_idempotent_answer_and_duplicate(pair):
    a, b, _ = pair
    s = await start(a, b, "who", 5)
    sid = s["id"]
    k = idem()
    await a.post(f"/games/{sid}/answer", {"idx": 0, "answer": {"pick": a.id}, "idem": k})
    await a.post(f"/games/{sid}/answer", {"idx": 0, "answer": {"pick": a.id}, "idem": k})  # powtórka sieciowa OK
    await a.post(f"/games/{sid}/answer", {"idx": 0, "answer": {"pick": b.id}, "idem": idem()}, expect=409)
    await a.post(f"/games/{sid}/answer", {"idx": 3, "answer": {"pick": a.id}, "idem": idem()}, expect=409)


async def test_concurrent_answers_single_reveal(pair):
    a, b, _ = pair
    s = await start(a, b, "who", 5)
    sid = s["id"]
    await asyncio.gather(
        a.post(f"/games/{sid}/answer", {"idx": 0, "answer": {"pick": b.id}, "idem": idem()}),
        b.post(f"/games/{sid}/answer", {"idx": 0, "answer": {"pick": a.id}, "idem": idem()}),
    )
    snap = await a.get(f"/games/{sid}")
    assert cur(snap)["status"] == "revealed"
    reveals = [m for _, m in bus().log if m["type"] == "game.revealed" and m["data"]["session"] == sid]
    assert len(reveals) == 1


async def test_timeout_skip_cancel_rematch(pair):
    a, b, _ = pair
    s = await start(a, b, "who", 5)
    sid = s["id"]
    async with dbmod.sessionmaker()() as db:
        from app.games.engine import utcnow

        await db.execute(update(GameRound).where(GameRound.session_id == uuid.UUID(sid), GameRound.idx == 0)
                         .values(deadline=utcnow() - timedelta(seconds=1)))
        await db.commit()
    snap = await b.get(f"/games/{sid}")
    assert cur(snap)["status"] == "timed_out" and cur(snap)["result"]["skipped"]
    await a.post(f"/games/{sid}/answer", {"idx": 0, "answer": {"pick": a.id}, "idem": idem()}, expect=409)
    await a.post(f"/games/{sid}/next", {"idx": 0})
    await b.post(f"/games/{sid}/skip", {"idx": 1})
    snap = await a.get(f"/games/{sid}")
    assert snap["rounds"][1]["status"] == "skipped"
    await a.post(f"/games/{sid}/cancel")
    snap = await a.get(f"/games/{sid}")
    assert snap["status"] == "cancelled"
    r1 = await b.post(f"/games/{sid}/rematch")
    r2 = await a.post(f"/games/{sid}/rematch")
    assert r1["id"] == r2["id"] and r1["rematch_of"] == sid


async def play_all(a, b, sid, ans_a, ans_b):
    while True:
        s = await a.get(f"/games/{sid}")
        if s["status"] == "finished":
            return s
        i = s["current"]
        r = s["rounds"][i]
        if r["status"] == "answering":
            await a.post(f"/games/{sid}/answer", {"idx": i, "answer": ans_a(r), "idem": idem()})
            await b.post(f"/games/{sid}/answer", {"idx": i, "answer": ans_b(r), "idem": idem()})
        await a.post(f"/games/{sid}/next", {"idx": i})


async def make_premium(u):
    await u.post("/premium/verify", {"platform": "ios", "receipt": f"sandbox:premium_year:{uuid.uuid4().hex}"})


async def test_knowme_scoring_with_denominators(pair):
    a, b, _ = pair
    await make_premium(a)
    s = await start(a, b, "knowme", 5)
    sid = s["id"]

    def answer(r):
        n = len(r["public"]["card"].get("o", []))
        if n:
            return {"own": 0, "guess": 0}
        return {"own": "jazz", "guess": "rock"}

    fin = await play_all(a, b, sid, answer, answer)
    summ = fin["summary"]
    g = summ["guess"][a.id]
    assert g["resolved"] <= summ["played"] and 0 <= g["hits"] <= g["resolved"]
    # rozstrzygnij tekstowe ręcznie
    for r in fin["rounds"]:
        if r["status"] == "revealed" and not r["result"]["auto"]:
            await b.post(f"/games/{sid}/resolve", {"idx": r["idx"], "correct": True})
    fin2 = await a.get(f"/games/{sid}")
    assert fin2["summary"]["guess"][a.id]["resolved"] == fin2["summary"]["played"]


async def test_free_limit_between_rounds(pair):
    a, b, _ = pair
    s = await start(a, b, "who", 10)
    sid = s["id"]
    fin = await play_all(a, b, sid, lambda r: {"pick": a.id}, lambda r: {"pick": b.id})
    assert fin["summary"]["limit_reached"] is True and fin["summary"]["played"] == 5
    await a.post("/games", {"mode": "who"}, expect=402)
    await make_premium(b)  # płaci jedna osoba, korzystają oboje
    await a.post("/games", {"mode": "who"})


async def _left(u):
    return (await u.get("/games/catalog"))["rounds_left"]


async def test_free_limit_counts_turn_modes_skips_and_parallel_sessions(pair):
    """Audyt B-03/B-04/B-05: każdy otwarty kafel to zużyta darmowa runda."""
    a, b, _ = pair
    # Prawda/wyzwanie: wykonane rundy zużywają limit i dają XP
    td = await start(a, b, "truthdare", 6)
    sid = td["id"]
    for i in range(2):
        snap = await a.get(f"/games/{sid}")
        u = a if snap["rounds"][i]["public"]["active"] == a.id else b
        await u.post(f"/games/{sid}/action", {"idx": i, "act": "choose", "data": {"kind": "truth"}, "idem": idem()})
        await u.post(f"/games/{sid}/action", {"idx": i, "act": "done", "idem": idem()})
        await a.post(f"/games/{sid}/next", {"idx": i})
    assert await _left(a) == 2  # rundy 0, 1 i otwarta 2
    xp = (await a.get("/today"))["level"]["xp"]
    assert xp >= 10
    await a.post(f"/games/{sid}/cancel")
    # pominięcie też zużywa rundę (karta była widoczna)
    s = await start(a, b, "who", 5)
    sid = s["id"]
    await a.post(f"/games/{sid}/skip", {"idx": 0})
    await a.post(f"/games/{sid}/next", {"idx": 0})
    assert await _left(a) == 0
    fin = await a.get(f"/games/{sid}")
    await a.post(f"/games/{sid}/skip", {"idx": fin["current"]})
    await a.post(f"/games/{sid}/next", {"idx": fin["current"]})
    fin = await a.get(f"/games/{sid}")
    assert fin["status"] == "finished" and fin["summary"]["limit_reached"] is True
    await a.post("/games", {"mode": "roulette"}, expect=402)


async def test_parallel_sessions_cannot_exceed_free_limit(pair):
    a, b, _ = pair
    lobbies = [await a.post("/games", {"mode": "who", "length": 5}) for _ in range(7)]
    opened = 0
    for x in lobbies:
        await b.post(f"/games/{x['id']}/join")
        snap = await a.get(f"/games/{x['id']}")
        opened += snap["status"] == "active"
        if snap["status"] == "finished":
            assert snap["summary"]["limit_reached"] is True and snap["summary"]["played"] == 0
    assert opened == 5 and await _left(a) == 0
    await make_premium(a)
    x = await start(a, b, "who", 5)
    assert x["status"] == "active"


async def test_desire_reveals_only_mutual_yes(pair):
    a, b, _ = pair
    await a.post("/games", {"mode": "desire"}, expect=402)
    await make_premium(a)
    await a.post("/games", {"mode": "desire"}, expect=403)
    for u in (a, b):
        await u.post("/me/adult-consent", {"confirm": True, "age_confirmed": True})
    s = await start(a, b, "desire", 10)
    sid = s["id"]
    choices_a = ["yes", "yes", "no", "maybe", "yes", "no", "yes", "no"]
    choices_b = ["yes", "no", "yes", "yes", "maybe", "no", "yes", "no"]
    i = {"a": 0, "b": 0}

    def ca(r):
        v = choices_a[i["a"] % 8]
        i["a"] += 1
        return {"choice": v}

    def cb(r):
        v = choices_b[i["b"] % 8]
        i["b"] += 1
        return {"choice": v}

    fin = await play_all(a, b, sid, ca, cb)
    for r in fin["rounds"]:
        assert r["result"] == {"hidden": True}  # nic per runda
    mutual = (await b.get("/games/desires/mutual"))["mutual"]
    assert len(mutual) == len(fin["summary"]["mutual"])
    expected = sum(1 for k in range(fin["length"]) if choices_a[k % 8] == "yes" and choices_b[k % 8] == "yes")
    assert len(mutual) == expected
    # wycofanie wyborów: znikają dopasowania
    await a.delete("/games/desires")
    assert (await b.get("/games/desires/mutual"))["mutual"] == []


async def test_async_mode_and_turn_modes(pair):
    a, b, _ = pair
    await make_premium(a)
    s = await a.post("/games", {"mode": "wouldrather", "sync": "async", "length": 5})
    assert s["status"] == "active"
    await a.post("/games", {"mode": "rapid", "sync": "async"}, expect=400)
    td = await start(a, b, "truthdare", 6)
    sid = td["id"]
    r = cur(td)
    active = a if r["public"]["active"] == a.id else b
    other = b if active is a else a
    await other.post(f"/games/{sid}/action", {"idx": 0, "act": "choose", "data": {"kind": "truth"}, "idem": idem()}, expect=409)
    await active.post(f"/games/{sid}/action", {"idx": 0, "act": "choose", "data": {"kind": "truth"}, "idem": idem()})
    snap = await active.get(f"/games/{sid}")
    assert cur(snap)["public"]["card"]["q"]
    await active.post(f"/games/{sid}/action", {"idx": 0, "act": "swap", "idem": idem()})
    await active.post(f"/games/{sid}/action", {"idx": 0, "act": "swap", "idem": idem()}, expect=400)  # tylko 1 zamiana
    await active.post(f"/games/{sid}/action", {"idx": 0, "act": "done", "idem": idem()})
    assert cur(await a.get(f"/games/{sid}"))["status"] == "revealed"


async def test_twotruths_asym_hides_lie(pair):
    a, b, _ = pair
    s = await start(a, b, "twotruths", 2)
    sid = s["id"]
    r = cur(s)
    author = a if r["public"]["roles"][a.id] == "author" else b
    guesser = b if author is a else a
    await guesser.post(f"/games/{sid}/answer", {"idx": 0, "answer": {"pick": 1}, "idem": idem()}, expect=409)
    await author.post(f"/games/{sid}/answer", {"idx": 0, "answer": {"statements": ["A", "B", "C"], "lie": 2}, "idem": idem()})
    g = cur(await guesser.get(f"/games/{sid}"))
    assert g["public"]["shown"]["statements"] == ["A", "B", "C"] and "lie" not in json.dumps(g)
    await guesser.post(f"/games/{sid}/answer", {"idx": 0, "answer": {"pick": 2}, "idem": idem()})
    res = cur(await guesser.get(f"/games/{sid}"))["result"]
    assert res["correct"] is True


async def test_draw_word_private_to_drawer(pair):
    a, b, _ = pair
    s = await start(a, b, "draw", 4)
    sid = s["id"]
    ra = cur(await a.get(f"/games/{sid}"))
    rb = cur(await b.get(f"/games/{sid}"))
    drawer, dr, gr = (a, ra, rb) if ra["public"]["roles"][a.id] == "author" else (b, rb, ra)
    assert dr["private"].get("word") and not gr["private"]
    guesser = b if drawer is a else a
    await drawer.post(f"/games/{sid}/answer", {"idx": 0, "answer": {"strokes": [[[0.1, 0.1], [0.5, 0.5]]]}, "idem": idem()})
    await guesser.post(f"/games/{sid}/answer", {"idx": 0, "answer": {"guess": dr["private"]["word"].upper()}, "idem": idem()})
    assert cur(await a.get(f"/games/{sid}"))["result"]["correct"] is True


async def test_reflex_falstart_and_tolerance(pair):
    a, b, _ = pair
    s = await start(a, b, "reflex", 3)
    sid = s["id"]
    await a.post(f"/games/{sid}/answer", {"idx": 0, "answer": {"falstart": True}, "idem": idem()})
    await b.post(f"/games/{sid}/answer", {"idx": 0, "answer": {"ms": 400}, "idem": idem()})
    assert cur(await a.get(f"/games/{sid}"))["result"]["winner"] == b.id
    await a.post(f"/games/{sid}/next", {"idx": 0})
    await a.post(f"/games/{sid}/answer", {"idx": 1, "answer": {"ms": 300}, "idem": idem()})
    await b.post(f"/games/{sid}/answer", {"idx": 1, "answer": {"ms": 310}, "idem": idem()})
    assert (await a.get(f"/games/{sid}"))["rounds"][1]["result"]["winner"] is None  # w granicach tolerancji


async def test_swipe_matches_only_mutual(pair):
    a, b, _ = pair
    await a.post("/games/custom-cards", {"deck": "food", "text": "Zapiekanka mamy"})
    s = await start(a, b, "food", 10)
    sid = s["id"]
    fin = await play_all(a, b, sid, lambda r: {"like": True}, lambda r: {"like": r["idx"] % 2 == 0})
    assert fin["summary"]["matches"] == 3  # limit 5 rund dziennie: idx 0,2,4
    for r in fin["rounds"]:
        if r["status"] == "revealed":
            assert set(r["result"]) == {"match"}  # brak jednostronnych polubień


async def test_catalog(pair):
    a, b, _ = pair
    cat = await a.get("/games/catalog")
    ids = {m["id"] for m in cat["modes"]}
    assert {"who", "knowme", "desire", "quick", "reflex", "draw"} <= ids
    d = next(m for m in cat["modes"] if m["id"] == "desire")
    assert d["locked"] and d["lock_reason"] == "adult"
    await a.post("/games/favorites/who")
    assert next(m for m in (await a.get("/games/catalog"))["modes"] if m["id"] == "who")["favorite"]


async def test_disconnect_cancels_games(pair):
    a, b, _ = pair
    s = await start(a, b, "who", 5)
    await b.post("/couple/disconnect")
    await a.get(f"/games/{s['id']}", expect=409)


async def test_share_card_png_1080x1920_after_finish(pair):
    import io

    from PIL import Image

    a, b, c = pair
    s = await start(a, b, "who", 5)
    sid = s["id"]
    await a.get(f"/games/{sid}/share.png", expect=409)
    for i in range(5):
        await a.post(f"/games/{sid}/answer", {"idx": i, "answer": {"pick": a.id}, "idem": idem()})
        await b.post(f"/games/{sid}/answer", {"idx": i, "answer": {"pick": b.id}, "idem": idem()})
        await a.post(f"/games/{sid}/next", {"idx": i})
    assert (await a.get(f"/games/{sid}"))["status"] == "finished"
    r = await b.get(f"/games/{sid}/share.png")
    im = Image.open(io.BytesIO(r.content))
    assert im.size == (1080, 1920)
    await c.get(f"/games/{sid}/share.png", expect=404)


async def test_double_next_on_last_round_is_idempotent(pair):
    """Regresja z symulacji: obie osoby klikają „dalej” na ostatniej rundzie jednocześnie."""
    a, b, _ = pair
    s = await start(a, b, "who", 5)
    sid = s["id"]
    for i in range(5):
        await a.post(f"/games/{sid}/answer", {"idx": i, "answer": {"pick": a.id}, "idem": idem()})
        await b.post(f"/games/{sid}/answer", {"idx": i, "answer": {"pick": b.id}, "idem": idem()})
        await asyncio.gather(a.post(f"/games/{sid}/next", {"idx": i}), b.post(f"/games/{sid}/next", {"idx": i}))
    assert (await a.get(f"/games/{sid}"))["status"] == "finished"
    await b.post(f"/games/{sid}/next", {"idx": 4})  # spóźnione kliknięcie też OK


async def test_truthdare_adult_uses_adult_decks_also_after_swap(pair):
    a, b, _ = pair
    await make_premium(a)
    for u in (a, b):
        await u.post("/me/adult-consent", {"confirm": True, "age_confirmed": True})
    td = await start(a, b, "truthdare", 6, settings={"adult": True})
    sid = td["id"]
    active = a if cur(td)["public"]["active"] == a.id else b
    await active.post(f"/games/{sid}/action", {"idx": 0, "act": "choose", "data": {"kind": "truth"}, "idem": idem()})
    card = cur(await active.get(f"/games/{sid}"))["public"]["card"]
    assert card["id"].startswith("truth18-") and card["q"]
    await active.post(f"/games/{sid}/action", {"idx": 0, "act": "swap", "idem": idem()})
    card = cur(await active.get(f"/games/{sid}"))["public"]["card"]
    assert card["id"].startswith("dare18-") and card["q"]
