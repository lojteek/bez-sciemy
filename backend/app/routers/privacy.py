"""Prywatność: eksport danych (domyślnie bez prywatnych odpowiedzi i zdjęć), usunięcie konta, retencja."""
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import delete, select, update

from ..adapters.storage import storage
from ..db import get_db
from ..deps import active_couple, current_user, err
from ..models import (
    CalendarEvent,
    DailyAnswer,
    DesireChoice,
    Entitlement,
    GameAnswer,
    GameSession,
    Letter,
    ListItem,
    LocationShare,
    Manual,
    Media,
    Memory,
    Mood,
    Reaction,
    RefreshToken,
    User,
    WidgetDesign,
)
from ..serial import user_out

router = APIRouter(prefix="/privacy", tags=["privacy"])

RETENTION = {
    "moods": "do 90 dni, potem usuwane",
    "reactions": "do 90 dni, potem usuwane",
    "location": "brak historii; ostatnia przybliżona pozycja wygasa po 6 h",
    "game_answers": "przechowywane do rozłączenia pary lub usunięcia konta",
    "push_log": "brak treści; tylko kategoria",
    "deleted_account": "dane konta usuwane od razu; kopie zapasowe rotowane w 30 dni",
    "thought": "wspólne dopasowania „Myślę o Tobie” do rozłączenia pary; nieodwzajemnione kliknięcia 30 dni",
    "restaurants": "treść kart lokali tylko na czas sesji (domyślnie 24 h); współrzędne lokali Google najwyżej 30 dni",
}


def now() -> datetime:
    return datetime.now(UTC)


@router.get("/retention")
async def retention():
    return {"policy": RETENTION}


@router.get("/export")
async def export(include_private: bool = False, u: User = Depends(current_user), db=Depends(get_db)):
    """Eksport JSON. include_private=true dodaje WYŁĄCZNIE własne odpowiedzi użytkownika (nigdy partnera)
    oraz listę własnych plików (bez treści zdjęć)."""
    r = await active_couple(db, u.id)
    out: dict = {"exported_at": now().isoformat(), "user": user_out(u, me=True), "include_private": include_private}
    if r:
        couple, _pid = r
        cid = couple.id
        out["couple"] = {"since": couple.relationship_start.isoformat() if couple.relationship_start else None,
                         "created_at": couple.created_at.isoformat()}
        mems = (await db.execute(select(Memory).where(Memory.couple_id == cid))).scalars().all()
        out["memories"] = [{"title": m.title, "day": m.day.isoformat(), "album": m.album, "place": m.place_label,
                            "milestone": m.milestone, "has_photo": bool(m.media_id)} for m in mems]
        evs = (await db.execute(select(CalendarEvent).where(CalendarEvent.couple_id == cid))).scalars().all()
        out["calendar"] = [{"title": e.title, "day": e.day.isoformat(), "kind": e.kind, "repeat": e.repeat} for e in evs]
        items = (await db.execute(select(ListItem).where(ListItem.couple_id == cid, ListItem.owner_id == u.id))).scalars().all()
        out["lists"] = [{"list": i.list, "title": i.title, "status": i.status} for i in items]
        games = (await db.execute(select(GameSession).where(GameSession.couple_id == cid, GameSession.status == "finished"))).scalars().all()
        out["games"] = [{"mode": g.mode, "finished_at": g.finished_at.isoformat() if g.finished_at else None,
                         "summary": {k: v for k, v in (g.summary or {}).items() if k in ("played", "total", "skipped")}} for g in games]
        from ..models import EatReview, EatVisit, Plant, ThoughtMatch

        tm = (await db.execute(select(ThoughtMatch).where(ThoughtMatch.couple_id == cid))).scalars().all()
        out["thought_matches"] = [{"at": m.created_at.isoformat(), "delta_ms": m.delta_ms} for m in tm]
        vs = (await db.execute(select(EatVisit).where(EatVisit.couple_id == cid))).scalars().all()
        out["restaurants"] = [{"name": v.name, "city": v.city, "status": v.status,
                               "visited_on": v.visited_on.isoformat() if v.visited_on else None} for v in vs]
        pl = (await db.execute(select(Plant).where(Plant.couple_id == cid))).scalars().all()
        out["garden"] = [{"species": p.species, "name": p.name, "planted_at": p.planted_at.isoformat()} for p in pl]
        if include_private:
            revs = (await db.execute(select(EatReview).where(EatReview.user_id == u.id))).scalars().all()
            out["my_restaurant_reviews"] = [{"rating": r.rating, "comment": r.comment, "dish": r.dish} for r in revs]
            man = (await db.execute(select(Manual).where(Manual.user_id == u.id, Manual.couple_id == cid))).scalar_one_or_none()
            out["manual"] = man.fields if man else {}
            ans = (await db.execute(select(GameAnswer).where(GameAnswer.user_id == u.id))).scalars().all()
            out["my_game_answers"] = [a.answer for a in ans]
            da = (await db.execute(select(DailyAnswer).where(DailyAnswer.user_id == u.id))).scalars().all()
            out["my_daily_answers"] = [a.answer for a in da]
            lets = (await db.execute(select(Letter).where(Letter.from_id == u.id, Letter.kind != "voice"))).scalars().all()
            out["my_letters"] = [{"kind": x.kind, "occasion": x.occasion, "body": x.body} for x in lets]
            files = (await db.execute(select(Media).where(Media.owner_id == u.id))).scalars().all()
            out["my_files"] = [{"id": str(m.id), "kind": m.kind, "created_at": m.created_at.isoformat()} for m in files]
    ents = (await db.execute(select(Entitlement).where(Entitlement.user_id == u.id))).scalars().all()
    out["purchases"] = [{"product": e.product, "status": e.status, "platform": e.platform} for e in ents]
    return out


class DeleteIn(BaseModel):
    confirm: str


@router.post("/delete-account")
async def delete_account(b: DeleteIn, u: User = Depends(current_user), db=Depends(get_db)):
    """Usuwa konto: kończy parę (partner nie dziedziczy prywatnych danych tej osoby), usuwa pliki, odpowiedzi,
    nastroje, wybory pragnień, tokeny; anonimizuje rekord użytkownika. Zakupy pozostają w sklepie (rezygnacja po stronie sklepu)."""
    if b.confirm != "DELETE":
        raise err(400, "confirm_required")
    r = await active_couple(db, u.id)
    if r:
        from .couple import end_couple

        await end_couple(db, r[0], u)
    uid = u.id
    files = (await db.execute(select(Media).where(Media.owner_id == uid))).scalars().all()
    for m in files:
        try:
            storage().delete(m.key)
        except FileNotFoundError:
            pass
    for model, col in ((GameAnswer, GameAnswer.user_id), (DailyAnswer, DailyAnswer.user_id), (Mood, Mood.user_id),
                       (DesireChoice, DesireChoice.user_id), (Manual, Manual.user_id), (LocationShare, LocationShare.user_id),
                       (WidgetDesign, WidgetDesign.user_id)):
        await db.execute(delete(model).where(col == uid))
    await db.execute(delete(Letter).where(Letter.from_id == uid))
    from ..models import EatChoice, EatPrefs, EatReview, ThoughtPing

    # prywatne oceny i wybory tej osoby; wspólne dopasowania zostają w historii pary bez autora
    for model, col in ((EatReview, EatReview.user_id), (EatChoice, EatChoice.user_id), (EatPrefs, EatPrefs.user_id),
                       (ThoughtPing, ThoughtPing.user_id)):
        await db.execute(delete(model).where(col == uid))
    await db.execute(update(Memory).where(Memory.author_id == uid).values(media_id=None))
    await db.execute(delete(Reaction).where((Reaction.from_id == uid) | (Reaction.to_id == uid)))
    await db.execute(update(Media).where(Media.owner_id == uid).values(key="deleted", size=0))
    await db.execute(update(RefreshToken).where(RefreshToken.user_id == uid, RefreshToken.revoked_at.is_(None)).values(revoked_at=now()))
    u.email = u.apple_sub = u.google_sub = u.push_token = u.photo_key = None
    u.name, u.eyes, u.notif, u.birthday = "", {}, {}, None
    u.deleted_at = now()
    await db.commit()
    return {"ok": True}


async def purge(db) -> dict:
    """Zadanie retencji (worker): stare nastroje i reakcje, wygasłe pozycje."""
    cutoff = now() - timedelta(days=90)
    a = (await db.execute(delete(Mood).where(Mood.set_at < cutoff))).rowcount
    b = (await db.execute(delete(Reaction).where(Reaction.created_at < cutoff))).rowcount
    from ..models import ThoughtPing

    await db.execute(delete(ThoughtPing).where(ThoughtPing.status.in_(["expired", "cancelled"]), ThoughtPing.created_at < now() - timedelta(days=30)))
    c = (await db.execute(update(LocationShare).where(LocationShare.expires_at < now()).values(lat=None, lng=None))).rowcount
    from .eat import purge_geo

    d = await purge_geo(db)
    await db.commit()
    return {"moods": a, "reactions": b, "locations": c, "eat_geo": d}

