"""Serwerowy silnik gier. Serwer jest źródłem prawdy o stanie i kolejności rund.

Gwarancje:
- cudza odpowiedź nigdy nie trafia do klienta przed odkryciem (snapshot, zdarzenia, push, logi)
- mutacje pod blokadą wiersza sesji (SELECT ... FOR UPDATE) => jedno odkrycie przy równoczesnych odpowiedziach
- idempotencja przez idem_key; numer wersji (seq) rośnie z każdym zdarzeniem; reconnect = snapshot
- timeout rundy => pominięcie bez kary; anulowanie; rewanż
"""
import random
import uuid
from datetime import UTC, date, datetime, timedelta

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..bus import emit
from ..models import (
    CardHistory,
    CustomCard,
    DesireChoice,
    GameAnswer,
    GameEvent,
    GameRound,
    GameSession,
    Media,
    Memory,
)
from .content import by_deck, card_view, cards, pick
from .modes import MODES, QUICK_DECKS, AnswerError, Mode, author_public, reveal, submode, summarize, validate

LIVE_ROUND_S = 180
ASYNC_ROUND_S = 72 * 3600
TELEPATHY_GRACE_S = 2


class GameError(Exception):
    def __init__(self, code: str, status: int = 409) -> None:
        super().__init__(code)
        self.code, self.status = code, status


def utcnow() -> datetime:
    return datetime.now(UTC)


async def _event(db: AsyncSession, s: GameSession, type_: str, payload: dict | None = None,
                 to: uuid.UUID | None = None) -> None:
    """Zapisz publiczne zdarzenie z nowym numerem wersji i wyślij na kanał pary.
    payload NIE może zawierać nieodkrytych odpowiedzi (sprawdzane w testach)."""
    s.seq += 1
    s.updated_at = utcnow()
    db.add(GameEvent(session_id=s.id, seq=s.seq, type=type_, payload=payload or {}))
    await db.flush()
    s._pending_emits = getattr(s, "_pending_emits", []) + [(type_, {"session": str(s.id), "seq": s.seq, **(payload or {})}, to)]


async def _flush_emits(s: GameSession) -> None:
    for t, p, to in getattr(s, "_pending_emits", []):
        await emit(s.couple_id, "game." + t, p, to=to)
    s._pending_emits = []


async def _used(db: AsyncSession, couple_id: uuid.UUID) -> dict[str, float]:
    rows = (await db.execute(select(CardHistory.card_id, func.max(CardHistory.used_at)).where(CardHistory.couple_id == couple_id)
                             .group_by(CardHistory.card_id))).all()
    return {r[0]: r[1].timestamp() for r in rows}


# ---------------- tworzenie rund ----------------
async def _build_rounds(db: AsyncSession, s: GameSession, mode: Mode, members: list[uuid.UUID], rng: random.Random,
                        adult: bool) -> list[GameRound]:
    used = await _used(db, s.couple_id)
    n = s.length
    a, b = str(members[0]), str(members[1])
    rounds: list[GameRound] = []
    st = s.settings or {}

    def add(i: int, card_id: str, public: dict, private: dict | None = None) -> None:
        rounds.append(GameRound(session_id=s.id, idx=i, card_id=card_id, public=public, private=private or {}))

    if mode.id == "quick":
        picked: list[dict] = []
        for i in range(n):
            deck = QUICK_DECKS[i % len(QUICK_DECKS)]
            c = pick(deck, 1, used | {x["id"]: 0 for x in picked}, rng, locale=s.locale)
            if c:
                picked.append(c[0])
        for i, c in enumerate(picked):
            add(i, c["id"], {"card": c["id"], "m": c["deck"] if c["deck"] != "rapid" else "wouldrather"})
        return rounds

    if mode.id in ("ourstory", "guessdate"):
        mems = (await db.execute(select(Memory).where(Memory.couple_id == s.couple_id, Memory.in_quiz.is_(True)))).scalars().all()
        if len(mems) < mode.needs_memories:
            raise GameError("need_memories")
        mems = list(mems)
        rng.shuffle(mems)
        for i in range(min(n, len(mems) if mode.id == "guessdate" else n)):
            m = mems[i % len(mems)]
            if mode.id == "guessdate":
                add(i, f"mem:{m.id}", {"q": "guessdate", "title": m.title}, {"_sys": {"truth": m.day.isoformat()}})
                continue
            kinds = ["when"] + (["where"] if sum(1 for x in mems if x.place_label) >= 3 and m.place_label else [])
            k = rng.choice(kinds)
            if k == "when":
                others = [x.day for x in mems if x.day != m.day]
                opts = {m.day}
                for d in others:
                    if len(opts) >= 4:
                        break
                    opts.add(d)
                while len(opts) < 4:
                    opts.add(m.day + timedelta(days=rng.choice([-400, -120, -30, -7, 7, 30, 90, 365])))
                options = sorted(x.isoformat() for x in opts)
                add(i, f"mem:{m.id}", {"q": "when", "title": m.title, "options": options},
                    {"_sys": {"truth": options.index(m.day.isoformat())}})
            else:
                places = list({x.place_label for x in mems if x.place_label and x.place_label != m.place_label})
                rng.shuffle(places)
                options = [m.place_label] + places[:3]
                rng.shuffle(options)
                add(i, f"mem:{m.id}", {"q": "where", "title": m.title, "options": options},
                    {"_sys": {"truth": options.index(m.place_label)}})
        return rounds

    if mode.kind == "asym":
        cs = pick(mode.deck, n, used, rng, locale=s.locale) if by_deck().get(mode.deck) else []
        for i in range(n):
            author, guesser = (a, b) if i % 2 == 0 else (b, a)
            pub = {"roles": {author: "author", guesser: "guesser"}, "stage": "author"}
            priv: dict = {}
            cid = cs[i % len(cs)]["id"] if cs else f"{mode.id}:{i}"
            if mode.id == "draw":
                priv = {author: {"word_card": cid}}
            elif cs:
                pub["card"] = cid  # temat/podpowiedź
            if mode.id == "guessphoto":
                pub["level"] = 1
            add(i, cid, pub, priv)
        return rounds

    if mode.kind == "turn":
        for i in range(n):
            active = a if i % 2 == 0 else b
            add(i, f"{mode.id}:{i}", {"active": active, "state": "choose" if mode.id == "truthdare" else "spin", "swaps": 0})
        return rounds

    if mode.kind == "reflex":
        for i in range(n):
            add(i, f"reflex:{i}", {"signal_ms": rng.randint(1500, 5000)})
        return rounds

    # simul z talii (+ własne karty pary dla wspólnego wyboru)
    pool = pick(mode.deck, n, used, rng, adult=adult, cats=st.get("cats"), locale=s.locale,
                max_lvl=int(st.get("max_lvl", 3)))
    if mode.answer == "like":
        excl = set(st.get("exclude_tags", []))
        pool = [c for c in pool if not excl & set(c.get("tags", []))]
        customs = (await db.execute(select(CustomCard).where(CustomCard.couple_id == s.couple_id, CustomCard.deck == mode.deck))).scalars().all()
        extra = [{"id": f"custom:{c.id}", "custom": c.text} for c in customs]
        rng.shuffle(extra)
        pool = (extra[: max(1, n // 3)] + pool)[:n] if extra else pool
    for i, c in enumerate(pool):
        pub = {"card": c["id"]} if "custom" not in c else {"card": c["id"], "custom": c["custom"]}
        add(i, c["id"], pub)
    if not rounds:
        raise GameError("no_content")
    return rounds


# ---------------- widok dla klienta ----------------
def _round_view(r: GameRound, uid: str, locale: str, answers: list[GameAnswer], mode: Mode) -> dict:
    mine = next((x for x in answers if str(x.user_id) == uid), None)
    others = [x for x in answers if str(x.user_id) != uid]
    pub = dict(r.public)
    sm = submode(pub, mode)
    if "card" in pub and not str(pub["card"]).startswith(("custom:", "mem:")):
        pub["card"] = card_view(pub["card"], locale)
    elif "custom" in pub:
        pub["card"] = {"id": pub["card"], "q": pub["custom"], "custom": True}
    v = {
        "idx": r.idx, "status": r.status, "m": sm.id, "public": pub,
        "private": {k: val for k, val in (r.private.get(uid) or {}).items()},
        "mine": mine.answer if mine else None,
        "partner_answered": bool(others),
        "deadline": r.deadline.isoformat() if r.deadline else None,
    }
    if "word_card" in v["private"]:
        v["private"]["word"] = card_view(v["private"]["word_card"], locale).get("q")
    if r.status in ("revealed", "skipped", "timed_out"):
        v["result"] = dict(r.result)
        if v["result"].get("word_card"):  # słowo w języku odbiorcy
            v["result"]["word"] = card_view(v["result"]["word_card"], locale).get("q")
        if mine is not None:
            v["resolved"] = {str(x.user_id): x.resolved for x in answers}
    return v


async def snapshot(db: AsyncSession, s: GameSession, uid: uuid.UUID, locale: str) -> dict:
    await tick(db, s)
    mode = MODES[s.mode]
    rounds = (await db.execute(select(GameRound).where(GameRound.session_id == s.id).order_by(GameRound.idx))).scalars().all()
    ans = (await db.execute(select(GameAnswer).where(GameAnswer.round_id.in_([r.id for r in rounds])))).scalars().all() if rounds else []
    by_round: dict[uuid.UUID, list[GameAnswer]] = {}
    for x in ans:
        by_round.setdefault(x.round_id, []).append(x)
    u = str(uid)
    visible = [r for r in rounds if r.idx <= s.current or s.status in ("finished",)]
    return {
        "id": str(s.id), "mode": s.mode, "status": s.status, "sync": s.sync, "length": s.length, "seq": s.seq,
        "current": s.current, "joined": s.joined, "created_by": str(s.created_by), "summary": s.summary,
        "rematch_of": str(s.rematch_of) if s.rematch_of else None, "server_time": utcnow().isoformat(),
        "rounds": [_round_view(r, u, locale, by_round.get(r.id, []), mode) for r in visible],
        "kind": mode.kind, "score": mode.score,
        "summary_cards": {cid: card_view(cid, locale) for cid in _summary_card_ids(s.summary)},
    }


def _summary_card_ids(summary: dict | None) -> list[str]:
    if not summary:
        return []
    ids = [x for x in (summary.get("matched_cards") or []) + (summary.get("mutual") or []) if isinstance(x, str)]
    return [x for x in ids if not x.startswith(("custom:", "mem:"))]


# ---------------- operacje ----------------
async def lock(db: AsyncSession, session_id: uuid.UUID, couple_id: uuid.UUID) -> GameSession:
    s = (await db.execute(select(GameSession).where(GameSession.id == session_id).with_for_update())).scalar_one_or_none()
    if not s or s.couple_id != couple_id:  # izolacja: obca para => 404, nie 403 (bez potwierdzania istnienia)
        raise GameError("not_found", 404)
    return s


async def create(db: AsyncSession, couple_id: uuid.UUID, members: list[uuid.UUID], creator: uuid.UUID, mode_id: str,
                 length: int | None, sync: str, locale: str, settings: dict, adult: bool,
                 rematch_of: uuid.UUID | None = None, seed: int | None = None) -> GameSession:
    mode = MODES.get(mode_id)
    if not mode:
        raise GameError("mode_unknown", 404)
    if len(members) != 2:
        raise GameError("waiting_for_partner")
    if mode.adult and not adult:
        raise GameError("adult_consent_required", 403)
    if sync == "async" and not mode.async_ok:
        raise GameError("live_only", 400)
    length = length or mode.lengths[0]
    if length not in mode.lengths:
        raise GameError("length_invalid", 400)
    s = GameSession(couple_id=couple_id, mode=mode_id, sync=sync, length=length, locale=locale, created_by=creator,
                    joined=[str(creator)], settings=settings or {}, rematch_of=rematch_of)
    db.add(s)
    await db.flush()
    rng = random.Random(seed if seed is not None else uuid.uuid4().int)
    rs = await _build_rounds(db, s, mode, sorted(members, key=lambda m: str(m) != str(creator)), rng, adult)
    s.length = len(rs)
    for r in rs:
        db.add(r)
        if not r.card_id.startswith(("custom:", "mem:", f"{mode.id}:", "reflex:")):
            db.add(CardHistory(couple_id=couple_id, card_id=r.card_id))
    await db.flush()
    await _event(db, s, "created", {"mode": mode_id, "length": s.length, "by": str(creator), "sync": sync})
    if sync == "async":
        await _start(db, s)
    await db.commit()
    await _flush_emits(s)
    return s


async def _round(db: AsyncSession, s: GameSession, idx: int | None = None) -> GameRound:
    i = s.current if idx is None else idx
    r = (await db.execute(select(GameRound).where(GameRound.session_id == s.id, GameRound.idx == i).with_for_update())).scalar_one_or_none()
    if not r:
        raise GameError("round_not_found", 404)
    return r


def _deadline(s: GameSession, mode: Mode, sm: Mode) -> datetime:
    if s.sync == "async":
        return utcnow() + timedelta(seconds=ASYNC_ROUND_S)
    d = sm.deadline_s or mode.deadline_s
    if d:
        return utcnow() + timedelta(seconds=d + (TELEPATHY_GRACE_S if sm.id in ("telepathy", "rapid") else 0))
    return utcnow() + timedelta(seconds=LIVE_ROUND_S)


async def _take_round(db: AsyncSession, s: GameSession) -> bool:
    """Limit darmowy liczy rundy w chwili OTWARCIA (karta widoczna = runda zużyta) — także pominięte,
    przeterminowane i rundy trybów turowych. Premium nie zużywa licznika."""
    from ..premium import couple_premium
    from ..progress import take_round

    return await couple_premium(db, s.couple_id) or await take_round(db, s.couple_id)


async def _start(db: AsyncSession, s: GameSession) -> None:
    s.status = "active"
    if not await _take_round(db, s):
        await _finish(db, s, limit=True)  # np. kilka sesji równolegle: pierwsza runda też podlega limitowi
        return
    r = await _round(db, s, 0)
    await _open_round(db, s, r)


async def _open_round(db: AsyncSession, s: GameSession, r: GameRound) -> None:
    mode = MODES[s.mode]
    r.status = "answering"
    r.deadline = _deadline(s, mode, submode(r.public, mode))
    await _event(db, s, "round", {"idx": r.idx, "deadline": r.deadline.isoformat()})


async def join(db: AsyncSession, s: GameSession, uid: uuid.UUID) -> None:
    if s.status not in ("lobby", "active"):
        raise GameError("session_closed")
    if str(uid) not in s.joined:
        s.joined = s.joined + [str(uid)]
        await _event(db, s, "joined", {"user_id": str(uid)})
    if s.status == "lobby" and len(s.joined) >= 2:
        await _start(db, s)
    await db.commit()
    await _flush_emits(s)


async def answer(db: AsyncSession, s: GameSession, uid: uuid.UUID, members: list[uuid.UUID], idx: int, a: dict,
                 idem_key: str) -> dict:
    if s.status != "active":
        raise GameError("session_not_active")
    if idx != s.current:
        raise GameError("round_mismatch")
    r = await _round(db, s)
    mode = MODES[s.mode]
    existing = (await db.execute(select(GameAnswer).where(GameAnswer.round_id == r.id))).scalars().all()
    mine = next((x for x in existing if x.user_id == uid), None)
    if mine:
        if mine.idem_key == idem_key:
            return {"duplicate": True}  # ponowiona wiadomość — bez efektów ubocznych
        raise GameError("already_answered")
    if r.status != "answering":
        raise GameError("round_closed")
    if r.deadline and r.deadline < utcnow():
        await tick(db, s)
        await db.commit()
        await _flush_emits(s)
        raise GameError("round_timed_out")
    sm = submode(r.public, mode)
    if mode.kind == "asym" and r.public.get("roles", {}).get(str(uid)) == "guesser" and r.public.get("stage") == "author":
        raise GameError("waiting_for_author")
    if mode.kind == "turn":
        raise GameError("use_action", 400)
    try:
        clean = validate(mode, r.public, r.private.get(str(uid), {}), uid, members, a)
    except AnswerError as e:
        raise GameError(e.code, 400) from e
    db.add(GameAnswer(round_id=r.id, user_id=uid, answer=clean, idem_key=idem_key))
    await db.flush()
    await _event(db, s, "answered", {"idx": r.idx, "user_id": str(uid)})  # bez treści odpowiedzi
    if mode.kind == "asym" and r.public.get("roles", {}).get(str(uid)) == "author" and not clean.get("skip"):
        pub = dict(r.public)
        pub["stage"] = "guess"
        pub["shown"] = author_public(sm.answer, clean, random.Random())
        r.public = pub
        await _event(db, s, "author_ready", {"idx": r.idx})
    if mode.id == "desire" and not clean.get("skip"):
        await _store_desire(db, s.couple_id, uid, r.card_id, clean["choice"])
    if clean.get("skip") or len(existing) + 1 >= 2:
        await _reveal(db, s, r, members)
    await db.commit()
    await _flush_emits(s)
    return {"ok": True}


async def _store_desire(db: AsyncSession, couple_id: uuid.UUID, uid: uuid.UUID, item: str, choice: str) -> None:
    row = (await db.execute(select(DesireChoice).where(DesireChoice.couple_id == couple_id, DesireChoice.user_id == uid,
                                                       DesireChoice.item_id == item))).scalar_one_or_none()
    if row:
        row.choice, row.updated_at = choice, utcnow()
    else:
        db.add(DesireChoice(couple_id=couple_id, user_id=uid, item_id=item, choice=choice))


async def mutual_desires(db: AsyncSession, couple_id: uuid.UUID) -> list[str]:
    rows = (await db.execute(select(DesireChoice.item_id).where(DesireChoice.couple_id == couple_id, DesireChoice.choice == "yes")
                             .group_by(DesireChoice.item_id).having(func.count(func.distinct(DesireChoice.user_id)) >= 2))).all()
    return sorted(r[0] for r in rows)


async def _reveal(db: AsyncSession, s: GameSession, r: GameRound, members: list[uuid.UUID]) -> None:
    mode = MODES[s.mode]
    ans = (await db.execute(select(GameAnswer).where(GameAnswer.round_id == r.id))).scalars().all()
    amap = {str(x.user_id): x.answer for x in ans}
    ms = [str(m) for m in members]
    if any(v.get("skip") for v in amap.values()):
        r.status, r.result = "skipped", {"skipped": True}
    else:
        r.result = reveal(mode, r.public, r.private, amap, ms)
        r.status = "revealed"
    r.revealed_at = utcnow()
    await _event(db, s, "revealed", {"idx": r.idx, "status": r.status})
    if r.status == "revealed":
        from ..progress import award

        await award(db, s.couple_id, "round", str(r.id), 5)


async def skip(db: AsyncSession, s: GameSession, uid: uuid.UUID, members: list[uuid.UUID], idx: int) -> None:
    """Pominięcie bez kary i bez tłumaczenia — działa w każdej fazie rundy."""
    if s.status != "active" or idx != s.current:
        raise GameError("round_mismatch")
    r = await _round(db, s)
    if r.status == "answering":
        r.status, r.result, r.revealed_at = "skipped", {"skipped": True}, utcnow()
        await _event(db, s, "revealed", {"idx": r.idx, "status": "skipped"})
    await db.commit()
    await _flush_emits(s)


async def next_round(db: AsyncSession, s: GameSession, idx: int) -> None:
    """Przejście dalej. idx = numer rundy, z której przechodzimy (idempotentnie: podwójne kliknięcie nic nie psuje)."""
    if s.status == "finished" and idx == s.current:
        return  # druga osoba kliknęła „dalej” na ostatniej rundzie równocześnie — sesja już zakończona
    if s.status != "active":
        raise GameError("session_not_active")
    if idx != s.current:
        return  # już przeszliśmy
    r = await _round(db, s)
    if r.status == "answering":
        raise GameError("round_open")
    if s.current + 1 >= s.length:
        await _finish(db, s)
    elif not await _take_round(db, s):
        await _finish(db, s, limit=True)  # nigdy w trakcie rundy — dopiero między rundami
    else:
        s.current += 1
        nr = await _round(db, s)
        await _open_round(db, s, nr)
    await db.commit()
    await _flush_emits(s)


async def _finish(db: AsyncSession, s: GameSession, limit: bool = False) -> None:
    mode = MODES[s.mode]
    rounds = (await db.execute(select(GameRound).where(GameRound.session_id == s.id).order_by(GameRound.idx))).scalars().all()
    members = [str(s.created_by)] + [m for m in s.joined if m != str(s.created_by)]
    if len(members) < 2:
        from ..models import CoupleMember

        ms = (await db.execute(select(CoupleMember.user_id).where(CoupleMember.couple_id == s.couple_id))).scalars().all()
        members = [str(s.created_by)] + [str(m) for m in ms if m != s.created_by][:1]
    summ = summarize(mode, [{"status": r.status, "result": r.result, "card": r.card_id} for r in rounds], members)
    if mode.id == "desire":
        summ["mutual"] = await mutual_desires(db, s.couple_id)
    if mode.answer == "like" and summ.get("matched_cards"):
        summ["matched"] = [{"id": c, "q": card_view(c, s.locale).get("q") if not c.startswith("custom:") else
                            next((r.public.get("custom") for r in rounds if r.card_id == c), "")} for c in summ["matched_cards"]]
    if limit:
        summ["limit_reached"] = True
    s.summary, s.status, s.finished_at = summ, "finished", utcnow()
    await _event(db, s, "finished", {"summary_ready": True})
    from ..progress import award

    await award(db, s.couple_id, "session", str(s.id), 20)


async def cancel(db: AsyncSession, s: GameSession, uid: uuid.UUID) -> None:
    if s.status in ("finished", "cancelled"):
        return
    s.status = "cancelled"
    await _event(db, s, "cancelled", {"by": str(uid)})
    await db.commit()
    await _flush_emits(s)


async def tick(db: AsyncSession, s: GameSession) -> bool:
    """Leniwe egzekwowanie timeoutów (wywoływane przy każdym odczycie i przez worker)."""
    if s.status != "active":
        return False
    r = (await db.execute(select(GameRound).where(GameRound.session_id == s.id, GameRound.idx == s.current))).scalar_one_or_none()
    if not r or r.status != "answering" or not r.deadline or r.deadline > utcnow():
        return False
    mode = MODES[s.mode]
    if mode.kind == "reflex":
        # brak reakcji jednej osoby = ta osoba przegrywa rundę; brak obu = pominięcie
        ans = (await db.execute(select(GameAnswer).where(GameAnswer.round_id == r.id))).scalars().all()
        if len(ans) == 1:
            r.status, r.result = "revealed", {"winner": str(ans[0].user_id), "answers": {str(ans[0].user_id): ans[0].answer},
                                              "timeout": True}
            r.revealed_at = utcnow()
            await _event(db, s, "revealed", {"idx": r.idx, "status": "revealed"})
            return True
    r.status, r.result, r.revealed_at = "timed_out", {"skipped": True, "timeout": True}, utcnow()
    await _event(db, s, "revealed", {"idx": r.idx, "status": "timed_out"})
    return True


async def resolve_guess(db: AsyncSession, s: GameSession, uid: uuid.UUID, idx: int, correct: bool) -> None:
    """Znasz mnie? z tekstem: osoba, której odpowiedź zgadywano, ocenia trafność typu partnera."""
    r = await _round(db, s, idx)
    if r.status != "revealed" or MODES[s.mode].score != "guess" or r.result.get("auto"):
        raise GameError("not_resolvable", 400)
    ans = (await db.execute(select(GameAnswer).where(GameAnswer.round_id == r.id))).scalars().all()
    other = next((x for x in ans if x.user_id != uid), None)
    if not other:
        raise GameError("not_resolvable", 400)
    other.resolved = correct
    res = dict(r.result)
    res["correct"] = dict(res["correct"])
    res["correct"][str(other.user_id)] = correct
    r.result = res
    await _event(db, s, "resolved", {"idx": idx})
    if s.status == "finished":
        await _finish_resummarize(db, s)
    await db.commit()
    await _flush_emits(s)


async def _finish_resummarize(db: AsyncSession, s: GameSession) -> None:
    mode = MODES[s.mode]
    rounds = (await db.execute(select(GameRound).where(GameRound.session_id == s.id).order_by(GameRound.idx))).scalars().all()
    members = list(s.summary.get("guess", {}).keys())
    if len(members) == 2:
        s.summary = summarize(mode, [{"status": r.status, "result": r.result, "card": r.card_id} for r in rounds], members)


async def action(db: AsyncSession, s: GameSession, uid: uuid.UUID, members: list[uuid.UUID], idx: int, act: str,
                 data: dict, idem_key: str) -> None:
    """Akcje trybów turowych i dodatkowych: Prawda/wyzwanie, Ruletka, Licytacja, Zgadnij zdjęcie."""
    if s.status != "active" or idx != s.current:
        raise GameError("round_mismatch")
    r = await _round(db, s)
    mode = MODES[s.mode]
    pub = dict(r.public)
    if pub.get("_last_idem") == idem_key:
        return
    rng = random.Random()
    me = str(uid)
    if mode.id == "truthdare":
        if pub.get("active") != me:
            raise GameError("not_your_turn")
        if act == "choose" and pub["state"] == "choose" and data.get("kind") in ("truth", "dare"):
            deck = data["kind"] + ("18" if s.settings.get("adult") else "")
            deck = deck if by_deck().get(deck) else data["kind"]
            c = pick(deck, 1, await _used(db, s.couple_id), rng, adult=bool(s.settings.get("adult")), locale=s.locale)
            if not c:
                raise GameError("no_content")
            pub.update(state="card", kind=data["kind"], card=c[0]["id"])
            db.add(CardHistory(couple_id=s.couple_id, card_id=c[0]["id"]))
        elif act == "swap" and pub["state"] == "card" and pub.get("swaps", 0) < 1:
            other = "dare" if pub["kind"] == "truth" else "truth"
            odeck = other + ("18" if s.settings.get("adult") else "")
            odeck = odeck if by_deck().get(odeck) else other
            c = pick(odeck, 1, await _used(db, s.couple_id), rng, adult=bool(s.settings.get("adult")), locale=s.locale)
            if not c:
                raise GameError("no_content")
            pub.update(kind=other, card=c[0]["id"], swaps=pub.get("swaps", 0) + 1)
        elif act in ("done", "skip") and pub["state"] == "card":
            pub["state"] = act
            r.public = pub
            r.status, r.result, r.revealed_at = ("revealed" if act == "done" else "skipped"), {"done": act == "done", "skipped": act == "skip"}, utcnow()
            await _event(db, s, "revealed", {"idx": r.idx, "status": r.status})
            if act == "done":
                from ..progress import award

                await award(db, s.couple_id, "round", str(r.id), 5)
        else:
            raise GameError("action_invalid", 400)
    elif mode.id == "roulette":
        if act == "spin" and pub["state"] == "spin":
            c = pick("roulette", 1, await _used(db, s.couple_id), rng, locale=s.locale)
            pub.update(state="result", card=c[0]["id"], spun_by=me)
        elif act in ("done", "skip") and pub["state"] == "result":
            r.status, r.result, r.revealed_at = ("revealed" if act == "done" else "skipped"), {"done": act == "done"}, utcnow()
            pub["state"] = act
            r.public = pub
            await _event(db, s, "revealed", {"idx": r.idx, "status": r.status})
            if act == "done":
                from ..progress import award

                await award(db, s.couple_id, "round", str(r.id), 5)
        else:
            raise GameError("action_invalid", 400)
    elif mode.id == "auction":
        # potwierdzenie wykonania przez osobę, która nie wygrała licytacji
        if act != "confirm_done" or r.status != "revealed" or not r.result.get("winner") or r.result["winner"] == me:
            raise GameError("action_invalid", 400)
        res = dict(r.result)
        res["done"] = True
        r.result = res
        await _event(db, s, "resolved", {"idx": r.idx})
    elif mode.id == "guessphoto":
        if act != "more" or pub.get("roles", {}).get(me) != "guesser" or pub.get("stage") != "guess":
            raise GameError("action_invalid", 400)
        pub["level"] = min(16, int(pub.get("level", 1)) + 2)
        await _event(db, s, "hint", {"idx": r.idx, "level": pub["level"]})
    else:
        raise GameError("action_invalid", 400)
    pub["_last_idem"] = idem_key
    r.public = pub
    if pub.get("state") in ("choose", "card", "result", "spin") or mode.id == "guessphoto":
        await _event(db, s, "update", {"idx": r.idx})
    await db.commit()
    await _flush_emits(s)


async def photo_for(db: AsyncSession, s: GameSession, uid: uuid.UUID, idx: int) -> tuple[bytes, int]:
    """Zgadnij zdjęcie: kafelki odkryte do poziomu rundy; autor i po odkryciu — pełne zdjęcie."""
    from ..adapters.storage import storage, tiles_mask

    r = await _round(db, s, idx)
    shown = r.public.get("shown") or {}
    mid = shown.get("media_id") or (r.result or {}).get("media_id")
    if not mid:
        raise GameError("not_found", 404)
    m = await db.get(Media, uuid.UUID(mid))
    if not m or m.couple_id != s.couple_id:
        raise GameError("not_found", 404)
    data = storage().get(m.key)
    if r.status in ("revealed", "skipped", "timed_out") or r.public["roles"].get(str(uid)) == "author":
        return tiles_mask(data, 16), 16
    lvl = int(r.public.get("level", 1))
    return tiles_mask(data, lvl, seed=r.idx + int(s.id.int % 1000)), lvl


async def withdraw_desires(db: AsyncSession, couple_id: uuid.UUID, uid: uuid.UUID) -> None:
    await db.execute(delete(DesireChoice).where(DesireChoice.couple_id == couple_id, DesireChoice.user_id == uid))
    await db.commit()


def catalog() -> list[dict]:
    out = []
    for m in MODES.values():
        out.append({"id": m.id, "kind": m.kind, "lengths": list(m.lengths), "minutes": m.minutes, "live": m.live,
                    "async": m.async_ok, "adult": m.adult, "premium": m.premium, "topic": m.topic, "cover": m.cover,
                    "needs_memories": m.needs_memories, "cards": len(by_deck().get(m.deck, [])) if m.deck != "mix" else
                    sum(len(by_deck().get(d, [])) for d in QUICK_DECKS)})
    return out


__all__ = ["create", "join", "answer", "skip", "next_round", "cancel", "tick", "snapshot", "action", "resolve_guess",
           "catalog", "GameError", "lock", "photo_for", "withdraw_desires", "mutual_desires", "cards", "date"]
