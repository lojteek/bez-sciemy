"""Weryfikacja Apple/Google ID token. Bez kluczy (dev/test) — token deweloperski 'dev:<sub>:<email>'."""
import jwt
from jwt import PyJWKClient

from ..config import get_settings

APPLE_JWKS = "https://appleid.apple.com/auth/keys"
GOOGLE_JWKS = "https://www.googleapis.com/oauth2/v3/certs"


class ProviderError(Exception):
    pass


def _dev(token: str) -> tuple[str, str | None]:
    if get_settings().is_prod or not token.startswith("dev:"):
        raise ProviderError("invalid_token")
    parts = token.split(":")
    return parts[1], (parts[2] if len(parts) > 2 and parts[2] else None)


def verify_apple(token: str) -> tuple[str, str | None]:
    s = get_settings()
    if not s.apple_client_id:
        return _dev(token)
    try:
        key = PyJWKClient(APPLE_JWKS).get_signing_key_from_jwt(token)
        d = jwt.decode(token, key.key, algorithms=["RS256"], audience=s.apple_client_id, issuer="https://appleid.apple.com")
    except Exception as e:  # noqa: BLE001
        raise ProviderError("invalid_token") from e
    return d["sub"], d.get("email")


def verify_google(token: str) -> tuple[str, str | None]:
    s = get_settings()
    if not s.google_client_ids:
        return _dev(token)
    try:
        key = PyJWKClient(GOOGLE_JWKS).get_signing_key_from_jwt(token)
        d = jwt.decode(token, key.key, algorithms=["RS256"], audience=s.google_client_ids.split(","))
    except Exception as e:  # noqa: BLE001
        raise ProviderError("invalid_token") from e
    if d.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
        raise ProviderError("invalid_token")
    return d["sub"], d.get("email")
