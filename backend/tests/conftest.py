import os
import uuid

os.environ.setdefault("BZ_DATABASE_URL", "postgresql+asyncpg://bez:bez@localhost:5432/bezsciemy_test")
os.environ.setdefault("BZ_ENV", "test")
os.environ.setdefault("BZ_STORAGE_DIR", "/tmp/claude-0/s/086338670646/scratchpad/media-test")

import httpx  # noqa: E402
import pytest  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app import db as dbmod  # noqa: E402
from app.db import Base  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
async def schema():
    eng = dbmod.engine()
    async with eng.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    yield
    await dbmod.reset_engine()


@pytest.fixture(autouse=True)
async def clean():
    yield
    eng = dbmod.engine()
    async with eng.begin() as conn:
        names = ", ".join(f'"{t.name}"' for t in Base.metadata.sorted_tables)
        await conn.execute(text(f"TRUNCATE {names} CASCADE"))


class Client:
    def __init__(self, http: httpx.AsyncClient):
        self.http = http
        self.token = None
        self.user = None

    def h(self):
        return {"Authorization": f"Bearer {self.token}"} if self.token else {}

    async def req(self, method, url, expect=200, **kw):
        r = await self.http.request(method, url, headers=self.h(), **kw)
        assert r.status_code == expect, (r.status_code, r.text)
        return r.json() if r.headers.get("content-type", "").startswith("application/json") else r

    async def get(self, url, expect=200, **kw):
        return await self.req("GET", url, expect, **kw)

    async def post(self, url, json=None, expect=200, **kw):
        return await self.req("POST", url, expect, json=json if json is not None else {}, **kw)

    async def patch(self, url, json=None, expect=200):
        return await self.req("PATCH", url, expect, json=json or {})

    async def delete(self, url, expect=200):
        return await self.req("DELETE", url, expect)

    @property
    def id(self):
        return self.user["id"]


@pytest.fixture
async def http():
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c:
        yield c


async def signup(http, email=None, name="Ania"):
    from app.routers.auth import dev_outbox

    c = Client(http)
    email = email or f"u{uuid.uuid4().hex[:8]}@example.com"
    await c.post("/auth/email/start", {"email": email})
    t = await c.post("/auth/email/verify", {"email": email, "code": dev_outbox[email]})
    c.token, c.user = t["access"], t["user"]
    c.refresh = t["refresh"]
    await c.patch("/me", {"name": name})
    return c


@pytest.fixture
async def pair(http):
    """Para A+B i trzecia osoba C (izolacja)."""
    a = await signup(http, name="Wojtek")
    b = await signup(http, name="Ola")
    c = await signup(http, name="Obcy")
    inv = await a.post("/couple/invite")
    await b.post("/couple/join", {"code": inv["code"]})
    inv2 = await c.post("/couple/invite")
    return a, b, c
