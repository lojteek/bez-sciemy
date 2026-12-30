# PROGRESS — Bez Ściemy

## Stan na 2026-12-30

**Backend:** 66 testów zielonych (`cd backend && uv run pytest -q`), ruff czysto, migracja Alembic zgodna z modelami (`alembic check`: brak zmian).
Zaimplementowane routery: auth, me, couple, games (30 trybów), media, today, closeness, pet, widgets, space (My), dates (+plan), premium, privacy, stats, ws; worker kolejki (`python -m app.worker`).

**Mobile:** `npx tsc --noEmit` ✅, `npx expo lint` ✅, `npm test` (i18n) 11/11 ✅.
Gotowe ekrany: welcome, onboarding (język, logowanie, e-mail+kod, profil, data, parowanie z QR/linkiem), Dziś, nastrój, reakcje, pytanie/wyzwanie dnia, zakładka Gry (szybka gra, wznowienie, siatka okładek z oczami, wyszukiwarka, filtry, ulubione), ustawienia trybu, pełna rozgrywka (wszystkie typy odpowiedzi, odkrycie z polaroidami, podsumowanie, rewanż).
Stuby: zakładki Widżety i My; brak ekranów: ustawienia, Premium, Love Touch, edytor oczu, zwierzak, podstrony My, generator randek.

**E2E (web, Playwright, dwa konteksty Wojtek/Ola):** `node mobile/e2e/duo.cjs <tryb> <katalog>` — przechodzą `who`, `knowme`, `food`, bez błędów konsoli.

**Treść:** 322 bazowe karty (PL/EN 322; DE/ES/PT/FR 84) + 33 elementy planu randki w 6 językach. Próg 2000 — **niespełniony**.

## Ryzyko terminu 14.02.2027

Wysokie. Pozostało ~6 tygodni. Największe pozycje: (1) treść 2000+ kart w 6 językach, (2) natywne widżety (wymagają Xcode/Android SDK — nieosiągalne w tym środowisku), (3) testy na urządzeniach i konfiguracja sklepów/kluczy, (4) ekrany My/Widżety/Premium/Ustawienia.

## Blokady

- Brak Dockera w środowisku — `docker-compose.yml` napisany, nieuruchomiony; lokalnie Postgres i Redis jako usługi systemowe.
- Brak Xcode / Android SDK / urządzeń — natywne widżety i testy na urządzeniach niewykonalne tutaj (📱).
- Brak kluczy Apple/Google/App Store/Play/Expo push — działają adaptery deweloperskie.

## Jak wznowić

```
service postgresql start; service redis-server start
cd backend && uv run uvicorn app.main:app --port 8000      # API
cd mobile && EXPO_PUBLIC_API_URL=http://localhost:8000 npx expo export --platform web --output-dir dist && node e2e/serve.cjs   # web :8081
node e2e/duo.cjs who /tmp/shots                              # E2E dwóch osób
```

## Dokładny kolejny krok

1. Mobile: zakładka **My** (profil pary + zwierzak, ostatnie wspomnienie, sekcje Bliskość/Plany/Wspomnienia/Statystyki, wyszukiwanie funkcji, przypinanie) + podstrony: oś czasu/wspomnienie, kalendarz, listy, skarbonka, instrukcja, listy/radio/kapsuła, płótno, sekretne zdjęcie, duet, Pogódźmy się, statystyki, generator randek.
2. Mobile: zakładka **Widżety** (galeria, moje projekty, edytor z podglądem, zapis, instrukcja), ustawienia, Premium, Love Touch, edytor oczu, zwierzak.
3. Natywne źródła widżetów (SwiftUI/Glance) + `docs/WIDGETS.md` z macierzą.
4. Symulacja 1000 sesji, testy WS, treść partiami do 2000+.
