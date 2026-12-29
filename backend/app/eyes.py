"""Konfiguracja oczu (edytor). Walidacja whitelistą — nic dowolnego nie trafia do bazy."""
OPTIONS = {
    "shape": ["round", "almond", "sleepy", "wide"],
    "pupil": ["dot", "big", "side"],
    "brows": ["none", "soft", "arched", "bold", "worried"],
    "lashes": ["none", "short", "long", "flutter"],
    "glasses": ["none", "round", "square", "sun"],
    "accessory": ["none", "heart", "sparkle", "bow", "freckles", "blush"],
    "color": ["ink", "tomato", "lavender", "powder", "butter"],
}
DEFAULT = {k: v[0] for k, v in OPTIONS.items()} | {"brows": "soft", "lashes": "short"}


def clean_eyes(d: dict) -> dict:
    out = dict(DEFAULT)
    for k, allowed in OPTIONS.items():
        if d.get(k) in allowed:
            out[k] = d[k]
    out["gaze_share"] = bool(d.get("gaze_share", False))  # zgoda na „spojrzenie na siebie” przy obecności
    return out
