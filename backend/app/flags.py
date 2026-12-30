"""Flagi funkcji liczone z konfiguracji. Moduł bez kluczy w produkcji jest ukryty i oznaczony jako otwarty.

BZ_FLAGS_OFF=purchases,sign_in_google — ręczne wyłączenie (np. awaria dostawcy) bez nowego buildu.
"""
from .config import Settings, get_settings


def compute(s: Settings | None = None) -> dict[str, bool]:
    from .adapters.purchases import configured

    s = s or get_settings()
    off = {x.strip() for x in s.flags_off.split(",") if x.strip()}
    f = {
        # sandbox działa wyłącznie poza produkcją; 'stores' — gdy skonfigurowano sklep danej platformy
        "purchases": configured("ios", s) or configured("android", s),
        "purchases_ios": configured("ios", s),
        "purchases_android": configured("android", s),
        "purchases_sandbox": s.purchases_backend == "sandbox" and not s.is_prod,
        # kod e-mail: w produkcji tylko z prawdziwą wysyłką (SMTP); dev/test — kod w odpowiedzi API
        "sign_in_email": (s.email_backend == "smtp" and bool(s.smtp_host and s.smtp_from)) or not s.is_prod,
        # bez kluczy dostawcy logowanie działa tylko tokenem deweloperskim — w produkcji ukryte
        "sign_in_apple": bool(s.apple_client_id) or not s.is_prod,
        "sign_in_google": bool(s.google_client_ids) or not s.is_prod,
        "push_remote": s.push_backend == "expo",
        "demo": s.demo_enabled and not s.is_prod,
        # „Gdzie jemy?” z prawdziwymi lokalami tylko z kluczem; poza produkcją — dane demonstracyjne
        "eat_places": (s.places_backend == "google" and bool(s.google_places_key)) or not s.is_prod,
        "eat_places_demo": not (s.places_backend == "google" and bool(s.google_places_key)) and not s.is_prod,
    }
    out = {k: v and k not in off for k, v in f.items()}
    for sub in ("purchases_sandbox", "purchases_ios", "purchases_android"):
        out[sub] = out[sub] and out["purchases"]  # podflaga nie przeżyje wyłączenia rodzica
    return out
