"""Wybór puli restauracji — czyste funkcje (testowane bez bazy i API).

- ocena ważona liczbą opinii (średnia bayesowska): 5.0 z 3 opinii nie wygrywa z 4.8 z 1000;
- odległość, zgodność z kuchnią, budżet, historia pary (już odwiedzone / pokazywane), różnorodność kuchni;
- sieciówki: najwyżej ~20% puli;
- ten sam zestaw dla obojga, kolejność per osoba (deterministyczna, różna).
"""
import hashlib
import random
import re

PRIOR_MEAN = 4.1
PRIOR_WEIGHT = 60
CHAINS = {"mcdonald", "kfc", "burger king", "subway", "pizza hut", "domino", "starbucks", "costa coffee", "telepizza",
          "north fish", "max premium burgers", "sphinx", "da grasso", "salad story", "pasibus", "bobby burger", "five guys",
          "taco bell", "papa john", "tim hortons", "vapiano", "wagamama", "nando", "pret a manger", "dunkin", "popeyes",
          "sushi kushi", "manekin", "zahir", "chipotle", "wendy", "100 montaditos", "vips", "la tagliatella"}
# budżet na osobę: przedziały w walucie kraju → poziomy cenowe dostawcy (1–4)
BUDGETS = {
    "PLN": [30, 50, 100, 200], "EUR": [10, 20, 40, 80], "USD": [12, 25, 50, 100], "GBP": [10, 20, 35, 70],
}
BAND_LEVELS = {0: {1}, 1: {1, 2}, 2: {2}, 3: {3}, 4: {4}}


def currency_for(tz: str, locale: str = "") -> str:
    if tz == "Europe/Warsaw":
        return "PLN"
    if tz in ("Europe/London",) or locale.endswith("GB"):
        return "GBP"
    if tz.startswith("America/"):
        return "USD"
    return "EUR"


def bayes(rating: float | None, reviews: int, m: int = PRIOR_WEIGHT, c: float = PRIOR_MEAN) -> float:
    if rating is None:
        return c - 0.3  # brak ocen: poniżej przeciętnej, ale nie wykluczony
    return (reviews / (reviews + m)) * rating + (m / (reviews + m)) * c


def chain_key(name: str) -> str | None:
    n = re.sub(r"[^a-z0-9 ]", "", name.lower().replace("’", "").replace("'", ""))
    for ch in CHAINS:
        if ch in n:
            return ch
    return None


def budget_ok(p: dict, band: int | None, currency: str) -> bool:
    if band is None:
        return True
    pr = p.get("price_range")
    if pr and pr.get("from") is not None and pr.get("currency") == currency:
        edges = BUDGETS.get(currency, BUDGETS["EUR"])
        lo = 0 if band == 0 else edges[band - 1]
        hi = edges[band] if band < 4 else 10**9
        to = pr.get("to") or pr["from"]
        return pr["from"] < hi and to > lo
    if p.get("price_level") is None:
        return True  # brak danych o cenie — nie wykluczamy (UI pokazuje „cena nieznana”)
    return p["price_level"] in BAND_LEVELS[band]


def open_at(p: dict, weekday: int, hour: int) -> bool | None:
    """weekday: 0 = niedziela (jak w Places API). None = brak danych."""
    per = p.get("periods") or []
    if not per:
        return None
    t = weekday * 24 * 60 + hour * 60
    for x in per:
        o, c = x.get("open"), x.get("close")
        if not o:
            continue
        if not c:
            return True  # całodobowo
        a = o["day"] * 1440 + o.get("hour", 0) * 60 + o.get("minute", 0)
        b = c["day"] * 1440 + c.get("hour", 0) * 60 + c.get("minute", 0)
        if b <= a:
            b += 7 * 1440
        if a <= t < b or a <= t + 7 * 1440 < b:
            return True
    return False


def passes(p: dict, f: dict, dist_m: float, radius_m: int | None, currency: str, excluded: dict, visited: set[str]) -> bool:
    if radius_m and dist_m > radius_m * 1.05:
        return False
    if p["id"] in excluded.get("places", set()):
        return False
    if p.get("cuisine") and p["cuisine"] in excluded.get("cuisines", set()):
        return False
    cz = set(f.get("cuisines") or [])
    if cz and p.get("cuisine") and p["cuisine"] not in cz:
        return False
    if f.get("min_rating") and (p.get("rating") or 0) < f["min_rating"]:
        return False
    if f.get("min_reviews") and (p.get("reviews") or 0) < f["min_reviews"]:
        return False
    if not budget_ok(p, f.get("budget"), currency):
        return False
    if f.get("open_now") and p.get("open_now") is False:
        return False
    if f.get("open_at") and open_at(p, f["open_at"]["weekday"], f["open_at"]["hour"]) is False:
        return False
    for key in ("reservable", "outdoor", "delivery", "takeout", "vegetarian", "wheelchair"):
        if f.get(key) and p.get(key) is False:
            return False
    if f.get("not_visited") and p["id"] in visited:
        return False
    return True


def score(p: dict, dist_m: float, radius_m: int, f: dict, history: dict) -> float:
    s = bayes(p.get("rating"), p.get("reviews") or 0)  # ~3.5–4.9
    s += 0.35 * (1 - min(1.0, dist_m / max(500, radius_m)))
    if f.get("cuisines") and p.get("cuisine") in f["cuisines"]:
        s += 0.15
    seen = history.get("seen", {}).get(p["id"], 0)
    s -= 0.12 * min(3, seen)  # pokazywane w poprzednich sesjach — świeżość
    if p["id"] in history.get("loved", set()):
        s += 0.1  # wspólnie lubiane („wrócilibyśmy”)
    return s


def select(cands: list[dict], n: int, f: dict, history: dict, chain_share: float = 0.2) -> list[dict]:
    """Zachłanny wybór z karą za powtarzaną kuchnię i limitem sieciówek."""
    pool = sorted(cands, key=lambda p: -p["_score"])
    out: list[dict] = []
    cuisines: dict[str, int] = {}
    chains: dict[str, int] = {}
    chain_cap = max(1, int(n * chain_share))
    while pool and len(out) < n:
        best_i, best_v = None, -1e9
        for i, p in enumerate(pool[:60]):
            ck = chain_key(p["name"])
            if ck and (chains.get(ck, 0) >= 1 or sum(chains.values()) >= chain_cap):
                continue
            v = p["_score"] - (0.18 * cuisines.get(p.get("cuisine") or "", 0) if not f.get("cuisines") or len(f["cuisines"]) != 1 else 0)
            if v > best_v:
                best_i, best_v = i, v
        if best_i is None:
            break
        p = pool.pop(best_i)
        out.append(p)
        cuisines[p.get("cuisine") or ""] = cuisines.get(p.get("cuisine") or "", 0) + 1
        ck = chain_key(p["name"])
        if ck:
            chains[ck] = chains.get(ck, 0) + 1
    return out


def order_for(ids: list[str], user_id: str, session_id: str) -> list[str]:
    """Ta sama pula, inna kolejność: przetasowanie w blokach po 5, żeby najlepsze miejsca nie lądowały na końcu."""
    rng = random.Random(int(hashlib.sha256(f"{session_id}:{user_id}".encode()).hexdigest()[:12], 16))
    out = []
    for i in range(0, len(ids), 5):
        block = ids[i:i + 5]
        rng.shuffle(block)
        out += block
    return out


EXPAND = [1000, 3000, 5000, 10000, 20000, 50000]


def next_radius(r: int | None) -> int | None:
    if not r:
        return None
    return next((x for x in EXPAND if x > r), None)
