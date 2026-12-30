"""Wysyłka kodu logowania. log (dev/test): bez wysyłki, kod w dev_outbox. smtp: dowolny dostawca SMTP
(SES, Postmark, Mailgun, Brevo…) — BZ_SMTP_HOST/PORT/USER/PASSWORD/FROM. Treść nie zawiera danych pary."""
import asyncio
import smtplib
import ssl
from email.message import EmailMessage

from ..config import get_settings

TEXT = {
    "pl": ("Twój kod do Bez Ściemy: {code}", "Twój kod logowania: {code}\n\nKod jest ważny 10 minut. Jeśli to nie Ty, zignoruj tę wiadomość."),
    "en": ("Your Bez Sciemy code: {code}", "Your sign-in code: {code}\n\nIt is valid for 10 minutes. If this wasn't you, ignore this email."),
    "de": ("Dein Bez-Sciemy-Code: {code}", "Dein Anmeldecode: {code}\n\nEr ist 10 Minuten gültig. Wenn du das nicht warst, ignoriere diese E-Mail."),
    "es": ("Tu código de Bez Sciemy: {code}", "Tu código de acceso: {code}\n\nEs válido durante 10 minutos. Si no has sido tú, ignora este correo."),
    "pt": ("O teu código Bez Sciemy: {code}", "O teu código de acesso: {code}\n\nÉ válido durante 10 minutos. Se não foste tu, ignora este e-mail."),
    "fr": ("Ton code Bez Sciemy : {code}", "Ton code de connexion : {code}\n\nIl est valable 10 minutes. Si ce n'était pas toi, ignore cet e-mail."),
}


class EmailError(Exception):
    pass


def configured() -> bool:
    s = get_settings()
    return s.email_backend == "smtp" and bool(s.smtp_host and s.smtp_from)


def _send_smtp(to: str, subject: str, body: str) -> None:
    s = get_settings()
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = s.smtp_from, to, subject
    msg.set_content(body)
    ctx = ssl.create_default_context()
    try:
        if s.smtp_tls == "ssl":
            conn: smtplib.SMTP = smtplib.SMTP_SSL(s.smtp_host, s.smtp_port, context=ctx, timeout=15)
        else:
            conn = smtplib.SMTP(s.smtp_host, s.smtp_port, timeout=15)
            conn.starttls(context=ctx)
        with conn:
            if s.smtp_user:
                conn.login(s.smtp_user, s.smtp_password)
            conn.send_message(msg)
    except (OSError, smtplib.SMTPException) as e:
        raise EmailError(type(e).__name__) from e


async def send_code(to: str, code: str, locale: str) -> None:
    subject, body = TEXT.get(locale, TEXT["en"])
    await asyncio.to_thread(_send_smtp, to, subject.format(code=code), body.format(code=code))
