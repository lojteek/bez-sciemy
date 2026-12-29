import uuid
from typing import Literal

from fastapi import APIRouter, Depends
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert

from ..deps import Ctx, ctx, err, paired
from ..games import engine
from ..games.modes import MODES
from ..models import CustomCard, Favorite, GameSession, User
from ..premium import couple_premium
from ..progress import mark_active, rounds_left

router = APIRouter(prefix="/games", tags=["games"])


def _gerr(e: engine.GameError):
    return err(e.status, e.code)


async def adult_ok(c: Ctx) -> bool:
    p = await c.partner()
    return bool(c.user.adult_consent_at and p and p.adult_consent_at)


@router.get("/catalog")
async def catalog(c: Ctx = Depends(ctx)):
    favs = set((await c.db.execute(select(Favorite.mode).where(Favorite.user_id == c.user.id))).scalars().all())
    prem = await couple_premium(c.db, c.couple.id)
    adult = await adult_ok(c)
    items = []
    for m in engine.catalog():
        m["favorite"] = m["id"] in favs
        m["locked"] = (m["premium"] and not prem) or (m["adult"] and not adult)
        m["lock_reason"] = "adult" if m["adult"] and not adult else ("premium" if m["premium"] and not prem else None)
        items.append(m)
    return {"modes": items, "premium": prem, "adult": adult, "rounds_left": None if prem else max(0, await rounds_left(c.db, c.couple.id))}


@router.post("/favorites/{mode}")
async def fav(mode: str, c: Ctx = Depends(ctx)):
    if mode not in MODES:
        raise err(404, "mode_unknown")
    await c.db.execute(insert(Favorite).values(id=uuid.uuid4(), user_id=c.user.id, mode=mode).on_conflict_do_nothing())
    await c.db.commit()
    return {"ok": True}


@router.delete("/favorites/{mode}")
async def unfav(mode: str, c: Ctx = Depends(ctx)):
    await c.db.execute(delete(Favorite).where(Favorite.user_id == c.user.id, Favorite.mode == mode))
    await c.db.commit()
    return {"ok": True}


class CreateIn(BaseModel):
    mode: str
    length: int | None = None
    sync: Literal["live", "async"] = "live"
    settings: dict = Field(default_factory=dict)


@router.post("")
async def create(b: CreateIn, c: Ctx = Depends(paired)):
    return await _create(b, c)


async def _create(b: CreateIn, c: Ctx, rematch_of: uuid.UUID | None = None):
    mode = MODES.get(b.mode)
    if not mode:
        raise err(404, "mode_unknown")
    prem = await couple_premium(c.db, c.couple.id)
    if mode.premium and not prem:
        raise err(402, "premium_required")
    if not prem and await rounds_left(c.db, c.couple.id) <= 0:
        raise err(402, "daily_limit")
    adult = await adult_ok(c)
    settings = {k: v for k, v in b.settings.items() if k in ("cats", "max_lvl", "exclude_tags")}
    if b.mode == "truthdare" and b.settings.get("adult") and adult:
        settings["adult"] = True
    try:
        s = await engine.create(c.db, c.couple.id, c.members, c.user.id, b.mode, b.length, b.sync, c.user.locale,
                                settings, adult, rematch_of=rematch_of)
    except engine.GameError as e:
        raise _gerr(e) from e
    from ..notify import notify

    await notify(c.db, c.partner_id, c.couple.id, "game", "game_invite", f"/game/{s.id}")
    return await engine.snapshot(c.db, s, c.user.id, c.user.locale)


@router.get("/active")
async def active(c: Ctx = Depends(ctx)):
    rows = (await c.db.execute(select(GameSession).where(GameSession.couple_id == c.couple.id,
                                                         GameSession.status.in_(["lobby", "active"]))
                               .order_by(GameSession.updated_at.desc()).limit(10))).scalars().all()
    return {"sessions": [{"id": str(s.id), "mode": s.mode, "status": s.status, "current": s.current, "length": s.length,
                          "sync": s.sync, "joined": s.joined, "updated_at": s.updated_at.isoformat()} for s in rows]}


@router.get("/history")
async def history(c: Ctx = Depends(ctx), limit: int = 30):
    rows = (await c.db.execute(select(GameSession).where(GameSession.couple_id == c.couple.id, GameSession.status == "finished")
                               .order_by(GameSession.finished_at.desc()).limit(min(limit, 100)))).scalars().all()
    return {"sessions": [{"id": str(s.id), "mode": s.mode, "summary": s.summary, "finished_at": s.finished_at.isoformat()}
                         for s in rows]}


async def _locked(c: Ctx, sid: uuid.UUID) -> GameSession:
    try:
        return await engine.lock(c.db, sid, c.couple.id)
    except engine.GameError as e:
        raise _gerr(e) from e


@router.get("/{sid}")
async def get(sid: uuid.UUID, c: Ctx = Depends(ctx)):
    s = await _locked(c, sid)
    snap = await engine.snapshot(c.db, s, c.user.id, c.user.locale)
    await c.db.commit()
    await engine._flush_emits(s)
    return snap


async def _run(c: Ctx, sid: uuid.UUID, fn):
    s = await _locked(c, sid)
    try:
        await fn(s)
    except engine.GameError as e:
        await c.db.rollback()
        raise _gerr(e) from e
    await mark_active(c.db, c.couple.id, c.user.id)
    await c.db.commit()
    s = await _locked(c, sid)
    snap = await engine.snapshot(c.db, s, c.user.id, c.user.locale)
    await c.db.commit()
    return snap


@router.post("/{sid}/join")
async def join(sid: uuid.UUID, c: Ctx = Depends(paired)):
    return await _run(c, sid, lambda s: engine.join(c.db, s, c.user.id))


class AnswerIn(BaseModel):
    idx: int
    answer: dict
    idem: str = Field(min_length=8, max_length=64)


@router.post("/{sid}/answer")
async def answer(sid: uuid.UUID, b: AnswerIn, c: Ctx = Depends(paired)):
    return await _run(c, sid, lambda s: engine.answer(c.db, s, c.user.id, c.members, b.idx, b.answer, b.idem))


class IdxIn(BaseModel):
    idx: int


@router.post("/{sid}/skip")
async def skip(sid: uuid.UUID, b: IdxIn, c: Ctx = Depends(paired)):
    return await _run(c, sid, lambda s: engine.skip(c.db, s, c.user.id, c.members, b.idx))


@router.post("/{sid}/next")
async def next_(sid: uuid.UUID, b: IdxIn, c: Ctx = Depends(paired)):
    prem = await couple_premium(c.db, c.couple.id)
    return await _run(c, sid, lambda s: engine.next_round(c.db, s, b.idx, prem))


class ActionIn(BaseModel):
    idx: int
    act: str
    data: dict = Field(default_factory=dict)
    idem: str = Field(min_length=8, max_length=64)


@router.post("/{sid}/action")
async def action(sid: uuid.UUID, b: ActionIn, c: Ctx = Depends(paired)):
    return await _run(c, sid, lambda s: engine.action(c.db, s, c.user.id, c.members, b.idx, b.act, b.data, b.idem))


class ResolveIn(BaseModel):
    idx: int
    correct: bool


@router.post("/{sid}/resolve")
async def resolve(sid: uuid.UUID, b: ResolveIn, c: Ctx = Depends(paired)):
    return await _run(c, sid, lambda s: engine.resolve_guess(c.db, s, c.user.id, b.idx, b.correct))


@router.post("/{sid}/cancel")
async def cancel(sid: uuid.UUID, c: Ctx = Depends(ctx)):
    return await _run(c, sid, lambda s: engine.cancel(c.db, s, c.user.id))


@router.post("/{sid}/rematch")
async def rematch(sid: uuid.UUID, c: Ctx = Depends(paired)):
    s = await _locked(c, sid)
    if s.status not in ("finished", "cancelled"):
        raise err(409, "session_not_finished")
    # idempotentnie: jeśli rewanż już istnieje — zwróć go
    ex = (await c.db.execute(select(GameSession).where(GameSession.rematch_of == s.id))).scalars().first()
    if ex:
        return await engine.snapshot(c.db, ex, c.user.id, c.user.locale)
    b = CreateIn(mode=s.mode, length=s.length if s.length in MODES[s.mode].lengths else None, sync=s.sync, settings=s.settings)
    snap = await _create(b, c, rematch_of=s.id)  # w tej samej transakcji co blokada => jeden rewanż
    from ..bus import emit

    await emit(c.couple.id, "game.rematch", {"session": str(s.id), "new": snap["id"]})
    return snap


@router.get("/{sid}/photo/{idx}")
async def photo(sid: uuid.UUID, idx: int, c: Ctx = Depends(ctx), fmt: str = "jpeg"):
    s = await _locked(c, sid)
    try:
        data, lvl = await engine.photo_for(c.db, s, c.user.id, idx)
    except engine.GameError as e:
        raise _gerr(e) from e
    if fmt == "data":  # dla klientów, które nie mogą dołączyć nagłówka autoryzacji do <Image>
        import base64

        return {"data": "data:image/jpeg;base64," + base64.b64encode(data).decode(), "level": lvl}
    return Response(data, media_type="image/jpeg", headers={"Cache-Control": "private, no-store"})


@router.get("/{sid}/share.png")
async def share(sid: uuid.UUID, c: Ctx = Depends(ctx), include_answers: bool = False):
    """Karta do relacji 1080×1920. Domyślnie bez prywatnych odpowiedzi i zdjęć."""
    s = await _locked(c, sid)
    if s.status != "finished":
        raise err(409, "session_not_finished")
    from ..share import render_share

    p = await c.partner()
    names = [c.user.name, p.name if p else ""]
    png = render_share(s.mode, s.summary, names, [str(c.user.id), str(c.partner_id)], c.user.locale, include_answers)
    return Response(png, media_type="image/png")


class CustomIn(BaseModel):
    deck: Literal["food", "movies", "restaurants", "dates"]
    text: str = Field(min_length=1, max_length=120)
    tags: list[str] = Field(default_factory=list, max_length=5)


@router.post("/custom-cards")
async def custom_card(b: CustomIn, c: Ctx = Depends(ctx)):
    cc = CustomCard(couple_id=c.couple.id, deck=b.deck, text=b.text.strip(), tags=b.tags, created_by=c.user.id)
    c.db.add(cc)
    await c.db.commit()
    return {"id": f"custom:{cc.id}", "text": cc.text}


@router.get("/custom-cards/{deck}")
async def custom_cards(deck: str, c: Ctx = Depends(ctx)):
    rows = (await c.db.execute(select(CustomCard).where(CustomCard.couple_id == c.couple.id, CustomCard.deck == deck))).scalars().all()
    return {"cards": [{"id": f"custom:{r.id}", "text": r.text} for r in rows]}


@router.delete("/custom-cards/{cid}")
async def del_custom(cid: uuid.UUID, c: Ctx = Depends(ctx)):
    await c.db.execute(delete(CustomCard).where(CustomCard.id == cid, CustomCard.couple_id == c.couple.id))
    await c.db.commit()
    return {"ok": True}


@router.get("/desires/mutual")
async def desires(c: Ctx = Depends(paired)):
    if not await adult_ok(c):
        raise err(403, "adult_consent_required")
    from ..games.content import card_view

    ids = await engine.mutual_desires(c.db, c.couple.id)
    return {"mutual": [card_view(i, c.user.locale) for i in ids],
            "note": "match_not_consent"}  # dopasowanie nie oznacza zgody na działanie


@router.delete("/desires")
async def withdraw(c: Ctx = Depends(ctx)):
    await engine.withdraw_desires(c.db, c.couple.id, c.user.id)
    return {"ok": True}


_ = User
