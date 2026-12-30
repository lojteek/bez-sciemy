"""Symulacja ekonomii ogródka (bez bazy): czy progresja jest satysfakcjonująca i czy monety nie tracą wartości.

Model dnia aktywnego (para, obie osoby) — źródła zgodne z kodem (progress.award → woda, monety = xp // 5):
  pytanie dnia ×2, gra (sesja + 5 rund), wyzwanie dnia, wizyta w ogródku ×2, zadania ogródka, zwierzak.
Strategia: sadzimy najlepszy gatunek dostępny na poziomie i stać nas na niego, podlewamy codziennie (konewka po 10).
Uruchom: uv run python tools/garden_sim.py
"""
import math
import sys

sys.path.insert(0, ".")
from app.garden import catalog as K  # noqa: E402
from app.progress import LEVEL_UP_COINS, LEVELS  # noqa: E402


def level(xp: int) -> int:
    return sum(1 for t in LEVELS if xp >= t)


def day_income(intensity: str) -> tuple[int, int, int]:
    """(xp, coins, water) za aktywny dzień."""
    xp = 2 * 10 + 20 + 5 * 5 + 2 * 10 + 2 * 3 + 2 * 2  # pytanie×2, sesja, rundy, wyzwanie×2, zwierzak, wizyta
    coins = xp // 5 + 2 * K.VISIT_COINS + sum(K.TASKS.values())
    water = min(K.DAILY_WATER_MAX, 10 + 2 * 10 + 15 + 20 + (5 if intensity == "daily" else 0))
    return xp, coins, water


def simulate(days: int, active_days: set[int], premium: bool) -> dict:
    xp, coins, water = 0, K.STARTER_COINS, K.STARTER_WATER
    seeds = dict(K.STARTER_SEEDS)
    plants: list[dict] = []
    bloomed: dict[str, int] = {}
    lvl_paid = 1
    min_coins = coins
    for d in range(days):
        active = d in active_days
        if active:
            dx, dc, dw = day_income("daily" if len(active_days) > days * 0.8 else "x")
            xp += dx
            coins += dc
            water = min(K.WATER_CAP, water + dw)
            seeds[K.BASIC[d % len(K.BASIC)]] = seeds.get(K.BASIC[d % len(K.BASIC)], 0) + 1  # nasiono dnia
        lv = level(xp)
        while lvl_paid < lv:
            lvl_paid += 1
            coins += LEVEL_UP_COINS * lvl_paid
        slots = K.slots_for(lv) + (K.AREA2_SLOTS if lv >= K.AREA2_LEVEL else 0)
        # zbiór kwitnących
        for p in list(plants):
            sp = K.SPECIES[p["sp"]]
            if (d - p["day"]) * 24 >= sp.hours and p["w"] >= sp.water:
                coins += sp.coins
                xp += sp.xp
                bloomed[sp.rarity] = bloomed.get(sp.rarity, 0) + 1
                plants.remove(p)
        # sadzenie
        while len(plants) < slots:
            options = [s for s in K.SPECIES.values() if s.level <= lv and (premium or not s.premium)]
            affordable = [s for s in options if s.price <= coins * 0.6]
            have = [s for s in options if seeds.get(s.id, 0) > 0]
            pick = max(affordable, key=lambda s: s.price, default=None)
            if pick and (not have or pick.price > max(h.price for h in have)):
                coins -= pick.price
                plants.append({"sp": pick.id, "day": d, "w": 0})
            elif have:
                h = max(have, key=lambda s: s.price)
                seeds[h.id] -= 1
                plants.append({"sp": h.id, "day": d, "w": 0})
            else:
                break
        # podlewanie (tylko gdy ktoś wszedł)
        if active:
            for p in sorted(plants, key=lambda p: p["day"]):
                sp = K.SPECIES[p["sp"]]
                tf = min(1, (d + 1 - p["day"]) * 24 / sp.hours)
                room = max(0, math.ceil(sp.water * min(1, tf + 0.25)) - p["w"])
                pour = min(room, water)
                p["w"] += pour
                water -= pour
        min_coins = min(min_coins, coins)
    return {"level": level(xp), "coins": coins, "min_coins": min_coins, "water": water, "bloomed": bloomed,
            "growing": len(plants), "slots": K.slots_for(level(xp))}


PROFILES = {
    "codziennie": lambda n: set(range(n)),
    "3× w tygodniu": lambda n: {d for d in range(n) if d % 7 in (0, 2, 4)},
    "1× w tygodniu": lambda n: {d for d in range(n) if d % 7 == 5},
}


def main() -> None:
    print("| profil | wersja | dni | poziom | miejsca | monety (min) | kwitnienia (podst./rzadkie/epickie/legend.) |")
    print("|---|---|---|---|---|---|---|")
    for name, f in PROFILES.items():
        for prem in (False, True):
            for days in (30, 90, 365):
                r = simulate(days, f(days), prem)
                b = r["bloomed"]
                print(f"| {name} | {'Premium' if prem else 'Free'} | {days} | {r['level']} | {r['slots']} | {r['coins']} ({r['min_coins']}) | "
                      f"{b.get('basic', 0)}/{b.get('rare', 0)}/{b.get('epic', 0)}/{b.get('legendary', 0)} |")


if __name__ == "__main__":
    main()
