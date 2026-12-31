"""Katalog gry zwierzaka. Gatunki są danymi — kolejny gatunek dodaje się tutaj i w rigu klienta (mobile/src/pet/species)."""

# --- gatunki (obecnie wyłącznie pies i kot) ---
SPECIES = {
    "dog": {"loves": {"meat", "bone"}, "likes": {"veg", "fruit", "grain", "dairy", "meal"}, "dislikes": set(),
            "fav_toys": ["ball", "frisbee", "plush"]},
    "cat": {"loves": {"fish"}, "likes": {"meat", "dairy", "meal"}, "dislikes": {"fruit", "veg"},
            "fav_toys": ["laser", "feather", "yarn", "box"]},
}
LEGACY_SPECIES = "chmurka"  # dawna Pestka-chmurka: para przechodzi adopcję, imię i postępy zostają

PERSONALITIES = ["energetic", "lazy", "cuddly", "shy", "mischief", "curious"]
# wpływ charakteru na potrzeby (mnożniki spadku na godzinę) i ulubione zajęcia
PERSONALITY = {
    "energetic": {"fun": 1.3, "energy": 1.2, "likes": "play"},
    "lazy": {"energy": 0.7, "fun": 0.8, "likes": "sleep"},
    "cuddly": {"closeness": 1.5, "likes": "pet"},
    "shy": {"closeness": 0.8, "fun": 0.9, "likes": "pet"},
    "mischief": {"fun": 1.2, "hygiene": 1.3, "likes": "play"},
    "curious": {"fun": 1.1, "likes": "explore"},
}

# wygląd: dozwolone wartości (klient rysuje je w rigu); walidacja po stronie serwera
LOOK = {
    "dog": {
        "fur": ["honey", "cream", "chocolate", "black", "white", "grey", "ginger", "sand", "rust", "silver"],
        "pattern": ["solid", "patch_eye", "spots", "saddle", "socks", "mask"],
        "ears": ["floppy", "up", "half"],
        "tail": ["curl", "long", "short", "fluffy"],
        "eyes": ["ink", "brown", "amber", "blue", "green"],
        "nose": ["ink", "brown", "pink"],
    },
    "cat": {
        "fur": ["ginger", "cream", "black", "white", "grey", "silver", "chocolate", "lilac", "sand", "smoke"],
        "pattern": ["solid", "tabby", "calico", "tuxedo", "socks", "patches"],
        "ears": ["pointy", "round", "folded"],
        "tail": ["long", "short", "fluffy"],
        "eyes": ["green", "amber", "blue", "copper", "odd"],
        "nose": ["pink", "ink", "brown"],
        "whiskers": ["white", "ink", "none"],
    },
}
DEFAULT_LOOK = {
    "dog": {"fur": "honey", "pattern": "patch_eye", "ears": "floppy", "tail": "curl", "eyes": "ink", "nose": "ink"},
    "cat": {"fur": "ginger", "pattern": "tabby", "ears": "pointy", "tail": "long", "eyes": "green", "nose": "pink", "whiskers": "white"},
}

# --- potrzeby: spadek na godzinę (przykładowy balans ze specyfikacji, zweryfikowany w tests/test_petgame.py) ---
DECAY = {"fullness": 4.0, "energy": 3.0, "hygiene": 2.0, "fun": 3.0, "closeness": 1.0}
SLEEP_ENERGY_PER_H = 18.0
SLEEP_FULLNESS_PER_H = 1.5
REST_AFTER_H = 8  # po dłuższej nieobecności zwierzak „odpoczywa”: spadek liczony najwyżej do tego progu
REST_FLOOR = 35  # i nie schodzi poniżej — wracacie do spokojnego, a nie pustego zwierzaka
FLOOR = 5  # nigdy 0: zwierzak nie umiera i nie choruje
FULL = 92  # powyżej odmawia jedzenia (jedzenie zostaje w spiżarni)

# --- jedzenie: kind, cena (0 = podstawowe, zawsze darmowe i bez limitu), sytość, energia, humor ---
F = lambda kind, price, full, energy, mood, lvl=1: {"kind": kind, "price": price, "full": full, "energy": energy, "mood": mood, "level": lvl}  # noqa: E731
FOOD = {
    # podstawowe — darmowe zawsze
    "kibble": F("grain", 0, 18, 2, 0),
    "wet_food": F("meat", 0, 22, 2, 2),
    "water": F("drink", 0, 3, 4, 1),
    # mięso
    "chicken": F("meat", 6, 20, 4, 4), "turkey": F("meat", 7, 20, 4, 4), "beef": F("meat", 9, 24, 5, 4),
    "lamb": F("meat", 10, 24, 4, 5, 3), "duck": F("meat", 10, 22, 4, 5, 4), "liver": F("meat", 5, 14, 6, 3, 2),
    "meatball": F("meat", 8, 18, 3, 6, 2), "jerky": F("meat", 6, 8, 2, 6, 2),
    # ryby
    "salmon": F("fish", 10, 22, 5, 5), "tuna": F("fish", 8, 20, 4, 5), "sardine": F("fish", 5, 14, 4, 4),
    "cod": F("fish", 8, 18, 4, 4, 2), "shrimp": F("fish", 9, 10, 3, 7, 3), "fish_flakes": F("fish", 4, 6, 2, 5),
    # przysmaki
    "bone_biscuit": F("bone", 4, 6, 1, 7), "dental_stick": F("bone", 5, 6, 1, 5), "chew_bone": F("bone", 12, 4, 0, 10, 4),
    "cat_treat": F("fish", 4, 5, 1, 7), "catnip_cookie": F("fish", 6, 4, 6, 9, 3), "peanut_butter": F("snack", 6, 8, 3, 8, 2),
    "cheese_cube": F("dairy", 4, 6, 2, 6), "yogurt": F("dairy", 5, 10, 3, 5), "cottage_cheese": F("dairy", 5, 12, 2, 4, 2),
    # owoce (bezpieczne dla psów i kotów)
    "apple": F("fruit", 3, 8, 3, 3), "blueberries": F("fruit", 4, 6, 4, 4), "banana": F("fruit", 3, 10, 4, 3),
    "watermelon": F("fruit", 4, 8, 3, 5), "strawberry": F("fruit", 4, 6, 3, 4, 2), "pear": F("fruit", 3, 8, 3, 3, 2),
    "melon": F("fruit", 4, 8, 3, 4, 3), "mango": F("fruit", 5, 9, 4, 5, 4),
    # warzywa
    "carrot": F("veg", 2, 8, 2, 2), "pumpkin": F("veg", 3, 10, 3, 3), "cucumber": F("veg", 2, 5, 2, 2),
    "green_beans": F("veg", 2, 6, 2, 2), "peas": F("veg", 2, 6, 3, 2, 2), "sweet_potato": F("veg", 4, 14, 4, 3, 2),
    "broccoli": F("veg", 3, 6, 2, 1, 3), "zucchini": F("veg", 2, 6, 2, 2, 3),
    # zboża i jajka
    "rice": F("grain", 2, 14, 3, 1), "oatmeal": F("grain", 3, 14, 4, 2), "egg": F("dairy", 3, 10, 4, 3),
    # posiłki (także z gotowania)
    "chicken_rice": F("meal", 14, 34, 6, 8, 7), "fish_stew": F("meal", 16, 34, 6, 9, 7), "puppy_cake": F("meal", 18, 20, 5, 14, 7),
    "omelette": F("meal", 10, 24, 6, 6, 7), "salmon_roll": F("meal", 18, 28, 5, 12, 8), "veggie_bowl": F("meal", 12, 26, 6, 5, 7),
    "turkey_pumpkin": F("meal", 16, 32, 6, 9, 9), "tuna_pate": F("meal", 14, 28, 5, 10, 8), "beef_stew": F("meal", 18, 36, 7, 9, 10),
}
assert len(FOOD) >= 50, len(FOOD)
STARTER_PANTRY = {"chicken": 2, "carrot": 2, "apple": 2, "bone_biscuit": 2, "salmon": 1, "cat_treat": 2}

# gotowanie (od poziomu 7): składniki z lodówki → danie trafia do spiżarni
RECIPES = {
    "chicken_rice": {"chicken": 1, "rice": 1},
    "fish_stew": {"cod": 1, "carrot": 1},
    "puppy_cake": {"oatmeal": 1, "pumpkin": 1, "egg": 1},
    "omelette": {"egg": 2},
    "salmon_roll": {"salmon": 1, "rice": 1},
    "veggie_bowl": {"sweet_potato": 1, "peas": 1, "carrot": 1},
    "turkey_pumpkin": {"turkey": 1, "pumpkin": 1},
    "tuna_pate": {"tuna": 1, "egg": 1},
    "beef_stew": {"beef": 1, "carrot": 1, "sweet_potato": 1},
}
COOK_LEVEL = 7

# --- rozwój: 50 poziomów zwierzaka z XP opieki; etapy zmieniają rig (proporcje, animacje), nie tylko skalę ---
MAX_LEVEL = 50
# E9: krzywa po symulacji (tools/pet_sim.py): przy codziennej opiece dorosły ok. 2,5 mies., dojrzały ok. pół roku,
# poziom 50 po ok. roku; przy grze raz w tygodniu pierwsze etapy nadal przychodzą w pierwszych tygodniach.
LEVEL_XP = [0] + [round(7.5 * (n ** 2.1)) for n in range(1, MAX_LEVEL)]  # próg łącznego XP dla poziomu n+1
STAGES = [(1, "baby"), (5, "toddler"), (12, "young"), (25, "adult"), (40, "mature")]
# Etap zmienia tempo potrzeb: maluch szybciej się męczy i głodnieje, młody szybciej się nudzi,
# dojrzały ma więcej spokoju. Mnożnik do DECAY (łączy się z charakterem).
STAGE_NEEDS = {
    "baby": {"energy": 1.3, "fullness": 1.25, "closeness": 1.2},
    "toddler": {"energy": 1.15, "fullness": 1.1},
    "young": {"fun": 1.25},
    "adult": {},
    "mature": {"energy": 0.85, "fun": 0.8},
}
REWARDS = {2: "toy_ball", 3: "wardrobe", 5: "stage", 7: "cooking", 10: "furniture", 15: "animations", 20: "decor",
           30: "special_look", 40: "unique_furniture", 50: "final_form"}

# XP i monety za opiekę: dzienny limit na rodzaj (żeby nie farmić), monety tylko w ramach limitu
# wspólna czynność na dwóch telefonach naraz (głaskanie, kąpiel, gotowanie): raz na wspólną chwilę
TOGETHER_COINS = 3
REST_XP_PER_DAY = 60  # pula „wypoczęty” za każdy pełny dzień bez opieki (pierwszy dzień przerwy się nie liczy)
REST_XP_CAP = 240  # maks. pula; wydawana jako drugie tyle XP przy kolejnych czynnościach opieki
TOGETHER_CLOSENESS = 5
TOGETHER_DAILY = 6  # dziennie; dalej wspólne chwile są tylko radością zwierzaka, bez monet

CARE = {
    "feed": {"xp": 4, "coins": 1, "daily": 8},
    "bath": {"xp": 12, "coins": 4, "daily": 2},
    "brush": {"xp": 4, "coins": 1, "daily": 3},
    "pet": {"xp": 2, "coins": 0, "daily": 10},
    "play": {"xp": 3, "coins": 1, "daily": 10},
    "sleep": {"xp": 6, "coins": 2, "daily": 2},
    "cook": {"xp": 8, "coins": 2, "daily": 4},
    "trick": {"xp": 1, "coins": 1, "daily": 4},  # główną nagrodą jest postęp sztuczki; XP małe, by rozwój dalej trwał miesiące
}
BATH_MIN_COVERAGE = 0.85
BATH_MIN_MS = 12000
