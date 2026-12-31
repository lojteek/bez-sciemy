"""Minigry ze zwierzakiem (E7): katalog z zasadami punktacji, które serwer sprawdza przy zapisie wyniku.

Wynik liczy telefon (gra toczy się lokalnie), ale serwer:
- wydaje ziarno (seed) na start, więc poziom jest ten sam na obu telefonach w grach wspólnych,
- mierzy czas gry własnym zegarem i odrzuca wynik niemożliwy w tym czasie (rate = maks. punktów na sekundę),
- przyznaje monety raz na grę (idempotentnie) i w dziennym limicie, więc gra nie zastępuje opieki,
- trzyma rekordy: osobisty, drugiej osoby (przyjazna rywalizacja) i wspólny dla gier kooperacyjnych.
"""

# rate: maks. punktów na sekundę (z zapasem), slack: stały zapas, per_coin: punktów na monetę, cap: maks. monet za grę
GAMES: dict[str, dict] = {
    "snack": {"rate": 4.0, "slack": 10, "per_coin": 6, "cap": 10, "coop": False},  # łapanie przekąsek
    "jump": {"rate": 8.0, "slack": 20, "per_coin": 25, "cap": 10, "coop": False},  # skoki po platformach (metry)
    "runner": {"rate": 40.0, "slack": 60, "per_coin": 60, "cap": 10, "coop": False},  # bieg przez przeszkody
    "memory": {"rate": 25.0, "slack": 60, "per_coin": 40, "cap": 10, "coop": True},  # pary obrazków
    "bubbles": {"rate": 5.0, "slack": 10, "per_coin": 5, "cap": 10, "coop": False},  # właściwe bańki
    "hide": {"rate": 8.0, "slack": 20, "per_coin": 15, "cap": 10, "coop": False},  # znajdź zwierzaka
    "cook": {"rate": 10.0, "slack": 20, "per_coin": 12, "cap": 10, "coop": False},  # gotowanie na czas
    "course": {"rate": 8.0, "slack": 20, "per_coin": 12, "cap": 10, "coop": False},  # tor przeszkód
    "keepy": {"rate": 4.0, "slack": 10, "per_coin": 5, "cap": 10, "coop": False},  # piłka w powietrzu
    "tower": {"rate": 3.0, "slack": 10, "per_coin": 3, "cap": 12, "coop": True},  # wspólna wieża
}
MIN_S = 5  # krótsza gra (przypadkowe wyjście) nie daje nagrody
MAX_S = 900  # gra otwarta dłużej wygasa bez nagrody
DAILY_COINS = 80  # monety z minigier dziennie na parę
COOP_BONUS = 1.5  # gra wspólna na dwóch telefonach daje więcej (w limicie)
JOIN_S = 180  # na dołączenie do gry wspólnej
ENERGY = 3  # zwierzak się męczy, ale gra zawsze bawi
JOY = 6


def coins_for(game: str, score: int, coop: bool) -> int:
    g = GAMES[game]
    c = min(g["cap"], score // g["per_coin"])
    return int(c * (COOP_BONUS if coop else 1))


def plausible(game: str, score: int, seconds: float) -> bool:
    g = GAMES[game]
    return 0 <= score <= g["rate"] * max(0.0, seconds) + g["slack"]
