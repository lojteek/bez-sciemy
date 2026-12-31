"""WebSocket pary: zdarzenia serwera (snapshot po reconnect pobiera klient przez REST), obecność,
Love Touch (bez zapisu dotyku, bez biometrii), przekaźnik pociągnięć płótna i rysowania."""
import asyncio
import contextlib
import math
import time
import uuid
from collections import defaultdict

import jwt
from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect

from .bus import bus, emit
from .deps import Ctx, ctx
from .petgame.live import hub as pet_hub
from .security import decode_ws_ticket, ws_ticket

router = APIRouter(tags=["ws"])

# obecność: couple -> user -> liczba połączeń
presence: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
sockets: dict[str, set[WebSocket]] = defaultdict(set)
# Love Touch: ostatnia pozycja w pamięci (znormalizowana 0..1), wygasa po 1.5 s; nic nie jest zapisywane
touches: dict[str, dict[str, tuple[float, float, float]]] = defaultdict(dict)
holds: dict[str, dict[str, float]] = defaultdict(dict)  # couple -> user -> początek przytrzymania
touch_consent: dict[str, dict[str, float]] = defaultdict(dict)  # couple -> user -> ważne do (epoch)
NEAR = 0.09
TOUCH_TTL = 1.5
CONSENT_S = 600


@router.get("/ws/ticket")
async def ticket(c: Ctx = Depends(ctx)):
    return {"ticket": ws_ticket(c.user.id, c.couple.id)}


def is_present(couple_id: str, user_id: str) -> bool:
    return presence[couple_id].get(user_id, 0) > 0


async def kick_couple(couple_id: uuid.UUID) -> None:
    for ws in list(sockets.get(str(couple_id), ())):
        with contextlib.suppress(Exception):
            await ws.close(code=4001)


def aspect_norm(x: float, y: float, w: float, h: float) -> tuple[float, float]:
    """Różne proporcje ekranów: pozycje przeliczane względem kwadratu wpisanego w środek ekranu."""
    side = min(w, h)
    ox, oy = (w - side) / 2, (h - side) / 2
    return max(0.0, min(1.0, (x * w - ox) / side)), max(0.0, min(1.0, (y * h - oy) / side))


@router.websocket("/ws")
async def ws_endpoint(ws: WebSocket, ticket: str):
    try:
        uid, cid = decode_ws_ticket(ticket)
    except jwt.PyJWTError:
        await ws.close(code=4401)
        return
    # weryfikacja aktywnego członkostwa przy połączeniu (rozłączona para => brak kanału)
    from .db import sessionmaker
    from .deps import active_couple

    async with sessionmaker()() as db:
        r = await active_couple(db, uid)
    if not r or r[0].id != cid:
        await ws.close(code=4403)
        return
    await ws.accept()
    c, u = str(cid), str(uid)
    q = await bus().subscribe(c)
    sockets[c].add(ws)
    presence[c][u] += 1
    await emit(cid, "presence", {"user_id": u, "here": True})

    async def pump():
        while True:
            m = await q.get()
            if m.get("to") in (None, u):
                await ws.send_json({"type": m["type"], "data": m["data"]})

    task = asyncio.create_task(pump())

    async def out(events):
        for typ, data, to in events:
            await emit(cid, typ, data, to=uuid.UUID(to) if to else None)

    try:
        await ws.send_json({"type": "hello", "data": {"server_time": time.time(),
                                                      "present": [k for k, v in presence[c].items() if v > 0],
                                                      "pet": pet_hub.snapshot(c)}})
        while True:
            msg = await ws.receive_json()
            t = msg.get("t")
            if t == "ping":
                await ws.send_json({"type": "pong", "data": {"server_time": time.time()}})
            elif t == "touch_consent":
                if msg.get("on"):
                    touch_consent[c][u] = time.time() + CONSENT_S
                else:
                    touch_consent[c].pop(u, None)
                    touches[c].pop(u, None)
                    holds[c].pop(u, None)
                both = sum(1 for v in touch_consent[c].values() if v > time.time()) >= 2
                await emit(cid, "touch.state", {"user_id": u, "on": bool(msg.get("on")), "both": both})
            elif t == "touch":
                now = time.time()
                if touch_consent[c].get(u, 0) < now:
                    continue
                others = [k for k, v in touch_consent[c].items() if k != u and v > now]
                if not others:
                    continue
                x, y = aspect_norm(float(msg.get("x", 0)), float(msg.get("y", 0)), float(msg.get("w", 1)), float(msg.get("h", 1)))
                touches[c][u] = (x, y, now)
                await emit(cid, "touch", {"x": round(x, 3), "y": round(y, 3), "from": u}, to=uuid.UUID(others[0]))
                ox, oy, ot = touches[c].get(others[0], (0, 0, 0))
                if now - ot < TOUCH_TTL and math.hypot(ox - x, oy - y) < NEAR:
                    await emit(cid, "touch.near", {"x": round((x + ox) / 2, 3), "y": round((y + oy) / 2, 3)})
            elif t == "touch_hold":
                # przytrzymanie serca: druga osoba czuje bicie serca; oboje naraz = przytulenie
                now = time.time()
                on = bool(msg.get("on"))
                others = [k for k, v in touch_consent[c].items() if k != u and v > now]
                if on and touch_consent[c].get(u, 0) >= now:
                    holds[c][u] = now
                else:
                    holds[c].pop(u, None)
                if others:
                    await emit(cid, "touch.hold", {"from": u, "on": on and u in holds[c]}, to=uuid.UUID(others[0]))
                    if on and others[0] in holds[c] and u in holds[c]:
                        await emit(cid, "touch.hug", {})
            elif t == "touch_end":
                touches[c].pop(u, None)
                holds[c].pop(u, None)
            elif t in ("stroke", "draw"):
                # przekaźnik na żywo (płótno zapisuje stroke przez REST; tu tylko podgląd)
                pts = msg.get("pts")
                if isinstance(pts, list) and len(pts) <= 64:
                    await emit(cid, "live." + t, {"from": u, "pts": pts, "color": msg.get("color"), "w": msg.get("w"),
                                                  "canvas": msg.get("canvas", "main")})
            elif t == "pet_room":
                await out(pet_hub.room(c, u, msg.get("room"), str(msg.get("doing") or "")))
            elif t == "pet_hand":
                with contextlib.suppress(TypeError, ValueError):
                    await out(pet_hub.hand(c, u, msg.get("x", 0), msg.get("y", 0), bool(msg.get("on")), msg.get("hold")))
            elif t == "pet_lock":
                await out(pet_hub.lock(c, u, str(msg.get("item", "")), bool(msg.get("on"))))
            elif t == "pet_throw":
                await out(pet_hub.throw(c, u, msg))
            elif t == "pet_game":
                await out(pet_hub.game(c, u, msg))
            elif t == "pet_act":
                evs = pet_hub.act(c, u, str(msg.get("kind", "")))
                await out(evs)
                for typ, data, _ in evs:
                    if typ == "pet.together":
                        from .routers.pet import apply_together

                        with contextlib.suppress(Exception):  # bonus to dodatek: błąd bazy nie zrywa kanału
                            await apply_together(cid, data["kind"], data["at"])
            elif t == "gaze":
                await emit(cid, "gaze", {"from": u, "x": msg.get("x"), "y": msg.get("y")})
    except (WebSocketDisconnect, RuntimeError, ValueError):
        pass
    finally:
        task.cancel()
        sockets[c].discard(ws)
        presence[c][u] -= 1
        await bus().unsubscribe(c, q)
        if presence[c][u] <= 0:
            with contextlib.suppress(Exception):
                await out(pet_hub.leave(c, u))
            touch_consent[c].pop(u, None)
            touches[c].pop(u, None)
            holds[c].pop(u, None)
            await emit(cid, "presence", {"user_id": u, "here": False})
