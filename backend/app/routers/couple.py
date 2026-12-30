from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from ..bus import emit
from ..config import get_settings
from ..db import get_db
from ..deps import Ctx, active_couple, ctx, current_user, err
from ..models import Block, Couple, CoupleMember, GameSession, Job, PairInvite, Report, User
from ..security import new_token, now, pair_code, sha
from ..serial import user_out

router = APIRouter(prefix="/couple", tags=["couple"])

LINK_BASE = "https://bezsciemy.app/p/"


def add_months(d: date, months: int) -> date:
    import calendar

    y, m = divmod(d.month - 1 + months, 12)
    y += d.year
    m += 1
    return date(y, m, min(d.day, calendar.monthrange(y, m)[1]))


def together(start: date | None, today: date) -> dict:
    """Czas razem: dni oraz lata/miesiące/dni (29.02 i końce miesięcy przycinane do ostatniego dnia)."""
    if not start or start > today:
        return {"days": None}
    months = (today.year - start.year) * 12 + today.month - start.month
    if add_months(start, months) > today:
        months -= 1
    anchor = add_months(start, months)
    return {"days": (today - start).days, "y": months // 12, "m": months % 12, "d": (today - anchor).days}


async def couple_out(c: Ctx) -> dict:
    p = await c.partner()
    return {
        "id": str(c.couple.id),
        "relationship_start": c.couple.relationship_start.isoformat() if c.couple.relationship_start else None,
        "counter_mode": c.couple.counter_mode,
        "tz": c.couple.tz,
        "adult_enabled": c.couple.adult_enabled,
        "together": together(c.couple.relationship_start, c.today()),
        "me": user_out(c.user, me=True),
        "partner": user_out(p) if p else None,
        "today": c.today().isoformat(),
    }


async def _ensure_solo_couple(db: AsyncSession, u: User) -> Couple:
    r = await active_couple(db, u.id)
    if r:
        return r[0]
    c = Couple(tz=u.tz)
    db.add(c)
    await db.flush()
    db.add(CoupleMember(couple_id=c.id, user_id=u.id))
    await db.flush()
    return c


@router.get("")
async def get_couple(c: Ctx = Depends(ctx)):
    return await couple_out(c)


@router.post("/start")
async def start_solo(u: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Tryb solo: przestrzeń pary bez partnera (można oglądać aplikację)."""
    await _ensure_solo_couple(db, u)
    await db.commit()
    r = await active_couple(db, u.id)
    assert r
    return await couple_out(Ctx(u, r[0], r[1], db))


class CouplePatch(BaseModel):
    relationship_start: date | None = None
    counter_mode: Literal["days", "ymd"] | None = None
    tz: str | None = None


@router.patch("")
async def patch_couple(b: CouplePatch, c: Ctx = Depends(ctx)):
    if b.relationship_start is not None:
        if b.relationship_start > c.today():
            raise err(400, "date_in_future")
        c.couple.relationship_start = b.relationship_start
    if b.counter_mode:
        c.couple.counter_mode = b.counter_mode
    if b.tz:
        from zoneinfo import ZoneInfo

        try:
            ZoneInfo(b.tz)
        except Exception as e:  # noqa: BLE001
            raise err(400, "tz_invalid") from e
        c.couple.tz = b.tz
    await c.db.commit()
    await emit(c.couple.id, "couple", {})
    return await couple_out(c)


# ---------- Zaproszenia ----------
@router.post("/invite")
async def create_invite(u: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    r = await active_couple(db, u.id)
    if r and r[1]:
        raise err(409, "already_paired")
    await _ensure_solo_couple(db, u)
    # poprzednie zaproszenia unieważnione — jeden aktywny kod
    await db.execute(update(PairInvite).where(PairInvite.inviter_id == u.id, PairInvite.used_at.is_(None),
                                              PairInvite.revoked_at.is_(None)).values(revoked_at=now()))
    token = new_token(24)
    for _ in range(5):
        code = pair_code()
        clash = (await db.execute(select(PairInvite.id).where(PairInvite.code == code, PairInvite.used_at.is_(None),
                                                              PairInvite.revoked_at.is_(None),
                                                              PairInvite.expires_at > now()))).first()
        if not clash:
            break
    inv = PairInvite(inviter_id=u.id, code=code, link_token_hash=sha(token),
                     expires_at=now() + timedelta(seconds=get_settings().invite_ttl_s))
    db.add(inv)
    await db.commit()
    return {"code": code, "link": LINK_BASE + token, "expires_at": inv.expires_at.isoformat()}


@router.delete("/invite")
async def revoke_invite(u: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    await db.execute(update(PairInvite).where(PairInvite.inviter_id == u.id, PairInvite.used_at.is_(None)).values(revoked_at=now()))
    await db.commit()
    return {"ok": True}


class JoinIn(BaseModel):
    code: str | None = Field(default=None, max_length=8)
    token: str | None = Field(default=None, max_length=200)


async def _find_invite(db: AsyncSession, b: JoinIn) -> PairInvite:
    if b.token:
        tok = b.token.rsplit("/", 1)[-1]
        q = select(PairInvite).where(PairInvite.link_token_hash == sha(tok))
    elif b.code:
        q = select(PairInvite).where(PairInvite.code == b.code.strip().upper()).order_by(PairInvite.created_at.desc()).limit(1)
    else:
        raise err(400, "code_required")
    inv = (await db.execute(q)).scalar_one_or_none()
    if not inv:
        raise err(404, "code_invalid")
    if inv.revoked_at:
        raise err(410, "code_revoked")
    if inv.used_at:
        raise err(410, "code_used")
    if inv.expires_at < now():
        raise err(410, "code_expired")
    return inv


async def _blocked(db: AsyncSession, a, b) -> bool:
    q = select(Block.id).where(or_((Block.blocker_id == a) & (Block.blocked_id == b), (Block.blocker_id == b) & (Block.blocked_id == a)))
    return (await db.execute(q)).first() is not None


@router.post("/join/preview")
async def join_preview(b: JoinIn, u: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    inv = await _find_invite(db, b)
    if inv.inviter_id == u.id:
        raise err(400, "own_code")
    inviter = await db.get(User, inv.inviter_id)
    assert inviter
    return {"inviter": {"name": inviter.name, "photo": user_out(inviter)["photo"]}, "expires_at": inv.expires_at.isoformat()}


@router.post("/join")
async def join(b: JoinIn, u: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Potwierdzenie parowania przez osobę dołączającą. Transakcyjnie, z blokadą wiersza zaproszenia."""
    inv = await _find_invite(db, b)
    inv = (await db.execute(select(PairInvite).where(PairInvite.id == inv.id).with_for_update())).scalar_one()
    if inv.used_at:
        raise err(410, "code_used")
    if inv.inviter_id == u.id:
        raise err(400, "own_code")
    if await _blocked(db, inv.inviter_id, u.id):
        raise err(403, "blocked")
    mine = await active_couple(db, u.id)
    if mine and mine[1]:
        raise err(409, "already_paired")
    theirs = await active_couple(db, inv.inviter_id)
    if not theirs:
        raise err(410, "code_revoked")
    couple, partner = theirs
    if partner:
        raise err(409, "couple_full")
    if mine:  # porzucamy pustą przestrzeń solo dołączającego
        mc, _ = mine
        mc.status, mc.ended_at = "ended", now()
        await db.execute(update(CoupleMember).where(CoupleMember.couple_id == mc.id).values(left_at=now()))
    db.add(CoupleMember(couple_id=couple.id, user_id=u.id))
    inv.used_at, inv.used_by = now(), u.id
    try:
        await db.commit()
    except IntegrityError as e:
        await db.rollback()
        raise err(409, "already_paired") from e
    await emit(couple.id, "paired", {"user_id": str(u.id)})
    from ..notify import notify

    await notify(db, inv.inviter_id, couple.id, "default", "paired", "/today")
    r = await active_couple(db, u.id)
    assert r
    return await couple_out(Ctx(u, r[0], r[1], db))


async def end_couple(db: AsyncSession, couple: Couple, by: User) -> None:
    """Rozłączenie: bez zgody partnera. Unieważnia gry, zadania, zaproszenia; nowa para nie dziedziczy danych."""
    couple.status, couple.ended_at = "ended", now()
    await db.execute(update(CoupleMember).where(CoupleMember.couple_id == couple.id, CoupleMember.left_at.is_(None)).values(left_at=now()))
    await db.execute(update(GameSession).where(GameSession.couple_id == couple.id, GameSession.status.in_(["lobby", "active"]))
                     .values(status="cancelled"))
    await db.execute(update(Job).where(Job.couple_id == couple.id, Job.status == "queued").values(status="cancelled"))
    # oczekujące „Myślę o Tobie” i otwarte sesje „Gdzie jemy?” wygasają razem z parą
    from ..models import EatSession, ThoughtPing

    await db.execute(update(ThoughtPing).where(ThoughtPing.couple_id == couple.id, ThoughtPing.status == "pending").values(status="cancelled"))
    await db.execute(update(EatSession).where(EatSession.couple_id == couple.id, EatSession.status.in_(["invited", "active"]))
                     .values(status="cancelled", pool=[]))
    await db.execute(update(PairInvite).where(PairInvite.inviter_id == by.id, PairInvite.used_at.is_(None)).values(revoked_at=now()))
    await db.commit()
    # klient czyści cache, widżety i rozłącza kanał
    await emit(couple.id, "couple_ended", {})
    from ..ws import kick_couple

    await kick_couple(couple.id)


@router.post("/disconnect")
async def disconnect(c: Ctx = Depends(ctx)):
    await end_couple(c.db, c.couple, c.user)
    return {"ok": True}


class BlockIn(BaseModel):
    report: bool = False
    reason: Literal["abuse", "harassment", "spam", "other"] = "other"
    note: str = Field(default="", max_length=500)


@router.post("/block")
async def block_partner(b: BlockIn, c: Ctx = Depends(ctx)):
    if not c.partner_id:
        raise err(409, "waiting_for_partner")
    pid = c.partner_id
    c.db.add(Block(blocker_id=c.user.id, blocked_id=pid))
    if b.report:
        c.db.add(Report(reporter_id=c.user.id, target_user_id=pid, reason=b.reason, note=b.note))
    await c.db.flush()
    await end_couple(c.db, c.couple, c.user)
    return {"ok": True}
