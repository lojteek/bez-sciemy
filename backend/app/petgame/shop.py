"""Sklep zwierzaka: ubrania, zabawki, meble, dekoracje, tapety, podłogi, łóżka. Źródło prawdy dla cen, slotów,
wymagań poziomu i Premium (ilustracje są w aplikacji pod tym samym id: mobile/src/pet/wear/*, rooms/*).

Ekonomia: monety ze wspólnego portfela pary (garden.economy) — wydatek zapisany w CoinSpend (idempotentnie),
przedmiot w InventoryItem(source="shop"). Podstawowa opieka i podstawowe jedzenie nigdy nie wymagają zakupu.
Premium odblokowuje możliwość kupienia wybranych kosmetyków; kupione zostają także po wygaśnięciu Premium.

Identyfikatory starego sklepiku (hat_beret, scarf_red, bed_cloud…) są zachowane, żeby posiadane rzeczy działały dalej.
"""

WEAR_SLOTS = ("head", "face", "bow", "neck", "body", "feet", "back", "aura")
ROOMS = ("kitchen", "living", "bath", "bedroom", "wardrobe", "play")
MAX_PLACED = 12  # przedmiotów na pokój


def _i(cat: str, slot: str, price: int, level: int = 1, premium: bool = False, **kw) -> dict:
    return {"cat": cat, "slot": slot, "price": price, "level": level, "premium": premium, **kw}


SHOP: dict[str, dict] = {
    # ---------------- czapki (20) ----------------
    "hat_beret": _i("hat", "head", 40), "hat_beanie": _i("hat", "head", 35), "hat_cap": _i("hat", "head", 30),
    "hat_crown": _i("hat", "head", 140, 6), "hat_tophat": _i("hat", "head", 120, 8), "hat_party": _i("hat", "head", 25),
    "flower_crown": _i("hat", "head", 55, 3), "sunhat": _i("hat", "head", 50, 2), "hat_cowboy": _i("hat", "head", 80, 5),
    "hat_wizard": _i("hat", "head", 110, 9), "hat_chef": _i("hat", "head", 70, 7), "hat_pirate": _i("hat", "head", 90, 6),
    "hat_bunny": _i("hat", "head", 60, 3), "hat_helmet": _i("hat", "head", 75, 4), "hat_winter": _i("hat", "head", 45, 2),
    "hat_bucket": _i("hat", "head", 40, 2), "hat_headband": _i("hat", "head", 30), "hat_tiara": _i("hat", "head", 160, 12, True),
    "hat_viking": _i("hat", "head", 130, 10), "hat_propeller": _i("hat", "head", 100, 8, True),
    # ---------------- okulary (15) ----------------
    "glasses_round": _i("glasses", "face", 50, 2), "gl_square": _i("glasses", "face", 45, 2), "gl_heart": _i("glasses", "face", 60, 3),
    "gl_star": _i("glasses", "face", 65, 4), "gl_aviator": _i("glasses", "face", 80, 5), "gl_cateye": _i("glasses", "face", 70, 4),
    "gl_monocle": _i("glasses", "face", 90, 8), "gl_3d": _i("glasses", "face", 40, 2), "gl_visor": _i("glasses", "face", 55, 3),
    "gl_goggles": _i("glasses", "face", 75, 6), "gl_nerd": _i("glasses", "face", 35, 1), "gl_shades": _i("glasses", "face", 60, 3),
    "gl_tiny": _i("glasses", "face", 30, 1), "gl_pixel": _i("glasses", "face", 120, 10, True), "gl_flower": _i("glasses", "face", 85, 7),
    # ---------------- ubrania (43): tułów, szyja, kokardy, łapy, plecy ----------------
    "tee_stripe": _i("clothes", "body", 40), "tee_heart": _i("clothes", "body", 45), "tee_mint": _i("clothes", "body", 30),
    "tee_star": _i("clothes", "body", 50, 2), "tee_dots": _i("clothes", "body", 45, 2), "tee_eye": _i("clothes", "body", 60, 3),
    "hoodie_grey": _i("clothes", "body", 80, 3), "hoodie_pink": _i("clothes", "body", 85, 4), "hoodie_bear": _i("clothes", "body", 120, 7),
    "hoodie_black": _i("clothes", "body", 90, 5), "sweater_knit": _i("clothes", "body", 75, 4), "sweater_xmas": _i("clothes", "body", 90, 6),
    "sweater_turtle": _i("clothes", "body", 70, 5), "raincoat": _i("clothes", "body", 95, 6), "tutu": _i("clothes", "body", 70, 4),
    "dress_flower": _i("clothes", "body", 100, 7),
    "costume_bee": _i("clothes", "body", 150, 9), "costume_dino": _i("clothes", "body", 220, 14, True),
    "costume_hero": _i("clothes", "body", 180, 12), "costume_lion": _i("clothes", "body", 200, 15, True),
    "costume_pumpkin": _i("clothes", "body", 140, 10),
    "scarf_red": _i("clothes", "neck", 30), "scarf_leaf": _i("clothes", "neck", 35, 2), "collar_leather": _i("clothes", "neck", 25),
    "collar_studs": _i("clothes", "neck", 45, 3), "collar_bell": _i("clothes", "neck", 35, 2), "bandana_red": _i("clothes", "neck", 30),
    "bowtie": _i("clothes", "neck", 40, 2), "neck_pearls": _i("clothes", "neck", 110, 9), "neck_heart": _i("clothes", "neck", 60, 4),
    "neck_bone": _i("clothes", "neck", 50, 3),
    "bow_pink": _i("clothes", "bow", 25), "bow_polka": _i("clothes", "bow", 35, 2), "bow_big": _i("clothes", "bow", 50, 4),
    "shoes_sneakers": _i("clothes", "feet", 70, 4), "shoes_boots": _i("clothes", "feet", 80, 5), "shoes_rain": _i("clothes", "feet", 65, 4),
    "shoes_socks": _i("clothes", "feet", 35, 2), "shoes_slippers": _i("clothes", "feet", 55, 3),
    "back_red": _i("clothes", "back", 70, 4), "back_bear": _i("clothes", "back", 90, 6), "back_rocket": _i("clothes", "back", 130, 10),
    "back_wings": _i("clothes", "back", 170, 13, True),
    # ---------------- zabawki (20) — kind = fizyka w salonie ----------------
    "toy_tennis": _i("toy", "toy", 20, kind="ball"), "toy_beach": _i("toy", "toy", 35, 2, kind="ball"),
    "toy_football": _i("toy", "toy", 30, 2, kind="ball"), "toy_bell": _i("toy", "toy", 25, kind="ball"),
    "toy_spiky": _i("toy", "toy", 25, kind="ball"), "toy_kong": _i("toy", "toy", 45, 3, kind="ball"),
    "toy_bone": _i("toy", "toy", 30, kind="plush"), "toy_rope": _i("toy", "toy", 30, kind="plush"),
    "toy_mouse": _i("toy", "toy", 25, kind="plush"), "toy_fish": _i("toy", "toy", 35, 2, kind="plush"),
    "toy_duck": _i("toy", "toy", 30, kind="plush"), "toy_carrot": _i("toy", "toy", 30, 2, kind="plush"),
    "toy_dino": _i("toy", "toy", 80, 8, True, kind="plush"), "toy_ring": _i("toy", "toy", 35, 2, kind="frisbee"),
    "toy_boomerang": _i("toy", "toy", 50, 5, kind="frisbee"), "toy_yarn_blue": _i("toy", "toy", 20, kind="yarn"),
    "toy_yarn_rainbow": _i("toy", "toy", 40, 3, kind="yarn"), "toy_balloon_heart": _i("toy", "toy", 25, kind="balloon"),
    "toy_balloon_star": _i("toy", "toy", 30, 2, kind="balloon"), "toy_box_big": _i("toy", "toy", 40, 3, kind="box"),
    # ---------------- meble (30) — place: floor ----------------
    "f_armchair": _i("furniture", "place", 140, 4, place="floor"), "f_armchair_blue": _i("furniture", "place", 140, 4, place="floor"),
    "f_bookshelf": _i("furniture", "place", 120, 3, place="floor"), "f_side_table": _i("furniture", "place", 60, 1, place="floor"),
    "lamp_butter": _i("furniture", "place", 45, 2, place="floor"), "f_lamp_arc": _i("furniture", "place", 90, 5, place="floor"),
    "plant_monstera": _i("furniture", "place", 70, 3, place="floor"), "f_cactus": _i("furniture", "place", 40, 1, place="floor"),
    "f_plant_hanging": _i("furniture", "place", 55, 2, place="floor"), "f_cat_tree": _i("furniture", "place", 180, 8, place="floor"),
    "f_dog_house": _i("furniture", "place", 200, 10, place="floor"), "f_pouf": _i("furniture", "place", 50, 1, place="floor"),
    "f_pouf_pink": _i("furniture", "place", 50, 1, place="floor"), "f_beanbag": _i("furniture", "place", 90, 4, place="floor"),
    "f_beanbag_green": _i("furniture", "place", 90, 4, place="floor"), "f_coffee_table": _i("furniture", "place", 80, 3, place="floor"),
    "f_toy_box": _i("furniture", "place", 70, 2, place="floor"), "f_scratch_post": _i("furniture", "place", 60, 2, place="floor"),
    "f_aquarium": _i("furniture", "place", 260, 15, True, place="floor"), "f_piano": _i("furniture", "place", 320, 20, True, place="floor"),
    "f_chair": _i("furniture", "place", 50, 1, place="floor"), "f_chair_red": _i("furniture", "place", 50, 1, place="floor"),
    "f_dresser": _i("furniture", "place", 130, 5, place="floor"), "f_nightstand": _i("furniture", "place", 60, 2, place="floor"),
    "f_rocking": _i("furniture", "place", 150, 7, place="floor"), "f_fireplace": _i("furniture", "place", 300, 18, True, place="floor"),
    "f_bench": _i("furniture", "place", 80, 3, place="floor"), "f_basket": _i("furniture", "place", 45, 1, place="floor"),
    "f_ladder_shelf": _i("furniture", "place", 110, 6, place="floor"), "f_globe": _i("furniture", "place", 120, 40, place="floor"),
    # ---------------- dekoracje (20) — place: wall / floor ----------------
    "frame_heart": _i("decor", "place", 35, place="wall"), "d_frame_cat": _i("decor", "place", 40, place="wall"),
    "d_frame_dog": _i("decor", "place", 40, place="wall"), "d_poster_eye": _i("decor", "place", 50, 2, place="wall"),
    "d_clock": _i("decor", "place", 60, 2, place="wall"), "d_mirror": _i("decor", "place", 70, 3, place="wall"),
    "d_shelf_wall": _i("decor", "place", 55, 2, place="wall"), "d_garland": _i("decor", "place", 45, 2, place="wall"),
    "d_lights": _i("decor", "place", 80, 5, place="wall"), "d_lights_gold": _i("decor", "place", 140, 20, True, place="wall"),
    "d_pennants": _i("decor", "place", 40, 1, place="wall"), "d_moon": _i("decor", "place", 65, 4, place="wall"),
    "d_rainbow": _i("decor", "place", 60, 3, place="wall"), "d_plate_wall": _i("decor", "place", 35, 1, place="wall"),
    "rug_lavender": _i("decor", "place", 60, 2, place="floor"), "d_rug_round": _i("decor", "place", 55, 2, place="floor"),
    "d_rug_stripe": _i("decor", "place", 65, 3, place="floor"), "d_vase": _i("decor", "place", 40, 1, place="floor"),
    "d_candles": _i("decor", "place", 45, 2, place="floor"), "d_balloons": _i("decor", "place", 50, 3, place="floor"),
    # ---------------- tapety (10), podłogi (10) — per pokój ----------------
    **{f"wp_{k}": _i("wallpaper", "wall", p, lv, prem) for k, p, lv, prem in [
        ("stripes", 70, 2, False), ("dots", 70, 2, False), ("hearts", 90, 4, False), ("stars", 90, 4, False),
        ("leaves", 100, 5, False), ("checks", 80, 3, False), ("waves", 90, 5, False), ("bricks", 110, 6, False),
        ("clouds", 100, 6, False), ("galaxy", 180, 20, True)]},
    **{f"fl_{k}": _i("floor", "floor", p, lv, prem) for k, p, lv, prem in [
        ("oak", 70, 2, False), ("walnut", 80, 3, False), ("tiles_bw", 90, 4, False), ("tiles_mint", 90, 4, False),
        ("carpet_pink", 80, 3, False), ("carpet_blue", 80, 3, False), ("herringbone", 120, 7, False), ("stone", 100, 6, False),
        ("grass", 110, 8, False), ("marble", 200, 25, True)]},
    # ---------------- efekty (8) — slot aura: cząstki przy głaskaniu i nagrodach; połowa w Premium ----------------
    "fx_hearts": _i("effect", "aura", 60, 3), "fx_bubbles": _i("effect", "aura", 70, 4), "fx_sparkles": _i("effect", "aura", 80, 5),
    "fx_snow": _i("effect", "aura", 140, 7, True), "fx_stars": _i("effect", "aura", 150, 8, True),
    "fx_petals": _i("effect", "aura", 160, 9, True), "fx_confetti": _i("effect", "aura", 180, 10, True),
    "fx_rainbow": _i("effect", "aura", 220, 14, True),
    # ---------------- łóżka (10) — sypialnia ----------------
    "bed_cloud": _i("bed", "bed", 90, 4), **{f"bed_{k}": _i("bed", "bed", p, lv, prem) for k, p, lv, prem in [
        ("basket", 80, 2, False), ("cushion", 70, 1, False), ("canopy", 220, 12, False), ("bunk", 180, 10, False),
        ("hammock", 150, 8, False), ("box", 60, 1, False), ("heart", 140, 6, False), ("tent", 160, 9, False),
        ("castle", 380, 30, True)]},
}

CATEGORIES = ("hat", "glasses", "clothes", "effect", "toy", "furniture", "decor", "wallpaper", "floor", "bed")
MINIMUM = {"hat": 20, "glasses": 15, "clothes": 40, "toy": 20, "furniture": 30, "decor": 20, "wallpaper": 10, "floor": 10, "bed": 10, "effect": 8}

# stare sloty strojów → nowe (stary sklepik miał hat/neck/face; kokardka była czapką)
LEGACY_SLOT = {"hat": "head", "face": "face", "neck": "neck"}


def wear_slot(item_id: str) -> str | None:
    meta = SHOP.get(item_id)
    return meta["slot"] if meta and meta["slot"] in WEAR_SLOTS else None


def normalize_outfit(outfit: dict | None) -> dict:
    """Strój zapisany starym formatem ({hat: bow_pink}) → nowe sloty ({bow: bow_pink}); nieznane pomijane."""
    out: dict[str, str] = {}
    for _slot, item in (outfit or {}).items():
        s = wear_slot(item) if isinstance(item, str) else None
        if s:
            out[s] = item
    return out


# ---------------- sztuczki (po 8 na gatunek) ----------------
TRICKS = {
    # maluch (1–4): podstawy; mały (5–11): pierwsze zabawy; młody (12–24): skoki i wytrwałość; dorosły (25+): mistrzostwo
    "dog": {"sit": 1, "down": 2, "paw": 3, "spin": 5, "fetch": 7, "stay": 12, "jump": 14, "high_five": 25},
    "cat": {"sit": 1, "target": 2, "spin": 4, "stand": 7, "jump": 12, "perch": 14, "tunnel": 18, "high_five": 25},
}  # wartość = wymagany poziom zwierzaka (granice etapów w catalog.STAGES)
TRICK_DAILY = 6  # udanych prób z nagrodą na sztuczkę dziennie (dalej zwierzak ćwiczy, ale bez postępu)
TRICK_PENDING_S = 30  # tyle czasu jest na podanie smakołyka po udanej próbie


def trick_gain(mastery: int) -> int:
    """Szybki początek, wolniejsze dopracowanie: 0→100 w ok. 14 udanych treningach."""
    return max(3, round(12 * (1 - mastery / 115)))


def trick_chance(mastery: int, personality: str) -> float:
    bonus = {"curious": 0.06, "energetic": 0.04, "lazy": -0.06, "shy": -0.03, "mischief": -0.05, "cuddly": 0.0}.get(personality, 0)
    return min(0.98, max(0.2, 0.38 + 0.6 * mastery / 100 + bonus))
