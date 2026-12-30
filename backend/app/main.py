import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import ws
from .config import get_settings
from .routers import auth, couple, games, media

# Minimalne logi: bez treści żądań, odpowiedzi graczy, tokenów i treści intymnych
logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s %(message)s")
logging.getLogger("uvicorn.access").setLevel(logging.WARNING)
logging.getLogger("httpx").setLevel(logging.WARNING)

app = FastAPI(title="Bez Ściemy API", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"] if not get_settings().is_prod else [], allow_methods=["*"],
                   allow_headers=["*"])


@app.exception_handler(RequestValidationError)
async def validation(_: Request, exc: RequestValidationError):
    # nie odbijamy wartości wejściowych (mogą zawierać prywatne treści)
    return JSONResponse(status_code=422, content={"detail": {"code": "validation", "fields": [".".join(map(str, e["loc"])) for e in exc.errors()]}})


_HEAD: str | None = None


def _alembic_head() -> str | None:
    """Najnowsza migracja w repozytorium (liczona raz)."""
    global _HEAD
    if _HEAD is None:
        from pathlib import Path

        from alembic.config import Config
        from alembic.script import ScriptDirectory

        cfg = Config(str(Path(__file__).resolve().parent.parent / "alembic.ini"))
        _HEAD = ScriptDirectory.from_config(cfg).get_current_head() or ""
    return _HEAD or None


async def db_revision() -> str | None:
    from sqlalchemy import text

    from .db import sessionmaker

    async with sessionmaker()() as db:
        return (await db.execute(text("select version_num from alembic_version"))).scalar_one_or_none()


@app.get("/health")
async def health():
    # baza bez najnowszej migracji = nowe funkcje zwracają błędy 500; mówimy o tym wprost
    try:
        cur, head = await db_revision(), _alembic_head()
    except Exception:  # noqa: BLE001 — health nie może sam się wywracać
        return {"ok": True, "migrations": "unknown"}
    if head and cur != head:
        return {"ok": False, "migrations": "pending", "hint": "cd backend && uv run alembic upgrade head"}
    return {"ok": True, "migrations": "ok"}


@app.on_event("startup")
async def _check_migrations():
    try:
        cur, head = await db_revision(), _alembic_head()
    except Exception:  # noqa: BLE001
        return
    if head and cur != head:
        logging.getLogger("bez").error("BAZA WYMAGA MIGRACJI (%s → %s). Uruchom: cd backend && uv run alembic upgrade head", cur, head)


@app.get("/flags")
async def feature_flags():
    from .config import get_settings
    from .flags import compute

    return {"flags": compute(get_settings())}


for r in (auth.router, auth.me_router, couple.router, games.router, media.router, ws.router):
    app.include_router(r)

from .routers import register_all  # noqa: E402

register_all(app)
