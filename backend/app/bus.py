"""Szyna zdarzeń realtime: Redis pub/sub (wiele instancji) lub pamięć procesu (dev/test).

Kanał = para. Każda wiadomość ma 'to' (None = oboje) — filtr w ws.py.
Zasada: nigdy nie publikujemy cudzych odpowiedzi przed odkryciem — publikujemy tylko
to, co serwer i tak pokazałby obu osobom.
"""
import asyncio
import json
import uuid
from collections import defaultdict
from typing import Any

from .config import get_settings


class MemoryBus:
    def __init__(self) -> None:
        self.subs: dict[str, set[asyncio.Queue]] = defaultdict(set)
        self.log: list[tuple[str, dict]] = []  # tylko do testów

    async def publish(self, channel: str, msg: dict[str, Any]) -> None:
        self.log.append((channel, msg))
        if len(self.log) > 5000:
            self.log = self.log[-2000:]
        for q in list(self.subs.get(channel, ())):
            q.put_nowait(msg)

    async def subscribe(self, channel: str) -> asyncio.Queue:
        q: asyncio.Queue = asyncio.Queue()
        self.subs[channel].add(q)
        return q

    async def unsubscribe(self, channel: str, q: asyncio.Queue) -> None:
        self.subs[channel].discard(q)


class RedisBus(MemoryBus):
    def __init__(self, url: str) -> None:
        super().__init__()
        import redis.asyncio as redis

        self.r = redis.from_url(url)
        self._tasks: dict[str, asyncio.Task] = {}

    async def publish(self, channel: str, msg: dict[str, Any]) -> None:
        await self.r.publish(f"bz:{channel}", json.dumps(msg, default=str))

    async def subscribe(self, channel: str) -> asyncio.Queue:
        q = await super().subscribe(channel)
        if channel not in self._tasks:
            self._tasks[channel] = asyncio.create_task(self._pump(channel))
        return q

    async def _pump(self, channel: str) -> None:
        ps = self.r.pubsub()
        await ps.subscribe(f"bz:{channel}")
        async for m in ps.listen():
            if m.get("type") == "message":
                await MemoryBus.publish(self, channel, json.loads(m["data"]))


_bus: MemoryBus | None = None


def bus() -> MemoryBus:
    global _bus
    if _bus is None:
        url = get_settings().redis_url
        _bus = RedisBus(url) if url else MemoryBus()
    return _bus


async def emit(couple_id: uuid.UUID, type_: str, data: dict | None = None, to: uuid.UUID | None = None) -> None:
    await bus().publish(str(couple_id), {"type": type_, "data": data or {}, "to": str(to) if to else None})
