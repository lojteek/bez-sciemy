"""Premium: jedna osoba płaci, oboje korzystają w AKTYWNEJ parze. Uprawnienie zostaje przy kupującym."""
import uuid

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from .models import CoupleMember, Entitlement
from .security import now

PREMIUM_PRODUCTS = ("premium_month", "premium_year", "premium_life")


async def user_premium(db: AsyncSession, user_id: uuid.UUID) -> Entitlement | None:
    q = select(Entitlement).where(Entitlement.user_id == user_id, Entitlement.product.in_(PREMIUM_PRODUCTS),
                                  Entitlement.status.in_(["active", "cancelled"]),  # anulowane działa do końca okresu
                                  or_(Entitlement.expires_at.is_(None), Entitlement.expires_at > now()))
    return (await db.execute(q.limit(1))).scalar_one_or_none()


async def couple_premium(db: AsyncSession, couple_id: uuid.UUID) -> bool:
    ms = (await db.execute(select(CoupleMember.user_id).where(CoupleMember.couple_id == couple_id, CoupleMember.left_at.is_(None)))).scalars().all()
    for m in ms:
        if await user_premium(db, m):
            return True
    return False
