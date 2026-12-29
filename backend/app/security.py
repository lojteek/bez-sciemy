import hashlib
import hmac
import secrets
import time
import uuid
from datetime import UTC, datetime, timedelta

import jwt

from .config import get_settings


def now() -> datetime:
    return datetime.now(UTC)


def sha(s: str) -> str:
    return hashlib.sha256(s.encode()).hexdigest()


def new_token(n: int = 32) -> str:
    return secrets.token_urlsafe(n)


# Kod parowania: bez mylących znaków (0/O, 1/I/L)
CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def pair_code(n: int = 6) -> str:
    return "".join(secrets.choice(CODE_ALPHABET) for _ in range(n))


def access_token(user_id: uuid.UUID) -> str:
    s = get_settings()
    t = int(time.time())
    return jwt.encode({"sub": str(user_id), "iat": t, "exp": t + s.access_ttl_s, "typ": "access"}, s.jwt_secret, "HS256")


def decode_access(token: str) -> uuid.UUID:
    data = jwt.decode(token, get_settings().jwt_secret, algorithms=["HS256"])
    if data.get("typ") != "access":
        raise jwt.InvalidTokenError("typ")
    return uuid.UUID(data["sub"])


def ws_ticket(user_id: uuid.UUID, couple_id: uuid.UUID) -> str:
    """Krótki bilet do WebSocket (nie przesyłamy access tokenu w URL logowanym przez proxy)."""
    s = get_settings()
    t = int(time.time())
    return jwt.encode({"sub": str(user_id), "cpl": str(couple_id), "exp": t + 60, "typ": "ws"}, s.jwt_secret, "HS256")


def decode_ws_ticket(tok: str) -> tuple[uuid.UUID, uuid.UUID]:
    d = jwt.decode(tok, get_settings().jwt_secret, algorithms=["HS256"])
    if d.get("typ") != "ws":
        raise jwt.InvalidTokenError("typ")
    return uuid.UUID(d["sub"]), uuid.UUID(d["cpl"])


def sign_media(key: str, ttl: int | None = None) -> tuple[int, str]:
    s = get_settings()
    exp = int(time.time()) + (ttl or s.media_url_ttl_s)
    sig = hmac.new(s.media_secret.encode(), f"{key}:{exp}".encode(), hashlib.sha256).hexdigest()
    return exp, sig


def verify_media(key: str, exp: int, sig: str) -> bool:
    if exp < time.time():
        return False
    s = get_settings()
    good = hmac.new(s.media_secret.encode(), f"{key}:{exp}".encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(good, sig)


def in_days(d: int) -> datetime:
    return now() + timedelta(days=d)
