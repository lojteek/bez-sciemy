"""Symulacja ekonomii zwierzaka (bez bazy): tempo rozwoju (etapy) i wartość monet w sklepie zwierzaka.

Model sesji jest zgodny z kodem: CARE (XP, monety i dzienne limity), minigry (monety za grę, DAILY_COINS),
wspólne chwile (TOGETHER_COINS do TOGETHER_DAILY), niespodzianka (co ok. 3 dni, COINS), nagroda za poziom
(5 + poziom), pula „wypoczęty” (REST_XP_*), znalezisko w ogródku (co 3. dzień 6 monet). Portfel jest wspólny z ogródkiem — kolumna
„+ ogródek” dolicza niewydane monety z tools/garden_sim.py dla tego samego profilu.

Strategia wydawania: smakołyki za monety do opieki, potem najtańsza jeszcze niekupiona rzecz ze sklepu
(dostępna na poziomie), gdy po zakupie zostaje zapas na 2 dni smakołyków.
Uruchom: uv run python tools/pet_sim.py
"""
import sys

sys.path.insert(0, ".")
sys.path.insert(0, "tools")
from garden_sim import PROFILES as GARDEN_PROFILES  # noqa: E402
from garden_sim import simulate as garden_simulate  # noqa: E402

from app.petgame import catalog as K  # noqa: E402
from app.petgame import minigames as MG  # noqa: E402
from app.petgame import needs as PN  # noqa: E402
from app.petgame import surprise as SU  # noqa: E402
from app.petgame.shop import SHOP  # noqa: E402

# czynności w jednej sesji (ile razy); limity dzienne obcina min() z CARE[...]["daily"]
SESSION = {
    "zaangażowana": {"feed": 4, "play": 6, "pet": 8, "bath": 1, "brush": 2, "sleep": 1, "trick": 3, "cook": 1, "games": 4, "together": 4},
    "zwykła": {"feed": 3, "play": 3, "pet": 5, "bath": 0.5, "brush": 1, "sleep": 1, "trick": 2, "cook": 0, "games": 2, "together": 2},
}
GAME_COINS = 7  # średnio za jedną minigrę (limit gry to 10, łatwy wynik daje 4–8)
TREATS = 2  # płatne smakołyki dziennie (ok. 4 monety); podstawowe jedzenie zawsze darmowe


def item_level(item_id: str) -> int:
    return SHOP[item_id].get("level", 1)


def simulate(days: int, active: set[int], style: str, premium: bool) -> dict:
    xp = coins = 0
    rested, last = 0, None  # pula „wypoczęty” jak w routers/pet.py
    level = 1
    owned: set[str] = set()
    stage_day: dict[str, int] = {"baby": 0}
    spent_shop = spent_food = 0
    for d in range(days):
        if d in active:
            s = SESSION[style]
            if last is not None:
                rested = min(K.REST_XP_CAP, rested + max(0, d - last - 1) * K.REST_XP_PER_DAY)
            last = d
            day_xp = 0
            for kind, n in s.items():
                if kind in K.CARE:
                    if kind == "cook" and level < K.COOK_LEVEL:
                        continue
                    k = min(n, K.CARE[kind]["daily"])
                    day_xp += K.CARE[kind]["xp"] * k
                    coins += int(K.CARE[kind]["coins"] * k)
            bonus = min(rested, day_xp)
            rested -= bonus
            xp += day_xp + bonus
            coins += min(MG.DAILY_COINS, s["games"] * GAME_COINS)
            coins += min(s["together"], K.TOGETHER_DAILY) * K.TOGETHER_COINS
            if d >= 2 and d % 3 == 0:
                coins += sum(SU.COINS) // len(SU.COINS)
            if d % 3 == 1:
                coins += 6  # znalezisko w ogródku
            treats = min(TREATS, coins // 4)
            coins -= treats * 4
            spent_food += treats * 4
        new = PN.level_of(xp)["level"]
        for lv in range(level + 1, new + 1):
            coins += 5 + lv
            st = PN.stage_of(lv)
            stage_day.setdefault(st, d)
        level = new
        # zakupy: najtańsza niekupiona rzecz dostępna na poziomie
        while True:
            pool = [(v["price"], k) for k, v in SHOP.items() if k not in owned and v.get("price", 0) > 0
                    and item_level(k) <= level and (premium or not v.get("premium"))]
            if not pool:
                break
            price, pick = min(pool)
            if coins - price < 2 * TREATS * 4:
                break
            coins -= price
            spent_shop += price
            owned.add(pick)
    total = sum(1 for k, v in SHOP.items() if v.get("price", 0) > 0 and (premium or not v.get("premium")))
    return {"level": level, "coins": coins, "owned": len(owned), "total": total, "stages": stage_day,
            "spent_shop": spent_shop, "spent_food": spent_food}


PROFILES = {
    "codziennie": ("zaangażowana", GARDEN_PROFILES["codziennie"]),
    "3× w tygodniu": ("zwykła", GARDEN_PROFILES["3× w tygodniu"]),
    "1× w tygodniu": ("zwykła", GARDEN_PROFILES["1× w tygodniu"]),
}


def fmt_stages(st: dict[str, int]) -> str:
    return " / ".join(f"{st[s]}" if s in st else "—" for s in ("toddler", "young", "adult", "mature"))


def main() -> None:
    print("| profil | wersja | dni | poziom | etapy (dzień: mały/młody/dorosły/dojrzały) | sklep kupione | monety zwierzaka | + ogródek |")
    print("|---|---|---|---|---|---|---|---|")
    for name, (style, f) in PROFILES.items():
        for prem in (False, True):
            for days in (30, 90, 365):
                r = simulate(days, f(days), style, prem)
                g = garden_simulate(days, f(days), prem)
                print(f"| {name} | {'Premium' if prem else 'Free'} | {days} | {r['level']} | {fmt_stages(r['stages'])} | "
                      f"{r['owned']}/{r['total']} | {r['coins']} | {r['coins'] + g['coins']} |")


if __name__ == "__main__":
    main()
