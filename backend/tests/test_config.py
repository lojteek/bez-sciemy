import pytest

from app.config import Settings, validate
from app.flags import compute

GOOD = dict(env="prod", jwt_secret="j" * 40, media_secret="m" * 40, demo_enabled=False, purchases_backend="stores")


def test_default_env_is_production_and_refuses_dev_secrets(monkeypatch):
    monkeypatch.delenv("BZ_ENV", raising=False)
    s = Settings(_env_file=None)
    assert s.is_prod  # brak BZ_ENV nie włącza adapterów deweloperskich
    with pytest.raises(RuntimeError) as e:
        validate(s)
    for part in ("BZ_JWT_SECRET", "BZ_MEDIA_SECRET", "BZ_DEMO_ENABLED", "BZ_PURCHASES_BACKEND"):
        assert part in str(e.value)


def test_production_config_accepted_and_dev_adapters_off():
    s = validate(Settings(_env_file=None, **GOOD))
    f = compute(s)
    assert not f["demo"] and not f["purchases_sandbox"]


@pytest.mark.parametrize("override", [{"media_secret": "dev-media-secret"}, {"media_secret": "j" * 40},
                                      {"jwt_secret": "short"}, {"env": "staging"}])
def test_bad_production_values_rejected(override):
    with pytest.raises(RuntimeError):
        validate(Settings(_env_file=None, **(GOOD | override)))
