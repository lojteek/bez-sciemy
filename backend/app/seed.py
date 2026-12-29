"""Dane demonstracyjne — oddzielone od produkcji (is_demo=True, wyłączone gdy BZ_DEMO_ENABLED=false).
Wojtek i Ola to para; tester to trzecia osoba do testów izolacji."""
from datetime import date

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from .eyes import clean_eyes
from .models import Couple, CoupleMember, Pet, User

DEMO = {
    "wojtek": dict(email="wojtek@demo.bezsciemy.invalid", name="Wojtek", eyes={"brows": "bold"}),
    "ola": dict(email="ola@demo.bezsciemy.invalid", name="Ola", eyes={"lashes": "long", "accessory": "heart"}),
    "tester": dict(email="tester@demo.bezsciemy.invalid", name="Tester", eyes={"glasses": "round"}),
}


async def ensure_demo(db: AsyncSession) -> dict[str, User]:
    users: dict[str, User] = {}
    for k, v in DEMO.items():
        u = (await db.execute(select(User).where(User.email == v["email"]))).scalar_one_or_none()
        if not u:
            u = User(email=v["email"], name=v["name"], eyes=clean_eyes(v["eyes"]), is_demo=True, locale="pl")
            db.add(u)
            await db.flush()
        users[k] = u
    from .deps import active_couple

    if not await active_couple(db, users["wojtek"].id):
        c = Couple(relationship_start=date(2025, 12, 5), tz="Europe/Warsaw")
        db.add(c)
        await db.flush()
        db.add_all([CoupleMember(couple_id=c.id, user_id=users["wojtek"].id), CoupleMember(couple_id=c.id, user_id=users["ola"].id),
                    Pet(couple_id=c.id, name="Pestka")])
    if not await active_couple(db, users["tester"].id):
        c2 = Couple(tz="Europe/Warsaw")
        db.add(c2)
        await db.flush()
        db.add(CoupleMember(couple_id=c2.id, user_id=users["tester"].id))
    await db.commit()
    return users
