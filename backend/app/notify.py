"""Powiadomienia: skrzynka in-app + bezpieczny push (ogólna treść, cisza nocna, wyciszone kategorie)."""
import uuid
from datetime import datetime
from zoneinfo import ZoneInfo

from sqlalchemy.ext.asyncio import AsyncSession

from .adapters.push import PUSH_KEYS, send_push
from .bus import emit
from .models import Notification, User

CATEGORIES = ("default", "game", "reaction", "daily", "capsule", "reminder", "mood", "thought", "eat", "garden", "pet")


def in_quiet_hours(u: User, at: datetime | None = None) -> bool:
    n = u.notif or {}
    qf, qt = n.get("quiet_from"), n.get("quiet_to")
    if qf is None or qt is None:
        return False
    try:
        h = (at or datetime.now(ZoneInfo(u.tz))).astimezone(ZoneInfo(u.tz)).hour
    except Exception:  # noqa: BLE001
        return False
    qf, qt = int(qf), int(qt)
    return (qf <= h < qt) if qf < qt else (h >= qf or h < qt)


async def notify(db: AsyncSession, user_id: uuid.UUID, couple_id: uuid.UUID | None, category: str, title_key: str,
                 link: str, params: dict | None = None) -> None:
    u = await db.get(User, user_id)
    if not u or u.deleted_at:
        return
    n = Notification(user_id=user_id, couple_id=couple_id, category=category, title_key=title_key, link=link)
    muted = set((u.notif or {}).get("muted", []))
    if category not in muted and not in_quiet_hours(u):
        await send_push(u.push_token, u.locale, title_key if title_key in PUSH_KEYS else category, link, params)
        n.pushed = True
    db.add(n)
    await db.commit()
    if couple_id:
        await emit(couple_id, "notification", {"title_key": title_key, "link": link, **({"params": params} if params else {})}, to=user_id)
