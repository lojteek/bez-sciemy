"""Worker kolejki zadań w Postgres (FOR UPDATE SKIP LOCKED). Uruchomienie: `python -m app.worker`.
Zadania: capsule (dostarczenie kapsuły czasu), reminder (przypomnienie z kalendarza), purge (retencja)."""
import asyncio
import logging
import uuid
from datetime import UTC, date, datetime, timedelta

from sqlalchemy import select

from .db import sessionmaker
from .models import CalendarEvent, CoupleMember, Job, Letter
from .notify import notify

log = logging.getLogger("worker")
MAX_ATTEMPTS = 5


def now() -> datetime:
    return datetime.now(UTC)


async def _members(db, couple_id) -> list[uuid.UUID]:
    return list((await db.execute(select(CoupleMember.user_id).where(CoupleMember.couple_id == couple_id,
                                                                     CoupleMember.left_at.is_(None)))).scalars())


async def handle(db, j: Job) -> None:
    if j.kind == "capsule":
        x = await db.get(Letter, uuid.UUID(j.payload["letter_id"]))
        if x:  # kapsuła otwiera się dla obojga; powiadomienie bez treści
            for uid in await _members(db, j.couple_id):
                await notify(db, uid, j.couple_id, "capsule", "capsule_open", "/us/letters")
    elif j.kind == "reminder":
        e = await db.get(CalendarEvent, uuid.UUID(j.payload["event_id"]))
        if e:
            for uid in await _members(db, j.couple_id):
                await notify(db, uid, j.couple_id, "calendar", "calendar_reminder", "/us/calendar")
            # kolejne wystąpienie wydarzenia cyklicznego
            if e.repeat != "none" and e.remind_days is not None:
                from .routers.space import occurrences

                on = date.fromisoformat(j.payload["on"])
                nxt = [d for d in occurrences(e, on + timedelta(days=1), on + timedelta(days=400))][:1]
                if nxt:
                    at = nxt[0] - timedelta(days=e.remind_days)
                    db.add(Job(kind="reminder", couple_id=j.couple_id, payload={"event_id": str(e.id), "on": nxt[0].isoformat()},
                               run_at=datetime.combine(at, datetime.min.time(), tzinfo=UTC) + timedelta(hours=8)))
    elif j.kind == "thought_expire":
        from .routers.thought import expire_job

        await expire_job(db, uuid.UUID(j.payload["ping_id"]))
    elif j.kind == "eat_review":
        from .routers.eat import review_job

        await review_job(db, uuid.UUID(j.payload["visit_id"]))
    elif j.kind == "eat_expire":
        from .routers.eat import expire_session_job

        await expire_session_job(db, uuid.UUID(j.payload["session_id"]))
    elif j.kind == "purge":
        from .routers.privacy import purge

        await purge(db)
    else:
        raise ValueError(f"unknown job {j.kind}")


async def run_due(limit: int = 50) -> int:
    """Przetwarza zaległe zadania. Bezpieczne przy wielu workerach równolegle. Zwraca liczbę wykonanych."""
    done = 0
    async with sessionmaker()() as db:
        jobs = (await db.execute(select(Job).where(Job.status == "queued", Job.run_at <= now())
                                 .order_by(Job.run_at).limit(limit).with_for_update(skip_locked=True))).scalars().all()
        for j in jobs:
            try:
                await handle(db, j)
                j.status = "done"
                done += 1
            except Exception:  # noqa: BLE001
                j.attempts += 1
                j.status = "failed" if j.attempts >= MAX_ATTEMPTS else "queued"
                j.run_at = now() + timedelta(minutes=2 ** j.attempts)
                log.exception("job %s failed (attempt %s)", j.kind, j.attempts)
        await db.commit()
    return done


async def main() -> None:
    logging.basicConfig(level=logging.INFO)
    last_purge = None
    while True:
        try:
            n = await run_due()
            if n:
                log.info("processed %s jobs", n)
            if last_purge != now().date():
                async with sessionmaker()() as db:
                    db.add(Job(kind="purge", run_at=now()))
                    await db.commit()
                last_purge = now().date()
        except Exception:  # noqa: BLE001
            log.exception("worker loop")
        await asyncio.sleep(15)


if __name__ == "__main__":
    asyncio.run(main())
