from .adapters.storage import storage
from .models import User


def media_url(key: str | None) -> str | None:
    return storage().url(key) if key else None


def user_out(u: User, me: bool = False) -> dict:
    d = {"id": str(u.id), "name": u.name, "photo": media_url(u.photo_key), "eyes": u.eyes or {},
         "birthday": u.birthday.isoformat() if u.birthday else None}
    if me:
        d.update({"email": u.email, "locale": u.locale, "tz": u.tz, "notif": u.notif or {}, "is_demo": u.is_demo, "theme": u.theme or "classic",
                  "adult": u.adult_consent_at is not None, "has_apple": bool(u.apple_sub), "has_google": bool(u.google_sub)})
    return d
