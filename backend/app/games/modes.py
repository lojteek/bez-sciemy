"""Definicje trybów. Każdy tryb: talia, rodzaj silnika, walidacja odpowiedzi, odkrycie i podsumowanie.

Rodzaje silnika:
- simul  — obie osoby odpowiadają w tajemnicy, odkrycie po zatwierdzeniu obu
- asym   — autor zapisuje sekret, zgadujący odpowiada (role zmieniają się co rundę)
- turn   — tura jednej osoby z akcjami (losowanie/zamiana karty, potwierdzenie)
- reflex — losowy sygnał, pomiar reakcji po stronie klienta, falstart i tolerancja opóźnień
"""
import random
import unicodedata
import uuid
from dataclasses import dataclass, field
from typing import Any

from .content import by_deck, cards


class AnswerError(Exception):
    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s.strip().lower())
    s = "".join(ch for ch in s if not unicodedata.combining(ch)).replace("ł", "l")
    return " ".join("".join(ch if ch.isalnum() else " " for ch in s).split())


def _opts(card_id: str) -> int:
    c = cards().get(card_id) or {}
    return int(c.get("opts", 0))


def _text(a: Any, maxlen: int = 500) -> str:
    if not isinstance(a, str) or not a.strip():
        raise AnswerError("answer_invalid")
    return a.strip()[:maxlen]


def _choice(a: Any, n: int) -> int:
    if not isinstance(a, int) or isinstance(a, bool) or not (0 <= a < n):
        raise AnswerError("answer_invalid")
    return a


@dataclass
class Mode:
    id: str
    deck: str
    kind: str = "simul"
    answer: str = "choice"  # person|choice|text|own_guess|rank|flag|like|bid|number|desire|date
    lengths: tuple[int, ...] = (5, 10)
    minutes: int = 5
    live: bool = True
    async_ok: bool = True
    adult: bool = False
    premium: bool = False
    deadline_s: int | None = None  # tylko tryb na żywo
    score: str | None = None  # match|guess|rank|reflex|none
    topic: str = "fun"
    needs_memories: int = 0
    cover: str = "tomato"
    extra: dict = field(default_factory=dict)


MODES: dict[str, Mode] = {m.id: m for m in [
    Mode("who", "who", answer="person", lengths=(5, 10, 15), minutes=5, score="match", topic="fun", cover="tomato"),
    Mode("knowme", "knowme", answer="own_guess", lengths=(5, 10), minutes=10, score="guess", topic="deep", cover="powder"),
    Mode("honest", "honest", answer="text", lengths=(3, 5, 8), minutes=15, score="none", topic="deep", cover="ink"),
    Mode("flags", "flags", answer="flag", lengths=(5, 10, 15), minutes=5, score="match", topic="fun", cover="tomato"),
    Mode("loyalty", "loyalty", answer="choice", lengths=(5, 8), minutes=10, score="none", topic="trust", cover="lavender"),
    Mode("whoright", "whoright", answer="choice", lengths=(3, 5), minutes=10, score="match", topic="conflict", cover="butter"),
    Mode("wouldrather", "wouldrather", answer="choice", lengths=(5, 10, 20), minutes=5, score="match", topic="fun", cover="powder"),
    Mode("compat", "compat", answer="choice", lengths=(10, 20), minutes=8, score="match", topic="fun", cover="lavender"),
    Mode("whatwould", "whatwould", answer="choice", lengths=(5, 10), minutes=8, score="match", topic="deep", cover="butter"),
    Mode("finish", "finish", answer="text", lengths=(3, 5, 8), minutes=10, score="none", topic="deep", cover="powder"),
    Mode("ranking", "ranking", answer="rank", lengths=(3, 5), minutes=8, score="rank", topic="fun", cover="butter"),
    Mode("rapid", "rapid", answer="choice", lengths=(10, 20), minutes=3, score="match", topic="fun", async_ok=False,
         deadline_s=6, cover="tomato"),
    Mode("afterdark", "afterdark", answer="text", lengths=(5, 10), minutes=15, adult=True, premium=True, score="none",
         topic="intimacy", cover="lavender"),
    Mode("truthdare", "truth", kind="turn", answer="none", lengths=(6, 10), minutes=15, score="none", topic="fun",
         cover="tomato"),
    Mode("desire", "desire", answer="desire", lengths=(10, 20), minutes=10, adult=True, premium=True, score="none",
         topic="intimacy", cover="lavender"),
    Mode("ourstory", "ourstory", answer="choice", lengths=(5, 10), minutes=5, score="truth", topic="memories",
         needs_memories=3, cover="butter"),
    Mode("draw", "draw", kind="asym", answer="draw", lengths=(4, 6), minutes=10, score="truth", topic="fun",
         async_ok=True, cover="powder"),
    Mode("telepathy", "telepathy", answer="text", lengths=(5, 10), minutes=3, score="match", topic="fun",
         async_ok=False, deadline_s=5, cover="lavender"),
    Mode("twotruths", "twotruths", kind="asym", answer="twotruths", lengths=(2, 4, 6), minutes=10, score="truth",
         topic="fun", cover="butter"),
    Mode("guessphoto", "guessphoto", kind="asym", answer="photo", lengths=(2, 4), minutes=8, score="truth", topic="memories",
         cover="powder"),
    Mode("reflex", "reflex", kind="reflex", answer="reflex", lengths=(3, 5, 7), minutes=2, score="reflex", topic="fun",
         async_ok=False, deadline_s=12, cover="tomato"),
    Mode("guessdate", "guessdate", answer="date", lengths=(3, 5), minutes=5, score="date", topic="memories",
         needs_memories=1, cover="butter"),
    Mode("auction", "auction", answer="bid", lengths=(3, 5), minutes=10, score="none", topic="fun", cover="lavender"),
    Mode("roulette", "roulette", kind="turn", answer="none", lengths=(3, 5, 10), minutes=5, score="none", topic="fun",
         cover="tomato"),
    Mode("memorytest", "memorytest", answer="own_guess", lengths=(5, 10), minutes=8, score="guess", topic="memories",
         cover="powder"),
    Mode("food", "food", answer="like", lengths=(10, 15, 20), minutes=3, score="like", topic="choice", cover="butter"),
    Mode("movies", "movies", answer="like", lengths=(10, 15, 20), minutes=3, score="like", topic="choice", cover="lavender"),
    Mode("restaurants", "restaurants", answer="like", lengths=(10, 15), minutes=3, score="like", topic="choice", cover="tomato"),
    Mode("dates", "dates", answer="like", lengths=(10, 15), minutes=3, score="like", topic="choice", cover="powder"),
    Mode("quick", "mix", answer="mixed", lengths=(5,), minutes=3, score="match", topic="fun", cover="ink"),
]}

QUICK_DECKS = ("who", "wouldrather", "compat", "rapid", "flags")


def submode(round_public: dict, mode: Mode) -> Mode:
    return MODES.get(round_public.get("m", mode.id), mode)


# ---------------- walidacja ----------------
def validate(mode: Mode, public: dict, private_mine: dict, uid: uuid.UUID, members: list[uuid.UUID], a: dict) -> dict:
    sm = submode(public, mode)
    kind = sm.answer
    cid = public.get("card")
    if a.get("skip") is True:
        return {"skip": True}
    if kind == "person":
        p = a.get("pick")
        if p not in [str(m) for m in members]:
            raise AnswerError("answer_invalid")
        return {"pick": p}
    if kind == "choice":
        n = _opts(cid) if cid else len(public.get("options", []))
        if public.get("options"):
            n = len(public["options"])
        return {"pick": _choice(a.get("pick"), n)}
    if kind == "flag":
        if a.get("pick") not in ("red", "green", "beige"):
            raise AnswerError("answer_invalid")
        return {"pick": a["pick"]}
    if kind == "text":
        return {"text": _text(a.get("text"), 80 if sm.id == "telepathy" else 600)}
    if kind == "own_guess":
        n = _opts(cid)
        if n:
            return {"own": _choice(a.get("own"), n), "guess": _choice(a.get("guess"), n)}
        return {"own": _text(a.get("own"), 200), "guess": _text(a.get("guess"), 200)}
    if kind == "rank":
        n = _opts(cid)
        o = a.get("order")
        if not isinstance(o, list) or sorted(o) != list(range(n)):
            raise AnswerError("answer_invalid")
        return {"order": o}
    if kind == "like":
        if not isinstance(a.get("like"), bool):
            raise AnswerError("answer_invalid")
        return {"like": a["like"]}
    if kind == "desire":
        if a.get("choice") not in ("yes", "maybe", "no"):
            raise AnswerError("answer_invalid")
        return {"choice": a["choice"]}
    if kind == "bid":
        b = a.get("bid")
        if not isinstance(b, int) or isinstance(b, bool) or not (0 <= b <= 999):
            raise AnswerError("answer_invalid")
        return {"bid": b}
    if kind == "date":
        d = a.get("date")
        import datetime as dt

        try:
            dt.date.fromisoformat(d)
        except Exception as e:  # noqa: BLE001
            raise AnswerError("answer_invalid") from e
        return {"date": d}
    if kind == "reflex":
        if a.get("falstart") is True:
            return {"falstart": True}
        ms = a.get("ms")
        if not isinstance(ms, int) or isinstance(ms, bool) or ms < 0 or ms > 10_000:
            raise AnswerError("answer_invalid")
        if ms < 90:  # nieludzko szybko = sygnał zignorowany/zgadywanie
            return {"falstart": True}
        return {"ms": ms}
    if kind in ("draw", "twotruths", "photo"):
        role = public.get("roles", {}).get(str(uid))
        if role == "author":
            if kind == "draw":
                st = a.get("strokes")
                if not isinstance(st, list) or not st or len(st) > 400:
                    raise AnswerError("answer_invalid")
                return {"strokes": st}
            if kind == "twotruths":
                s = a.get("statements")
                lie = a.get("lie")
                if not isinstance(s, list) or len(s) != 3:
                    raise AnswerError("answer_invalid")
                return {"statements": [_text(x, 140) for x in s], "lie": _choice(lie, 3)}
            if kind == "photo":
                mid, ans = a.get("media_id"), a.get("answer")
                if not isinstance(mid, str):
                    raise AnswerError("answer_invalid")
                return {"media_id": mid, "answer": _text(ans, 80)}
        if role == "guesser":
            if kind == "twotruths":
                return {"pick": _choice(a.get("pick"), 3)}
            return {"guess": _text(a.get("guess"), 80)}
        raise AnswerError("not_your_role")
    raise AnswerError("answer_invalid")


# ---------------- odkrycie ----------------
def reveal(mode: Mode, public: dict, private: dict, answers: dict[str, dict], members: list[str]) -> dict:
    sm = submode(public, mode)
    if any(a.get("skip") for a in answers.values()):
        return {"skipped": True}
    a, b = members[0], members[1]
    A, B = answers.get(a, {}), answers.get(b, {})
    kind = sm.answer
    if kind == "person":
        same = A["pick"] == B["pick"]
        if same:
            pattern = "same"
        elif A["pick"] == a and B["pick"] == b:
            pattern = "both_self"
        else:
            pattern = "both_partner"
        return {"answers": {a: A, b: B}, "same": same, "pattern": pattern, "match": same}
    if kind in ("choice", "flag"):
        same = A["pick"] == B["pick"]
        res = {"answers": {a: A, b: B}, "same": same, "match": same}
        if sm.score == "truth" and "truth" in private.get("_sys", {}):
            t = private["_sys"]["truth"]
            res["truth"] = t
            res["correct"] = {a: A["pick"] == t, b: B["pick"] == t}
        return res
    if kind == "text":
        res = {"answers": {a: A, b: B}}
        if sm.id == "telepathy":
            na, nb = norm(A["text"]), norm(B["text"])
            res["match"] = bool(na) and (na == nb or (len(na) > 3 and len(nb) > 3 and (na in nb or nb in na)))
        return res
    if kind == "own_guess":
        auto = isinstance(A["own"], int)
        res: dict = {"answers": {a: A, b: B}, "auto": auto}
        if auto:
            res["correct"] = {a: A["guess"] == B["own"], b: B["guess"] == A["own"]}
            res["same"] = A["own"] == B["own"]
        else:
            res["correct"] = {a: None, b: None}  # rozstrzyga osoba, której odpowiedź zgadywano
            res["same"] = norm(A["own"]) == norm(B["own"])
        return res
    if kind == "rank":
        oa, ob = A["order"], B["order"]
        n = len(oa)
        pa = {v: i for i, v in enumerate(oa)}
        pb = {v: i for i, v in enumerate(ob)}
        disc = sum(1 for i in range(n) for j in range(i + 1, n) if (pa[i] - pa[j]) * (pb[i] - pb[j]) < 0)
        pairs = n * (n - 1) // 2
        return {"answers": {a: A, b: B}, "similarity": round(100 * (1 - disc / pairs)) if pairs else 100,
                "same_positions": sum(1 for i in range(n) if oa[i] == ob[i])}
    if kind == "like":
        # ujawniamy tylko wzajemne „tak”; jednostronne polubienie nie jest pokazywane
        return {"match": A["like"] and B["like"]}
    if kind == "desire":
        return {"hidden": True}  # nic na rundę; wyłącznie wzajemne „tak” w podsumowaniu
    if kind == "bid":
        if A["bid"] == B["bid"]:
            winner = None
        else:
            winner = a if A["bid"] > B["bid"] else b
        return {"answers": {a: A, b: B}, "winner": winner, "done": False}
    if kind == "date":
        import datetime as dt

        truth = dt.date.fromisoformat(private["_sys"]["truth"])
        da = abs((dt.date.fromisoformat(A["date"]) - truth).days)
        db = abs((dt.date.fromisoformat(B["date"]) - truth).days)
        return {"answers": {a: A, b: B}, "truth": truth.isoformat(), "off": {a: da, b: db},
                "winner": None if da == db else (a if da < db else b)}
    if kind == "reflex":
        TOL = 15  # ms — tolerancja na różnice urządzeń i sieci (pomiar lokalny)

        def val(x):
            return 10**9 if x.get("falstart") else x["ms"]

        va, vb = val(A), val(B)
        if va == vb == 10**9 or abs(va - vb) <= TOL:
            winner = None
        else:
            winner = a if va < vb else b
        return {"answers": {a: A, b: B}, "winner": winner}
    if kind in ("draw", "twotruths", "photo"):
        roles = public["roles"]
        author = next(k for k, v in roles.items() if v == "author")
        guesser = next(k for k, v in roles.items() if v == "guesser")
        au, gu = answers[author], answers[guesser]
        if kind == "twotruths":
            ok = gu["pick"] == au["lie"]
            return {"statements": au["statements"], "lie": au["lie"], "pick": gu["pick"], "correct": ok,
                    "author": author, "guesser": guesser}
        if kind == "draw":
            wc = cards().get(private.get(author, {}).get("word_card", ""), {})
            words = [t["q"] for t in wc.get("t", {}).values()]
            ok = any(norm(gu["guess"]) == norm(w) for w in words)
            return {"word_card": wc.get("id"), "word": wc.get("t", {}).get("pl", {}).get("q", ""), "guess": gu["guess"], "correct": ok, "strokes": au["strokes"], "author": author,
                    "guesser": guesser}
        if kind == "photo":
            ok = norm(gu["guess"]) == norm(au["answer"]) or norm(au["answer"]) in norm(gu["guess"])
            lvl = public.get("level", 1)
            return {"answer": au["answer"], "guess": gu["guess"], "correct": ok, "level": lvl,
                    "points": max(1, 17 - lvl) if ok else 0, "media_id": au["media_id"], "author": author,
                    "guesser": guesser}
    return {"answers": {a: A, b: B}}


def author_public(kind: str, au: dict, rng: random.Random) -> dict:
    """Co zgadujący widzi po zapisaniu sekretu przez autora (bez sekretu)."""
    if kind == "twotruths":
        return {"statements": au["statements"]}
    if kind == "draw":
        return {"strokes": au["strokes"]}
    if kind == "photo":
        return {"media_id": au["media_id"]}
    return {}


# ---------------- podsumowanie ----------------
def summarize(mode: Mode, rounds: list[dict], members: list[str]) -> dict:
    played = [r for r in rounds if r["status"] == "revealed" and not r["result"].get("skipped")]
    skipped = sum(1 for r in rounds if r["status"] in ("skipped", "timed_out") or r["result"].get("skipped"))
    s: dict = {"played": len(played), "skipped": skipped, "total": len(rounds)}
    a, b = members
    if mode.score in ("match", "like") or mode.id == "quick":
        m = [r for r in played if "match" in r["result"]]
        s["matches"] = sum(1 for r in m if r["result"]["match"])
        s["compared"] = len(m)
    if mode.answer == "person":
        s["patterns"] = {p: sum(1 for r in played if r["result"].get("pattern") == p) for p in ("same", "both_self", "both_partner")}
    if mode.score == "guess":
        # trafność typów liczona tylko z rozstrzygniętych prób; osobno zgodność odpowiedzi
        for uid in members:
            res = [r["result"]["correct"].get(uid) for r in played if r["result"].get("correct", {}).get(uid) is not None]
            s.setdefault("guess", {})[uid] = {"hits": sum(1 for x in res if x), "resolved": len(res)}
        s["same"] = {"hits": sum(1 for r in played if r["result"].get("same")), "of": len(played)}
    if mode.score == "rank":
        sims = [r["result"]["similarity"] for r in played]
        s["similarity"] = round(sum(sims) / len(sims)) if sims else None
    if mode.score in ("truth", "date", "reflex") or mode.answer == "bid":
        wins = {a: 0, b: 0}
        for r in played:
            res = r["result"]
            if "winner" in res and res["winner"]:
                wins[res["winner"]] += 1
            if "correct" in res and isinstance(res["correct"], dict):
                for k, v in res["correct"].items():
                    wins[k] += 1 if v else 0
            elif res.get("correct") is True and "guesser" in res:
                wins[res["guesser"]] += 1
        s["wins"] = wins
    if mode.id == "desire":
        s["mutual"] = []  # uzupełniane w engine (z tabeli wyborów) — tylko wzajemne „tak”
    if mode.answer == "like":
        s["matched_cards"] = [r["card"] for r in played if r["result"].get("match")]
        s["tiebreak"] = s.get("matches", 0) == 0
    return s


def deck_cards(deck: str) -> list[dict]:
    return by_deck().get(deck, [])
