"""Wspólna opieka na żywo (stan ulotny, tylko w pamięci procesu WS): w którym pokoju gry jest każda osoba,
podgląd palca drugiej osoby, blokady używanych przedmiotów, rzut zabawki na drugi telefon i wspólne czynności.

Prawdziwy stan gry (potrzeby, monety, ekwipunek, wystrój) trzyma baza i zmienia go tylko REST. Tutaj nie ma
nic, co trzeba odtwarzać po restarcie: po ponownym połączeniu klient wysyła swój pokój i pobiera stan przez REST.
Nie przesyłamy klatek animacji: palec max ~12/s, rzut jako jedno zdarzenie z prędkością, resztę liczy telefon.

Funkcje zwracają listę zdarzeń (typ, dane, adresat lub None = cała para) — łatwe do testowania bez WebSocketów.
"""
from __future__ import annotations

import time
from collections import defaultdict
from dataclasses import dataclass, field

ROOMS = {"kitchen", "living", "bath", "bedroom", "wardrobe", "garden", "play", "games"}
DOING = {"", "feed", "cook", "bath", "brush", "play", "decor", "dress", "train", "sleep", "pet", "game", "garden"}
GAME_ACTS = {"drop", "flip", "ready", "result", "leave", "turn"}  # ruchy gier wspólnych (wieża, memory)
GAME_MAX = 600  # znaków danych ruchu
HAND_MIN_S = 0.08  # ograniczenie częstotliwości podglądu palca
LOCK_TTL = 12.0  # blokada wygasa sama (zerwane połączenie, zamknięta aplikacja)
TOGETHER_WINDOW = 2.5  # obie osoby robią to samo w tym oknie = wspólnie
TOGETHER_COOLDOWN = 20.0
TOGETHER_KINDS = {"pet", "bath", "brush", "cook", "play"}

Out = tuple[str, dict, "str | None"]


@dataclass
class _Couple:
    rooms: dict[str, dict] = field(default_factory=dict)  # user -> {room, doing, at}
    last_hand: dict[str, float] = field(default_factory=dict)
    locks: dict[str, tuple[str, float]] = field(default_factory=dict)  # item -> (user, wygasa)
    acting: dict[str, dict[str, float]] = field(default_factory=lambda: defaultdict(dict))  # kind -> user -> t
    together: dict[str, float] = field(default_factory=dict)  # kind -> kiedy ostatnio wspólnie


class PetHub:
    def __init__(self) -> None:
        self.c: dict[str, _Couple] = defaultdict(_Couple)

    # ---- pomocnicze
    def _others_in(self, c: str, u: str, room: str | None) -> list[str]:
        return [k for k, v in self.c[c].rooms.items() if k != u and room and v.get("room") == room]

    def _release(self, c: str, u: str, now: float) -> list[Out]:
        cc = self.c[c]
        out: list[Out] = []
        for item, (who, _) in list(cc.locks.items()):
            if who == u:
                del cc.locks[item]
                out.append(("pet.lock", {"item": item, "by": u, "on": False}, None))
        return out

    def snapshot(self, c: str, now: float | None = None) -> dict:
        now = now or time.time()
        cc = self.c[c]
        return {
            "rooms": {k: {"room": v["room"], "doing": v.get("doing", "")} for k, v in cc.rooms.items()},
            "locks": {i: who for i, (who, exp) in cc.locks.items() if exp > now},
        }

    # ---- komunikaty klienta
    def room(self, c: str, u: str, room: str | None, doing: str = "", now: float | None = None) -> list[Out]:
        """Wejście do pokoju, zmiana pokoju, zmiana czynności albo wyjście z gry (room=None)."""
        now = now or time.time()
        cc = self.c[c]
        room = room if room in ROOMS else None
        doing = doing if doing in DOING else ""
        prev = cc.rooms.get(u, {}).get("room")
        out: list[Out] = []
        if prev != room:
            out += self._release(c, u, now)  # zmiana pokoju zwalnia trzymane przedmioty
        if room is None:
            cc.rooms.pop(u, None)
            cc.last_hand.pop(u, None)
        else:
            cc.rooms[u] = {"room": room, "doing": doing, "at": now}
        out.append(("pet.room", {"user_id": u, "room": room, "doing": doing}, None))
        return out

    def leave(self, c: str, u: str, now: float | None = None) -> list[Out]:
        if u not in self.c[c].rooms and not any(w == u for w, _ in self.c[c].locks.values()):
            return []
        return self.room(c, u, None, now=now)

    def hand(self, c: str, u: str, x: float, y: float, on: bool, hold: str | None = None, now: float | None = None) -> list[Out]:
        """Podgląd palca dla drugiej osoby w tym samym pokoju (pozycja znormalizowana 0..1 względem sceny)."""
        now = now or time.time()
        cc = self.c[c]
        me = cc.rooms.get(u)
        if not me:
            return []
        if on and now - cc.last_hand.get(u, 0) < HAND_MIN_S:
            return []
        cc.last_hand[u] = now
        hold = hold[:40] if isinstance(hold, str) and hold else None
        data = {"from": u, "x": round(min(1.0, max(0.0, float(x))), 3), "y": round(min(1.0, max(0.0, float(y))), 3), "on": bool(on), "hold": hold}
        return [("pet.hand", data, o) for o in self._others_in(c, u, me["room"])]

    def lock(self, c: str, u: str, item: str, on: bool, now: float | None = None) -> list[Out]:
        """Blokada używanego przedmiotu: kto pierwszy ten trzyma; druga osoba dostaje odmowę."""
        now = now or time.time()
        cc = self.c[c]
        item = str(item)[:48]
        cur = cc.locks.get(item)
        if on:
            if cur and cur[0] != u and cur[1] > now:
                return [("pet.lock", {"item": item, "by": cur[0], "on": True, "denied": True}, u)]
            cc.locks[item] = (u, now + LOCK_TTL)
            return [("pet.lock", {"item": item, "by": u, "on": True}, None)]
        if cur and cur[0] == u:
            del cc.locks[item]
            return [("pet.lock", {"item": item, "by": u, "on": False}, None)]
        return []

    def game(self, c: str, u: str, msg: dict) -> list[Out]:
        """Ruch w grze wspólnej (wieża, memory): obie strony liczą grę z tego samego ziarna, więc wystarczy
        przekazać sam ruch (np. miejsce zrzutu klocka, odkrytą kartę). Tylko do drugiej osoby w salonie gier."""
        import json

        me = self.c[c].rooms.get(u)
        act = str(msg.get("act", ""))
        run = str(msg.get("run", ""))[:40]
        data = msg.get("data") if isinstance(msg.get("data"), dict) else {}
        if not me or act not in GAME_ACTS or not run or len(json.dumps(data)) > GAME_MAX:
            return []
        n = msg.get("n")
        ev = {"from": u, "run": run, "act": act, "data": data, "n": n if isinstance(n, int) else None}
        return [("pet.game", ev, k) for k, v in self.c[c].rooms.items() if k != u and v["room"] == "games"]

    def throw(self, c: str, u: str, msg: dict, now: float | None = None) -> list[Out]:
        """Rzut zabawki: druga osoba w tym samym pokoju liczy lot u siebie z tej samej prędkości.
        `to_partner` = zabawka wyleciała górą ekranu i spada z góry na drugim telefonie."""
        now = now or time.time()
        cc = self.c[c]
        me = cc.rooms.get(u)
        if not me:
            return []
        out = self._release(c, u, now)

        def num(k: str, lo: float, hi: float) -> float:
            try:
                return round(min(hi, max(lo, float(msg.get(k, 0)))), 3)
            except (TypeError, ValueError):
                return 0.0

        data = {"from": u, "toy": str(msg.get("toy", ""))[:40], "x": num("x", 0, 1), "y": num("y", 0, 1),
                "vx": num("vx", -6, 6), "vy": num("vy", -6, 6), "to_partner": bool(msg.get("to_partner"))}
        others = self._others_in(c, u, me["room"])
        return out + [("pet.throw", data, o) for o in others]

    def act(self, c: str, u: str, kind: str, now: float | None = None) -> list[Out]:
        """Ktoś głaszcze / kąpie / czesze / gotuje / bawi się. Jeżeli druga osoba robi to samo w tym samym
        pokoju w ciągu kilku sekund, to jest wspólna czynność (zwierzak reaguje, serwer daje mały bonus bliskości)."""
        now = now or time.time()
        if kind not in TOGETHER_KINDS:
            return []
        cc = self.c[c]
        me = cc.rooms.get(u)
        if not me:
            return []
        cc.acting[kind][u] = now
        others = self._others_in(c, u, me["room"])
        if any(now - cc.acting[kind].get(o, 0) <= TOGETHER_WINDOW for o in others) and now - cc.together.get(kind, -1e9) > TOGETHER_COOLDOWN:
            cc.together[kind] = now
            return [("pet.together", {"kind": kind, "room": me["room"], "at": now}, None)]
        return []

    def together_recent(self, c: str, kind: str, within: float = 30.0, now: float | None = None) -> float | None:
        """Czas ostatniej wspólnej czynności (do bonusu w REST) albo None."""
        now = now or time.time()
        t = self.c[c].together.get(kind)
        return t if t and now - t <= within else None


hub = PetHub()
