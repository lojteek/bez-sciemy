"""Wydarzenia sezonowe i motywy. Kalendarz lokalny (bez zewnętrznych usług), daty w strefie pary.

Zasady:
- Motywy i kosmetyki są wyłącznie wizualne — nie dają punktów, monet ani przewagi w grach.
- Nagrody za aktywność (monety) i kosmetyki płatne (`cosmetic:*` ze sklepu) są rozdzielone.
- Przedmiot sezonowy można odblokować tylko w trakcie wydarzenia; raz zdobyty zostaje na zawsze.
"""
from datetime import date

EVENTS = [
    {"id": "valentines", "start": (2, 7), "end": (2, 15), "theme": "valentines", "items": ["hat_party"]},
    {"id": "spring", "start": (3, 20), "end": (4, 3), "theme": "spring", "items": ["flower_crown"]},
    {"id": "summer", "start": (6, 21), "end": (7, 5), "theme": "summer", "items": ["sunhat"]},
    {"id": "autumn", "start": (10, 25), "end": (11, 2), "theme": "autumn", "items": ["scarf_leaf"]},
    {"id": "winter", "start": (12, 18), "end": (1, 2), "theme": "winter", "items": ["hat_winter"]},
]

# motyw -> akcent (klucz palety aplikacji); "requires": None = zawsze, "premium", "season:<id>" = zdobyty w sezonie
THEMES = {
    "classic": {"accent": "tomato", "requires": None},
    "lavender": {"accent": "lavender", "requires": None},
    "night": {"accent": "ink", "requires": "premium"},
    "valentines": {"accent": "tomato", "requires": "season:valentines"},
    "spring": {"accent": "butter", "requires": "season:spring"},
    "summer": {"accent": "butter", "requires": "season:summer"},
    "autumn": {"accent": "tomato", "requires": "season:autumn"},
    "winter": {"accent": "lavender", "requires": "season:winter"},
}


def _in(ev: dict, d: date) -> bool:
    s, e, md = ev["start"], ev["end"], (d.month, d.day)
    return s <= md <= e if s <= e else (md >= s or md <= e)  # wydarzenie przez Nowy Rok


def active(d: date) -> list[dict]:
    return [ev for ev in EVENTS if _in(ev, d)]


def _start_date(ev: dict, d: date) -> date:
    y = d.year
    s = date(y, *ev["start"])
    if _in(ev, d) and ev["start"] > ev["end"] and (d.month, d.day) <= ev["end"]:
        s = date(y - 1, *ev["start"])
    return s


def _end_date(ev: dict, d: date) -> date:
    s = _start_date(ev, d) if _in(ev, d) else next_start(ev, d)
    e = date(s.year, *ev["end"])
    return e if e >= s else date(s.year + 1, *ev["end"])


def next_start(ev: dict, d: date) -> date:
    s = date(d.year, *ev["start"])
    return s if s > d else date(d.year + 1, *ev["start"])


def upcoming(d: date) -> dict | None:
    rest = [ev for ev in EVENTS if not _in(ev, d)]
    if not rest:
        return None
    ev = min(rest, key=lambda x: next_start(x, d))
    return {"id": ev["id"], "starts": next_start(ev, d).isoformat()}


def event_out(ev: dict, d: date) -> dict:
    return {"id": ev["id"], "theme": ev["theme"], "items": ev["items"], "ends": _end_date(ev, d).isoformat()}


def season_items() -> dict[str, str]:
    return {i: ev["id"] for ev in EVENTS for i in ev["items"]}
