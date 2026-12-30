"""App Store: weryfikacja podpisanych danych StoreKit 2 / App Store Server Notifications V2 (JWS).

Każdy JWS (signedTransactionInfo, signedRenewalInfo, signedPayload) ma w nagłówku x5c łańcuch
liść → pośredni → root. Sprawdzamy: łańcuch kończy się na zaszytym Apple Root CA - G3
(SHA-256 63:34:3A…91:79), każdy certyfikat podpisany przez następny i ważny, liść i pośredni mają
znaczniki OID Apple (1.2.840.113635.100.6.11.1 i 1.2.840.113635.100.6.2.1), podpis ES256 liściem.
Nie potrzeba klucza App Store Server API: urządzenie i powiadomienia dostarczają podpisane dane.
"""
import base64
from datetime import UTC, datetime
from pathlib import Path

import jwt
from cryptography import x509
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec

ROOT_FINGERPRINT = "63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179"
OID_LEAF = x509.ObjectIdentifier("1.2.840.113635.100.6.11.1")
OID_INTERMEDIATE = x509.ObjectIdentifier("1.2.840.113635.100.6.2.1")
_root: x509.Certificate | None = None


class AppleJWSError(Exception):
    pass


def root() -> x509.Certificate:
    global _root
    if _root is None:
        c = x509.load_der_x509_certificate((Path(__file__).parent / "certs" / "AppleRootCA-G3.cer").read_bytes())
        if c.fingerprint(hashes.SHA256()).hex() != ROOT_FINGERPRINT:
            raise AppleJWSError("root_fingerprint")
        _root = c
    return _root


def _has(cert: x509.Certificate, oid: x509.ObjectIdentifier) -> bool:
    try:
        cert.extensions.get_extension_for_oid(oid)
        return True
    except x509.ExtensionNotFound:
        return False


def verify_jws(token: str) -> dict:
    try:
        header = jwt.get_unverified_header(token)
        if header.get("alg") != "ES256":
            raise AppleJWSError("alg")
        chain = [x509.load_der_x509_certificate(base64.b64decode(c)) for c in header.get("x5c") or []]
        if len(chain) != 3:
            raise AppleJWSError("x5c")
        leaf, mid, top = chain
        r = root()
        if top.fingerprint(hashes.SHA256()) != r.fingerprint(hashes.SHA256()):
            raise AppleJWSError("untrusted_root")
        now = datetime.now(UTC)
        for c in (leaf, mid, r):
            if not (c.not_valid_before_utc <= now <= c.not_valid_after_utc):
                raise AppleJWSError("cert_expired")
        leaf.verify_directly_issued_by(mid)
        mid.verify_directly_issued_by(r)
        if not _has(leaf, OID_LEAF) or not _has(mid, OID_INTERMEDIATE):
            raise AppleJWSError("not_apple_cert")
        key = leaf.public_key()
        if not isinstance(key, ec.EllipticCurvePublicKey):
            raise AppleJWSError("key_type")
        return jwt.decode(token, key, algorithms=["ES256"], options={"verify_aud": False})
    except AppleJWSError:
        raise
    except Exception as e:  # noqa: BLE001 — każdy błąd parsowania/podpisu = niezaufane dane
        raise AppleJWSError("invalid") from e
