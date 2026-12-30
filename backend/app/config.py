"""Konfiguracja z env. Brak kluczy => adaptery deweloperskie (nigdy w produkcji)."""
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="BZ_", extra="ignore")

    env: str = "dev"  # dev | test | prod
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
    push_backend: str = "log"  # log | expo
    purchases_backend: str = "sandbox"  # sandbox | stores
    appstore_issuer_id: str = ""
    play_service_account_json: str = ""
    demo_enabled: bool = True
    reaction_limit_per_hour: int = 60
    flags_off: str = ""  # lista flag do ręcznego wyłączenia, np. "purchases,sign_in_google"

    @property
    def is_prod(self) -> bool:
        return self.env == "prod"


@lru_cache
def get_settings() -> Settings:
    s = Settings()
    if s.is_prod:
        assert s.jwt_secret != "dev-only-change-me-0123456789abcdef", "BZ_JWT_SECRET wymagany w produkcji"
        assert not s.demo_enabled, "Konta demo wyłączone w produkcji"
        assert s.purchases_backend != "sandbox", "Sandbox zakupów niedozwolony w produkcji"
    return s
