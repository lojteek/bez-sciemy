from app.adapters import email as mail
from app.config import get_settings
from app.flags import compute

from .conftest import Client


async def test_smtp_sends_code_and_never_returns_it(http, monkeypatch):
    s = get_settings()
    for k, v in {"email_backend": "smtp", "smtp_host": "smtp.example.invalid", "smtp_from": "kod@example.invalid"}.items():
        monkeypatch.setattr(s, k, v)
    sent = []
    monkeypatch.setattr(mail, "_send_smtp", lambda to, subj, body: sent.append((to, subj, body)))
    c = Client(http)
    r = await c.post("/auth/email/start", {"email": "Ala@Example.com", "locale": "de"})
    assert r == {"sent": True}  # kod tylko w e-mailu
    to, subj, body = sent[0]
    code = subj.split(": ")[-1]
    assert to == "ala@example.com" and len(code) == 6 and code in body and "Anmeldecode" in body
    t = await c.post("/auth/email/verify", {"email": "ala@example.com", "code": code})
    assert t["access"]


async def test_smtp_failure_is_reported(http, monkeypatch):
    s = get_settings()
    for k, v in {"email_backend": "smtp", "smtp_host": "smtp.example.invalid", "smtp_from": "kod@example.invalid"}.items():
        monkeypatch.setattr(s, k, v)

    def boom(*a):
        raise mail.EmailError("SMTPConnectError")
    monkeypatch.setattr(mail, "_send_smtp", boom)
    await Client(http).post("/auth/email/start", {"email": "b@example.com"}, expect=502)


async def test_email_login_hidden_in_production_without_smtp(http, monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "env", "prod")
    assert compute(s)["sign_in_email"] is False
    await Client(http).post("/auth/email/start", {"email": "c@example.com"}, expect=503)
    for k, v in {"email_backend": "smtp", "smtp_host": "h", "smtp_from": "f@example.invalid"}.items():
        monkeypatch.setattr(s, k, v)
    assert compute(s)["sign_in_email"] is True


async def test_code_requests_and_guesses_are_rate_limited(http):
    c = Client(http)
    email = "d@example.com"
    codes = [(await c.post("/auth/email/start", {"email": email}))["dev_code"] for _ in range(2)]
    # nowy kod unieważnia poprzedni
    await c.post("/auth/email/verify", {"email": email, "code": codes[0] if codes[0] != codes[1] else "000000"}, expect=400)
    wrong = "999999" if codes[1] != "999999" else "888888"
    for _ in range(4):
        await c.post("/auth/email/verify", {"email": email, "code": wrong}, expect=400)
    # kolejne kody nie dają nowych prób: limit błędnych prób liczony na adres
    for _ in range(3):
        await c.post("/auth/email/start", {"email": email})
    await c.post("/auth/email/start", {"email": email}, expect=429)
    for _ in range(5):
        await c.post("/auth/email/verify", {"email": email, "code": wrong}, expect=400)
    await c.post("/auth/email/verify", {"email": email, "code": wrong}, expect=429)
