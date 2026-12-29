import uuid
from dataclasses import dataclass
from datetime import date, datetime
from zoneinfo import ZoneInfo

import jwt
from fastapi import Depends, Header, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from .db import get_db
from .models import Couple, CoupleMember, User
from .security import decode_access, now


def err(status: int, code: str, **extra) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, **extra})


async def current_user(authorization: str = Header(default=""), db: AsyncSession = Depends(get_db)) -> User:
    if not authorization.startswith("Bearer "):
        raise err(401, "unauthorized")
    try:
        uid_ = decode_access(authorization[7:])
    except jwt.PyJWTError as e:
        raise err(401, "unauthorized") from e
    u = await db.get(User, uid_)
    if not u or u.deleted_at:
        raise err(401, "unauthorized")
    return u


@dataclass
class Ctx:
    user: User
    couple: Couple
    partner_id: uuid.UUID | None
    db: AsyncSession

    @property
    def members(self) -> list[uuid.UUID]:
        return [self.user.id] + ([self.partner_id] if self.partner_id else [])

    def today(self) -> date:
        return datetime.now(ZoneInfo(self.couple.tz)).date()

    def local_now(self) -> datetime:
        return datetime.now(ZoneInfo(self.couple.tz))

    async def partner(self) -> User | None:
        return await self.db.get(User, self.partner_id) if self.partner_id else None


async def active_couple(db: AsyncSession, user_id: uuid.UUID) -> tuple[Couple, uuid.UUID | None] | None:
    m = (await db.execute(select(CoupleMember).where(CoupleMember.user_id == user_id, CoupleMember.left_at.is_(None)))).scalar_one_or_none()
    if not m:
        return None
    c = await db.get(Couple, m.couple_id)
    if not c or c.status != "active":
        return None
    other = (await db.execute(select(CoupleMember.user_id).where(CoupleMember.couple_id == c.id, CoupleMember.left_at.is_(None),
                                                                 CoupleMember.user_id != user_id))).scalar_one_or_none()
    return c, other


async def ctx(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)) -> Ctx:
    r = await active_couple(db, user.id)
    if not r:
        raise err(409, "no_couple")
    c, other = r
    return Ctx(user, c, other, db)


async def paired(c: Ctx = Depends(ctx)) -> Ctx:
    """Wymaga drugiej osoby (gry, reakcje)."""
    if not c.partner_id:
        raise err(409, "waiting_for_partner")
    return c


__all__ = ["Ctx", "ctx", "paired", "current_user", "err", "now", "active_couple"]
