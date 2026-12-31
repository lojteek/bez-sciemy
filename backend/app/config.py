"""Konfiguracja z env. Brak kluczy => adaptery deweloperskie (nigdy w produkcji)."""
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="BZ_", extra="ignore")

    # Domyślnie PRODUKCJA: brak BZ_ENV nigdy nie włącza adapterów deweloperskich (kod OTP w odpowiedzi,
    # tokeny dev:, paragony sandbox, CORS *). Lokalnie ustaw BZ_ENV=dev (backend/.env.example).
    env: str = "prod"  # dev | test | prod
    database_url: str = "postgresql+asyncpg://bez:bez@localhost:5432/bezsciemy"
    redis_url: str = ""  # pusty => szyna w pamięci procesu
    jwt_secret: str = "dev-only-change-me-0123456789abcdef"
    access_ttl_s: int = 900
    refresh_ttl_s: int = 60 * 60 * 24 * 60
    media_secret: str = "dev-media-secret"
    media_url_ttl_s: int = 300
    storage_backend: str = "local"  # local | s3
    storage_dir: str = "./.media"
    s3_endpoint: str = ""
    s3_bucket: str = "bezsciemy-private"
    s3_access_key: str = ""
    s3_secret_key: str = ""
    public_base_url: str = "http://localhost:8000"
    invite_ttl_s: int = 60 * 60 * 24
    apple_client_id: str = ""
    google_client_ids: str = ""
    email_backend: str = "log"  # log | smtp
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = ""  # np. "Bez Ściemy <kod@bezsciemy.app>"
    smtp_tls: str = "starttls"  # starttls | ssl
    email_codes_per_hour: int = 5  # na adres
    email_failed_per_hour: int = 10  # błędne kody na adres (łącznie z wszystkich kodów)
    push_backend: str = "log"  # log | expo
    # Gdzie jemy? — dostawca lokali. "" = wyłączone w produkcji; dev/test bez klucza → dane demonstracyjne (fixture).
    places_backend: str = ""  # google | fixture | ""
    google_places_key: str = ""  # klucz TYLKO po stronie serwera (ograniczony do Places API i IP serwera)
    places_daily_call_cap: int = 2000  # globalny bezpiecznik kosztów (wszystkie wywołania płatne / dzień)
    places_couple_daily_calls: int = 40  # wywołania wyszukiwania na parę dziennie
    places_session_ttl_h: int = 24  # jak długo trzymamy treść kart sesji (potem zostają same place_id)
    places_language_region: str = ""  # np. "pl" — domyślnie z języka użytkownika
    purchases_backend: str = "sandbox"  # sandbox | stores
    appstore_bundle_id: str = "app.bezsciemy.ios"
    # App Review i TestFlight kupują w środowisku Sandbox — produkcja musi je akceptować
    appstore_environments: str = "Production,Sandbox"
    play_package: str = "app.bezsciemy.android"
    play_service_account_json: str = ""  # treść JSON albo ścieżka do pliku klucza konta usługi
    play_pubsub_audience: str = ""  # audience tokenu OIDC subskrypcji push Pub/Sub (RTDN)
    play_pubsub_email: str = ""  # konto usługi, którym Pub/Sub podpisuje push
    store_webhook_secret: str = ""  # tylko dev/test: POST /premium/webhook (symulacja zdarzeń sklepu)
    demo_enabled: bool = True
    dev_pet_surprise: bool = False  # tylko dev/test: niespodzianka zwierzaka każdego dnia (e2e); w produkcji ignorowane
    reaction_limit_per_hour: int = 60
    flags_off: str = ""  # lista flag do ręcznego wyłączenia, np. "purchases,sign_in_google"

    @property
    def is_prod(self) -> bool:
        return self.env == "prod"


DEV_SECRETS = {"dev-only-change-me-0123456789abcdef", "dev-media-secret", ""}


def validate(s: Settings) -> Settings:
    if s.env not in ("dev", "test", "prod"):
        raise RuntimeError(f"BZ_ENV={s.env!r}: dozwolone dev | test | prod")
    if s.is_prod:
        problems = [msg for bad, msg in (
            (s.jwt_secret in DEV_SECRETS or len(s.jwt_secret) < 32, "BZ_JWT_SECRET (min. 32 znaki, nie wartość deweloperska)"),
            (s.media_secret in DEV_SECRETS or len(s.media_secret) < 32, "BZ_MEDIA_SECRET (min. 32 znaki, nie wartość deweloperska)"),
            (s.media_secret == s.jwt_secret, "BZ_MEDIA_SECRET musi różnić się od BZ_JWT_SECRET"),
            (s.demo_enabled, "BZ_DEMO_ENABLED=false (konta demo wyłączone w produkcji)"),
            (s.purchases_backend == "sandbox", "BZ_PURCHASES_BACKEND=stores (sandbox niedozwolony w produkcji)"),
            (s.purchases_backend == "stores" and not s.play_pubsub_audience and bool(s.play_service_account_json),
             "BZ_PLAY_PUBSUB_AUDIENCE (powiadomienia Play o zwrotach i odnowieniach)"),
            (s.email_backend == "smtp" and not (s.smtp_host and s.smtp_from), "BZ_SMTP_HOST i BZ_SMTP_FROM dla BZ_EMAIL_BACKEND=smtp"),
        ) if bad]
        if problems:
            raise RuntimeError("Konfiguracja produkcyjna niekompletna: " + "; ".join(problems))
    return s


@lru_cache
def get_settings() -> Settings:
    return validate(Settings())
