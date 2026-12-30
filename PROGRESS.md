# PROGRESS — Bez Ściemy

## Stan na 2026-12-30 (wieczór)

**Backend:** 71 testów zielonych (`cd backend && uv run pytest -q`), ruff czysto, migracje Alembic `55923420cb17` → `063383879b27` (sprawdzone up/down/up na czystej bazie).
Routery: auth, me, couple, games (30+ trybów), media, today, closeness, pet, widgets, space (My), dates (+plan), premium, privacy, stats, seasons, ws; worker kolejki (`python -m app.worker`: kapsuły, przypomnienia, czyszczenie).

**Symulacja 1000 sesji** (`BZ_SIM=1000 uv run pytest -q tests/test_simulation.py -s`): 1000 sesji, 6250 rund, 50 par, 1906 powtórzonych żądań (idempotencja), 3130 kontroli tajności przed odkryciem — 0 wycieków, 0 powtórek kart w sesji i między sesjami do wyczerpania talii. Znaleziony i naprawiony błąd: równoczesne „dalej” na ostatniej rundzie dawało 409 (`engine.next_round`, test regresyjny w `test_games.py`).

**Mobile:** `npx tsc --noEmit` ✅, `npx expo lint` ✅, `npm test` 11/11 ✅, eksport web ✅. Wszystkie 4 zakładki (Dziś, Gry, Widżety, My) i podstrony My (oś czasu, wspomnienia, kalendarz, listy, skarbonka, instrukcja, listy/kapsuła, płótno, sekretne zdjęcie, duet, mapa, dystans, Pogódźmy się, wyzwanie 30 dni, statystyki, podsumowanie, zwierzak, edytor oczu, generator randek i planu), ustawienia (profil, para, prywatność, motyw/sezony), Premium (sandbox), Love Touch.

**E2E (web, Playwright, dwa konteksty):** `duo.cjs` (who, knowme, food), `touch.cjs` (Love Touch: obecność, jednostronna zgoda = czekanie, dopasowanie u obu) — przechodzą.

**Widżety natywne:** 13 rodzajów, SwiftUI/WidgetKit + Kotlin/Glance, plugin Expo `withWidgets.js`. Android: `jvm-test` 6/6 ✅, `compile-check` (kompilacja Kotlin/Glance) ✅, `expo prebuild` zweryfikowany. iOS: niekompilowany (brak Xcode). Szczegóły: `docs/WIDGETS.md`.

**Treść:** 1017 unikalnych kart bazowych, wszystkie w PL/EN/DE/ES/PT/FR (100%). Walidator (`content/tools/build.py --check`): kopie, parafrazy (Jaccard), formy rodzajowe PL (skośniki, „partner”, przymiotniki) oraz ES/PT/FR. Partie dopisywane `content/tools/add_batch.py`. Próg 2000 — **w toku**.

**Formy neutralne:** usunięto męskoosobowe „partner” z kart PL, tekstów aplikacji i pushy (zastąpione „druga osoba” / „druga połówka”).

**Dokumentacja:** README (dokładne komendy), `docs/STORE.md` (podpisywanie, push, produkty, weryfikacja zakupów, lista przed publikacją), `docs/WIDGETS.md`, `mobile/eas.json`.

## Ryzyko terminu 14.02.2027

Średnio-wysokie. Kod funkcji jest kompletny w trybie deweloperskim; pozostały: treść do 2000+ (w toku), prawdziwe zakupy (StoreKit/Play Billing + weryfikacja serwerowa — wymagają kluczy), build i testy iOS na Macu, testy na fizycznych urządzeniach, recenzja sklepów (wysyłka najpóźniej na początku lutego).

## Blokady

- Brak Dockera — `docker-compose.yml` nieuruchomiony; Postgres i Redis jako usługi systemowe.
- Brak Xcode i urządzeń — iOS (aplikacja + widżety) niekompilowany; żadnych testów na fizycznym urządzeniu nie wykonano.
- Pełny `assembleDebug` Androida: Maven Central zwracał 429 (limit); kompilacja Kotlin przeszła przez mirror.
- Brak kluczy Apple/Google/App Store/Play/Expo push — działają adaptery deweloperskie (sandbox, log push, dev OTP).

## Jak wznowić

```
service postgresql start; service redis-server start
cd backend && uv run uvicorn app.main:app --port 8000
cd mobile && EXPO_PUBLIC_API_URL=http://localhost:8000 npx expo export --platform web --output-dir dist && node e2e/serve.cjs
node e2e/duo.cjs who /tmp/shots ; node e2e/touch.cjs
cd content && python3 tools/build.py --check
```

## Dokładny kolejny krok

1. Treść: kolejne partie (`add_batch.py`) do ≥2000 kart — priorytet: who, daily, knowme, wouldrather, truth, whatwould, ranking, memorytest; po każdej partii `build.py --check` i commit.
2. Zaktualizować PLAN.md (statusy) i raport końcowy (działa / przetestowane / wymaga urządzeń lub kluczy / pozostało).
3. Po uzyskaniu kluczy: adapter `stores` (App Store Server API, Play Developer API), `react-native-iap` w `premium.tsx`.
