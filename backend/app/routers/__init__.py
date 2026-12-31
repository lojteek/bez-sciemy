import importlib

EXTRA = ["seasons", "today", "closeness", "pet", "petshop", "petgames", "widgets", "space", "dates", "premium", "privacy", "stats", "thought", "garden", "eat"]


def register_all(app) -> None:
    for name in EXTRA:
        try:
            mod = importlib.import_module(f"{__name__}.{name}")
        except ModuleNotFoundError as e:
            if e.name == f"{__name__}.{name}":
                continue
            raise
        app.include_router(mod.router)
