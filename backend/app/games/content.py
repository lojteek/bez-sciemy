"""Treść kart: ładowana z content/build/cards.json (generowane narzędziem content/tools/build.py)."""
import json
import os
import random
from collections import defaultdict
from functools import lru_cache
from pathlib import Path

ROOT = Path(os.environ.get("BZ_CONTENT", Path(__file__).resolve().parents[3] / "content" / "build" / "cards.json"))
LANGS = ("pl", "en", "de", "es", "pt", "fr")


@lru_cache
def cards() -> dict[str, dict]:
    data = json.loads(ROOT.read_text("utf-8"))
    return {c["id"]: c for c in data["cards"]}


@lru_cache
def by_deck() -> dict[str, list[dict]]:
    d: dict[str, list[dict]] = defaultdict(list)
    for c in cards().values():
        d[c["deck"]].append(c)
    return d


def text(card: dict, locale: str) -> dict:
    """Tekst karty w języku odbiorcy; brak tłumaczenia => angielski => polski (oznaczony)."""
    t = card["t"]
    for lang in (locale, "en", "pl"):
        if lang in t:
            out = dict(t[lang])
            out["lang"] = lang
            return out
    raise KeyError(card["id"])


def card_view(card_id: str, locale: str) -> dict:
    c = cards().get(card_id)
    if not c:
        return {"id": card_id, "q": "", "lang": locale}
    v = text(c, locale)
    return {"id": c["id"], "cat": c.get("cat"), "lvl": c.get("lvl", 1), "type": c.get("type"), **v}


def pick(deck: str, n: int, used: dict[str, float], rng: random.Random, *, adult: bool = False,
         cats: list[str] | None = None, max_lvl: int = 3, locale: str | None = None) -> list[dict]:
    """Wyrównane losowanie: round-robin po kategoriach, najpierw karty nieużyte przez parę,
    potem najdawniej użyte (kontrolowane wyczerpanie puli)."""
    pool = [c for c in by_deck().get(deck, []) if (adult or not c.get("adult")) and c.get("lvl", 1) <= max_lvl]
    if cats:
        pool = [c for c in pool if c.get("cat") in cats] or pool
    if locale:
        loc = [c for c in pool if locale in c["t"]]
        pool = loc if len(loc) >= n else pool
    fresh = [c for c in pool if c["id"] not in used]
    rng.shuffle(fresh)
    stale = sorted([c for c in pool if c["id"] in used], key=lambda c: used[c["id"]])
    groups: dict[str, list[dict]] = defaultdict(list)
    for c in fresh:
        groups[c.get("cat", "")].append(c)
    order: list[dict] = []
    keys = list(groups)
    rng.shuffle(keys)
    while any(groups.values()) and len(order) < n:
        for k in keys:
            if groups[k] and len(order) < n:
                order.append(groups[k].pop())
    for c in stale:
        if len(order) >= n:
            break
        order.append(c)
    return order[:n]
