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


@app.get("/health")
async def health():
    return {"ok": True}


@app.get("/flags")
async def feature_flags():
    from .config import get_settings
    from .flags import compute

    return {"flags": compute(get_settings())}


for r in (auth.router, auth.me_router, couple.router, games.router, media.router, ws.router):
    app.include_router(r)

from .routers import register_all  # noqa: E402

register_all(app)
