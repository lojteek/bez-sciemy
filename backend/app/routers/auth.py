import hmac
import secrets
import uuid
from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from ..adapters.auth_providers import ProviderError, verify_apple, verify_google
from ..adapters.email import EmailError, send_code
from ..config import get_settings
from ..db import get_db
from ..deps import active_couple, current_user, err
from ..flags import compute
from ..models import EmailCode, RefreshToken, User
from ..security import access_token, new_token, now, sha
from ..serial import user_out

router = APIRouter(prefix="/auth", tags=["auth"])

LOCALES = ("pl", "en", "de", "es", "pt", "fr")

# dev/test: ostatni kod e-mail (nigdy w prod)
dev_outbox: dict[str, str] = {}


class Tokens(BaseModel):
    access: str
    refresh: str
    user: dict
    new_user: bool = False


async def issue(db: AsyncSession, u: User, new_user: bool = False) -> Tokens:
    raw = new_token()
    db.add(RefreshToken(user_id=u.id, token_hash=sha(raw), expires_at=now() + timedelta(seconds=get_settings().refresh_ttl_s)))
    await db.commit()
    return Tokens(access=access_token(u.id), refresh=raw, user=user_out(u, me=True), new_user=new_user)


CODE_TTL = timedelta(minutes=10)


class EmailStart(BaseModel):
    email: EmailStr
    locale: str = "pl"


async def _recent_codes(db: AsyncSession, email: str) -> list[EmailCode]:
    # created_at = expires_at - CODE_TTL; okno: ostatnia godzina
    since = now() - timedelta(hours=1) + CODE_TTL
    return list((await db.execute(select(EmailCode).where(EmailCode.email == email, EmailCode.expires_at > since))).scalars().all())


@router.post("/email/start")
async def email_start(b: EmailStart, db: AsyncSession = Depends(get_db)):
    s = get_settings()
    if not compute(s)["sign_in_email"]:
        raise err(503, "feature_off")
    email = b.email.lower()
    if len(await _recent_codes(db, email)) >= s.email_codes_per_hour:
        raise err(429, "too_many_codes")  # chroni przed zgadywaniem przez wiele kodów i przed spamem
    code = f"{secrets.randbelow(1_000_000):06d}"
    # nowy kod unieważnia poprzednie
    await db.execute(update(EmailCode).where(EmailCode.email == email, EmailCode.used_at.is_(None)).values(used_at=now()))
    db.add(EmailCode(email=email, code_hash=sha(code), expires_at=now() + CODE_TTL))
    if s.email_backend == "smtp":
        try:
            await send_code(email, code, b.locale if b.locale in LOCALES else "en")
        except EmailError as e:
            await db.rollback()
            raise err(502, "email_failed") from e
        await db.commit()
        return {"sent": True}
    await db.commit()
    if s.is_prod:  # nieosiągalne przy poprawnej fladze — nigdy nie ujawniaj kodu w produkcji
        raise err(503, "feature_off")
    dev_outbox[email] = code  # adapter dev: zamiast wysyłki e-mail
    return {"sent": True, "dev_code": code}  # tylko poza produkcją, do testów lokalnych


class EmailVerify(BaseModel):
    email: EmailStr
    code: str = Field(min_length=6, max_length=6)
    locale: str = "pl"


@router.post("/email/verify", response_model=Tokens)
async def email_verify(b: EmailVerify, db: AsyncSession = Depends(get_db)):
    email = b.email.lower()
    row = (await db.execute(select(EmailCode).where(EmailCode.email == email, EmailCode.used_at.is_(None))
                            .order_by(EmailCode.expires_at.desc()).limit(1))).scalar_one_or_none()
    if not row or row.expires_at < now():
        raise err(400, "code_expired")
    if row.attempts >= 5 or sum(c.attempts for c in await _recent_codes(db, email)) >= get_settings().email_failed_per_hour:
        raise err(429, "too_many_attempts")
    if not hmac.compare_digest(row.code_hash, sha(b.code)):
        row.attempts += 1
        await db.commit()
        raise err(400, "code_invalid")
    row.used_at = now()
    u = (await db.execute(select(User).where(User.email == email, User.deleted_at.is_(None)))).scalar_one_or_none()
    new = u is None
    if new:
        u = User(email=email, locale=b.locale if b.locale in LOCALES else "en")
        db.add(u)
        await db.flush()
    return await issue(db, u, new)


class ProviderIn(BaseModel):
    id_token: str
    locale: str = "pl"
    name: str | None = None


async def _provider(db: AsyncSession, field: str, sub: str, email: str | None, b: ProviderIn) -> Tokens:
    col = getattr(User, field)
    u = (await db.execute(select(User).where(col == sub, User.deleted_at.is_(None)))).scalar_one_or_none()
    new = u is None
    if new:
        u = User(locale=b.locale if b.locale in LOCALES else "en", name=(b.name or "")[:40])
        setattr(u, field, sub)
        if email:
            clash = (await db.execute(select(User).where(User.email == email.lower()))).scalar_one_or_none()
            if not clash:
                u.email = email.lower()
        db.add(u)
        await db.flush()
    return await issue(db, u, new)


@router.post("/apple", response_model=Tokens)
async def apple(b: ProviderIn, db: AsyncSession = Depends(get_db)):
    try:
        sub, email = verify_apple(b.id_token)
    except ProviderError as e:
        raise err(401, "provider_invalid") from e
    return await _provider(db, "apple_sub", sub, email, b)


@router.post("/google", response_model=Tokens)
async def google(b: ProviderIn, db: AsyncSession = Depends(get_db)):
    try:
        sub, email = verify_google(b.id_token)
    except ProviderError as e:
        raise err(401, "provider_invalid") from e
    return await _provider(db, "google_sub", sub, email, b)


class RefreshIn(BaseModel):
    refresh: str


@router.post("/refresh", response_model=Tokens)
async def refresh(b: RefreshIn, db: AsyncSession = Depends(get_db)):
    rt = (await db.execute(select(RefreshToken).where(RefreshToken.token_hash == sha(b.refresh)))).scalar_one_or_none()
    if not rt or rt.revoked_at or rt.expires_at < now():
        raise err(401, "refresh_invalid")
    rt.revoked_at = now()  # rotacja
    u = await db.get(User, rt.user_id)
    if not u or u.deleted_at:
        raise err(401, "refresh_invalid")
    return await issue(db, u)


@router.post("/logout")
async def logout(b: RefreshIn, db: AsyncSession = Depends(get_db)):
    await db.execute(update(RefreshToken).where(RefreshToken.token_hash == sha(b.refresh)).values(revoked_at=now()))
    await db.commit()
    return {"ok": True}


class DemoIn(BaseModel):
    who: Literal["wojtek", "ola", "tester"]


@router.post("/demo", response_model=Tokens)
async def demo(b: DemoIn, db: AsyncSession = Depends(get_db)):
    """Konta demonstracyjne (oddzielone flagą is_demo; wyłączone w produkcji)."""
    if not get_settings().demo_enabled:
        raise err(404, "not_found")
    from ..seed import ensure_demo

    users = await ensure_demo(db)
    return await issue(db, users[b.who])


# ---------- Profil ----------
me_router = APIRouter(prefix="/me", tags=["me"])


@me_router.get("")
async def me(u: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    r = await active_couple(db, u.id)
    return {"user": user_out(u, me=True), "couple_id": str(r[0].id) if r else None, "paired": bool(r and r[1])}


class MePatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=40)
    locale: str | None = None
    tz: str | None = None
    birthday: date | None = None
    eyes: dict | None = None
    notif: dict | None = None
    push_token: str | None = None
    photo_media_id: uuid.UUID | None = None


@me_router.patch("")
async def me_patch(b: MePatch, u: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    from zoneinfo import ZoneInfo

    if b.name is not None:
        u.name = b.name.strip()
    if b.locale is not None:
        if b.locale not in LOCALES:
            raise err(400, "locale_invalid")
        u.locale = b.locale
    if b.tz is not None:
        try:
            ZoneInfo(b.tz)
        except Exception as e:  # noqa: BLE001
            raise err(400, "tz_invalid") from e
        u.tz = b.tz
    if b.birthday is not None:
        u.birthday = b.birthday
    if b.eyes is not None:
        from ..eyes import clean_eyes

        u.eyes = clean_eyes(b.eyes)
    if b.notif is not None:
        u.notif = {k: b.notif[k] for k in ("quiet_from", "quiet_to", "muted", "hide_lock") if k in b.notif}
    if b.push_token is not None:
        u.push_token = b.push_token or None
    if b.photo_media_id is not None:
        from ..models import Media

        m = await db.get(Media, b.photo_media_id)
        if not m or m.owner_id != u.id:
            raise err(404, "not_found")
        u.photo_key = m.key
    await db.commit()
    r = await active_couple(db, u.id)
    if r:
        from ..bus import emit

        await emit(r[0].id, "profile", {"user_id": str(u.id)})
    return {"user": user_out(u, me=True)}


@me_router.post("/adult-consent")
async def adult_consent(b: dict, u: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Osobna zgoda dorosłej osoby na treści 18+. {confirm: true} lub {withdraw: true}."""
    if b.get("withdraw"):
        u.adult_consent_at = None
        # wycofanie zgody czyści wybory Match pragnień tej osoby
        from sqlalchemy import delete

        from ..models import DesireChoice

        await db.execute(delete(DesireChoice).where(DesireChoice.user_id == u.id))
    elif b.get("confirm") is True and b.get("age_confirmed") is True:
        u.adult_consent_at = now()
    else:
        raise err(400, "consent_required")
    await db.commit()
    return {"adult": u.adult_consent_at is not None}
