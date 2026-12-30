"""Zakupy w sklepach: JWS App Store (łańcuch x5c, OID-y Apple) i Google Play Developer API (atrapa HTTP).

Prawdziwe klucze i transakcje nie są tu dostępne: łańcuch Apple jest wygenerowany lokalnie z tymi samymi
rozszerzeniami, a root podmieniony w teście. Dodatkowo sprawdzamy, że z prawdziwym rootem Apple ten sam
łańcuch jest odrzucany.
"""
import base64
import json
import time
import uuid
from datetime import UTC, datetime, timedelta

import httpx
import jwt
import pytest
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from cryptography.x509.oid import NameOID

from app.adapters import appstore, play
from app.config import get_settings


def _cert(name, key, issuer=None, issuer_key=None, ca=False, oid=None, days=365):
    now = datetime.now(UTC)
    b = (x509.CertificateBuilder()
         .subject_name(x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, name)]))
         .issuer_name(x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, issuer or name)]))
         .public_key(key.public_key()).serial_number(x509.random_serial_number())
         .not_valid_before(now - timedelta(days=1)).not_valid_after(now + timedelta(days=days))
         .add_extension(x509.BasicConstraints(ca=ca, path_length=None), critical=True))
    if oid:
        b = b.add_extension(x509.UnrecognizedExtension(x509.ObjectIdentifier(oid), b"\x05\x00"), critical=False)
    return b.sign(issuer_key or key, hashes.SHA256())


class FakeApple:
    def __init__(self, leaf_oid=appstore.OID_LEAF.dotted_string):
        self.root_key = ec.generate_private_key(ec.SECP256R1())
        self.mid_key = ec.generate_private_key(ec.SECP256R1())
        self.leaf_key = ec.generate_private_key(ec.SECP256R1())
        self.root = _cert("Test Root", self.root_key, ca=True)
        self.mid = _cert("Test WWDR", self.mid_key, "Test Root", self.root_key, ca=True, oid=appstore.OID_INTERMEDIATE.dotted_string)
        self.leaf = _cert("Test Prod ECC", self.leaf_key, "Test WWDR", self.mid_key, oid=leaf_oid)

    def sign(self, payload: dict, key=None) -> str:
        x5c = [base64.b64encode(c.public_bytes(serialization.Encoding.DER)).decode() for c in (self.leaf, self.mid, self.root)]
        return jwt.encode(payload, key or self.leaf_key, algorithm="ES256", headers={"x5c": x5c})

    def tx(self, product="premium_month", otx="1000", account=None, days=30, **kw) -> str:
        now = int(time.time() * 1000)
        p = {"bundleId": "app.bezsciemy.ios", "environment": "Sandbox", "productId": product, "transactionId": otx + "9",
             "originalTransactionId": otx, "purchaseDate": now, "type": "Auto-Renewable Subscription",
             "expiresDate": now + days * 86400000 if days is not None else None, "appAccountToken": account, **kw}
        if days is None:
            p.pop("expiresDate")
            p["type"] = "Non-Consumable"
        return self.sign(p)


@pytest.fixture
def stores(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "purchases_backend", "stores")
    fa = FakeApple()
    monkeypatch.setattr(appstore, "_root", fa.root)
    return fa


def test_real_apple_root_is_pinned_and_rejects_foreign_chain(monkeypatch):
    monkeypatch.setattr(appstore, "_root", None)
    assert appstore.root().subject.rfc4514_string().startswith("C=US,O=Apple Inc.")
    fa = FakeApple()
    with pytest.raises(appstore.AppleJWSError, match="untrusted_root"):
        appstore.verify_jws(fa.tx())


def test_jws_rejects_tampering_wrong_signer_and_missing_oid(monkeypatch):
    fa = FakeApple()
    monkeypatch.setattr(appstore, "_root", fa.root)
    assert appstore.verify_jws(fa.tx())["productId"] == "premium_month"
    h, p, sig = fa.tx().split(".")
    forged = base64.urlsafe_b64encode(json.dumps({"productId": "premium_life"}).encode()).decode().rstrip("=")
    with pytest.raises(appstore.AppleJWSError):
        appstore.verify_jws(f"{h}.{forged}.{sig}")
    with pytest.raises(appstore.AppleJWSError):  # podpis innym kluczem niż liść z x5c
        appstore.verify_jws(fa.sign({"a": 1}, key=ec.generate_private_key(ec.SECP256R1())))
    no_oid = FakeApple(leaf_oid="1.2.3.4")
    monkeypatch.setattr(appstore, "_root", no_oid.root)
    with pytest.raises(appstore.AppleJWSError, match="not_apple_cert"):
        appstore.verify_jws(no_oid.tx())
    with pytest.raises(appstore.AppleJWSError):
        appstore.verify_jws("garbage")


async def test_ios_purchase_verified_bound_to_account_and_updated_by_notifications(pair, http, stores):
    a, b, _ = pair
    st = await a.get("/premium/status")
    assert st["account_token"] == a.id and st["products"][0]["store_id"] == "premium_month"
    # zakup z appAccountToken innej osoby nie przechodzi
    await b.post("/premium/verify", {"platform": "ios", "receipt": stores.tx(account=a.id)}, expect=409)
    await a.post("/premium/verify", {"platform": "ios", "receipt": stores.tx(otx="2000", product="premium_month", bundleId="x.y")}, expect=400)
    await a.post("/premium/verify", {"platform": "ios", "receipt": stores.tx(account=a.id)})
    assert (await b.get("/premium/status"))["via_partner"]
    # ten sam zakup przesłany przez partnera: zostaje przy kupującym
    await b.post("/premium/verify", {"platform": "ios", "receipt": stores.tx()}, expect=409)
    # wyłączenie odnawiania → cancelled (działa do końca okresu)
    renewal = stores.sign({"autoRenewStatus": 0, "originalTransactionId": "1000"})
    n = stores.sign({"notificationType": "DID_CHANGE_RENEWAL_STATUS", "data": {"signedTransactionInfo": stores.tx(account=a.id), "signedRenewalInfo": renewal}})
    r = await http.post("/premium/notifications/apple", json={"signedPayload": n})
    assert r.status_code == 200 and r.json()["known"]
    sa = await a.get("/premium/status")
    assert sa["premium"] and sa["status"] == "cancelled"
    # zwrot pieniędzy → brak premium u obojga
    n = stores.sign({"notificationType": "REFUND", "data": {"signedTransactionInfo": stores.tx(account=a.id, revocationDate=int(time.time() * 1000))}})
    assert (await http.post("/premium/notifications/apple", json={"signedPayload": n})).status_code == 200
    assert not (await a.get("/premium/status"))["premium"] and not (await b.get("/premium/status"))["premium"]
    # podrobione powiadomienie (inny klucz) odrzucone
    fake = FakeApple().sign({"notificationType": "SUBSCRIBED", "data": {}})
    assert (await http.post("/premium/notifications/apple", json={"signedPayload": fake})).status_code == 401
    # dożywotni zakup przez przywracanie
    r = await a.post("/premium/restore", {"platform": "ios", "receipts": ["garbage", {"receipt": stores.tx(product="premium_life", otx="3000", days=None, account=a.id)}]})
    assert r["restored"][1].get("product") == "premium_life", r
    assert r["restored"][0]["error"]["code"] == "receipt_invalid"
    assert (await a.get("/premium/status"))["premium"]


async def test_ios_expired_subscription_and_sandbox_receipt_rejected(pair, stores):
    a, _, _ = pair
    await a.post("/premium/verify", {"platform": "ios", "receipt": stores.tx(otx="4000", days=-1, account=a.id)})
    assert not (await a.get("/premium/status"))["premium"]
    await a.post("/premium/verify", {"platform": "ios", "receipt": "sandbox:premium_life:x"}, expect=400)
    # webhook symulacji działa tylko z adapterem sandbox
    from tests.test_premium import hook

    await hook(a.http, {"original_tx": "ios:4000", "type": "renewed"}, expect=404)


# ---------------- Google Play ----------------
class FakePlay:
    def __init__(self):
        self.subs: dict[str, dict] = {}
        self.products: dict[str, dict] = {}
        self.acked: list[str] = []
        self.calls = 0

    def handler(self, req: httpx.Request) -> httpx.Response:
        self.calls += 1
        if req.url.host == "oauth2.googleapis.com":
            assert req.content.startswith(b"grant_type=")
            return httpx.Response(200, json={"access_token": "tok", "expires_in": 3600})
        assert req.headers["authorization"] == "Bearer tok"
        path = req.url.path
        assert "/applications/app.bezsciemy.android/" in path
        if path.endswith(":acknowledge"):
            self.acked.append(path.split("/tokens/")[1].split(":")[0])
            return httpx.Response(204)
        token = path.rsplit("/tokens/", 1)[1]
        d = (self.subs if "subscriptionsv2" in path else self.products).get(token)
        return httpx.Response(200, json=d) if d else httpx.Response(410, json={"error": {"code": 410}})


@pytest.fixture
def gplay(monkeypatch):
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    pem = key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()).decode()
    s = get_settings()
    monkeypatch.setattr(s, "purchases_backend", "stores")
    monkeypatch.setattr(s, "play_service_account_json", json.dumps({"client_email": "svc@test.iam.gserviceaccount.com", "private_key": pem, "private_key_id": "k1"}))
    monkeypatch.setattr(s, "play_pubsub_audience", "https://api.test/premium/notifications/google")
    fp = FakePlay()
    monkeypatch.setattr(play, "transport", httpx.MockTransport(fp.handler))
    monkeypatch.setattr(play, "_token", None)
    return fp


def _sub(account, state="SUBSCRIPTION_STATE_ACTIVE", days=30, product="premium_year", ack="ACKNOWLEDGEMENT_STATE_PENDING", linked=None):
    exp = (datetime.now(UTC) + timedelta(days=days)).isoformat().replace("+00:00", "Z")
    d = {"subscriptionState": state, "acknowledgementState": ack, "externalAccountIdentifiers": {"obfuscatedExternalAccountId": account},
         "lineItems": [{"productId": product, "expiryTime": exp, "autoRenewingPlan": {"autoRenewEnabled": state == "SUBSCRIPTION_STATE_ACTIVE"}}]}
    if linked:
        d["linkedPurchaseToken"] = linked
    return d


def _push(msg: dict) -> dict:
    return {"message": {"data": base64.b64encode(json.dumps(msg).encode()).decode(), "messageId": str(uuid.uuid4())}}


async def test_android_subscription_verified_acknowledged_and_updated_by_rtdn(pair, http, gplay, monkeypatch):
    a, b, _ = pair
    gplay.subs["t1"] = _sub(a.id)
    await a.post("/premium/verify", {"platform": "android", "receipt": "t1"}, expect=400)  # brak product_id
    await b.post("/premium/verify", {"platform": "android", "receipt": "t1", "product_id": "premium_year"}, expect=409)
    await a.post("/premium/verify", {"platform": "android", "receipt": "t1", "product_id": "premium_month"}, expect=400)  # inny produkt
    await a.post("/premium/verify", {"platform": "android", "receipt": "t1", "product_id": "premium_year"})
    assert "t1" in gplay.acked and (await b.get("/premium/status"))["via_partner"]
    await a.post("/premium/verify", {"platform": "android", "receipt": "nope", "product_id": "premium_year"}, expect=400)
    gplay.subs["pend"] = _sub(a.id, state="SUBSCRIPTION_STATE_PENDING")
    await a.post("/premium/verify", {"platform": "android", "receipt": "pend", "product_id": "premium_year"}, expect=400)

    # RTDN: bez tokenu OIDC odrzucone
    assert (await http.post("/premium/notifications/google", json=_push({}))).status_code == 401
    monkeypatch.setattr(play, "verify_pubsub", lambda auth: None)  # podpis Google sprawdzany osobno (test niżej)
    gplay.subs["t1"] = _sub(a.id, state="SUBSCRIPTION_STATE_CANCELED")
    msg = {"packageName": "app.bezsciemy.android", "subscriptionNotification": {"notificationType": 3, "purchaseToken": "t1"}}
    r = await http.post("/premium/notifications/google", json=_push(msg))
    assert r.status_code == 200 and r.json()["known"]
    assert (await a.get("/premium/status"))["status"] == "cancelled"
    # zmiana planu: nowy token wskazuje poprzedni — to samo uprawnienie
    gplay.subs["t2"] = _sub(a.id, product="premium_year", linked="t1")
    msg["subscriptionNotification"]["purchaseToken"] = "t2"
    assert (await http.post("/premium/notifications/google", json=_push(msg))).json()["known"]
    assert (await a.get("/premium/status"))["status"] == "active"
    # anulowanie zakupu (voided) → brak premium
    v = {"packageName": "app.bezsciemy.android", "voidedPurchaseNotification": {"purchaseToken": "t2", "productType": 1}}
    assert (await http.post("/premium/notifications/google", json=_push(v))).status_code == 200
    assert not (await a.get("/premium/status"))["premium"]
    # obcy pakiet i śmieci: potwierdzone, bez zmian
    assert (await http.post("/premium/notifications/google", json=_push({"packageName": "other"}))).status_code == 200
    assert (await http.post("/premium/notifications/google", json={"message": {"data": "!!"}})).status_code == 200


async def test_android_lifetime_product_and_refund(pair, gplay):
    a, _, _ = pair
    gplay.products["L1"] = {"purchaseState": 0, "acknowledgementState": 0, "obfuscatedExternalAccountId": a.id}
    r = await a.post("/premium/restore", {"platform": "android", "receipts": [{"receipt": "L1", "product_id": "premium_life"}]})
    assert r["restored"][0] == {"product": "premium_life", "status": "active"} and "L1" in gplay.acked
    gplay.products["P2"] = {"purchaseState": 2, "obfuscatedExternalAccountId": a.id}  # oczekuje na płatność
    await a.post("/premium/verify", {"platform": "android", "receipt": "P2", "product_id": "premium_life"}, expect=400)
    gplay.products["L1"]["purchaseState"] = 1
    await a.post("/premium/verify", {"platform": "android", "receipt": "L1", "product_id": "premium_life"})
    assert not (await a.get("/premium/status"))["premium"]


def test_pubsub_token_checked_for_signature_audience_and_sender(monkeypatch, gplay):
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)

    class K:
        def get_signing_key_from_jwt(self, tok):
            return type("SK", (), {"key": key.public_key()})()

    monkeypatch.setattr(play, "_jwks", K())
    monkeypatch.setattr(get_settings(), "play_pubsub_email", "pubsub@test.iam.gserviceaccount.com")
    aud = get_settings().play_pubsub_audience

    def tok(**kw):
        p = {"iss": "https://accounts.google.com", "aud": aud, "email": "pubsub@test.iam.gserviceaccount.com",
             "email_verified": True, "exp": int(time.time()) + 300, **kw}
        return "Bearer " + jwt.encode(p, key, algorithm="RS256")

    play.verify_pubsub(tok())
    for bad in (tok(aud="https://evil"), tok(email="x@evil.com"), tok(iss="https://evil"), tok(exp=int(time.time()) - 10), "Bearer x", ""):
        with pytest.raises(play.PlayError):
            play.verify_pubsub(bad)
