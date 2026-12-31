"""Potrzeby zwierzaka liczone leniwie z upływu czasu (czysta logika, bez bazy — łatwa do symulacji).

Zasady: zakres 0–100, nigdy poniżej FLOOR; po długiej nieobecności spadek liczony najwyżej do REST_AFTER_H
i nie poniżej REST_FLOOR (stan „odpoczynku”); sen regeneruje energię także przy zamkniętej aplikacji.
"""
from datetime import datetime

from . import catalog as K

NEEDS = ("fullness", "energy", "hygiene", "fun", "closeness")


def clamp(v: float) -> int:
    return int(max(K.FLOOR, min(100, round(v))))


def advance(state: dict, since: datetime, until: datetime, personality: str = "curious", asleep: bool = False,
            stage: str = "adult") -> dict:
    """Zwraca nowe potrzeby po upływie czasu [since, until]. Zmiana zegara wstecz nic nie zmienia."""
    hours = max(0.0, (until - since).total_seconds() / 3600)
    rest = hours > K.REST_AFTER_H
    h = min(hours, K.REST_AFTER_H)
    pm = K.PERSONALITY.get(personality, {})
    sm = K.STAGE_NEEDS.get(stage, {})
    mult = {n: float(pm.get(n, 1.0)) * sm.get(n, 1.0) for n in NEEDS}
    out = {}
    for n in NEEDS:
        cur = float(state.get(n, 70))
        if asleep and n == "energy":
            v = cur + K.SLEEP_ENERGY_PER_H * hours
        elif asleep and n == "fullness":
            v = cur - K.SLEEP_FULLNESS_PER_H * h
        elif asleep and n in ("fun", "closeness"):
            v = cur - K.DECAY[n] * 0.3 * h  # podczas snu prawie nie tęskni
        else:
            v = cur - K.DECAY[n] * mult[n] * h
        if rest:
            v = max(v, min(cur, K.REST_FLOOR))
        out[n] = clamp(v)
    return out


def mood(n: dict, asleep: bool = False) -> str:
    """Nastrój wynikający z potrzeb — klient dobiera do niego zachowania (głodny patrzy na jedzenie itd.)."""
    if asleep:
        return "sleeping"
    low = min(NEEDS, key=lambda k: n[k])
    if n[low] < 30:
        return {"fullness": "hungry", "energy": "tired", "hygiene": "dirty", "fun": "bored", "closeness": "lonely"}[low]
    avg = sum(n[k] for k in NEEDS) / len(NEEDS)
    return "happy" if avg >= 70 else "calm"


def level_of(xp: int) -> dict:
    lvl = 1
    for i, t in enumerate(K.LEVEL_XP):
        if xp >= t:
            lvl = i + 1
    lvl = min(lvl, K.MAX_LEVEL)
    cur = K.LEVEL_XP[lvl - 1]
    nxt = K.LEVEL_XP[lvl] if lvl < K.MAX_LEVEL else cur
    return {"level": lvl, "xp": xp, "from": cur, "to": nxt, "progress": 1.0 if lvl == K.MAX_LEVEL else round((xp - cur) / max(1, nxt - cur), 3)}


def stage_of(level: int) -> str:
    s = K.STAGES[0][1]
    for lv, name in K.STAGES:
        if level >= lv:
            s = name
    return s


def taste(species: str, food: str) -> str:
    """love | like | meh | dislike — reakcja na smak."""
    meta = K.FOOD[food]
    sp = K.SPECIES.get(species, {})
    if meta["kind"] in sp.get("loves", ()):
        return "love"
    if meta["kind"] in sp.get("dislikes", ()):
        return "dislike"
    if meta["kind"] in sp.get("likes", ()):
        return "like"
    return "meh"
