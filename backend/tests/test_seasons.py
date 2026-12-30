from datetime import date

import pytest

from app import seasons
from app.deps import Ctx


def test_calendar_wraps_new_year_and_upcoming():
    assert [e["id"] for e in seasons.active(date(2027, 2, 14))] == ["valentines"]
    assert [e["id"] for e in seasons.active(date(2027, 1, 1))] == ["winter"]
    assert [e["id"] for e in seasons.active(date(2026, 12, 30))] == ["winter"]
    assert seasons.active(date(2027, 5, 5)) == []
    assert seasons.upcoming(date(2027, 5, 5)) == {"id": "summer", "starts": "2027-06-21"}
    assert seasons.event_out(seasons.active(date(2027, 1, 1))[0], date(2027, 1, 1))["ends"] == "2027-01-02"
    assert seasons.event_out(seasons.active(date(2026, 12, 30))[0], date(2026, 12, 30))["ends"] == "2027-01-02"


@pytest.fixture
def on_day(monkeypatch):
    def set_day(d: date):
        monkeypatch.setattr(Ctx, "today", lambda self: d)
    return set_day


async def test_seasonal_theme_and_items(pair, on_day):
    a, b, _ = pair
    on_day(date(2027, 5, 5))  # poza sezonem
    s = await a.get("/seasons")
    assert s["active"] == [] and s["theme"] == "classic" and s["note"] == "cosmetic_only"
    ids = {t["id"]: t for t in s["themes"]}
    assert ids["classic"]["available"] and "valentines" not in ids and ids["night"]["available"] is False
    await a.post("/seasons/theme", {"theme": "night"}, expect=402)  # motyw Premium
    await a.post("/seasons/valentines/claim", expect=403)
    pet = await a.get("/pet")
    assert "hat_party" not in {i["id"] for i in pet["shop"]}  # przedmiot sezonowy ukryty poza sezonem
    await a.post("/pet/unlock/hat_party", expect=403)

    on_day(date(2027, 2, 14))  # walentynki
    s = await a.get("/seasons")
    assert s["active"][0]["id"] == "valentines" and s["active"][0]["claimed"] is False
    s = await a.post("/seasons/valentines/claim")
    s = await a.post("/seasons/valentines/claim")  # idempotentnie
    assert s["active"][0]["claimed"]
    await a.post("/seasons/theme", {"theme": "valentines"})
    assert (await a.get("/me"))["user"]["theme"] == "valentines"
    # druga osoba w parze też ma motyw (dla całej pary), ale wybiera go sama
    assert {t["id"]: t for t in (await b.get("/seasons"))["themes"]}["valentines"]["available"]
    assert (await b.get("/me"))["user"]["theme"] == "classic"

    on_day(date(2027, 5, 5))  # po sezonie zdobyty motyw zostaje
    assert {t["id"]: t for t in (await a.get("/seasons"))["themes"]}["valentines"]["available"]
    await a.post("/seasons/theme", {"theme": "nope"}, expect=404)


async def test_cosmetics_give_no_progress(pair, on_day):
    """Kosmetyki nie zmieniają XP ani monet (oddzielone od nagród)."""
    a, _, _ = pair
    on_day(date(2027, 2, 10))
    before = await a.get("/pet")
    await a.post("/seasons/valentines/claim")
    await a.post("/seasons/theme", {"theme": "valentines"})
    after = await a.get("/pet")
    assert after["coins"] == before["coins"] and after["level"] == before["level"]
