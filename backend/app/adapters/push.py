"""Push. Treść zawsze ogólna (bez odpowiedzi, nastrojów, treści 18+). Link prowadzi do widoku.
Dev: zapis do pamięci (bez treści), prod: Expo Push API (APNs/FCM pod spodem)."""
import logging

import httpx

from ..config import get_settings

log = logging.getLogger("push")

# Klucze tłumaczeń ogólnych komunikatów (klient tłumaczy; push używa wersji językowej odbiorcy)
SAFE_TEXT = {
    "pl": {"default": "Masz coś nowego od partnera", "game": "Partner czeka na Ciebie w grze", "reaction": "Ktoś o Tobie myśli",
           "daily": "Pytanie dnia czeka", "capsule": "Coś się otworzyło", "reminder": "Przypomnienie z kalendarza"},
    "en": {"default": "Something new from your partner", "game": "Your partner is waiting in a game", "reaction": "Someone is thinking of you",
           "daily": "Today's question is waiting", "capsule": "Something just unlocked", "reminder": "Calendar reminder"},
    "de": {"default": "Etwas Neues von deinem Partner", "game": "Dein Partner wartet im Spiel", "reaction": "Jemand denkt an dich",
           "daily": "Die Tagesfrage wartet", "capsule": "Etwas wurde geöffnet", "reminder": "Kalendererinnerung"},
    "es": {"default": "Tienes algo nuevo de tu pareja", "game": "Tu pareja te espera en un juego", "reaction": "Alguien piensa en ti",
           "daily": "La pregunta del día te espera", "capsule": "Algo se ha abierto", "reminder": "Recordatorio del calendario"},
    "pt": {"default": "Há novidades do teu par", "game": "O teu par está à tua espera num jogo", "reaction": "Alguém está a pensar em ti",
           "daily": "A pergunta do dia está à espera", "capsule": "Algo foi desbloqueado", "reminder": "Lembrete do calendário"},
    "fr": {"default": "Du nouveau de ta moitié", "game": "Ta moitié t'attend dans un jeu", "reaction": "Quelqu'un pense à toi",
           "daily": "La question du jour t'attend", "capsule": "Quelque chose s'est ouvert", "reminder": "Rappel du calendrier"},
}

sent: list[dict] = []  # dev/test


def safe_body(locale: str, category: str) -> str:
    t = SAFE_TEXT.get(locale, SAFE_TEXT["en"])
    return t.get(category, t["default"])


async def send_push(token: str | None, locale: str, category: str, link: str) -> None:
    body = safe_body(locale, category)
    msg = {"to": token, "body": body, "data": {"link": link}, "sound": "default"}
    if get_settings().push_backend == "expo" and token:
        async with httpx.AsyncClient(timeout=10) as c:
            await c.post("https://exp.host/--/api/v2/push/send", json=msg)
    else:
        sent.append({"category": category, "link": link, "body": body})
        log.info("push(dev) category=%s", category)  # minimalny log: bez tokenu i treści
