"""Katalog ogródka. Wartości to balans początkowy — zweryfikowany symulacją (tests/test_garden_economy.py, tools/garden_sim.py).

Roślina rośnie, gdy upływa czas ORAZ dostaje wodę: postęp = min(czas/wzrost, woda/potrzeba).
Rośliny nigdy nie umierają — brak wody tylko zatrzymuje wzrost.
"""
from dataclasses import dataclass

RARITY = ("basic", "rare", "epic", "legendary")


@dataclass(frozen=True)
class Species:
    id: str
    rarity: str
    price: int  # monety
    level: int  # wymagany poziom pary
    hours: int  # minimalny czas wzrostu
    water: int  # łączne zapotrzebowanie
    coins: int  # nagroda za pełny wzrost
    xp: int
    premium: bool = False


SPECIES: dict[str, Species] = {s.id: s for s in [
    # podstawowe: 10–30 monet, 1–3 dni, 20–40 wody
    Species("daisy", "basic", 10, 1, 24, 20, 18, 10),
    Species("tulip", "basic", 15, 1, 36, 25, 24, 10),
    Species("sunflower", "basic", 20, 2, 48, 30, 32, 12),
    Species("cactus", "basic", 25, 2, 72, 20, 40, 12),
    Species("lavender", "basic", 30, 3, 60, 40, 48, 14),
    # rzadkie: 50–100 monet, 3–7 dni, 50–100 wody
    Species("rose", "rare", 50, 4, 72, 50, 75, 25),
    Species("peony", "rare", 60, 5, 96, 60, 90, 25),
    Species("monstera", "rare", 70, 6, 120, 75, 105, 28),
    Species("orchid", "rare", 85, 7, 144, 90, 125, 30),
    Species("bamboo", "rare", 100, 8, 168, 100, 145, 32),
    # epickie: 150–300 monet, 7–14 dni, 120–200 wody
    Species("bonsai", "epic", 150, 9, 168, 120, 210, 50),
    Species("palm", "epic", 180, 10, 216, 140, 250, 55),
    Species("magnolia", "epic", 220, 12, 240, 160, 305, 60),
    Species("sakura", "epic", 260, 13, 288, 180, 360, 65),
    Species("waterlily", "epic", 300, 14, 336, 200, 410, 70),
    # legendarne: 500–1000 monet, 14–30 dni, 250–500 wody
    Species("golden_rose", "legendary", 500, 16, 336, 250, 650, 110),
    Species("crystal_tree", "legendary", 650, 18, 432, 320, 840, 120),
    Species("love_tree", "legendary", 750, 20, 504, 380, 960, 130),
    Species("moon_flower", "legendary", 850, 22, 600, 440, 1080, 140),
    Species("rainbow_sunflower", "legendary", 1000, 25, 720, 500, 1270, 150),
    # dodatkowe gatunki Premium (posadzone i kupione zostają po wygaśnięciu)
    Species("royal_fern", "rare", 70, 5, 120, 70, 105, 28, premium=True),
    Species("wisteria", "epic", 200, 10, 240, 150, 280, 58, premium=True),
    Species("lotus", "epic", 240, 12, 264, 170, 335, 62, premium=True),
    Species("phoenix_flower", "legendary", 700, 18, 480, 360, 900, 125, premium=True),
]}
BASIC = [s.id for s in SPECIES.values() if s.rarity == "basic"]
STARTER_SEEDS = {"daisy": 1, "tulip": 1, "sunflower": 1}
STARTER_COINS = 100
STARTER_WATER = 50
WATER_CAP = 200
POUR = 10  # jedna konewka
STAGES = ("seed", "sprout", "small", "grown", "bloom")


@dataclass(frozen=True)
class Item:
    id: str
    kind: str  # deco|pot|background
    coins: int
    level: int
    w: int = 1
    h: int = 1
    premium: bool = False
    seasonal: str | None = None


ITEMS: dict[str, Item] = {i.id: i for i in [
    Item("path", "deco", 10, 1), Item("fence", "deco", 15, 1), Item("stones", "deco", 20, 1),
    Item("bench", "deco", 60, 2, 2, 1), Item("lights", "deco", 40, 3), Item("pet_house", "deco", 150, 4, 2, 2),
    Item("butterflies", "deco", 80, 5), Item("lanterns", "deco", 50, 6), Item("fountain", "deco", 250, 8, 2, 2),
    Item("pond", "deco", 300, 10, 3, 2), Item("hammock", "deco", 200, 12, 2, 1), Item("gazebo", "deco", 600, 15, 3, 3),
    Item("xmas_tree", "deco", 30, 1, seasonal="winter"), Item("heart_balloons", "deco", 30, 1, seasonal="valentines"),
    Item("pumpkins", "deco", 30, 1, seasonal="autumn"),
    # Premium: ekskluzywne dekoracje i otoczenia
    Item("rose_arch", "deco", 0, 1, 2, 1, premium=True), Item("star_lamps", "deco", 0, 1, premium=True),
    Item("koi_pond", "deco", 0, 1, 3, 2, premium=True),
    # doniczki (styl rośliny, nie zajmują siatki)
    Item("pot_clay", "pot", 0, 1), Item("pot_blue", "pot", 20, 2), Item("pot_striped", "pot", 35, 4),
    Item("pot_gold", "pot", 120, 10), Item("pot_moon", "pot", 0, 1, premium=True),
    # tła
    Item("meadow", "background", 0, 1), Item("seaside", "background", 150, 6), Item("mountains", "background", 250, 10),
    Item("night_garden", "background", 0, 1, premium=True), Item("japanese", "background", 0, 1, premium=True),
]}
STARTER_ITEMS = ("pot_clay", "meadow")

GRID = {"w": 8, "h": 7}
# poziom → liczba miejsc na rośliny w obszarze 1; poziom 30 otwiera obszar 2
SLOTS = [(1, 3), (3, 5), (5, 7), (10, 10), (15, 15), (20, 20)]
AREA2_LEVEL = 30
AREA2_SLOTS = 20

# drzewo związku: dni od początku związku → etap
TREE = [(0, "seed"), (7, "sprout"), (30, "sapling"), (90, "leaves"), (180, "young"), (365, "blooming"),
        (730, "big"), (1095, "decorated"), (1825, "special"), (3650, "legendary")]

# Woda: źródło → (nagroda, dzienny limit źródła). Łączny dzienny limit pary: DAILY_WATER_MAX.
WATER_SOURCES = {
    "visit": (10, 10), "daily_question": (10, 20), "session": (15, 30), "mission": (20, 20),
    "daily_challenge": (20, 20), "thought": (5, 15), "memory": (10, 20), "pet_find": (5, 5),
}
DAILY_WATER_MAX = 100
# źródła z xp_ledger (progress.award) → źródło wody
AWARD_TO_WATER = {"daily_question": "daily_question", "daily_challenge": "daily_challenge", "session": "session",
                  "mission": "mission", "memory": "memory"}
# zadania dnia → monety
TASKS = {"water3": 5, "both_visit": 5}
VISIT_COINS = 2


def slots_for(level: int) -> int:
    n = 3
    for lvl, s in SLOTS:
        if level >= lvl:
            n = s
    return n


def tree_stage(days: int) -> tuple[int, str]:
    idx = 0
    for i, (d, _) in enumerate(TREE):
        if days >= d:
            idx = i
    return idx, TREE[idx][1]


def ornament_slots(stage_idx: int) -> int:
    return min(24, 2 + stage_idx * 2)
