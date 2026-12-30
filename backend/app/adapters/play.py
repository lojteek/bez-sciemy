"""Google Play Developer API (androidpublisher v3) z kontem usługi oraz weryfikacja push z Pub/Sub (RTDN).

BZ_PLAY_SERVICE_ACCOUNT_JSON: treść JSON klucza konta usługi albo ścieżka do pliku. Konto potrzebuje w Play
Console uprawnienia „Wyświetlanie danych finansowych” i „Zarządzanie zamówieniami”.
"""
import json
import time
from pathlib import Path
from urllib.parse import quote

import httpx
import jwt

from ..config import get_settings

API = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications"
SCOPE = "https://www.googleapis.com/auth/androidpublisher"
GOOGLE_JWKS = "https://www.googleapis.com/oauth2/v3/certs"
transport: httpx.AsyncBaseTransport | None = None  # testy podmieniają na MockTransport
_token: tuple[str, float] | None = None
_jwks: jwt.PyJWKClient | None = None


class PlayError(Exception):
    pass


class PlayNotFound(PlayError):
    pass


def account() -> dict | None:
    raw = get_settings().play_service_account_json.strip()
    if not raw:
        return None
    if not raw.startswith("{"):
        raw = Path(raw).read_text()
    return json.loads(raw)


def configured() -> bool:
    return account() is not None


def _client() -> httpx.AsyncClient:
    return httpx.AsyncClient(timeout=15, transport=transport)


async def _access_token() -> str:
    global _token
    if _token and _token[1] > time.time() + 60:
        return _token[0]
    sa = account()
    if not sa:
        raise PlayError("not_configured")
    now = int(time.time())
    uri = sa.get("token_uri", "https://oauth2.googleapis.com/token")
    assertion = jwt.encode({"iss": sa["client_email"], "scope": SCOPE, "aud": uri, "iat": now, "exp": now + 3600},
                           sa["private_key"], algorithm="RS256", headers={"kid": sa.get("private_key_id")})
    async with _client() as c:
        r = await c.post(uri, data={"grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer", "assertion": assertion})
    if r.status_code != 200:
        raise PlayError(f"token_{r.status_code}")
    d = r.json()
    _token = (d["access_token"], time.time() + int(d.get("expires_in", 3600)))
    return _token[0]


async def _call(method: str, path: str) -> dict:
    tok = await _access_token()
    async with _client() as c:
        r = await c.request(method, f"{API}/{quote(get_settings().play_package)}/{path}", headers={"Authorization": f"Bearer {tok}"})
    if r.status_code in (400, 404, 410):
        raise PlayNotFound(str(r.status_code))
    if r.status_code >= 300:
        raise PlayError(f"http_{r.status_code}")
    return r.json() if r.content else {}


async def subscription(token: str) -> dict:
    return await _call("GET", f"purchases/subscriptionsv2/tokens/{quote(token, safe='')}")


async def product(product_id: str, token: str) -> dict:
    return await _call("GET", f"purchases/products/{quote(product_id, safe='')}/tokens/{quote(token, safe='')}")


async def acknowledge(kind: str, product_id: str, token: str) -> None:
    """Niepotwierdzony zakup Play zwraca po 3 dniach — potwierdzamy po stronie serwera (klient też kończy transakcję)."""
    seg = "subscriptions" if kind == "subs" else "products"
    await _call("POST", f"purchases/{seg}/{quote(product_id, safe='')}/tokens/{quote(token, safe='')}:acknowledge")


def verify_pubsub(authorization: str) -> None:
    """Push z Pub/Sub ma token OIDC Google: sprawdzamy podpis, odbiorcę i konto usługi subskrypcji."""
    global _jwks
    s = get_settings()
    if not s.play_pubsub_audience:
        raise PlayError("pubsub_not_configured")
    if not authorization.startswith("Bearer "):
        raise PlayError("unauthorized")
    tok = authorization[7:]
    try:
        _jwks = _jwks or jwt.PyJWKClient(GOOGLE_JWKS)
        key = _jwks.get_signing_key_from_jwt(tok)
        d = jwt.decode(tok, key.key, algorithms=["RS256"], audience=s.play_pubsub_audience,
                       issuer=["https://accounts.google.com", "accounts.google.com"])
    except Exception as e:  # noqa: BLE001
        raise PlayError("unauthorized") from e
    if s.play_pubsub_email and (d.get("email") != s.play_pubsub_email or not d.get("email_verified")):
        raise PlayError("unauthorized")
