"""Symulacja wielu sesji gry przez HTTP (E6-08): powtórki kart, punktacja, duplikaty, równoległość, tajność.

Domyślnie (zwykłe `pytest`) 40 sesji; pełna symulacja: `BZ_SIM=1000 uv run pytest tests/test_simulation.py -q -s`.
"""
import asyncio
import json
import os
import random
import uuid
from collections import Counter

from app.bus import bus
from app.games.content import by_deck
from tests.conftest import signup

N = int(os.environ.get("BZ_SIM", "40"))
COUPLES = max(2, min(50, N // 20))
MODES = ["who", "wouldrather", "compat", "knowme"]


def idem():
    return uuid.uuid4().hex


def answer_for(r, me, partner, rng):
    card = r["public"].get("card") or {}
    kind = r["public"].get("answer") or r.get("answer")
    opts = len(card.get("o", []) or r["public"].get("options", []))
    if "pick" in json.dumps(kind or "") or kind == "person":
        return {"pick": rng.choice([me, partner])}
    return None, opts


async def make_couple(http, i):
    a = await signup(http, name=f"A{i}")
    b = await signup(http, name=f"B{i}")
    inv = await a.post("/couple/invite")
    await b.post("/couple/join", {"code": inv["code"]})
    await a.post("/premium/verify", {"platform": "ios", "receipt": f"sandbox:premium_year:sim{uuid.uuid4().hex}"})
    return a, b


def build_answer(mode, r, me, partner, rng):
    card = r["public"].get("card") or {}
    n = len(card.get("o") or []) or len(r["public"].get("options") or [])
    if mode == "who":
        return {"pick": rng.choice([me, partner])}
    if mode == "knowme":
        return {"own": rng.randrange(n), "guess": rng.randrange(n)} if n else {"own": rng.choice(["a", "b"]), "guess": rng.choice(["a", "b"])}
    return {"pick": rng.randrange(max(n, 2))}


async def play_session(a, b, mode, rng, stats):
    s = await a.post("/games", {"mode": mode, "sync": "live", "length": 5 if mode != "compat" else 10})
    sid = s["id"]
    await b.post(f"/games/{sid}/join")
    seen_cards, expected_matches, revealed = [], 0, 0
    while True:
        snap = await a.get(f"/games/{sid}")
        if snap["status"] == "finished":
            break
        i = snap["current"]
        r = snap["rounds"][i]
        if r["status"] == "answering":
            cid = r["public"]["card"]["id"]
            seen_cards.append(cid)
            aa = build_answer(mode, r, a.id, b.id, rng)
            ab = build_answer(mode, r, b.id, a.id, rng)
            ka = idem()
            if rng.random() < 0.5:  # równoległe odpowiedzi
                await asyncio.gather(a.post(f"/games/{sid}/answer", {"idx": i, "answer": aa, "idem": ka}),
                                     b.post(f"/games/{sid}/answer", {"idx": i, "answer": ab, "idem": idem()}))
            else:
                await a.post(f"/games/{sid}/answer", {"idx": i, "answer": aa, "idem": ka})
                # przed odpowiedzią B jego widok nie zawiera wyboru A
                rb = (await b.get(f"/games/{sid}"))["rounds"][i]
                assert rb["mine"] is None and "result" not in rb and "pick" not in json.dumps(rb["public"]), "leak before reveal"
                stats["secrecy_checks"] += 1
                await b.post(f"/games/{sid}/answer", {"idx": i, "answer": ab, "idem": idem()})
            if rng.random() < 0.3:  # powtórka sieciowa tym samym kluczem
                await a.post(f"/games/{sid}/answer", {"idx": i, "answer": aa, "idem": ka})
                stats["retries"] += 1
            res = (await a.get(f"/games/{sid}"))["rounds"][i]["result"]
            revealed += 1
            if mode == "who":
                assert res["same"] == (aa["pick"] == ab["pick"])
                expected_matches += 1 if res["same"] else 0
            elif mode in ("wouldrather", "compat"):
                assert res["match"] == (aa["pick"] == ab["pick"])
                expected_matches += 1 if res["match"] else 0
        # podwójne „dalej” od obu osób nie przeskakuje rund
        await asyncio.gather(a.post(f"/games/{sid}/next", {"idx": i}), b.post(f"/games/{sid}/next", {"idx": i}))
        after = await a.get(f"/games/{sid}")
        assert after["status"] == "finished" or after["current"] == i + 1, "double next skipped a round"
    assert len(seen_cards) == len(set(seen_cards)), f"repeat inside session {sid}"
    summ = snap["summary"]
    assert summ["played"] == revealed
    if mode == "who":
        assert summ["patterns"]["same"] == expected_matches
    if mode in ("wouldrather", "compat"):
        assert summ["matches"] == expected_matches and summ["compared"] == revealed
    reveals = Counter(m["data"]["idx"] for _, m in bus().log if m["type"] == "game.revealed" and m["data"]["session"] == sid)
    assert all(v == 1 for v in reveals.values()) and len(reveals) == revealed, "reveal emitted more than once"
    stats["rounds"] += revealed
    return seen_cards


async def test_simulated_sessions(http):
    rng = random.Random(1234)
    couples = [await make_couple(http, i) for i in range(COUPLES)]
    decks = by_deck()
    history: dict[tuple[int, str], list[str]] = {}
    stats = Counter()
    for n in range(N):
        ci = n % COUPLES
        a, b = couples[ci]
        mode = MODES[n % len(MODES)]
        cards = await play_session(a, b, mode, rng, stats)
        history.setdefault((ci, mode), []).extend(cards)
        stats["sessions"] += 1
    # między sesjami pary: brak powtórek, dopóki talia się nie wyczerpie
    for (_ci, mode), cards in history.items():
        deck_size = len(decks.get(mode, []))
        first = cards[:deck_size]
        assert len(first) == len(set(first)), f"cross-session repeat before deck exhausted: {mode}"
    print(f"\nSIM sessions={stats['sessions']} rounds={stats['rounds']} couples={COUPLES} retries={stats['retries']} "
          f"secrecy_checks={stats['secrecy_checks']}")
