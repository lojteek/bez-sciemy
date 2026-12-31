"""Push. Treść zawsze ogólna (bez odpowiedzi, nastrojów, treści 18+). Link prowadzi do widoku.
Dev: zapis do pamięci (bez treści), prod: Expo Push API (APNs/FCM pod spodem)."""
import logging

import httpx

from ..config import get_settings

log = logging.getLogger("push")

# Klucze tłumaczeń ogólnych komunikatów (klient tłumaczy; push używa wersji językowej odbiorcy)
SAFE_TEXT = {
    "pl": {"default": "Masz coś nowego w Bez Ściemy", "game": "Gra czeka na Twój ruch", "reaction": "Ktoś o Tobie myśli",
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

# Komunikaty nowych funkcji (klucz = title_key). {name} — imię nadawcy, nic więcej.
EXTRA_TEXT = {
    "pl": {"pet_found": "{name} ma znalezisko z ogródka. Zajrzyj!", "pet_gift": "{name} ma dla zwierzaka nową zabawkę", "pet_surprise": "{name} ma dla Was niespodziankę", "pet_record": "Nowy rekord w minigrze ze zwierzakiem. Spróbujesz go pobić?", "pet_grew": "Nowy etap rozwoju zwierzaka. Zajrzyjcie!", "thought_someone": "Ktoś przed chwilą o Tobie pomyślał", "thought_match": "Wasze myśli spotkały się w tym samym momencie",
           "eat_invite": "{name} chce z Tobą wybrać restaurację", "eat_match": "Macie wspólny wybór restauracji",
           "eat_review": "Jak było? Oceńcie wspólną kolację"},
    "en": {"pet_found": "{name} found something in the garden. Take a look!", "pet_gift": "{name} got your pet a new toy", "pet_surprise": "{name} has a surprise for you both", "pet_record": "A new pet minigame record was set. Want to beat it?", "pet_grew": "Your pet just reached a new stage. Come and see!", "thought_someone": "Someone just thought of you", "thought_match": "You thought of each other at the same moment",
           "eat_invite": "{name} wants to pick a restaurant with you", "eat_match": "You both picked the same restaurant",
           "eat_review": "How was it? Rate your dinner together"},
    "de": {"pet_found": "{name} hat im Garten etwas gefunden. Schau nach!", "pet_gift": "{name} hat eurem Tier ein neues Spielzeug besorgt", "pet_surprise": "{name} hat eine Überraschung für euch", "pet_record": "Neuer Rekord im Haustier-Minispiel. Schaffst du mehr?", "pet_grew": "Euer Tier hat eine neue Entwicklungsstufe erreicht. Schaut vorbei!", "thought_someone": "Gerade hat jemand an dich gedacht", "thought_match": "Ihr habt im selben Moment aneinander gedacht",
           "eat_invite": "{name} möchte mit dir ein Restaurant aussuchen", "eat_match": "Ihr habt dasselbe Restaurant gewählt",
           "eat_review": "Wie war's? Bewertet euer Essen"},
    "es": {"pet_found": "{name} ha encontrado algo en el jardín. ¡Echa un vistazo!", "pet_gift": "{name} tiene un juguete nuevo para la mascota", "pet_surprise": "{name} tiene una sorpresa para vosotros", "pet_record": "Nuevo récord en un minijuego con la mascota. ¿Lo superas?", "pet_grew": "Vuestra mascota ha llegado a una nueva etapa. ¡Venid a verla!", "thought_someone": "Alguien acaba de pensar en ti", "thought_match": "Habéis pensado el uno en el otro a la vez",
           "eat_invite": "{name} quiere elegir restaurante contigo", "eat_match": "Habéis elegido el mismo restaurante",
           "eat_review": "¿Qué tal fue? Valorad la cena"},
    "pt": {"pet_found": "{name} encontrou algo no jardim. Vem ver!", "pet_gift": "{name} tem um brinquedo novo para o animal", "pet_surprise": "{name} tem uma surpresa para vocês", "pet_record": "Novo recorde num minijogo com o animal. Consegues bater?", "pet_grew": "O vosso animal chegou a uma nova fase. Venham ver!", "thought_someone": "Alguém acabou de pensar em ti", "thought_match": "Pensaram um no outro no mesmo momento",
           "eat_invite": "{name} quer escolher um restaurante contigo", "eat_match": "Escolheram o mesmo restaurante",
           "eat_review": "Como foi? Avaliem o jantar"},
    "fr": {"pet_found": "{name} a trouvé quelque chose au jardin. Viens voir !", "pet_gift": "{name} a un nouveau jouet pour votre animal", "pet_surprise": "{name} a une surprise pour vous deux", "pet_record": "Nouveau record dans un mini-jeu avec l'animal. Tu le bats ?", "pet_grew": "Votre animal a atteint une nouvelle étape. Venez voir !", "thought_someone": "Quelqu'un vient de penser à toi", "thought_match": "Vous avez pensé l'un à l'autre au même moment",
           "eat_invite": "{name} veut choisir un restaurant avec toi", "eat_match": "Vous avez choisi le même restaurant",
           "eat_review": "C'était comment ? Notez votre dîner"},
}
PUSH_KEYS = set(EXTRA_TEXT["pl"])

sent: list[dict] = []  # dev/test


def safe_body(locale: str, category: str, params: dict | None = None) -> str:
    if category in PUSH_KEYS:
        name = str((params or {}).get("name") or "")[:40]
        return EXTRA_TEXT.get(locale, EXTRA_TEXT["en"])[category].replace("{name}", name or "♥")
    t = SAFE_TEXT.get(locale, SAFE_TEXT["en"])
    return t.get(category, t["default"])


async def send_push(token: str | None, locale: str, category: str, link: str, params: dict | None = None) -> None:
    body = safe_body(locale, category, params)
    msg = {"to": token, "body": body, "data": {"link": link}, "sound": "default"}
    if get_settings().push_backend == "expo" and token:
        async with httpx.AsyncClient(timeout=10) as c:
            await c.post("https://exp.host/--/api/v2/push/send", json=msg)
    else:
        sent.append({"category": category, "link": link, "body": body})
        log.info("push(dev) category=%s", category)  # minimalny log: bez tokenu i treści
