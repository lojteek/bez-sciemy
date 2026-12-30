"""Flagi funkcji liczone z konfiguracji. Moduł bez kluczy w produkcji jest ukryty i oznaczony jako otwarty.

BZ_FLAGS_OFF=purchases,sign_in_google — ręczne wyłączenie (np. awaria dostawcy) bez nowego buildu.
"""
from .config import Settings

# moduły, które w tym kodzie nie mają jeszcze produkcyjnej implementacji (PLAN.md: 📱 wymaga kluczy)
OPEN = {"purchases": "store adapters (App Store Server API / Play Developer API) not implemented"}


def compute(s: Settings) -> dict[str, bool]:
    off = {x.strip() for x in s.flags_off.split(",") if x.strip()}
    f = {
        # sandbox działa wyłącznie poza produkcją; 'stores' czeka na adapter (OPEN)
        "purchases": s.purchases_backend == "sandbox" and not s.is_prod,
        "purchases_sandbox": s.purchases_backend == "sandbox" and not s.is_prod,
        # bez kluczy dostawcy logowanie działa tylko tokenem deweloperskim — w produkcji ukryte
        "sign_in_apple": bool(s.apple_client_id) or not s.is_prod,
        "sign_in_google": bool(s.google_client_ids) or not s.is_prod,
        "push_remote": s.push_backend == "expo",
        "demo": s.demo_enabled and not s.is_prod,
    }
    out = {k: v and k not in off for k, v in f.items()}
    out["purchases_sandbox"] = out["purchases_sandbox"] and out["purchases"]  # podflaga nie przeżyje wyłączenia rodzica
    return out
