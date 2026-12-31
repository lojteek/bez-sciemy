# PROGRESS — Bez Ściemy

## Zwierzak E9: dźwięki, balans, optymalizacja (2026-12-31)

- **Dźwięki:** 10 autorskich efektów, podpiętych do gestów w grze, z wyciszeniem zapamiętywanym na urządzeniu (`mobile/src/pet/sfx.ts`).
- **Balans:** wolniejsza krzywa poziomów (dorosły ok. 2 mies. przy codziennej grze) i pula „wypoczęty” dla par grających rzadziej. Migracja `9d3e4f506172` zachowuje poziom i postęp. Symulacja: `backend/tools/pet_sim.py`.
- **Wydajność (Chromium):** salon −47% i ogródek −35% czasu JS, pętle zatrzymane w tle, rzadsze klatki przy ograniczeniu ruchu.
- **Górny pasek gry** mieści się na ekranach od 320 px.
- **Testy:** backend 178 ✅, mobile tsc, lint i 14 testów ✅, e2e zwierzaka (7) i Love Touch ✅.
- **Urządzenie:** aplikacja zainstalowana i uruchomiona na iPhonie przez Maca (wersja z E8, Release, logowanie demo działa według zgłoszenia). E9 nie była jeszcze na telefonie, a FPS na telefonie nie był mierzony.
- Szczegóły: `PET_PROGRESS.md` → „E9”.

## Logo „brew i oko” (2026-12-30)

- Znak: kreska nad Ś = uniesiona brew, kropka nad i = oko z ukosa. Napis w języku aplikacji: bez ściemy / no kidding / ohne Witz / sin cuentos / sem mentira / sans mentir (`mobile/src/ui/Logo.tsx`, mruga na ekranie powitalnym, bez animacji przy ograniczeniu ruchu).
- Źródło i zasady: `docs/brand/logo.html`; `node docs/brand/render.cjs` eksportuje arkusz i ikony do `mobile/assets` (ikona iOS, adaptacyjna i monochromatyczna Androida, powiadomienia, splash, favicon), podpięte w `app.json`.
- Sprawdzone w wersji web (6 języków, nagłówek „Dziś”, podsumowanie na pomidorowym tle). Ikony na urządzeniu i splash natywny — niesprawdzone (brak buildu natywnego).

## Poprawki P0 z audytu (2026-12-30)

Szczegóły i sposób sprawdzenia: `AUDYT_BEZ_SCIEMY.md` → „Status poprawek P0”.

- **Limit rund (B-03/04/05):** runda rezerwowana atomowo przy otwarciu (`progress.take_round`), także dla prawdy/wyzwania, ruletki, pominięć i równoległych sesji.
- **Konfiguracja (P-01/02/04):** domyślnie produkcja, walidacja przy starcie (`config.validate`), webhook sandboxa tylko w dev/test.
- **Logowanie e-mail (B-01):** SMTP, limity kodów i prób, flaga `sign_in_email`, komunikaty błędów w 6 językach.
- **Zakupy (B-02):** `BZ_PURCHASES_BACKEND=stores` — App Store (JWS + Server Notifications V2) i Google Play (Developer API + RTDN), klient `expo-iap` (`mobile/src/api/store.ts`). Konfiguracja: `docs/STORE.md`.
- **Wyniki:** backend 92 testy ✅ (było 73), ruff ✅; mobile tsc ✅, lint ✅, testy 13/13 ✅, eksport web ✅; e2e web: zakup sandbox z potrójnym kliknięciem (1 uprawnienie), who/knowme/food we dwoje ✅.
- **Nie sprawdzono:** prawdziwa wysyłka e-mail, prawdziwe zakupy w sklepach, build natywny z `expo-iap`, jakiekolwiek urządzenie fizyczne.

## Stan na 2026-12-30 (noc)

**Backend:** 73 testy zielone (`cd backend && uv run pytest -q`), ruff czysto, migracje Alembic `55923420cb17` → `063383879b27` (sprawdzone up/down/up na czystej bazie).
Routery: auth, me, couple, games (30+ trybów), media, today, closeness, pet, widgets, space (My), dates (+plan), premium, privacy, stats, seasons, ws; worker kolejki (`python -m app.worker`: kapsuły, przypomnienia, czyszczenie).

**Symulacja 1000 sesji** (`BZ_SIM=1000 uv run pytest -q tests/test_simulation.py -s`): 1000 sesji, 6250 rund, 50 par, 1850 powtórzonych żądań (idempotencja), 3077 kontroli tajności przed odkryciem (ostatni przebieg po rozbudowie treści do 2007 kart, 9 min 24 s) — 0 wycieków, 0 powtórek kart w sesji i między sesjami do wyczerpania talii. Znaleziony i naprawiony błąd: równoczesne „dalej” na ostatniej rundzie dawało 409 (`engine.next_round`, test regresyjny w `test_games.py`).

**Mobile:** `npx tsc --noEmit` ✅, `npx expo lint` ✅, `npm test` 13/13 ✅ (w tym test neutralnych form PL w tekstach UI i opisach trybów), eksport web ✅. Wszystkie 4 zakładki (Dziś, Gry, Widżety, My) i podstrony My (oś czasu, wspomnienia, kalendarz, listy, skarbonka, instrukcja, listy/kapsuła, płótno, sekretne zdjęcie, duet, mapa, dystans, Pogódźmy się, wyzwanie 30 dni, statystyki, podsumowanie, zwierzak, edytor oczu, generator randek i planu), ustawienia (profil, para, prywatność, motyw/sezony), Premium (sandbox), Love Touch.

**E2E (web, Playwright, dwa konteksty):** `duo.cjs` (who, knowme, food), `touch.cjs` (Love Touch: obecność, jednostronna zgoda = czekanie, dopasowanie u obu) — przechodzą.

**Widżety natywne:** 22 rodzaje (13 klasycznych, 5 z Myślę o Tobie i ogródka, 4 nowe zwierzaka z E8), SwiftUI/WidgetKit + Kotlin/Glance, plugin Expo `withWidgets.js`. Android: `jvm-test` 8/8 ✅, `compile-check` (kompilacja Kotlin/Glance) ✅ przed E8; zmian z E8 nie skompilowano (brak Android SDK w kontenerze), `expo prebuild` zweryfikowany. iOS: niekompilowany (brak Xcode). Szczegóły: `docs/WIDGETS.md`.

**Treść:** **2007 unikalnych kart bazowych** w 33 taliach, wszystkie w PL/EN/DE/ES/PT/FR (100%, 0 braków, 0 błędów walidatora). Pierwszy próg 2000 — **osiągnięty**; pełny zakres 5000–10 000 — otwarty. Walidator (`content/tools/build.py --check`): kopie, parafrazy (Jaccard ≥ 0,75), formy rodzajowe PL (skośniki, „partner”, przymiotniki, męskoosobowe -liśmy/-liście/-libyśmy, „oboje/obojga”) oraz ES/PT/FR. Partie dopisywane `content/tools/add_batch.py --skip-existing` (pomija pomysły już obecne w talii). Każda talia ma ≥ 2× najdłuższą sesję swojego trybu (ourstory, guessphoto, reflex, guessdate, quick są generowane bez talii). Talie 18+: afterdark 34, truth18 18, dare18 14, desire 44 — używane tylko po zgodzie obu osób (naprawione: prawda/wyzwanie 18+ po zmianie karty brało talię bez 18+; `pick` odrzucał karty 18+; test regresyjny).

**Formy neutralne:** usunięto męskoosobowe „partner”, formy „-liśmy/-liście”, „oboje” i formy rodzajowe 2. os. z kart PL, tekstów aplikacji i pushy (zastąpione „druga osoba” / „druga połówka” / konstrukcje bezosobowe). Pilnują tego walidator treści i test i18n.

**Flagi funkcji:** `GET /flags` (serwer liczy z konfiguracji) + `mobile/src/api/flags.ts`. W produkcji bez kluczy: prawdziwe zakupy ukryte („Zakupy wkrótce”, adapter sklepów otwarty), Apple/Google ukryte, demo wyłączone; `BZ_FLAGS_OFF` wyłącza moduł ręcznie, a serwer odrzuca wtedy weryfikację zakupu (503 `feature_off`). Sprawdzone zrzutami web w obu stanach; naprawiony błąd: podflaga sandbox przeżywała wyłączenie zakupów.

**Dokumentacja:** README (dokładne komendy), `docs/STORE.md` (podpisywanie, push, produkty, weryfikacja zakupów, lista przed publikacją), `docs/WIDGETS.md`, `mobile/eas.json`.

## Ryzyko terminu 14.02.2027

Średnio-wysokie. Kod funkcji jest kompletny w trybie deweloperskim; pozostały: treść ponad próg 2000 (do 5000–10 000), prawdziwe zakupy (kod gotowy, wymaga produktów w sklepach, kont testowych i testu na urządzeniu), build i testy iOS na Macu, testy na fizycznych urządzeniach, recenzja sklepów (wysyłka najpóźniej na początku lutego).

## Blokady

- Brak Dockera — `docker-compose.yml` nieuruchomiony; Postgres i Redis jako usługi systemowe.
- Brak Xcode i urządzeń — iOS (aplikacja + widżety) niekompilowany; żadnych testów na fizycznym urządzeniu nie wykonano.
- Pełny `assembleDebug` Androida: Maven Central zwracał 429 (limit); kompilacja Kotlin przeszła przez mirror.
- Brak kluczy Apple/Google/Play/SMTP/Expo push i kont testowych sklepów — działają adaptery deweloperskie (sandbox, log push, dev OTP); kod produkcyjny sprawdzony tylko atrapami.

## Jak wznowić

```
service postgresql start; service redis-server start
cd backend && uv run uvicorn app.main:app --port 8000
cd mobile && EXPO_PUBLIC_API_URL=http://localhost:8000 npx expo export --platform web --output-dir dist && node e2e/serve.cjs
node e2e/duo.cjs who /tmp/shots ; node e2e/touch.cjs
cd content && python3 tools/build.py --check
```

## Dokładny kolejny krok

1. Na Macu z Xcode: `cd mobile && npx expo prebuild -p ios && xed ios` — kompilacja aplikacji i widżetów iOS, potem test na fizycznym iPhonie (zakładki, gra we dwoje, widżety, Love Touch).
2. Na fizycznym Androidzie: `npx expo run:android` (pełny `assembleDebug`, gdy Maven Central przestanie zwracać 429).
3. Sklepy: utworzyć produkty `premium_month`, `premium_year` (jedna grupa subskrypcji), `premium_life` w App Store Connect i Play Console, ustawić URL powiadomień (`/premium/notifications/apple`, push Pub/Sub na `/premium/notifications/google`), konto usługi Play, `BZ_PURCHASES_BACKEND=stores`; przetestować kontem Sandbox Apple ID i licencjonowanym testerem Play na urządzeniu. Dostawca SMTP (`BZ_SMTP_*`). Expo push (`BZ_PUSH_BACKEND=expo`).
4. Treść ponad próg: kolejne partie `add_batch.py --skip-existing` (najmniej nasycone: honest, whoright, loyalty, ranking, makeup, auction, twotruths, whatwould), po każdej `build.py --check` i commit.

## Dopracowanie UI/UX (30.12.2026)
- Audyt przed i po na prawdziwych zrzutach (51 ekranów, wersja web): `design-audit/RAPORT.md`, zrzuty w `design-audit/before|after|compare`.
- Systemowo: neutralne chipy (kolor znaczy tylko „zaznaczone”), przyciski bez łamania etykiet na 3 linie, spokojniejszy kicker, tint `white` dla kart z listą.
- Ekrany: ustawienia gry, nastrój, pytanie i wyzwanie dnia, podsumowanie gry, płótno, skarbonka, zwierzak, My, parowanie, kod z e-maila, Dziś na małym ekranie.
- Testy: tsc, lint i `npm test` 13/13 przechodzą; gra we dwoje (who, knowme, food) bez błędów konsoli. Bez testu na urządzeniu.

## Wymiana najsłabszych kart (30.12.2026)
- Wymieniłem 151 ze 152 kart z oceną ≤ 4 z audytu. Numer, kategoria i poziom zostały bez zmian, nowa treść jest w 6 językach. Zestawienie jest w `content/ZAMIANY_KART.md`.
- Karty 18+ są teraz rzeczywiście intymne i nadal dobrowolne. Usunąłem błąd logiczny rapid-0088 („ja/ty”) i karty zakładające dzieci, ślub albo płeć.
- Walidator treści nie zgłasza błędów, backend przechodzi 92 testy, a gra we dwoje (who, knowme) działa bez błędów.

## Start aplikacji i wejście bez kodu (30.12.2026)
- Przy każdym uruchomieniu na chwilę pojawia się logo, a oko w nim mruga (`mobile/src/ui/LaunchIntro.tsx`). Po około 1,4 s logo znika; dotknięcie pomija je od razu. Przy włączonym ograniczeniu ruchu oko nie mruga, a logo znika szybciej.
- Usunąłem samouczek z 3 slajdów: aplikacja zaczyna od wyboru języka. Usunąłem też jego teksty w 6 językach.
- Wejście bez kodu drugiej osoby jest wyraźnym przyciskiem „Nie mam kodu — wchodzę”, a pod nim jest podpowiedź, gdzie wpisać kod później. Jeśli serwer zwróci błąd, aplikacja pokazuje komunikat zamiast stać w miejscu.
- Sprawdziłem w przeglądarce: start z mrugnięciem, nowe konto, pominięcie kodu, ekran „Dziś”, ponowne uruchomienie. Konsola nie pokazała żadnych błędów. Nie sprawdzałem tego na symulatorze iOS.

## Gdzie jemy?, Myślę o Tobie, Wspólny ogródek (30.12.2026)
- [x] Backend: modele, migracje, endpointy, WebSocket, zadania w tle, powiadomienia, kontrola dostępu (commit c6218e1).
- [x] Aplikacja: ekrany `/eat*`, `/thought`, `/us/garden`, `/us/tree`; karty na Dziś, Gry i My; 6 języków (commit c4e8c1d).
- [x] 5 nowych widżetów: backend, iOS, Android, podgląd w aplikacji.
- [x] Testy: backend 129/129, mobile 14/14, Android JVM 7/7, E2E dwóch kont 23 kroki.
- [x] Zrzuty przed/po: `design-audit/features/`.
- [x] Koszty i dostawca: `docs/GDZIE_JEMY_KOSZTY.md`. Raport: `FUNKCJE_RAPORT.md`.
- [ ] Do zrobienia: test na urządzeniach, kompilacja widżetów iOS, decyzja o kluczu Google i ograniczeniu kosztu zdjęć, nowe sposoby wydawania monet po roku gry.
