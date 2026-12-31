"""Minigry ze zwierzakiem (E7): start z ziarnem od serwera, zapis wyniku sprawdzany czasem gry, nagrody w dziennym
limicie, rekordy (mój, drugiej osoby, wspólny) i gry wspólne na dwóch telefonach (zaproszenie, dołączenie;
ruchy idą kanałem na żywo — patrz petgame/live.py)."""
import random
import uuid
from datetime import datetime, time
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from ..bus import emit
from ..deps import Ctx, ctx, err
from ..models import PetGameRun, XpLedger
from ..petgame import minigames as MG
from ..petgame import needs as PN
from ..progress import _bump, award
from ..security import now
from .pet import _adopted, _event, _locked, _pet

router = APIRouter(prefix="/pet/games", tags=["pet"])


async def _coins_today(c: Ctx) -> int:
    start = datetime.combine(c.today(), time.min, tzinfo=ZoneInfo(c.couple.tz))
    q = select(func.coalesce(func.sum(XpLedger.coins), 0)).where(XpLedger.couple_id == c.couple.id, XpLedger.source == "minigame",
                                                                   XpLedger.created_at >= start)
    return int((await c.db.execute(q)).scalar_one())


async def _bests(c: Ctx) -> dict:
    """Rekordy na grę: mój, drugiej osoby (gry solo) i wspólny (gry na dwóch telefonach)."""
    rows = (await c.db.execute(
        select(PetGameRun.game, PetGameRun.user_id, PetGameRun.coop, func.max(PetGameRun.score))
        .where(PetGameRun.couple_id == c.couple.id, PetGameRun.status == "done")
        .group_by(PetGameRun.game, PetGameRun.user_id, PetGameRun.coop)
    )).all()
    out: dict = {g: {"me": None, "partner": None, "coop": None} for g in MG.GAMES}
    for game, uid, coop, best in rows:
        if game not in out:
            continue
        k = "coop" if coop else "me" if uid == c.user.id else "partner"
        out[game][k] = max(out[game][k] or 0, best or 0)
    return out


@router.get("")
async def list_games(c: Ctx = Depends(ctx)):
    left = max(0, MG.DAILY_COINS - await _coins_today(c))
    bests = await _bests(c)
    games = [{"id": g, "coop": m["coop"], "best": bests[g]} for g, m in MG.GAMES.items()]
    return {"games": games, "coins_left": left, "daily_coins": MG.DAILY_COINS, "partner": bool(c.partner_id)}


class StartIn(BaseModel):
    game: str
    coop: bool = False


@router.post("/start")
async def start(b: StartIn, c: Ctx = Depends(ctx)):
    if b.game not in MG.GAMES:
        raise err(404, "game_unknown")
    p = await _pet(c)
    if not _adopted(p):
        raise err(409, "pet_not_adopted")
    if p.sleep_since is not None:
        raise err(409, "pet_asleep")
    if b.coop and (not MG.GAMES[b.game]["coop"] or not c.partner_id):
        raise err(409, "coop_unavailable")
    run = PetGameRun(id=uuid.uuid4(), couple_id=c.couple.id, user_id=c.user.id, game=b.game, seed=random.randint(1, 2**31 - 2),
                     coop=b.coop, started_at=now())
    c.db.add(run)
    await c.db.commit()
    if b.coop:
        await emit(c.couple.id, "pet.game.invite", {"run": str(run.id), "game": b.game, "from": str(c.user.id)}, to=c.partner_id)
    return {"run": str(run.id), "seed": run.seed, "game": b.game, "coop": b.coop, "starter": str(c.user.id)}


class JoinIn(BaseModel):
    run: uuid.UUID


@router.post("/join")
async def join(b: JoinIn, c: Ctx = Depends(ctx)):
    run = (await c.db.execute(select(PetGameRun).where(PetGameRun.id == b.run, PetGameRun.couple_id == c.couple.id).with_for_update())).scalar_one_or_none()
    if not run or not run.coop:
        raise err(404, "run_unknown")
    if run.user_id == c.user.id or run.status != "open" or (now() - run.started_at).total_seconds() > MG.JOIN_S:
        raise err(409, "run_closed")
    if run.joined_by and run.joined_by != c.user.id:
        raise err(409, "run_closed")
    run.joined_by = c.user.id
    await c.db.commit()
    await emit(c.couple.id, "pet.game.join", {"run": str(run.id), "by": str(c.user.id)}, to=run.user_id)
    return {"run": str(run.id), "seed": run.seed, "game": run.game, "coop": True, "starter": str(run.user_id)}


class FinishIn(BaseModel):
    run: uuid.UUID
    score: int = Field(ge=0, le=1_000_000)


@router.post("/finish")
async def finish(b: FinishIn, c: Ctx = Depends(ctx)):
    run = (await c.db.execute(select(PetGameRun).where(PetGameRun.id == b.run, PetGameRun.couple_id == c.couple.id).with_for_update())).scalar_one_or_none()
    if not run or c.user.id not in (run.user_id, run.joined_by):
        raise err(404, "run_unknown")
    bests = await _bests(c)
    mine = "coop" if run.coop else "me" if run.user_id == c.user.id else "partner"
    best_before = bests[run.game][mine]
    if run.status != "open":  # powtórzone żądanie: ten sam wynik, bez drugiej nagrody
        return {"score": run.score or 0, "status": run.status, "coins": run.coins, "best": best_before, "record": False,
                "partner_best": bests[run.game]["partner"], "coins_left": max(0, MG.DAILY_COINS - await _coins_today(c)), "repeat": True}
    secs = (now() - run.started_at).total_seconds()
    run.finished_at = now()
    if secs > MG.MAX_S + 60:
        run.status, run.score = "expired", 0
    elif not MG.plausible(run.game, b.score, secs):
        run.status, run.score = "rejected", 0  # wynik niemożliwy w tym czasie: bez rekordu i nagrody
    else:
        run.status, run.score = "done", b.score
    coins = 0
    if run.status == "done" and secs >= MG.MIN_S:
        left = max(0, MG.DAILY_COINS - await _coins_today(c))
        coins = min(left, MG.coins_for(run.game, run.score, run.coop))
        if await award(c.db, c.couple.id, "minigame", str(run.id), 2, coins=coins):
            run.coins = coins
        p = await _locked(c)
        if _adopted(p):
            p.joy = PN.clamp(p.joy + MG.JOY)
            p.energy = PN.clamp(p.energy - MG.ENERGY)
            p.version += 1  # gra cieszy zwierzaka; rozwój (XP) zostaje przy opiece, żeby trwał miesiące
    record = run.status == "done" and run.score > 0 and (best_before is None or run.score > best_before)
    if record and run.coop:
        await _event(c, "game_record", {"game": run.game, "score": run.score, "coop": True}, user=False)
    elif record:
        await _event(c, "game_record", {"game": run.game, "score": run.score})
    await c.db.commit()
    pb = bests[run.game]["partner"]
    # przyjazna rywalizacja: drugą osobę zachęcamy, gdy jej rekord został pobity (najwyżej raz dziennie na grę)
    if record and not run.coop and c.partner_id and pb is not None and run.score > pb:
        if await _bump(c.db, c.couple.id, f"pgrec:{run.game}:{c.today()}") == 1:
            await c.db.commit()
            from ..notify import notify
            await notify(c.db, c.partner_id, c.couple.id, "pet", "pet_record", "/us/pet")
        else:
            await c.db.commit()
    await emit(c.couple.id, "pet", {"by": str(c.user.id), "act": "game", "game": run.game})
    return {"score": run.score, "status": run.status, "coins": run.coins, "best": best_before, "record": record, "partner_best": pb,
            "coins_left": max(0, MG.DAILY_COINS - await _coins_today(c))}
