"""Minigry (E7): wynik sprawdzany czasem gry na serwerze, nagroda raz i w dziennym limicie, rekordy,
przyjazna rywalizacja i gry wspólne na dwóch telefonach (zaproszenie, dołączenie, przekaz ruchów)."""
import asyncio
import uuid
from datetime import timedelta

from sqlalchemy import update

from app import db as dbmod
from app.adapters import push as PU
from app.models import PetGameRun
from app.petgame import minigames as MG
from app.petgame.live import PetHub
from app.security import now
from tests.test_petgame import adopt_pair


async def age(run: str, secs: float):
    """Udaje, że gra trwała `secs` sekund (czas startu zapisany przez serwer)."""
    async with dbmod.sessionmaker()() as db:
        await db.execute(update(PetGameRun).where(PetGameRun.id == uuid.UUID(run)).values(started_at=now() - timedelta(seconds=secs)))
        await db.commit()


async def play(x, game, score, secs=60, coop=False):
    r = await x.post("/pet/games/start", {"game": game, "coop": coop})
    await age(r["run"], secs)
    return r, await x.post("/pet/games/finish", {"run": r["run"], "score": score})


def test_catalog_has_ten_games_two_coop():
    assert len(MG.GAMES) == 10
    assert {g for g, m in MG.GAMES.items() if m["coop"]} == {"memory", "tower"}
    for g in MG.GAMES:
        assert MG.coins_for(g, 10**6, False) == MG.GAMES[g]["cap"]  # nagroda za grę ma sufit


async def test_score_checked_against_play_time_and_reward_once(pair):
    a, b, _ = pair
    await adopt_pair(a, b)
    r = await a.post("/pet/games/start", {"game": "snack"})
    assert r["seed"] > 0
    await age(r["run"], 2)
    bad = await a.post("/pet/games/finish", {"run": r["run"], "score": 500})  # 500 przekąsek w 2 s — niemożliwe
    assert bad["status"] == "rejected" and bad["coins"] == 0 and not bad["record"]
    _, ok = await play(a, "snack", 42, secs=40)
    assert ok["status"] == "done" and ok["coins"] == MG.coins_for("snack", 42, False) and ok["record"]
    again = await a.post("/pet/games/finish", {"run": _["run"], "score": 99})  # ponowione żądanie
    assert again["repeat"] and again["score"] == 42 and again["coins"] == ok["coins"]
    lst = await a.get("/pet/games")
    snack = next(g for g in lst["games"] if g["id"] == "snack")
    assert snack["best"]["me"] == 42 and snack["best"]["partner"] is None
    assert lst["coins_left"] == MG.DAILY_COINS - ok["coins"]


async def test_short_game_no_reward_and_daily_cap(pair):
    a, b, _ = pair
    await adopt_pair(a, b)
    _, short = await play(a, "keepy", 3, secs=2)
    assert short["status"] == "done" and short["coins"] == 0  # przypadkowe wyjście: wynik jest, nagrody nie
    total = 0
    for _i in range(12):
        _, r = await play(a, "tower", 200, secs=120)
        total += r["coins"]
    assert total == MG.DAILY_COINS and r["coins_left"] == 0


async def test_rivalry_records_and_partner_notified_once(pair):
    a, b, _ = pair
    await adopt_pair(a, b)
    await play(b, "jump", 100)
    PU.sent.clear()
    _, r = await play(a, "jump", 150)
    assert r["record"] and r["partner_best"] == 100
    _, r2 = await play(a, "jump", 180)
    assert r2["record"] and r2["best"] == 150
    assert len([m for m in PU.sent if m["category"] == "pet_record"]) == 1  # zachęta najwyżej raz dziennie
    lb = next(g for g in (await b.get("/pet/games"))["games"] if g["id"] == "jump")["best"]
    assert lb == {"me": 100, "partner": 180, "coop": None}


async def test_coop_invite_join_finish(pair):
    a, b, c = pair
    await adopt_pair(a, b)
    await a.post("/pet/games/start", {"game": "snack", "coop": True}, expect=409)  # przekąski nie są wspólne
    r = await a.post("/pet/games/start", {"game": "tower", "coop": True})
    await c.post("/pet/games/join", {"run": r["run"]}, expect=404)  # obca para
    await a.post("/pet/games/join", {"run": r["run"]}, expect=409)  # sam do siebie
    j = await b.post("/pet/games/join", {"run": r["run"]})
    assert j["seed"] == r["seed"] and j["starter"] == r["starter"]
    await age(r["run"], 90)
    res, again = await asyncio.gather(a.post("/pet/games/finish", {"run": r["run"], "score": 30}),
                                      b.post("/pet/games/finish", {"run": r["run"], "score": 30}))
    coins = [x["coins"] for x in (res, again)]
    assert coins[0] == coins[1] == MG.coins_for("tower", 30, True)  # jedna nagroda, obie strony widzą ten sam wynik
    assert sum(1 for x in (res, again) if x.get("repeat")) == 1
    best = next(g for g in (await b.get("/pet/games"))["games"] if g["id"] == "tower")["best"]
    assert best["coop"] == 30 and best["me"] is None


async def test_sleeping_pet_does_not_play(pair):
    a, b, _ = pair
    await adopt_pair(a, b)
    await a.post("/pet/care", {"kind": "sleep", "idem": uuid.uuid4().hex})
    await a.post("/pet/games/start", {"game": "memory"}, expect=409)


def test_hub_relays_game_moves_only_to_games_room():
    h = PetHub()
    h.room("c", "a", "games", "game", now=0)
    h.room("c", "b", "living", now=0)
    msg = {"act": "drop", "run": "r1", "data": {"x": 0.4}, "n": 3}
    assert h.game("c", "a", msg) == []  # druga osoba nie jest w salonie gier
    h.room("c", "b", "games", "game", now=1)
    assert h.game("c", "a", msg) == [("pet.game", {"from": "a", "run": "r1", "act": "drop", "data": {"x": 0.4}, "n": 3}, "b")]
    assert h.game("c", "a", {**msg, "act": "hack"}) == []
    assert h.game("c", "a", {**msg, "data": {"x": "y" * 900}}) == []
