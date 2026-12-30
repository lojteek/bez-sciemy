# AUDYT BEZ ŚCIEMY — raport przedpremierowy

Data: 30.12.2026 · gałąź `claude/sharp-ptolemy-9iantn` · commit audytowany: `eecb385`
Zespół (role): Senior QA, Game Designer, UX/UI, Mobile, Security.
Zasada raportu: **[POTWIERDZONE]** = odtworzone testem, uruchomieniem albo jednoznacznie wynika z kodu (podany plik/linia). **[POTENCJALNE]** = ryzyko, którego nie dało się odtworzyć albo zależy od konfiguracji/urządzenia. **[NIEZWERYFIKOWANE]** = nie udało się uruchomić w tym środowisku.

Podczas audytu nie zmieniono żadnego pliku projektu. Testy audytowe, zrzuty i arkusze ocen leżą poza repozytorium (scratchpad sesji). Jedyny nowy plik w repozytorium to ten raport.

---

## Status poprawek P0 (2026-12-30, po audycie)

Ustalenia poniżej opisują stan z dnia audytu i zostają bez zmian. Co naprawiono od tamtej pory:

| ID | Stan | Jak sprawdzono |
|---|---|---|
| B-01 | ✅ w kodzie: wysyłka kodów przez SMTP (`adapters/email.py`, 6 języków), limit 5 kodów/h i 10 błędnych prób/h na adres, nowe kody unieważniają stare, porównanie w stałym czasie. Bez SMTP w produkcji przycisk e-mail jest ukryty (flaga `sign_in_email`), a API zwraca 503. | `tests/test_email_login.py` (atrapa SMTP). **Prawdziwej wysyłki nie sprawdzono — brak konta dostawcy.** |
| B-02 | ✅ w kodzie: iOS — weryfikacja JWS StoreKit 2 łańcuchem do przypiętego Apple Root CA G3, App Store Server Notifications V2; Android — Google Play Developer API (konto usługi, potwierdzanie, zmiana planu, płatności oczekujące), RTDN przez Pub/Sub z tokenem OIDC; zakup przypisany do konta (`appAccountToken` / `obfuscatedAccountId`); klient `expo-iap` (zakup, ceny ze sklepu, przywracanie, dokończenie przerwanych transakcji). | `tests/test_stores.py` (lokalny łańcuch z OID-ami Apple, atrapa HTTP Google). **Nie sprawdzono z prawdziwym sklepem ani na urządzeniu.** |
| B-03 | ✅ Prawda/wyzwanie i Ruletka zużywają limit i dają XP. | `test_free_limit_counts_turn_modes_skips_and_parallel_sessions` |
| B-04 | ✅ Runda liczy się przy wyświetleniu karty, więc pominięcie i timeout też zużywają limit. | jw. |
| B-05 | ✅ Rezerwacja rundy atomowo przy otwarciu (także pierwszej); 7 równoległych sesji przy limicie 5 → 5 aktywnych. | `test_parallel_sessions_cannot_exceed_free_limit` |
| P-01/P-02 | ✅ Domyślnie `env=prod`; serwer w produkcji nie wystartuje z sekretami deweloperskimi lub krótkimi, z `media_secret == jwt_secret`, z demo, z sandboxem zakupów ani z SMTP bez hosta. | `tests/test_config.py` |
| P-04 | ✅ `/premium/webhook` tylko dla sandboxa poza produkcją, osobny sekret, `hmac.compare_digest`; produkcja używa podpisanych powiadomień sklepów. | `test_stores.py` |
| P0-7 | ❌ Testy na fizycznych urządzeniach — **nie wykonano** (brak urządzeń, Xcode i kont testowych sklepów). | — |

Przy okazji znalezione i naprawione: przywracanie zakupów gubiło kolejne paragony po pierwszym błędnym (rollback unieważniał
użytkownika); szybkie wielokrotne „Kup” tworzyło dwa zakupy (blokada synchroniczna w `premium.tsx`, sprawdzone w przeglądarce).

## Status wymiany kart (2026-12-30, po audycie)

Wymieniłem treść 151 ze 152 kart z oceną ≤ 4. Karty zachowały numer, kategorię i poziom, a zmiana objęła wszystkie 6 języków. food-0028 zostaje, bo duplikat rozwiązuje wymiana food-0045. Szczegóły i zestawienie „było → jest” są w `content/ZAMIANY_KART.md`. Oceny i tabela w załączniku A opisują stan sprzed wymiany.

## 0. Werdykt w jednym akapicie

**Gra nie nadaje się jeszcze do publikacji w sklepach.** Rdzeń (Kto z nas?, Znasz mnie?, Bez ściemy, swipe'y, Love Touch) działa i jest przemyślany. Tajność odpowiedzi jest dobrze pilnowana, testy przechodzą, a styl graficzny ma własny charakter. Premierę blokują jednak trzy rzeczy: (1) **w buildzie produkcyjnym nie da się zalogować** (brak wysyłki kodu e-mail, a Apple/Google bez kluczy są ukryte), (2) **zakupy w sklepach nie są zaimplementowane**, (3) **limit darmowych rund da się obejść na cztery sposoby**. Do tego **tryb 18+ jest tylko z nazwy odważniejszy**. Ma 110 kart, z których spora część to zwykła czułość, a tryb Prawda/wyzwanie 18+ ma tylko 32 karty. Treść jest poprawna, ale przeciętna: średnia ocena kart to **6,36/10**, a w 533 kartach wykryto duplikat lub bliźniaka znaczeniowego.

**Ocena ogólna: 5,5/10** (szczegóły w rozdz. 11).

---

## 1. Zakres, metoda i ograniczenia (czytaj przed wynikami)

| Obszar | Co zrobiono | Status |
|---|---|---|
| Baza kart (PL) | Każda z **2007** kart bazowych przeczytana osobno (treść, opcje, pytanie do rozmowy `talk`), z oceną 1–10, opisem problemu i propozycją zmiany. Pokrycie sprawdzane skryptem per talia (34/34 talii, 2007/2007 ID). | ✅ 100% PL |
| Tłumaczenia EN/DE/ES/PT/FR | Tylko kontrola automatyczna walidatora (komplet pól, 7 ostrzeżeń „tłumaczenie identyczne jak pl”) oraz wyrywkowe obserwacje. **Nie czytano 5 × 2007 tłumaczeń karta po karcie.** | ⚠️ częściowo |
| Duplikaty | Automatyczne porównanie podobieństwa (Jaccard na rdzeniach słów, w talii ≥ 0,5, między taliami ≥ 0,6 → 113 kandydatów) oraz ręczne wskazania podczas czytania. | ✅ |
| Logika gry | Przegląd `backend/app/games/engine.py`, `modes.py`, `content.py`, `progress.py`, routerów. Testy audytowe A1–A9 i test dymny wszystkich 22 trybów z kartami przez API. | ✅ |
| Testy/typecheck/lint/build | pytest, ruff, mypy, walidator treści, tsc, expo lint, npm test, eksport web, e2e w przeglądarce (2 klientów). | ✅ (wyniki w rozdz. 9) |
| UI | 41 tras × 3 rozmiary (360×640, 390×844, 768×1024) w buildzie web (Chromium). | ✅ web, ❌ natywnie |
| Urządzenia fizyczne, iOS, Android natywny, push, StoreKit/Play Billing, VoiceOver/TalkBack, haptyka | Brak urządzeń, brak Maca i kluczy. | ❌ NIEZWERYFIKOWANE |

**Jak czytać oceny kart.** Każdą kartę czytałem osobno. Karty z konkretną uwagą (błąd, duplikat, zła kategoria, nuda, wyróżnienie) dostały ocenę indywidualną z uzasadnieniem — to **571** kart. Pozostałe **1436** kart nie miały uwag i dostały ocenę bazową talii (zwykle 6–7 = „poprawna, bez zastrzeżeń, ale bez błysku”). To uczciwy, ale zgrubny podział: oceny 6 i 7 w tabeli nie różnicują kart między sobą tak dokładnie jak oceny ≤ 5 i ≥ 8.

**Rozbieżność z poleceniem audytu.** Polecenie pyta, czy „pierwsze 3 rundy są darmowe”. Ani specyfikacja (`docs/SPEC.md:66` — „5 rund dziennie”), ani kod (`backend/app/progress.py:12` `FREE_ROUNDS_PER_DAY = 5`) nie przewidują 3 rund. Aplikacja daje **5 darmowych rund dziennie na parę**, a nie 3 rundy na start. Jeśli docelowo mają być 3, to jest zmiana wymagań, nie błąd.

---

## 2. Inwentaryzacja projektu

Repozytorium: **265 plików śledzonych**, ok. 79 tys. linii.

| Katalog | Pliki | Linie | Zawartość |
|---|---:|---:|---|
| `backend/app` | 47 | 11 974 | FastAPI: 15 routerów (auth, couple, games, closeness, dates, media, pet, premium, privacy, seasons, space, stats, today, widgets), silnik gier (`games/engine.py` 621 l., `modes.py` 370 l., `content.py`), WebSocket (`ws.py`), worker, adaptery (zakupy, logowanie, push, storage), flagi |
| `backend/tests` | 9 | 1 414 | 73 testy (auth/para, gry, bliskość, premium, sezony, przestrzeń, symulacja 1000 sesji) |
| `backend/alembic` | 5 | 992 | migracje bazy |
| `mobile/src` | 90 | 14 826 | Expo Router: 52 ekrany (`src/app`), komponenty gry (`src/game`), oczy i UI (`src/ui`), i18n 6 języków, API, stan |
| `mobile/native` | 39 | 1 642 | widżety iOS (Swift/WidgetKit) i Android (Kotlin/Glance) |
| `mobile/e2e` | 8 | 289 | skrypty Playwright (duo, touch, tour, shot, serve) i narzędzia i18n |
| `content` | 41 | 17 494 | 34 talie źródłowe, walidator `tools/build.py`, `build/cards.json`, raport pokrycia |
| `docs` | 6 | 14 260 | SPEC, STORE, WIDGETS, projekty graficzne |

**Ekrany (52):** zakładki Dziś / Gry / Widżety / My; onboarding (język, konto, e-mail, kod, Google, profil, data, parowanie); gra (`games/setup/[mode]`, `game/[id]`); Pytanie dnia; Love Touch; nastrój; reakcje; Premium; ustawienia (profil, para, prywatność, motywy); 26 podstron „My” (kalendarz, płótno, wyzwanie 30 dni, randki, odległość, duet zdjęć, oczy, zakazane słowo, listy, kapsuły/radio, pogodzenie, instrukcja obsługi, mapa, misja, zwierzak, skarbonka, podsumowanie, sekretne zdjęcie, statystyki, oś czasu, wspomnienia); `p/[token]` (udostępnianie); `dev/eyes`.

**Tryby gry (30):** who, knowme, honest, flags, loyalty, whoright, wouldrather, compat, whatwould, finish, ranking, rapid, afterdark (18+, premium), truthdare (z opcją 18+), desire (18+, premium), ourstory, draw, telepathy, twotruths, guessphoto, reflex, guessdate, auction, roulette, memorytest, food, movies, restaurants, dates, quick. Talie bez osobnego trybu gry: daily, challenge, challenge30, mission, makeup, forbidden, truth/dare/truth18/dare18 (w trybie truthdare).

**Monetyzacja:** `premium_month` 19,99 zł, `premium_year` 89,99 zł, `premium_life` 179,99 zł (ceny proponowane), kosmetyki `cosmetic:*`. Uprawnienie przy kupującym, partner korzysta w aktywnej parze.

---

## 3. Błędy potwierdzone

### 3.1 Blokery premiery (P0)

| ID | Błąd | Dowód | Skutek |
|---|---|---|---|
| **B-01** | **Brak logowania w produkcji.** `/auth/email/start` w produkcji tylko zapisuje kod i zwraca `{"sent": true}` — nie ma wysyłki e-maili (`backend/app/routers/auth.py:52` `# TODO(prod): wysyłka przez dostawcę e-mail`). Bez kluczy Apple/Google te przyciski są ukryte flagami (`flags.py`). | kod | Użytkownik produkcyjny nie może założyć konta ani się zalogować. |
| **B-02** | **Zakupy w sklepach nie są zaimplementowane.** `adapters/purchases.py`: poza sandboxem `raise NotConfigured()  # TODO(sklepy)`. W produkcji flaga `purchases` = false, aplikacja pokazuje „Zakupy wkrótce”. Klient nie ma integracji StoreKit/Play Billing. | kod + zrzut ekranu Premium | Nie da się nic sprzedać ani przywrócić zakupu. Premium (w tym całe 18+) jest w produkcji niedostępne. |
| **B-03** | **Prawda/wyzwanie i Ruletka nie zużywają limitu darmowych rund** (i nie dają XP). `engine.action()` ustawia `status="revealed"`, ale nie woła `count_round`/`award` — robi to tylko `_reveal()`. | test A1: 10 rund truthdare, limit 5 → 5; test A2: Ruletka 3 rundy → 5 | Nieograniczona darmowa gra w dwóch trybach. Statystyki i poziomy są zaniżone. |
| **B-04** | **„Pomiń” omija limit.** Pominięta runda nie jest liczona, a karta jest już widoczna dla obu osób. | test A3: 10/10 kart przeczytanych, limit nadal 5 | Para może czytać pytania, rozmawiać na głos i klikać „pomiń” bez końca. |
| **B-05** | **Równoległe sesje przekraczają limit.** Limit jest sprawdzany przy tworzeniu sesji i przy przejściu dalej, a pierwsza runda każdej sesji otwiera się bez kontroli. | test A4: przy 1 pozostałej rundzie 5 nowych sesji = 5 odkrytych rund | Obejście limitu (1 runda na każdą nową sesję). |

### 3.2 Błędy logiki i treści (P1)

| ID | Błąd | Dowód |
|---|---|---|
| **L-01** | **rapid-0088 „Pierwszy krok ja / Pierwszy krok ty”** — tryb „Szybko!” porównuje indeks opcji (`modes.py`, wynik `same = A["pick"] == B["pick"]`). Jeśli oboje uważają, że pierwszy krok zrobiła Ola, wybierają różne opcje i gra pokazuje niezgodność. Odwrotnie: zgoda „na papierze” oznacza, że każde wskazało siebie. Przeszukano wszystkie karty z opcjami w 1./2. osobie: dotyczy to tylko tej karty (knowme-0075, whatwould-0021 i wouldrather-0050 są poprawne). | kod + przegląd 485 kart z opcjami |
| **L-02** | **Test pamięci (memorytest) jest źle zaprojektowany.** Tryb używa mechaniki `own_guess`: pola „Twoja odpowiedź” + „Typ dla {partner}” (`mobile/src/game/Answer.tsx:101–118`). Pytania brzmią jednak „Jakie jest ulubione danie **drugiej połówki**?”, więc nie wiadomo, co wpisać w „Twoja odpowiedź”. 4 karty (0019, 0020, 0021, 0028) pytają o wspólne fakty, które obie osoby znają, więc nic nie jest testowane. | kod + treść |
| **L-03** | **Karty są oznaczane jako „użyte” przy tworzeniu sesji**, a nie przy odkryciu (`engine.create`: `CardHistory` dla wszystkich rund). Anulowana albo porzucona sesja „zjada” świeże karty. Małe talie (loyalty 19, whoright 19, honest 24) szybko przechodzą wtedy w powtórki. | kod |
| **L-04** | **Za małe talie względem długości sesji** — powtórki pojawią się szybko (algorytm `pick` po wyczerpaniu świeżych kart bierze najdawniej użyte): loyalty 19 kart / sesja 8 → powtórka w 3. sesji; honest 24/8 → w 4.; afterdark 34/10 → w 4.; whoright 19/5; ranking 21/5; auction 20/5; **dare18 14 kart** w trybie truthdare 18+ (ok. 5 wyzwań na sesję 10 rund) → powtórki od 3. sesji. | kod `content.py:46–73` + liczności |
| **L-05** | **Dwie Prawdy i kłamstwo — karta „Temat: nasza znajomość” (0014)** i „pierwsze randki” (0017): partner zna prawdę, więc gra traci sens. | treść |
| **L-06** | **Licytacja — reguła sprzeczna z intuicją.** „Wygrywa wyższa oferta, przegrany potwierdza wykonanie” (`i18n/modes.ts:226`). W praktyce „wygrany” musi coś zrobić, a „przegrany” tylko odbiera. Słowo „wygrywa” sugeruje nagrodę. Do tego „przegrany” to forma męska. | treść reguły + `engine.action` (potwierdza osoba, która nie wygrała) |
| **L-07** | **Tryb „Szybka gra” (quick)** pokazuje karty z talii rapid bez ich mechaniki (`m: "wouldrather"`), czyli bez limitu czasu. Karty pisane pod tempo („Szybko!”) tracą sens. | `engine.py:_build_rounds` |
| **L-08** | **Zakazane słowo „tak” (forbidden-0018) i „nie” (0019)** są praktycznie niewykonalne przez cały dzień, a **„mama” (0026)** może być bolesne dla osób w żałobie. | treść |
| **L-09** | **Pytania zakładające dzieci, zwierzę albo auto** bez alternatywy: who-0027, who-0038, rapid-0046, finish-0017, roulette-0010, roulette-0018. | treść |

### 3.3 Błędy techniczne (P1/P2)

| ID | Błąd | Dowód |
|---|---|---|
| **T-01** | **mypy: 64 błędy w 19 plikach** (m.in. `engine.py` — nieistniejący atrybut `_pending_emits` w modelu, indeksowanie `object`; `routers/today.py:80`, `routers/widgets.py:87`; `auth.py` — możliwe `None` jako `User`). mypy jest w zależnościach dev, ale nie w CI/README. Większość to typowanie, nie awarie, ale `Optional` bez sprawdzenia (`issue(db, None)`) to potencjalny runtime error. | `uv run mypy app` |
| **T-02** | **Build web: po utracie internetu biały ekran.** Przejście do niezaładowanego ekranu kończy się `AsyncRequireError: Loading module …games-*.js failed` i pustym ekranem bez komunikatu. Dotyczy tylko wersji web (natywny bundle jest lokalny). | Playwright `setOffline(true)` |
| **T-03** | **Skrypty e2e zapisują zrzuty w bieżącym katalogu**, a `touch.cjs` nadpisuje śledzone pliki `mobile/touch_o.png`/`touch_w.png`. Każde uruchomienie testu brudzi repozytorium (w audycie przywrócone przez `git checkout`). | `git status` po e2e |
| **T-04** | **Konsola przy `/onboarding/pair` dla sparowanego konta:** 409 Conflict (żądanie zaproszenia przy istniejącej parze). Ekran działa (przekierowanie), ale żądanie jest zbędne. | tour.cjs |

### 3.4 Błędy UX/UI (potwierdzone zrzutami)

| ID | Ekran | Problem | Rozmiar |
|---|---|---|---|
| **U-01** | Love Touch | Opis „Sesja działa tylko, gdy włączą ją obie osoby…” nachodzi na grafikę serca i jest nieczytelny. | 360×640 |
| **U-02** | Nastrój | Etykiety ucięte: dwa różne nastroje wyglądają tak samo („Potrzeba …”, „Potrzeba …”). | 360×640 |
| **U-03** | Dziś | Kafel nastroju: „Bez nastr…” — ucięty najważniejszy tekst ekranu. | 360×640, 390×844 |
| **U-04** | Tablet | Brak układu na tablet: wszystko rozciągnięte na 768 px, drobny tekst, olbrzymie puste pola, siatka trybów w 2 kolumnach z gigantycznymi kafelkami. | 768×1024 |
| **U-05** | Ekran ustawień trybu | Pod tytułem trybu stoi data „DZIŚ • 30 GRUDNIA” — informacja bez związku z grą, myli. | wszystkie |
| **U-06** | Widżety | Zakładki ucięte („K…”), brak wskazówki, że da się przewijać w bok. To samo w filtrach Gier („Sp…”). | 360×640 |
| **U-07** | Zwierzak | Przycisk „Pobaw się” łamie się na dwie linie w pigułce. | 360×640 |
| **U-08** | Wybór języka | Ostatnie pozycje listy (Español i dalej) chowają się pod przyciskiem „Kontynuuj”. | 360×640 |

---

## 4. Potencjalne problemy (niepotwierdzone albo zależne od konfiguracji)

| ID | Ryzyko | Dlaczego potencjalne |
|---|---|---|
| **P-01** | **Domyślna konfiguracja jest niebezpieczna**: `env="dev"` jest domyślne (`config.py:10`). Wdrożenie bez `BZ_ENV=prod` oznacza, że `/auth/email/start` zwraca kod w odpowiedzi (przejęcie dowolnego konta po samym adresie e-mail), tokeny `dev:<sub>` logują jako dowolny użytkownik Apple/Google, paragony `sandbox:` dają darmowe Premium, a CORS jest `*`. | zależy od wdrożenia |
| **P-02** | **`BZ_MEDIA_SECRET` nie jest wymagany w produkcji** (asercja istnieje tylko dla JWT). Przy domyślnym `dev-media-secret` podpisane linki do zdjęć (w tym „sekretne zdjęcie”, „duet”) da się podrobić. | konfiguracja |
| **P-03** | **Brak limitu żądań na `/auth/email/start`** (i ogólnie brak rate limitingu poza reakcjami). Każdy nowy kod daje 5 prób, więc atak siłowy na 6-cyfrowy kod jest kwestią liczby żądań. Po dodaniu wysyłki e-maili to także spam do ofiar. | brak wysyłki = dziś nieodtwarzalne |
| **P-04** | **Webhook sklepu uwierzytelniany sekretem JWT** (`X-Store-Secret == jwt_secret`, porównanie zwykłym `!=`). Jeden sekret do dwóch celów, porównanie nie w stałym czasie. Prawdziwe powiadomienia App Store/Play używają podpisów JWS/Pub-Sub, więc ten endpoint i tak trzeba przepisać. | placeholder |
| **P-05** | Tryb offline, przerwanie i powrót z tła **na urządzeniu natywnym** — sprawdzone tylko w web. | brak urządzenia |
| **P-06** | Haptyka Love Touch, VoiceOver/TalkBack, widżety natywne, push Expo. | brak urządzenia/kluczy |
| **P-07** | PT: nazwy trybów w wersji brazylijskiej („Você me conhece?”), a treść kart w europejskiej („telemóvel”, „pequeno-almoço”) — niespójny wariant języka. ES/PT/FR używają form męskich jako ogólnych w nazwach („¿Quién de los dos?”). | obserwacja wyrywkowa |

---

## 5. Logika gry — co działa (sprawdzone)

- **Tajność odpowiedzi** — przed odkryciem partner widzi tylko „odpowiedziano”. Brak wycieku w snapshotach i na szynie zdarzeń (test `test_who_full_flow_and_secrecy`, symulacja: 3077 kontroli, 0 wycieków).
- **Wielokrotne klikanie** — 5× ta sama odpowiedź równolegle z tym samym kluczem idempotencji → 5× 200, jedna odpowiedź. Zmiana odpowiedzi po wysłaniu → 409 `already_answered`. 4× „dalej” równolegle od obu osób → runda przesuwa się o 1 (test A5). ✅
- **Izolacja par (IDOR)** — obca osoba: GET sesji/zdjęcia/udostępnienia → 404; POST odpowiedzi, pominięcia, anulowania → 404/409. Wskazanie obcej osoby jako odpowiedzi → 400 (test A6). ✅
- **Limit w trakcie sesji** — przy wyczerpaniu sesja kończy się między rundami z `limit_reached`, nigdy w środku rundy (test A9: 5 rund i koniec). ✅
- **Anulowanie** — po anulowaniu przez partnera odpowiedź → 409, sesja znika z aktywnych (test A8). ✅
- **Utknięcie w grze** — każda runda ma deadline (na żywo 6–12 s dla trybów z czasem, inaczej `LIVE_ROUND_S`, async `ASYNC_ROUND_S`). `tick()` zamyka rundy po czasie, a „pomiń” działa w każdej fazie. W teście dymnym 22 tryby z kartami przeszły od pierwszej do ostatniej rundy w maksymalnej długości, bez błędów i bez powtórki karty w obrębie sesji. ✅ Tryby turowe, rysowanie, zdjęcia i refleks pokrywają testy repozytorium (truthdare, draw, twotruths, reflex) — Ruletka i Zgadnij zdjęcie tylko ręcznie przez API/kod.
- **Powrót do przerwanej gry** — po zamknięciu i ponownym otwarciu (web, zachowany storage) aplikacja wraca na „Dziś” z banerem „Wróć do gry”. ✅ (natywnie: NIEZWERYFIKOWANE)
- **Brak API** — przy odciętym backendzie ekrany pokazują „Brak połączenia z internetem.” zamiast awarii. ✅
- **Match pragnień** — ujawniane są tylko wzajemne „tak” (`mutual_desires`: grupowanie po karcie, min. 2 różne osoby z `yes`). Wycofanie zgody 18+ kasuje wybory tej osoby. ✅
- **Zakupy (sandbox)** — zakup daje Premium obojgu. Ten sam paragon u innej osoby → 409. Webhook bez sekretu → 401. Przywracanie działa (test A8). ✅ — wyłącznie sandbox.

---

## 6. Ocena trybów

Skala 1–10. „Zweryfikowano” = jak sprawdzono działanie (API = test przez API, UI = dwa klienty w przeglądarce, kod = tylko analiza).

| Tryb | Karty | Charakter / tempo / powrót | Problemy | Ocena | Zweryfikowano |
|---|---:|---|---|---:|---|
| Kto z nas? (who) | 217 | Najlepszy starter, szybki, budzi spory. | ok. 28 duplikatów znaczeniowych, who-0108 pyta o dwie osoby naraz | 7 | API + UI |
| Znasz mnie? (knowme) | 80 | Mocny, ale wolniejszy (wpisywanie, ręczne rozstrzyganie). | knowme-0019 odwrócona perspektywa, 0057 gramatyka | 7 | API + UI |
| Bez ściemy (honest) | 24 | Najlepsza treść w aplikacji, prawdziwe rozmowy. | za mała talia (powtórki od 4. sesji) | 7,5 | API |
| Red/green flag | 66 | Szybki, zabawny w humorze. | 21 kart z oczywistą odpowiedzią — brak dyskusji | 6 | API |
| Test lojalności | 19 | Ciekawe dylematy. | 3 warianty „ktoś z przeszłości pisze tęsknię”, mała talia | 6 | API |
| Kto ma rację? | 19 | Świetny pomysł (spór cudzej pary). | mała talia, whoright-0002 jednostronne | 7 | API |
| Co wolisz? | 100 | Klasyk, szybki. | 16 duplikatów, w tym 3× ślub | 6,5 | API |
| Dopasowanie (compat) | 60 | Praktyczny, „czy pasujemy”. | compat-0028 „Może” ≈ „Jeszcze nie wiem” | 6,5 | API |
| Co byś zrobił? | 26 | Dobre scenariusze. | whatwould-0021 = 0001, 0024 = 0007 | 7 | API |
| Dokończ zdanie | 49 | Ciepły, rozmowa. | 4 pary duplikatów | 7 | API |
| Ranking | 21 | Ciekawy mechanicznie. | ranking-0020 = 0004 (te same opcje) | 6 | API |
| Szybko! (rapid) | 164 | Tempo 6 s, wnosi energię. | **L-01**, rapid-0046 zakłada dzieci, dużo nudnych par | 5 | API |
| Po zmroku 18+ (afterdark) | 34 | Rozmowa o bliskości. | **mało odważny**, kilka kart bez związku z 18+ | 5 | API |
| Prawda/wyzwanie | 79+30 | Klasyk turowy. | **B-03**, wersja 18+: 32 karty, łagodne | 6 / 18+: 4 | API (testy repo) |
| Match pragnień (desire) | 44 | Najlepszy koncept 18+ (tylko wzajemne „tak”). | ok. 8 pozycji to nie pragnienia (drzemka, liścik, film pod kocem) | 6 | API |
| Nasza historia (ourstory) | — | Pytania z waszych wspomnień — wysoka wartość emocjonalna. | wymaga wcześniejszego dodania wspomnień | 7 | kod + testy repo |
| Rysuj i zgadnij (draw) | 128 | Zabawa, dobre na wieczór. | kilka powtórzonych haseł | 7 | testy repo |
| Telepatia | 170 | Fajne „to samo słowo”. | Toast/Tost, Mydło — dwuznaczne | 6,5 | API |
| Dwie prawdy i kłamstwo | 25 | Dobre na początek związku. | **L-05**, 4 pary duplikatów tematów | 6 | testy repo |
| Zgadnij zdjęcie | — | Ciekawe odsłanianie. | wymaga zdjęć | 6,5 | kod |
| Refleks | — | Szybki, ale mało „parowy”. | nie buduje bliskości | 5 | testy repo |
| Zgadnij datę | — | Z waszych wspomnień. | wymaga min. liczby wspomnień | 6 | kod |
| Licytacja | 20 | Pomysł dobry. | **L-06**, 5 duplikatów | 5,5 | API |
| Ruletka zadań | 32 | Lekka, losowa. | **B-03**, domyślnie 3 rundy | 6 | kod/API |
| Test pamięci | 29 | — | **L-02** | 4 | API |
| Co jemy? / Co oglądamy? / Gdzie idziemy? / Randka | 50/55/42/86 | Praktyczne, realnie przydatne, szybkie swipe'y. | duplikaty (randki 27 oznaczeń) | 7 | API + UI (food) |
| Szybka gra | miks | Dobry start. | **L-07** | 7 | API |

### 6.1 Tryb 18+ — szczegółowo

**Werdykt: 18+ jest dziś bardziej „romantyczny” niż „odważny”. Nie spełnia obietnicy z ekranu Premium („Po zmroku 18+ i Match pragnień”).**

- **Skala:** 110 kart 18+ (afterdark 34, desire 44, truth18 18, dare18 14) na 2007 — 5,5% bazy, a to główny argument sprzedażowy Premium.
- **Intensywność odwrócona:** w zwykłej talii wyzwań stoi dare-0017 „Pocałuj drugą połówkę tam, gdzie wskaże” (poziom 1), które jest odważniejsze niż większość dare18: „masaż karku” (0003), „wybierz playlistę” (0008), „napisz wiadomość na jutro” (0007).
- **Karty, które nie są 18+:** afterdark-0007, 0017, 0023, 0024, 0027; truth18-0005, 0008; desire-0003, 0006, 0013, 0029, 0030, 0034, 0035, 0044. Średnia ocen: dare18 5,29, truth18 5,67, afterdark 6,53, desire 6,07.
- **Poziomy intensywności:** w desire „Nowa bielizna jako niespodzianka” ma poziom 3, a niemal identyczna „Bielizna-niespodzianka” poziom 2 (0005/0012). To samo dotyczy hotelu (0004/0010). Oznaczenia są niespójne.
- **Co jest dobre i trzeba zachować:** podwójna zgoda 18+ obu osób (osobne potwierdzenie wieku), możliwość wycofania (kasuje wybory), „pomiń bez tłumaczenia” w każdej fazie, karty o granicach (afterdark-0003, 0006, 0034; truth18-0013, 0014) oraz zasada, że Match pragnień pokazuje wyłącznie wzajemne „tak”, a dopasowanie nie oznacza zgody na działanie.
- **Rekomendacja:** min. 60 kart truth18, 60 dare18 i 40 afterdark, wyraźnie pikantniejszych (fantazje, miejsca, tempo, zabawki, role, zmysły). Do tego suwak poziomu (1 = flirt, 2 = pikantnie, 3 = śmiało) zamiast płaskiego „18+” i przeniesienie romantycznych kart do zwykłych talii. Konkretne propozycje zamienników są w tabeli kart (kolumna „Proponowana zmiana”).

---

## 7. Premium i monetyzacja

| Pytanie | Odpowiedź | Status |
|---|---|---|
| Czy pierwsze 3 rundy są darmowe? | Nie — darmowe jest **5 rund dziennie na parę** (zgodnie ze SPEC). Brak osobnego „okresu próbnego 3 rund”. | POTWIERDZONE (kod) |
| Czy blokady premium działają? | Tak dla trybów `premium` (afterdark, desire → 402 `premium_required`) i widżetów/kapsuł/randek (testy repo). | POTWIERDZONE |
| Czy można obejść ograniczenia? | **Tak, na 4 sposoby: B-03, B-04, B-05 oraz P-01** (zła konfiguracja). | POTWIERDZONE (A1–A4) |
| Czy zakupy i przywracanie działają? | Tylko w sandboxie. Prawdziwe sklepy: brak implementacji (B-02). Przycisk „Przywróć zakupy” w produkcji nie ma czego przywrócić. | POTWIERDZONE (sandbox) / NIEZWERYFIKOWANE (sklepy) |
| Czy Premium daje wartość? | Częściowo. Bez limitu rund — wartość osłabiona, bo limit da się obejść. 18+ — za mało treści (rozdz. 6.1). Widżety, motywy, statystyki — wartość realna, ale niewidoczna przed zakupem (brak podglądu). „Jedna osoba płaci, korzystacie we dwoje” to mocny argument. | ocena |
| Paywall w trakcie rundy? | Nie — limit działa tylko między rundami (zgodnie ze SPEC). | POTWIERDZONE (A9) |

---

## 8. Bezpieczeństwo i prywatność

**Działa dobrze:** tokeny w SecureStore (natywnie), hash kodów e-mail i refresh tokenów, limit 5 prób na kod, izolacja par 404 zamiast 403 (bez potwierdzania istnienia), podpisane i krótko żyjące linki do mediów, sekret JWT wymagany w produkcji, sandbox zakupów i konta demo zablokowane asercją w produkcji, CORS zamknięty w produkcji, eksport i usunięcie danych, osobna zgoda 18+, brak cudzych odpowiedzi w logach i zdarzeniach przed odkryciem. W repozytorium nie ma prawdziwych sekretów — `git grep` znalazł wyłącznie wartości deweloperskie w `config.py` i `.env.example`.

**Do naprawy:** P-01 (niebezpieczne wartości domyślne), P-02 (`media_secret` bez asercji), P-03 (brak rate limitingu na logowanie), P-04 (webhook na sekrecie JWT). Prawdziwa weryfikacja zakupów (B-02) musi sprawdzać podpis transakcji po stronie serwera — obecny kod zakłada to poprawnie (nigdy nie przyznaje uprawnienia bez weryfikacji), ale implementacji jeszcze nie ma.

---

## 9. Wyniki testów (uruchomione w trakcie audytu)

| Sprawdzenie | Wynik |
|---|---|
| `backend: uv run pytest` | ✅ **73 passed** (62,7 s) |
| `backend: uv run ruff check .` | ✅ All checks passed |
| `backend: uv run mypy app` | ❌ **64 błędy w 19 plikach** (T-01) |
| `content/tools/build.py --check` | ✅ 0 błędów, **2007** kart bazowych × 6 języków, 7 ostrzeżeń „tłumaczenie identyczne jak pl” (np. movies-0006 „Science fiction” — poprawne) |
| `mobile: npx tsc --noEmit` | ✅ 0 błędów |
| `mobile: npx expo lint` | ✅ bez uwag |
| `mobile: npm test` | ✅ 13/13 |
| `mobile: npx expo export -p web` | ✅ |
| e2e `duo.cjs` who / knowme / food (2 klientów) | ✅ brak błędów konsoli po obu stronach |
| e2e `touch.cjs` (Love Touch) | ✅ PASS |
| `tour.cjs` 41 tras × 3 rozmiary | ✅ 40/41; ⚠️ `/onboarding/pair` 409 w konsoli (T-04) |
| Audyt A1 truthdare a limit | ❌ limit nie zużywany (B-03) |
| Audyt A2 Ruletka a limit | ❌ limit nie zużywany (B-03) |
| Audyt A3 „pomiń” a limit | ❌ 10 kart obejrzanych, limit 5 → 5 (B-04) |
| Audyt A4 sesje równoległe | ❌ 5 rund przy limicie 1 (B-05) |
| Audyt A5 wielokrotne klikanie | ✅ |
| Audyt A6 IDOR | ✅ |
| Audyt A7 bramki 18+ | ✅ (desire wymaga Premium i zgód; dare w trybie 18+ losuje z dare18) |
| Audyt A8 zakup/przywracanie/anulowanie (sandbox) | ✅ |
| Audyt A9 limit w trakcie sesji | ✅ |
| Test dymny 22 trybów (maks. długość) | ✅ 22/22 zakończone, 0 błędów, 0 powtórek w sesji |
| Offline web (całkowity) | ❌ biały ekran (T-02) |
| Offline API (backend odcięty) | ✅ komunikat „Brak połączenia z internetem.” |
| Zamknięcie i ponowne otwarcie (web) | ✅ sesja zachowana, baner „Wróć do gry” |
| Build iOS / Android natywny, urządzenia fizyczne | ❌ NIEZWERYFIKOWANE (brak Maca, urządzeń; Maven Central 429 w poprzedniej fazie) |

### 9.1 Scenariusze praktyczne

| Scenariusz | Wynik |
|---|---|
| Nowy użytkownik | Web/dev: onboarding (język → konto → profil → para) działa. **Produkcja: nie da się zalogować (B-01).** |
| Powracający użytkownik | ✅ sesja z storage, powrót do gry |
| Brak internetu | ✅ komunikat przy odciętym API; ❌ biały ekran w web przy pełnym offline; natywnie NIEZWERYFIKOWANE |
| Przerwanie gry | ✅ runda zamyka się po czasie (`tick`), powrót przez „Wróć do gry” |
| Szybkie klikanie | ✅ idempotentne odpowiedzi i „dalej” |
| Zmiana trybu w trakcie | ✅ nowa sesja niezależna; ⚠️ stara zostaje „aktywna” do czasu anulowania lub timeoutu |
| Korzystanie z Premium | ✅ sandbox; ❌ produkcja (B-02) |

---

## 10. Treść — statystyki

**Przeanalizowano 2007 z 2007 kart bazowych (100% bazy PL).**

Rozkład ocen: 1: 1, 2: 9, 3: 33, 4: 109, 5: 199, 6: 710, 7: 636, 8: 287, 9: 23.
Średnia: **6,36**. Kart ≤ 4 (do wymiany): **152**. Kart ≤ 2 (pilne): **10**. Kart z uwagą: **571**.

| Talia | Kart | Średnia | ≤ 4 | Oznaczone jako duplikat |
|---|---:|---:|---:|---:|
| memorytest | 29 | 5,00 | 8 | 2 |
| dare18 | 14 | 5,29 | 3 | 0 |
| truth18 | 18 | 5,67 | 5 | 1 |
| telepathy | 170 | 5,88 | 10 | 0 |
| rapid | 164 | 5,93 | 17 | 9 |
| auction | 20 | 6,05 | 2 | 5 |
| desire | 44 | 6,07 | 9 | 6 |
| forbidden | 42 | 6,31 | 3 | 0 |
| draw | 128 | 6,32 | 3 | 2 |
| dates | 86 | 6,33 | 10 | 27 |
| daily | 149 | 6,33 | 8 | 23 |
| restaurants | 42 | 6,36 | 6 | 10 |
| twotruths | 25 | 6,36 | 4 | 9 |
| challenge | 41 | 6,39 | 5 | 8 |
| flags | 66 | 6,39 | 3 | 2 |
| truth | 79 | 6,42 | 8 | 3 |
| wouldrather | 100 | 6,44 | 6 | 16 |
| movies | 55 | 6,45 | 4 | 6 |
| dare | 30 | 6,47 | 2 | 4 |
| ranking | 21 | 6,48 | 2 | 3 |
| afterdark | 34 | 6,53 | 4 | 4 |
| knowme | 80 | 6,54 | 4 | 7 |
| compat | 60 | 6,55 | 2 | 3 |
| challenge30 | 30 | 6,63 | 1 | 1 |
| food | 50 | 6,64 | 3 | 2 |
| mission | 29 | 6,66 | 0 | 2 |
| makeup | 15 | 6,67 | 1 | 2 |
| who | 217 | 6,68 | 8 | 28 |
| roulette | 32 | 6,69 | 0 | 1 |
| finish | 49 | 6,71 | 3 | 8 |
| whatwould | 26 | 6,92 | 2 | 2 |
| loyalty | 19 | 7,00 | 3 | 3 |
| whoright | 19 | 7,00 | 2 | 2 |
| honest | 24 | 7,33 | 1 | 2 |

### 10.1 Najczęstsze problemy treści

1. **Duplikaty i bliźniaki znaczeniowe** — 144 par duplikatów i 167 par bardzo podobnych (pełna lista w rozdz. 10.3). Najgorzej: randki (27 oznaczeń), Kto z nas? (28), Pytanie dnia (23), Co wolisz? (16).
2. **Nienaturalny polski po przeróbkach na formy neutralne** — np. truth-0013 „słuchanie było tylko na niby”, truth-0018, 0023, 0053, honest-0022 „pojawiło się w tobie poczucie pominięcia przeze mnie”, daily-0022, daily-0071. Unikanie rodzaju gramatycznego daje zdania, których nikt nie mówi. Rozwiązanie: formy rodzajowe zależne od profilu (ona/on/neutralnie) zamiast łamańców.
3. **Oczywiste odpowiedzi** w Red/green flag (21 kart, np. „Ktoś zabrania ci spotykać się z przyjaciółmi”) — nie ma o czym dyskutować.
4. **Błędna perspektywa** — truth-0017 („Czego mnie nauczyło bycie z tobą, choć o tym nie wiesz?”), knowme-0019, makeup-0012, who-0108.
5. **Treść 18+ za łagodna** (rozdz. 6.1).
6. **Założenia o życiu pary** (dzieci, zwierzę, auto, emerytura) bez wyjścia awaryjnego.
7. **Szablonowość** — misje „wpleć słowo X” ×4, „Dzień N:” w wyzwaniu 30 dni bez progresji trudności.

### 10.2 Najsłabsze karty (ocena ≤ 2) — do natychmiastowej wymiany

- **rapid-0088** (1/10) — „Szybko! :: Pierwszy krok ja / Pierwszy krok ty” — BŁĄD LOGICZNY: „ja/ty” znaczy co innego dla każdej osoby, a zgodność liczona jest po indeksie opcji — gdy obie osoby zgadzają się, kto zrobił pierwszy krok, gra pokazuje niezgodność → Przenieść do „Kto z nas?” jako „Kto zrobił pierwszy krok?”
- **daily-0138** (2/10) — „Ile szklanek wody już dziś za tobą?” — nudne, pytanie z aplikacji zdrowotnej → „Co dziś zrobiłeś dla siebie?” → neutralnie: „Co dziś zrobiło ci dobrze?”
- **dare18-0007** (2/10) — „Napisz mi teraz wiadomość, którą przeczytam jutro rano.” — zwykła wiadomość — zero 18+ → „Napisz mi wiadomość z tym, co chcesz ze mną zrobić — przeczytam jutro rano”
- **dare18-0008** (2/10) — „Wybierz playlistę na nasz wieczór.” — wybór playlisty to nie wyzwanie 18+ → Zastąpić: „Rozbierz mnie z jednej rzeczy — tylko jeśli powiem „tak”.”
- **desire-0030** (2/10) — „Wspólne oglądanie romantycznego filmu pod kocem” — romantyczny film pod kocem — nie należy do „Match pragnień” 18+ → Zastąpić: „Seks rano zanim zadzwoni budzik”
- **rapid-0046** (2/10) — „Szybko! :: Jedno dziecko / Gromadka” — zakłada posiadanie dzieci, brak opcji „bez dzieci” — wyklucza część par → „Szybko! :: Dzieci kiedyś / Bez dzieci / Jeszcze nie wiem” (albo usunąć z trybu szybkiego)
- **truth-0017** (2/10) — „Czego mnie nauczyło bycie z tobą, choć o tym nie wiesz?” — odwrócona perspektywa: „czego MNIE nauczyło bycie z TOBĄ” — odpowiadająca osoba ma mówić o cudzych odczuciach; zdanie nie ma sensu → „Czego nauczyło cię bycie ze mną?”
- **truth18-0005** (2/10) — „Jakie miejsce w domu jest twoim zdaniem niedocenione?” — nie wiadomo, o co pytanie („miejsce niedocenione”); poza kontekstem w ogóle nie brzmi jak 18+ → „W jakim miejscu w domu chcesz się ze mną kochać, a jeszcze się nie zdarzyło?”
- **whatwould-0021** (2/10) — „Druga połówka zapomina o ważnej dla ciebie dacie. Co robisz? :: Mówię wprost, że mi przykro / Udaję, że nic się nie stało / Przypominam z humorem / Czekam, aż przypomni sobie bez mnie ¦¦ Co by wam pomogło?” — ta sama sytuacja co whatwould-0001 (identyczne pytanie, prawie te same opcje) → Usunąć
- **who-0108** (2/10) — „Kto częściej myśli o przyszłości, a kto o teraz? ¦¦ Jak się uzupełniacie?” — pytanie o dwie osoby naraz („a kto o teraz”) — w trybie wybiera się jedną osobę, odpowiedź niejednoznaczna → „Kto częściej martwi się na zapas?”

### 10.3 Wszystkie wykryte duplikaty i podobieństwa

„duplikat” = ta sama treść albo ten sam sens. „podobne” = mocno nakładający się temat (jedna z kart do przeredagowania). „podobne (automat)” = wskazane przez porównanie automatyczne i potwierdzone przy czytaniu.

| # | Karta A | Karta B | Rodzaj |
|---:|---|---|---|
| 1 | afterdark-0006 „Jaki sygnał oznacza dla ciebie „zwolnijmy” albo „stop”?” | afterdark-0034 „Jakie słowo-stop chcesz mieć na każdą okazję?” | duplikat |
| 2 | afterdark-0006 „Jaki sygnał oznacza dla ciebie „zwolnijmy” albo „stop”?” | truth18-0014 „Jakie jest twoje słowo na „stop” albo „zwolnij”?” | duplikat |
| 3 | afterdark-0017 „Jaka muzyka najlepiej buduje nastrój?” | afterdark-0027 „Jaka muzyka pasuje do naszego wieczoru we dwoje?” | duplikat |
| 4 | afterdark-0030 „Jaki zapach kojarzy ci się z naszą bliskością?” | truth18-0010 „Jaki zapach kojarzy ci się z naszą bliskością?” | duplikat |
| 5 | afterdark-0034 „Jakie słowo-stop chcesz mieć na każdą okazję?” | truth18-0014 „Jakie jest twoje słowo na „stop” albo „zwolnij”?” | duplikat |
| 6 | auction-0001 „Ile minut masażu stóp oferujesz?” | auction-0017 „Ile minut masażu stóp oferujesz dziś wieczorem?” | duplikat |
| 7 | auction-0006 „Ile dni wynoszenia śmieci bierzesz na siebie?” | auction-0019 „Ile razy w tym tygodniu wyniesiesz śmieci bez przypominania?” | duplikat |
| 8 | auction-0008 „Ile kaw do łóżka obiecujesz w tym tygodniu?” | auction-0016 „Ile porannych kaw zrobisz drugiej połówce w tym tygodniu?” | duplikat |
| 9 | challenge-0003 „Powiedzcie sobie jedną rzecz, którą w sobie podziwiacie.” | challenge-0037 „Powiedzcie sobie po jednej rzeczy, którą w sobie nawzajem podziwiacie.” | duplikat |
| 10 | challenge-0007 „Zróbcie razem 10-minutowe rozciąganie.” | challenge-0033 „Zróbcie razem 5 minut rozciągania.” | duplikat |
| 11 | challenge-0008 „Wyślijcie sobie piosenkę, która opisuje dzisiejszy humor.” | challenge-0020 „Wyślijcie sobie piosenkę, która opisuje wasz dzień.” | duplikat |
| 12 | challenge-0009 „Ugotujcie coś z trzech składników, które już macie.” | challenge-0032 „Ugotujcie coś tylko z tego, co jest w szafce.” | duplikat |
| 13 | challenge30-0002 „Dzień 2: 10 minut spaceru razem.” | challenge30-0020 „Dzień 20: wspólny spacer o zachodzie słońca.” | duplikat |
| 14 | challenge30-0020 „Dzień 20: wspólny spacer o zachodzie słońca.” | dates-0002 „Spacer o zachodzie słońca” | duplikat |
| 15 | compat-0001 „Idealna niedziela :: W łóżku / Na wycieczce / Na mieście / Z rodziną” | compat-0021 „Najlepszy sposób na niedzielę :: Natura / Kultura / Sport / Nic nie robić” | duplikat |
| 16 | compat-0008 „Najlepszy sposób na rozwiązanie sporu :: Rozmowa / List / Spacer razem / Przerwa i powrót” | compat-0031 „Najlepszy sposób na pojednanie :: Rozmowa / Przytulenie / Wspólny spacer / Żart” | duplikat |
| 17 | daily-0004 „Co chcesz razem robić w ten weekend?” | daily-0121 „Co chcesz zrobić razem w ten weekend?” | duplikat |
| 18 | daily-0012 „Która część dnia była dziś najlepsza?” | daily-0094 „Jaka była najlepsza chwila twojego dnia?” | duplikat |
| 19 | daily-0014 „Czego potrzebujesz ode mnie tego wieczoru?” | daily-0119 „Czego dziś potrzebujesz ode mnie najbardziej?” | duplikat |
| 20 | daily-0015 „Jaki mały sukces masz dziś na koncie?” | daily-0132 „Jaki był dziś twój mały sukces?” | duplikat |
| 21 | daily-0020 „Jaki zapach kojarzy ci się dziś z domem?” | daily-0105 „Jaki zapach przypomina ci dom?” | duplikat |
| 22 | daily-0021 „Jaką jedną rzecz chcesz dziś odpuścić?” | daily-0117 „Co chcesz dziś odpuścić?” | duplikat |
| 23 | daily-0023 „Jakie słowo opisuje twój dzień?” | daily-0041 „Jaki kolor ma twój dzisiejszy humor?” | duplikat |
| 24 | daily-0023 „Jakie słowo opisuje twój dzień?” | daily-0101 „Jaki kolor opisuje twój dzień?” | duplikat |
| 25 | daily-0028 „Jaki serial albo film masz teraz w głowie?” | daily-0098 „Jaki serial albo książka teraz cię wciąga?” | duplikat |
| 26 | daily-0031 „Jakie zwierzę pasuje dziś do twojego humoru?” | daily-0150 „Jaka zwierzęca mina pasuje do twojego nastroju?” | duplikat |
| 27 | daily-0035 „Co cię dziś rozśmieszyło?” | daily-0139 „Co dziś sprawiło, że się uśmiechasz?” | duplikat |
| 28 | daily-0036 „Jaki drobiazg mogę dla ciebie jutro zrobić?” | daily-0099 „Co mogę dziś dla ciebie zrobić?” | duplikat |
| 29 | daily-0037 „Czego dziś się udało nauczyć?” | daily-0137 „Czego nowego dziś się uczysz?” | duplikat |
| 30 | daily-0041 „Jaki kolor ma twój dzisiejszy humor?” | daily-0101 „Jaki kolor opisuje twój dzień?” | duplikat |
| 31 | daily-0046 „Co jest teraz na szczycie twojej listy zachcianek?” | daily-0110 „Co jest teraz na szczycie twojej listy marzeń?” | duplikat |
| 32 | daily-0047 „Jakie wspomnienie wróciło do ciebie dzisiaj?” | daily-0128 „Jakie wspomnienie dziś wróciło do ciebie?” | duplikat |
| 33 | daily-0063 „Co chcesz razem spróbować pierwszy raz w tym roku?” | truth-0076 „Czego chcesz spróbować pierwszy raz w tym roku?” | duplikat |
| 34 | daily-0078 „Gdyby dzisiejszy dzień był pogodą, jaki by był?” | daily-0111 „Jaka pogoda pasowałaby do twojego nastroju?” | duplikat |
| 35 | daily-0079 „Jakie danie opisuje twój humor?” | daily-0149 „Gdyby twój dzień był daniem, co by to było?” | duplikat |
| 36 | dare-0002 „Zrób drugiej połówce minutowy masaż dłoni.” | dare-0026 „Daj drugiej połówce minutowy masaż dłoni.” | duplikat |
| 37 | dare-0008 „Przez minutę mów wyłącznie pytaniami.” | dare-0023 „Mów przez dwie minuty wyłącznie pytaniami.” | duplikat |
| 38 | dare-0018 „Zrób drugiej połówce dwuminutowy masaż ramion.” | roulette-0023 „Zadanie: zrób drugiej połówce 2-minutowy masaż ramion.” | duplikat |
| 39 | dates-0003 „Karaoke” | dates-0054 „Wieczór karaoke” | duplikat |
| 40 | dates-0003 „Karaoke” | dates-0063 „Domowe karaoke z YouTube” | duplikat |
| 41 | dates-0005 „Wspólne gotowanie nowej kuchni świata” | dates-0038 „Gotowanie dania z kraju, którego nie znacie” | duplikat |
| 42 | dates-0006 „Powtórka pierwszej randki” | twotruths-0017 „Temat: pierwsze randki” | duplikat |
| 43 | dates-0007 „Kino plenerowe albo zwykłe” | dates-0080 „Kino plenerowe” | duplikat |
| 44 | dates-0008 „Wieczór planszówek” | dates-0037 „Wieczór bez telefonów z planszówką” | duplikat |
| 45 | dates-0011 „Wieczór gwiazd na kocu” | dates-0047 „Oglądanie gwiazd za miastem” | duplikat |
| 46 | dates-0013 „Wycieczka rowerowa” | dates-0046 „Wycieczka rowerowa bez celu” | duplikat |
| 47 | dates-0014 „Warsztaty ceramiki” | dates-0057 „Warsztaty ceramiki dla dwojga” | duplikat |
| 48 | dates-0015 „Wieczór wspólnego czytania” | dates-0062 „Wieczór czytania sobie nawzajem na głos” | duplikat |
| 49 | dates-0017 „Spacer z aparatem i zadaniem foto” | dates-0048 „Fotograficzny spacer: każde robi 10 zdjęć na temat” | duplikat |
| 50 | dates-0022 „Wieczór tańca w salonie” | dates-0043 „Wieczór tańca w kuchni” | duplikat |
| 51 | dates-0025 „Wspólne układanie puzzli” | dates-0036 „Wspólne układanie puzzli przy muzyce” | duplikat |
| 52 | dates-0026 „Wieczór quizów w pubie” | restaurants-0037 „Pub z quizem” | duplikat |
| 53 | dates-0028 „Domowe spa” | dates-0039 „Domowe spa: maseczki, herbata i spokojna muzyka” | duplikat |
| 54 | dates-0028 „Domowe spa” | dates-0086 „Spa dla dwojga” | duplikat |
| 55 | dates-0054 „Wieczór karaoke” | dates-0063 „Domowe karaoke z YouTube” | duplikat |
| 56 | dates-0087 „Stand-up comedy” | movies-0028 „Stand-up” | duplikat |
| 57 | desire-0004 „Weekend w hotelu bez planu” | desire-0010 „Noc w hotelu tylko dla nas” | duplikat |
| 58 | desire-0005 „Nowa bielizna jako niespodzianka” | desire-0012 „Bielizna-niespodzianka” | duplikat |
| 59 | desire-0006 „Taniec przytulany w kuchni” | desire-0013 „Taniec przy świecach” | duplikat |
| 60 | desire-0008 „Długie całowanie bez pośpiechu” | desire-0023 „Wolne, długie całowanie bez niczego więcej” | duplikat |
| 61 | draw-0015 „Gitara elektryczna” | draw-0120 „Gitara” | duplikat |
| 62 | draw-0024 „Smok” | draw-0127 „Ognisty smok” | duplikat |
| 63 | finish-0002 „Serial o naszej parze nazywałby się…” | finish-0031 „Gdyby nasz związek był filmem, tytuł brzmiałby…” | duplikat |
| 64 | finish-0007 „Moje marzenie na kiedyś: razem z tobą…” | finish-0037 „Kiedyś marzy mi się z tobą…” | duplikat |
| 65 | finish-0012 „Najmocniej czuję twoją miłość, gdy…” | finish-0026 „Wiem, że mnie kochasz, gdy…” | duplikat |
| 66 | finish-0012 „Najmocniej czuję twoją miłość, gdy…” | knowme-0004 „Najbardziej czuję twoją miłość, gdy… :: Słyszę miłe słowa / Spędzamy czas razem / Dostaję drobny prezent / Ktoś mi pomaga / Jest bliskość fizyczna” | duplikat |
| 67 | finish-0015 „Nasze moce jako pary superbohaterów to…” | finish-0030 „Nasz duet superbohaterów nazywa się…” | duplikat |
| 68 | flags-0046 „Ktoś zawsze zostawia ostatnie ciastko „dla ciebie”.” | flags-0061 „Ktoś zawsze zostawia ci ostatni kawałek ciasta.” | duplikat |
| 69 | food-0028 „Tajskie zielone curry” | food-0045 „Curry tajskie” | duplikat |
| 70 | honest-0004 „Czego się obawiasz, myśląc o naszej przyszłości?” | honest-0019 „Czego się boisz, kiedy myślisz o naszej przyszłości?” | duplikat |
| 71 | knowme-0014 „Gdy coś mnie gryzie, zwykle… :: Mówię od razu / Czekam, aż ktoś zapyta / Najpierw przemyślę to w ciszy / Udaję, że wszystko gra” | knowme-0072 „Gdy coś mnie martwi, najpierw… :: Mówię o tym / Zamykam się w sobie / Szukam rozwiązań / Odwracam uwagę” | duplikat |
| 72 | knowme-0024 „Co daje mi ostatnio najwięcej dumy?” | knowme-0037 „Moja największa duma :: Praca / Relacje / Pasja / Pokonanie trudności” | duplikat |
| 73 | knowme-0025 „Moja ulubiona pora roku to… :: Wiosna / Lato / Jesień / Zima” | ranking-0009 „Uszereguj pory roku :: Wiosna / Lato / Jesień / Zima” | duplikat |
| 74 | knowme-0027 „Mój ulubiony deser :: Czekoladowy / Owocowy / Lody / Sernik” | knowme-0061 „Mój ulubiony deser to… :: Sernik / Lody / Tiramisu / Szarlotka” | duplikat |
| 75 | knowme-0030 „Moja ulubiona przekąska na wieczór :: Chipsy / Popcorn / Owoce / Czekolada” | knowme-0048 „Moja przekąskowa wersja to… :: Chipsy / Czekolada / Orzechy / Owoc” | duplikat |
| 76 | knowme-0033 „Najbardziej relaksuje mnie… :: Kąpiel / Sport / Gry / Natura” | knowme-0064 „Najlepiej odpoczywam przy… :: Muzyce / Serialu / Książce / Ruchu” | duplikat |
| 77 | knowme-0035 „Najbardziej doceniam w ludziach… :: Szczerość / Humor / Lojalność / Ciekawość” | knowme-0071 „Najbardziej cenię w ludziach… :: Szczerość / Humor / Lojalność / Ciekawość świata” | duplikat |
| 78 | loyalty-0001 „Ktoś z twojej przeszłości pisze po latach „tęsknię”. Co robisz? :: Mówię drugiej połówce i nie odpisuję / Odpisuję grzecznie i mówię drugiej połówce / Ignoruję i nikomu nie mówię” | loyalty-0009 „Ktoś z twojej przeszłości pisze „tęsknię” w środku nocy. :: Mówię od razu / Odpisuję grzecznie i mówię rano / Blokuję bez słowa” | duplikat |
| 79 | loyalty-0001 „Ktoś z twojej przeszłości pisze po latach „tęsknię”. Co robisz? :: Mówię drugiej połówce i nie odpisuję / Odpisuję grzecznie i mówię drugiej połówce / Ignoruję i nikomu nie mówię” | loyalty-0017 „Ktoś z przeszłości pisze „tęsknię za naszymi rozmowami”. :: Odpisuję neutralnie / Pokazuję drugiej połówce / Nie odpisuję” | duplikat |
| 80 | loyalty-0009 „Ktoś z twojej przeszłości pisze „tęsknię” w środku nocy. :: Mówię od razu / Odpisuję grzecznie i mówię rano / Blokuję bez słowa” | loyalty-0017 „Ktoś z przeszłości pisze „tęsknię za naszymi rozmowami”. :: Odpisuję neutralnie / Pokazuję drugiej połówce / Nie odpisuję” | duplikat |
| 81 | loyalty-0010 „Na imprezie ktoś nieznajomy mocno z tobą flirtuje. :: Ucinam od razu / Rozmawiam, ale stawiam granicę / Szukam drugiej połówki” | loyalty-0019 „Ktoś na imprezie wyraźnie z tobą flirtuje. :: Ucinam od razu / Mówię, że mam drugą połówkę / Rozmawiam dalej, bez flirtu” | duplikat |
| 82 | makeup-0002 „Czego teraz potrzebuję?” | makeup-0009 „Czego potrzebujesz teraz: rozmowy, przytulenia czy chwili ciszy?” | duplikat |
| 83 | makeup-0003 „Co mogę zrobić lepiej?” | makeup-0004 „Co mogę zrobić, żeby było lepiej dzisiaj?” | duplikat |
| 84 | memorytest-0002 „Jak miał na imię pierwszy zwierzak drugiej połówki (albo wymarzony)?” | memorytest-0023 „Jak nazywało się pierwsze zwierzę drugiej połówki?” | duplikat |
| 85 | memorytest-0014 „Jak ma na imię osoba, z którą druga połówka przyjaźni się najbliżej?” | memorytest-0025 „Z kim druga połówka przyjaźni się najdłużej?” | duplikat |
| 86 | mission-0006 „Zostaw drugiej połówce karteczkę w nieoczywistym miejscu.” | mission-0023 „Zostaw w domu ukrytą karteczkę z komplementem.” | duplikat |
| 87 | movies-0008 „Sitcom na kilka odcinków” | movies-0050 „Sitcom do obejrzenia od początku” | duplikat |
| 88 | movies-0012 „Dokument kulinarny” | movies-0048 „Dokument o jedzeniu” | duplikat |
| 89 | movies-0024 „Film o miłości na odległość” | movies-0034 „Historia miłosna na odległość” | duplikat |
| 90 | ranking-0004 „Ułóż od najmilszego sposoby okazywania miłości :: Słowa / Dotyk / Prezenty / Pomoc / Wspólny czas” | ranking-0020 „Uszereguj języki miłości :: Słowa / Czas / Dotyk / Pomoc / Prezenty” | duplikat |
| 91 | ranking-0010 „Uszereguj sposoby na leniwą niedzielę :: Serial / Spacer / Gotowanie / Drzemka / Gry” | ranking-0016 „Uszereguj idealny leniwy dzień :: Spanie do południa / Serial / Spacer / Gotowanie / Gry” | duplikat |
| 92 | rapid-0001 „Szybko! :: Kawa / Herbata” | wouldrather-0007 „Co wolisz rano? :: Kawa / Herbata” | duplikat |
| 93 | rapid-0002 „Szybko! :: Pies / Kot” | rapid-0062 „Szybko! :: Kot / Pies w przyszłym domu” | duplikat |
| 94 | rapid-0012 „Szybko! :: Karaoke / Taniec” | rapid-0157 „Szybko! :: Taniec / Śpiew” | duplikat |
| 95 | rapid-0042 „Szybko! :: Kamper / Jacht” | rapid-0162 „Szybko! :: Kamper / Żaglówka” | duplikat |
| 96 | rapid-0047 „Szybko! :: Disco polo / Opera” | rapid-0061 „Szybko! :: Ślub duży / Ślub kameralny” | duplikat |
| 97 | rapid-0061 „Szybko! :: Ślub duży / Ślub kameralny” | rapid-0079 „Szybko! :: Szczerość / Delikatność” | duplikat |
| 98 | rapid-0061 „Szybko! :: Ślub duży / Ślub kameralny” | rapid-0099 „Szybko! :: Słuchawki / Głośnik” | duplikat |
| 99 | rapid-0061 „Szybko! :: Ślub duży / Ślub kameralny” | rapid-0124 „Szybko! :: Wesele latem / Wesele zimą” | duplikat |
| 100 | rapid-0074 „Szybko! :: Pierwsza randka / Pierwszy wyjazd” | rapid-0156 „Szybko! :: Ogon / Skrzydła” | duplikat |
| 101 | rapid-0156 „Szybko! :: Ogon / Skrzydła” | wouldrather-0008 „Co wolisz? :: Mieć ogon / Mieć skrzydła, ale tylko na 10 cm” | duplikat |
| 102 | rapid-0158 „Szybko! :: Rozmawiać ze zwierzętami / Znać wszystkie języki” | wouldrather-0014 „Co wolisz? :: Rozumieć zwierzęta / Mówić każdym językiem świata” | duplikat |
| 103 | restaurants-0003 „Food trucki” | restaurants-0028 „Food truck” | duplikat |
| 104 | restaurants-0008 „Bar z przekąskami i planszówkami” | restaurants-0034 „Bar z grami planszowymi” | duplikat |
| 105 | restaurants-0014 „Knajpka z widokiem” | restaurants-0031 „Restauracja z widokiem na miasto” | duplikat |
| 106 | restaurants-0016 „Hala z jedzeniem” | restaurants-0030 „Hala z jedzeniem z wielu kuchni” | duplikat |
| 107 | restaurants-0021 „Restauracja koreańska z grillem” | restaurants-0026 „Koreański grill” | duplikat |
| 108 | telepathy-0003 „Pierwsza randka” | twotruths-0017 „Temat: pierwsze randki” | duplikat |
| 109 | truth-0020 „Co sprawia, że czujesz się bezpiecznie w naszym związku?” | truth-0024 „Co sprawia, że czujesz się przy mnie bezpiecznie?” | duplikat |
| 110 | twotruths-0001 „Temat: dzieciństwo” | twotruths-0022 „Temat: wakacje z dzieciństwa” | duplikat |
| 111 | twotruths-0002 „Temat: najdziwniejsze wpadki” | twotruths-0010 „Temat: wpadki w miejscach publicznych” | duplikat |
| 112 | twotruths-0004 „Temat: jedzenie” | twotruths-0015 „Temat: kuchnia i gotowanie” | duplikat |
| 113 | twotruths-0004 „Temat: jedzenie” | twotruths-0023 „Temat: jedzenie, którego nie znoszę” | duplikat |
| 114 | twotruths-0005 „Temat: szkoła” | twotruths-0021 „Temat: moje szkolne lata” | duplikat |
| 115 | twotruths-0008 „Temat: talenty” | twotruths-0024 „Temat: moje ukryte talenty” | duplikat |
| 116 | whatwould-0001 „Druga połówka zapomina o ważnej dla ciebie dacie. Co robisz? :: Mówię wprost, że mi przykro / Udaję, że nic się nie stało / Żartuję i odpuszczam / Przypominam z wyprzedzeniem następnym razem” | whatwould-0021 „Druga połówka zapomina o ważnej dla ciebie dacie. Co robisz? :: Mówię wprost, że mi przykro / Udaję, że nic się nie stało / Przypominam z humorem / Czekam, aż przypomni sobie bez mnie” | duplikat |
| 117 | whatwould-0007 „Dostajesz propozycję pracy marzeń w innym kraju. Co robisz? :: Od razu pytam drugą połówkę / Najpierw sprawdzam szczegóły / Odmawiam / Proponuję wyjazd razem” | whatwould-0024 „Dostajesz ofertę pracy marzeń w innym kraju. Co robisz? :: Rozmawiamy przed decyzją / Jadę na próbę / Odmawiam / Proponuję pracę zdalną” | duplikat |
| 118 | who-0002 „Kto zasypia pierwszy podczas filmu?” | who-0162 „Kto pierwszy zasypia na filmie?” | duplikat |
| 119 | who-0004 „Kto szybciej gubi klucze?” | who-0160 „Kto częściej gubi klucze?” | duplikat |
| 120 | who-0005 „Kto pierwszy napisał po pierwszym spotkaniu?” | who-0218 „Kto pierwszy napisał po pierwszej randce?” | duplikat |
| 121 | who-0006 „Kto częściej kupuje coś pod wpływem chwili?” | who-0194 „Kto częściej kupuje pod wpływem impulsu?” | duplikat |
| 122 | who-0012 „Kto lepiej dotrzymuje tajemnic?” | who-0208 „Kto lepiej dochowuje tajemnic?” | duplikat |
| 123 | who-0035 „Kto częściej wysyła czułe wiadomości w ciągu dnia?” | who-0201 „Kto częściej pisze czułe wiadomości?” | duplikat |
| 124 | who-0046 „Kto dłużej scrolluje telefon przed snem?” | who-0170 „Kto dłużej ogląda telefon przed snem?” | duplikat |
| 125 | who-0051 „Kto pierwszy zaplanuje urlop na przyszły rok?” | who-0220 „Kto pierwszy zaplanuje następny urlop?” | duplikat |
| 126 | who-0052 „Kto częściej mówi do zwierząt jak do ludzi?” | who-0216 „Kto częściej rozmawia ze zwierzętami jak z ludźmi?” | duplikat |
| 127 | who-0053 „Kto bardziej potrzebuje czasu tylko dla siebie?” | who-0213 „Kto częściej potrzebuje czasu w samotności?” | duplikat |
| 128 | who-0058 „Kto lepiej negocjuje ceny?” | who-0195 „Kto lepiej się targuje?” | duplikat |
| 129 | who-0065 „Kto lepiej składa pranie?” | who-0171 „Kto lepiej składa ubrania?” | duplikat |
| 130 | who-0083 „Kto prędzej założyłby profil z kotami dla tysięcy obserwujących?” | who-0181 „Kto prędzej prowadziłby w sieci konto swojego kota?” | duplikat |
| 131 | who-0088 „Kto prędzej zjadłby coś, co spadło na podłogę?” | who-0178 „Kto prędzej zjadłby coś z podłogi „bo zasada pięciu sekund”?” | duplikat |
| 132 | who-0092 „Kto pierwszy zaproponował wspólne mieszkanie albo nocowanie?” | who-0212 „Kto pierwszy zaproponował wspólne mieszkanie?” | duplikat |
| 133 | who-0107 „Kto szybciej wybacza?” | who-0186 „Kto łatwiej wybacza?” | duplikat |
| 134 | who-0115 „Kto częściej dzwoni do rodziny?” | who-0198 „Kto częściej dzwoni do rodziców?” | duplikat |
| 135 | whoright-0001 „Ala chce zostawiać naczynia do rana, Bartek chce zmywać od razu. :: Ala — zmęczenie wieczorem jest ważniejsze / Bartek — rano lepiej mieć czystą kuchnię” | whoright-0016 „Ola zostawia naczynia „do namoczenia” na noc, Kasia zmywa od razu. :: Ola — namaczanie to metoda / Kasia — rano nikt nie chce tego widzieć” | duplikat |
| 136 | wouldrather-0003 „Co wolisz? :: Zawsze mówić tylko rymem / Zawsze śpiewać zamiast mówić” | wouldrather-0073 „Co wolisz? :: Mówić tylko rymami przez dzień / Śpiewać każde zdanie przez godzinę” | duplikat |
| 137 | wouldrather-0008 „Co wolisz? :: Mieć ogon / Mieć skrzydła, ale tylko na 10 cm” | wouldrather-0074 „Co wolisz? :: Mieć ogon / Mieć skrzydła wielkości dłoni” | duplikat |
| 138 | wouldrather-0009 „Co wolisz? :: Przeżyć jeszcze raz pierwszą randkę / Zobaczyć nas za 10 lat” | wouldrather-0101 „Co wolisz? :: Przeżyć jeszcze raz naszą pierwszą randkę / Przeżyć jeszcze raz najlepszy wspólny wyjazd” | duplikat |
| 139 | wouldrather-0017 „Co wolisz? :: Zawsze 10 minut za wcześnie / Zawsze 10 minut za późno” | wouldrather-0065 „Co wolisz? :: Zawsze za wcześnie / Zawsze na ostatnią chwilę” | duplikat |
| 140 | wouldrather-0020 „Co wolisz? :: Liścik pod poduszką / Niespodziewaną wiadomość głosową” | wouldrather-0078 „Co wolisz? :: Liścik pod poduszką / Wiadomość w środku dnia” | duplikat |
| 141 | wouldrather-0023 „Co wolisz? :: Pobudka o 6 i cały dzień przed tobą / Spanie do 11” | wouldrather-0071 „Co wolisz? :: Wcześnie spać i wcześnie wstać / Późno spać i późno wstać” | duplikat |
| 142 | wouldrather-0024 „Co wolisz? :: Bolesną prawdę / Miłe przemilczenie” | wouldrather-0096 „Co wolisz? :: Usłyszeć bolesną prawdę / Nie wiedzieć” | duplikat |
| 143 | wouldrather-0027 „Co wolisz? :: Mieć głos jak lektor / Mieć śmiech jak z kreskówki” | wouldrather-0090 „Co wolisz? :: Mieć głos lektora z filmów / Mieć śmiech jak syrena alarmowa” | duplikat |
| 144 | wouldrather-0044 „Co wolisz? :: Duży dom daleko od miasta / Małe mieszkanie w centrum” | wouldrather-0069 „Co wolisz? :: Mieszkanie w centrum / Dom z ogrodem daleko” | duplikat |
| 145 | afterdark-0003 „Jak mam pytać, zanim spróbujemy czegoś nowego?” | afterdark-0019 „Jak chcesz rozmawiać o tym, co nam się podoba?” | podobne |
| 146 | afterdark-0014 „Jak mogę lepiej czytać twoje sygnały?” | afterdark-0019 „Jak chcesz rozmawiać o tym, co nam się podoba?” | podobne |
| 147 | auction-0007 „Ile minut drapania po plecach oferujesz?” | roulette-0002 „Nagroda: 5 minut drapania po plecach.” | podobne (automat) |
| 148 | challenge-0011 „Wyjdźcie na 15 minut bez telefonów.” | challenge-0024 „Przejdźcie razem 3000 kroków bez telefonu w ręku.” | podobne |
| 149 | challenge-0011 „Wyjdźcie na 15 minut bez telefonów.” | challenge-0035 „Wyjdźcie na 10 minut na zewnątrz i opiszcie trzy rzeczy, które widzicie.” | podobne |
| 150 | challenge-0012 „Zróbcie wspólne zdjęcie w nowym miejscu.” | challenge-0036 „Zróbcie razem selfie w miejscu, gdzie nigdy go nie robicie.” | podobne |
| 151 | challenge-0014 „Opowiedzcie sobie jedno wspomnienie z dzieciństwa.” | challenge-0038 „Opowiedzcie sobie o jednym marzeniu z dzieciństwa.” | podobne |
| 152 | challenge-0016 „Zróbcie listę pięciu miejsc, które chcecie odwiedzić.” | challenge-0031 „Napiszcie wspólnie listę 10 rzeczy, które chcecie zrobić w tym roku.” | podobne |
| 153 | challenge-0018 „Wymieńcie się trzema rzeczami, za które dziś jesteście wdzięczni.” | challenge30-0001 „Dzień 1: powiedzcie sobie, za co jesteście wdzięczni.” | podobne |
| 154 | challenge-0026 „Zatańczcie wolny taniec do jednej piosenki.” | challenge30-0016 „Dzień 16: tańczcie do jednej piosenki w kuchni.” | podobne |
| 155 | challenge-0031 „Napiszcie wspólnie listę 10 rzeczy, które chcecie zrobić w tym roku.” | challenge30-0021 „Dzień 21: zróbcie listę wspólnych marzeń.” | podobne |
| 156 | challenge30-0004 „Dzień 4: liścik z jednym zdaniem.” | challenge30-0012 „Dzień 12: napiszcie sobie po komplemencie na kartce.” | podobne |
| 157 | challenge30-0023 „Dzień 23: opowiedzcie, kto was ostatnio zainspirował.” | daily-0019 „Co ostatnio cię zainspirowało?” | podobne (automat) |
| 158 | compat-0003 „Liczba zwierząt w przyszłym domu :: Zero / Jedno / Dwa / Mini zoo” | compat-0058 „Zwierzę w domu :: Kot / Pies / Rybki / Żadne” | podobne |
| 159 | compat-0009 „Prezenty urodzinowe :: Niespodzianka / Lista życzeń / Przeżycie zamiast rzeczy” | compat-0047 „Prezenty na święta :: Ustalony limit / Bez limitu / Tylko robione samemu / Jedna wspólna rzecz” | podobne |
| 160 | compat-0009 „Prezenty urodzinowe :: Niespodzianka / Lista życzeń / Przeżycie zamiast rzeczy” | compat-0060 „Prezent na rocznicę :: Przeżycie / Rzecz / List / Nic, liczy się czas” | podobne |
| 161 | compat-0010 „Najlepszy moment na czułości :: Rano / W ciągu dnia / Wieczorem / Spontanicznie” | compat-0042 „Najlepsza forma czułości na co dzień :: Pocałunek na powitanie / Trzymanie za rękę / Przytulenie w kuchni / Masaż ramion” | podobne |
| 162 | compat-0012 „Gdzie za 10 lat? :: Tu, gdzie jesteśmy / Inne miasto / Inny kraj / Gdzie nas poniesie” | knowme-0053 „Za dziesięć lat chcę mieszkać… :: Tu, gdzie teraz / W większym mieście / Na wsi / Za granicą” | podobne |
| 163 | compat-0018 „Jak świętować rocznicę? :: Wyjazd / Kolacja / Prezent / Coś zupełnie nowego” | compat-0060 „Prezent na rocznicę :: Przeżycie / Rzecz / List / Nic, liczy się czas” | podobne |
| 164 | compat-0051 „Gdy coś mnie gryzie, wolę :: Powiedzieć od razu / Poczekać do wieczora / Napisać / Przespać się z tym” | knowme-0014 „Gdy coś mnie gryzie, zwykle… :: Mówię od razu / Czekam, aż ktoś zapyta / Najpierw przemyślę to w ciszy / Udaję, że wszystko gra” | podobne |
| 165 | compat-0057 „Ulubiony sposób na podróż :: Samolot / Pociąg / Samochód / Rower” | knowme-0046 „Mój ulubiony środek transportu… :: Rower / Pociąg / Samochód / Pieszo” | podobne |
| 166 | compat-0057 „Ulubiony sposób na podróż :: Samolot / Pociąg / Samochód / Rower” | ranking-0018 „Uszereguj sposoby na podróż :: Samolot / Pociąg / Samochód / Autokar / Prom” | podobne |
| 167 | compat-0057 „Ulubiony sposób na podróż :: Samolot / Pociąg / Samochód / Rower” | rapid-0036 „Szybko! :: Pociąg / Samolot” | podobne |
| 168 | daily-0003 „Jaki nasz wspólny moment z tego miesiąca zapamiętasz?” | daily-0059 „Który nasz wspólny wieczór był najlepszy w tym roku?” | podobne |
| 169 | daily-0003 „Jaki nasz wspólny moment z tego miesiąca zapamiętasz?” | daily-0118 „Jaki nasz moment z tego tygodnia chcesz zapamiętać?” | podobne |
| 170 | daily-0004 „Co chcesz razem robić w ten weekend?” | daily-0048 „Co chcesz zjeść razem w ten weekend?” | podobne (automat) |
| 171 | daily-0008 „Co dziś chodzi ci po głowie?” | daily-0010 „Jaka piosenka chodzi ci dziś po głowie?” | podobne (automat) |
| 172 | daily-0008 „Co dziś chodzi ci po głowie?” | daily-0033 „O czym dziś myślisz najczęściej?” | podobne |
| 173 | daily-0011 „Na co masz teraz największy apetyt?” | daily-0131 „Jakie jedzenie poprawi ci dziś humor?” | podobne |
| 174 | daily-0019 „Co ostatnio cię zainspirowało?” | daily-0106 „Co ostatnio cię zmotywowało?” | podobne |
| 175 | daily-0023 „Jakie słowo opisuje twój dzień?” | daily-0120 „Jakie słowo opisuje nas dzisiaj?” | podobne (automat) |
| 176 | daily-0024 „Kto z bliskich zasługuje dziś na wiadomość z podziękowaniem?” | daily-0136 „Komu dziś chcesz wysłać miłą wiadomość?” | podobne |
| 177 | daily-0027 „Co chcesz dziś usłyszeć ode mnie?” | daily-0087 „Jaki komplement chcesz dziś usłyszeć?” | podobne |
| 178 | daily-0048 „Co chcesz zjeść razem w ten weekend?” | daily-0121 „Co chcesz zrobić razem w ten weekend?” | podobne (automat) |
| 179 | daily-0049 „Kto dziś poprawił ci humor?” | daily-0131 „Jakie jedzenie poprawi ci dziś humor?” | podobne (automat) |
| 180 | daily-0058 „Jaka piosenka zawsze przypomina ci o mnie?” | truth-0048 „Jaka piosenka kojarzy ci się z nami?” | podobne |
| 181 | daily-0065 „Jaką nową tradycję możemy zacząć?” | truth-0037 „Jaką wspólną tradycję chcesz stworzyć?” | podobne |
| 182 | daily-0066 „Czego chcesz się nauczyć w najbliższych miesiącach?” | truth-0035 „Jakiej umiejętności chcesz się nauczyć w tym roku?” | podobne |
| 183 | daily-0103 „Jaką jedną rzecz chcesz jutro zrobić inaczej?” | makeup-0010 „Jaką jedną rzecz możemy zrobić jutro inaczej?” | podobne |
| 184 | daily-0146 „Za czym we mnie dziś tęsknisz?” | truth-0028 „Za czym tęsknisz z dzieciństwa?” | podobne (automat) |
| 185 | dare-0002 „Zrób drugiej połówce minutowy masaż dłoni.” | roulette-0023 „Zadanie: zrób drugiej połówce 2-minutowy masaż ramion.” | podobne (automat) |
| 186 | dare-0003 „Przez 30 sekund mów jak lektor filmowy.” | dare-0019 „Opowiedz o swoim dniu głosem prezentera wiadomości.” | podobne |
| 187 | dare-0010 „Zatańcz do pierwszej piosenki z losowej playlisty.” | dare-0014 „Pokaż swój najlepszy krok taneczny.” | podobne |
| 188 | dare-0010 „Zatańcz do pierwszej piosenki z losowej playlisty.” | dare-0024 „Pokaż swój najlepszy taniec z czasów szkolnych.” | podobne |
| 189 | dare-0011 „Narysuj portret drugiej połówki w 60 sekund z zamkniętymi oczami.” | dare-0029 „Zrób drugiej połówce szybki portret długopisem.” | podobne |
| 190 | dare-0014 „Pokaż swój najlepszy krok taneczny.” | dare-0024 „Pokaż swój najlepszy taniec z czasów szkolnych.” | podobne |
| 191 | dare-0025 „Wyszeptaj drugiej połówce trzy rzeczy, które w niej uwielbiasz.” | dare18-0002 „Wyszeptaj mi do ucha, co lubisz we mnie najbardziej.” | podobne |
| 192 | dates-0006 „Powtórka pierwszej randki” | telepathy-0003 „Pierwsza randka” | podobne |
| 193 | dates-0016 „Śniadanie o wschodzie słońca” | dates-0044 „Wschód słońca z termosem kawy” | podobne |
| 194 | dates-0020 „Kręgle” | dates-0053 „Kręgle albo bilard” | podobne |
| 195 | dates-0039 „Domowe spa: maseczki, herbata i spokojna muzyka” | dates-0086 „Spa dla dwojga” | podobne |
| 196 | desire-0001 „Wspólna kąpiel przy świecach” | desire-0025 „Kąpiel z pianą i winem albo herbatą” | podobne |
| 197 | desire-0016 „Gra w role” | desire-0026 „Przebieranki” | podobne |
| 198 | desire-0024 „Zdjęcia tylko dla nas dwojga” | desire-0045 „Wspólne zdjęcia przy świecach” | podobne |
| 199 | draw-0007 „Kanapa” | draw-0091 „Kanapa z kotem” | podobne |
| 200 | draw-0008 „Namiot” | draw-0040 „Namiot cyrkowy” | podobne |
| 201 | draw-0013 „Rakieta” | draw-0075 „Rakieta z kwiatów” | podobne |
| 202 | draw-0018 „Pociąg” | draw-0125 „Pociąg parowy” | podobne |
| 203 | draw-0067 „Śpiący kot na laptopie” | draw-0091 „Kanapa z kotem” | podobne |
| 204 | draw-0119 „Domek na drzewie” | wouldrather-0040 „Co wolisz? :: Domek na drzewie / Domek na plaży” | podobne (automat) |
| 205 | finish-0001 „Najbardziej doceniam w tobie, gdy…” | finish-0009 „Najbardziej podziwiam w tobie…” | podobne |
| 206 | finish-0005 „Nasz idealny leniwy dzień zaczyna się od…” | finish-0042 „Idealny poranek z tobą zaczyna się od…” | podobne |
| 207 | finish-0006 „Czuję się przy tobie bezpiecznie, bo…” | finish-0023 „Czuję się przy tobie spokojnie, kiedy…” | podobne |
| 208 | finish-0034 „Twoje zwierzęce wcielenie to…” | knowme-0015 „Moje zwierzęce alter ego to… :: Kot / Pies / Leniwiec / Wydra” | podobne |
| 209 | flags-0003 „Po kłótni ktoś znika na cały dzień bez słowa.” | flags-0022 „Ktoś milczy przez dwa dni zamiast powiedzieć, co jest nie tak.” | podobne |
| 210 | flags-0024 „Ktoś ogląda dalej wasz wspólny serial bez ciebie.” | whoright-0010 „Ewa chce oglądać serial razem odcinek po odcinku, Kuba ogląda dalej sam. :: Ewa — serial to wspólna rzecz / Kuba — nie można czekać tydzień” | podobne |
| 211 | flags-0030 „Ktoś każdego wieczoru pyta, jak minął ci dzień.” | flags-0064 „Ktoś nigdy nie pyta, jak minął twój dzień.” | podobne |
| 212 | food-0011 „Naleśniki” | food-0029 „Naleśniki z twarogiem” | podobne |
| 213 | food-0020 „Bowl z łososiem” | food-0049 „Bowl z warzywami i tofu” | podobne |
| 214 | food-0036 „Quesadilla” | food-0047 „Quesadilla z jalapeño” | podobne |
| 215 | forbidden-0001 „serio” | forbidden-0007 „naprawdę” | podobne |
| 216 | forbidden-0001 „serio” | forbidden-0025 „szczerze” | podobne |
| 217 | forbidden-0043 „może” | forbidden-0051 „chyba” | podobne |
| 218 | honest-0007 „Jaki moment z nami chcesz przeżyć jeszcze raz i dlaczego?” | truth-0045 „Jaki nasz wspólny dzień chcesz przeżyć jeszcze raz?” | podobne |
| 219 | honest-0010 „Co z twojego domu rodzinnego chcesz przenieść do naszego, a czego nie?” | truth-0038 „Jaką rzecz z domu rodzinnego chcesz powtórzyć u nas?” | podobne |
| 220 | knowme-0001 „Idealny poranek w weekend to… :: Długi sen / Śniadanie na mieście / Spacer albo sport / Kawa w łóżku” | knowme-0039 „Mój idealny dzień wolny zaczyna się od… :: Kawy / Treningu / Długiego snu / Śniadania na mieście” | podobne |
| 221 | knowme-0004 „Najbardziej czuję twoją miłość, gdy… :: Słyszę miłe słowa / Spędzamy czas razem / Dostaję drobny prezent / Ktoś mi pomaga / Jest bliskość fizyczna” | knowme-0051 „Najbardziej lubię, gdy okazujesz mi czułość przez… :: Słowa / Dotyk / Gesty / Czas” | podobne |
| 222 | knowme-0006 „Przy zmęczeniu najlepiej działa na mnie… :: Drzemka / Jedzenie / Cisza / Rozmowa” | knowme-0036 „Gdy jest mi źle, najbardziej pomaga… :: Rozmowa / Cisza / Ruch / Coś dobrego do jedzenia” | podobne |
| 223 | knowme-0012 „Za pięć lat najbardziej chcę… :: Mieszkać gdzie indziej / Rozwijać karierę / Mieć więcej czasu wolnego / Założyć rodzinę albo dom” | knowme-0054 „Moje następne wielkie marzenie to… :: Podróż / Dom / Nowa praca / Nowa pasja” | podobne |
| 224 | knowme-0013 „Najchętniej spędzam wolny wieczór… :: Na kanapie / Ze znajomymi / Na mieście / Na czymś kreatywnym” | knowme-0044 „W weekend najchętniej… :: Wyjechać / Spotkać ludzi / Zostać w domu / Nadrobić sprawy” | podobne |
| 225 | knowme-0030 „Moja ulubiona przekąska na wieczór :: Chipsy / Popcorn / Owoce / Czekolada” | ranking-0017 „Uszereguj przekąski na wieczór filmowy :: Popcorn / Chipsy / Czekolada / Owoce / Nachos” | podobne |
| 226 | makeup-0007 „Jaką zasadę ustalimy na następny raz?” | makeup-0010 „Jaką jedną rzecz możemy zrobić jutro inaczej?” | podobne |
| 227 | memorytest-0001 „Jakie jest ulubione danie drugiej połówki?” | memorytest-0004 „Jaki jest ulubiony kolor drugiej połówki?” | podobne (automat) |
| 228 | mission-0004 „Zanuć tę samą melodię co najmniej trzy razy.” | mission-0015 „Zanuć piosenkę z waszej pierwszej randki.” | podobne |
| 229 | mission-0005 „Zapytaj drugą połówkę o coś z dzieciństwa.” | mission-0011 „Zapytaj o ulubiony film z dzieciństwa, nie zdradzając misji.” | podobne |
| 230 | mission-0008 „Wspomnij przy drugiej połówce wasz pierwszy wspólny wyjazd.” | who-0095 „Kto częściej wspomina wasz pierwszy wspólny wyjazd?” | podobne (automat) |
| 231 | movies-0007 „Klasyk sprzed 1990” | movies-0054 „Klasyk czarno-biały” | podobne |
| 232 | movies-0018 „Serial kryminalny na jeden sezon” | movies-0053 „Serial kryminalny” | podobne |
| 233 | ranking-0002 „Ułóż od najważniejszego plany na najbliższe lata :: Podróże / Mieszkanie / Kariera / Zdrowie / Rodzina” | ranking-0013 „Uszereguj wartości na przyszłość :: Zdrowie / Wolność / Bezpieczeństwo / Przygoda / Rodzina” | podobne |
| 234 | rapid-0005 „Szybko! :: Rano / Wieczorem” | rapid-0028 „Szybko! :: Poranek / Popołudnie” | podobne |
| 235 | rapid-0017 „Szybko! :: Frytki / Ziemniaki puree” | rapid-0139 „Szybko! :: Frytki / Ziemniaki z wody” | podobne |
| 236 | rapid-0018 „Szybko! :: Ketchup / Majonez” | rapid-0138 „Szybko! :: Ketchup / Musztarda” | podobne |
| 237 | rapid-0022 „Szybko! :: Gotowanie / Sprzątanie” | wouldrather-0083 „Co wolisz? :: Gotować codziennie / Sprzątać codziennie” | podobne |
| 238 | rapid-0026 „Szybko! :: Pisanie / Dzwonienie” | rapid-0027 „Szybko! :: Wiadomość głosowa / Wiadomość tekstowa” | podobne |
| 239 | rapid-0026 „Szybko! :: Pisanie / Dzwonienie” | rapid-0147 „Szybko! :: Wiadomość tekstowa / Emoji” | podobne |
| 240 | rapid-0027 „Szybko! :: Wiadomość głosowa / Wiadomość tekstowa” | rapid-0147 „Szybko! :: Wiadomość tekstowa / Emoji” | podobne |
| 241 | rapid-0035 „Szybko! :: Dom na wsi / Mieszkanie w centrum” | rapid-0064 „Szybko! :: Miasto / Wieś” | podobne |
| 242 | rapid-0035 „Szybko! :: Dom na wsi / Mieszkanie w centrum” | rapid-0116 „Szybko! :: Domek w górach / Mieszkanie nad morzem” | podobne |
| 243 | rapid-0035 „Szybko! :: Dom na wsi / Mieszkanie w centrum” | rapid-0161 „Szybko! :: Dom z ogrodem / Mieszkanie z tarasem” | podobne |
| 244 | rapid-0045 „Szybko! :: Piraci / Ninja” | rapid-0153 „Szybko! :: Piraci / Kosmici” | podobne |
| 245 | rapid-0049 „Szybko! :: Dinozaury / Smoki” | rapid-0154 „Szybko! :: Smok / Jednorożec” | podobne |
| 246 | rapid-0073 „Szybko! :: Niedzielny obiad / Niedzielny brunch” | wouldrather-0013 „Co wolisz? :: Niedzielny obiad z rodziną / Niedzielny brunch ze znajomymi” | podobne |
| 247 | rapid-0074 „Szybko! :: Pierwsza randka / Pierwszy wyjazd” | telepathy-0003 „Pierwsza randka” | podobne (automat) |
| 248 | rapid-0074 „Szybko! :: Pierwsza randka / Pierwszy wyjazd” | twotruths-0017 „Temat: pierwsze randki” | podobne (automat) |
| 249 | rapid-0117 „Szybko! :: Podróż w przeszłość / Podróż w przyszłość o 100 lat” | wouldrather-0012 „Co wolisz? :: Podróż w czasie do przeszłości / Podróż w przyszłość” | podobne |
| 250 | rapid-0128 „Szybko! :: Pierwszy pocałunek / Pierwsze „kocham cię”” | telepathy-0070 „Pierwszy pocałunek” | podobne (automat) |
| 251 | rapid-0151 „Szybko! :: Wschód słońca / Zachód słońca” | telepathy-0106 „Zachód słońca” | podobne |
| 252 | rapid-0166 „Szybko! :: Podróż pociągiem przez kontynent / Rejs dookoła świata” | wouldrather-0042 „Co wolisz? :: Podróż pociągiem przez kontynent / Rejs przez ocean” | podobne |
| 253 | restaurants-0006 „Bar mleczny” | restaurants-0022 „Bar mleczny z deserami” | podobne |
| 254 | restaurants-0007 „Wegańska knajpka” | restaurants-0038 „Wegańska burgerownia” | podobne |
| 255 | restaurants-0007 „Wegańska knajpka” | restaurants-0039 „Bistro roślinne” | podobne |
| 256 | restaurants-0038 „Wegańska burgerownia” | restaurants-0039 „Bistro roślinne” | podobne |
| 257 | telepathy-0001 „Morze” | telepathy-0034 „Ocean” | podobne |
| 258 | telepathy-0001 „Morze” | telepathy-0069 „Morze Śródziemne” | podobne |
| 259 | telepathy-0005 „Wakacje” | telepathy-0040 „Wakacje nad jeziorem” | podobne |
| 260 | telepathy-0011 „Kawa” | telepathy-0118 „Kawiarnia” | podobne |
| 261 | telepathy-0013 „Pociąg” | telepathy-0113 „Pociąg nocny” | podobne |
| 262 | telepathy-0020 „Ogień” | telepathy-0100 „Ognisko” | podobne |
| 263 | telepathy-0028 „Las” | telepathy-0119 „Las sosnowy” | podobne |
| 264 | telepathy-0031 „Śnieg” | telepathy-0116 „Bałwan” | podobne |
| 265 | telepathy-0033 „Książka” | telepathy-0099 „Biblioteka” | podobne |
| 266 | telepathy-0035 „Kwiaty” | telepathy-0139 „Kwiaciarnia” | podobne |
| 267 | telepathy-0040 „Wakacje nad jeziorem” | telepathy-0103 „Jezioro” | podobne |
| 268 | telepathy-0056 „Gwiazdy” | telepathy-0167 „Nocne niebo” | podobne |
| 269 | telepathy-0057 „Jesień” | telepathy-0133 „Jesienne liście” | podobne |
| 270 | telepathy-0064 „Ciasto” | telepathy-0110 „Ciasteczka” | podobne |
| 271 | telepathy-0064 „Ciasto” | telepathy-0153 „Tort” | podobne |
| 272 | telepathy-0110 „Ciasteczka” | telepathy-0153 „Tort” | podobne |
| 273 | telepathy-0114 „Gry planszowe” | wouldrather-0011 „Co wolisz? :: Planszówki / Gry wideo” | podobne |
| 274 | truth-0001 „Jaka była twoja pierwsza myśl o mnie po naszym spotkaniu?” | truth-0007 „Jaki szczegół we mnie rzucił ci się w oczy jako pierwszy?” | podobne |
| 275 | truth-0001 „Jaka była twoja pierwsza myśl o mnie po naszym spotkaniu?” | truth-0059 „Co cię we mnie zaskoczyło w pierwszym miesiącu?” | podobne |
| 276 | truth-0006 „Jakie marzenie z dzieciństwa wciąż chcesz spełnić?” | truth-0061 „Jakie marzenie czeka u ciebie na później?” | podobne |
| 277 | truth-0011 „Jaką piosenkę śpiewasz, gdy nikt nie słyszy?” | truth-0069 „Jaką piosenkę znasz na pamięć, choć się tego wstydzisz?” | podobne |
| 278 | truth-0019 „Jaka decyzja z przeszłości najbardziej cię ukształtowała?” | truth-0063 „Jaka decyzja najbardziej zmieniła twoje życie?” | podobne |
| 279 | truth-0021 „O czym marzysz, ale boisz się powiedzieć na głos?” | truth18-0012 „O czym marzysz, ale to jeszcze nie padło?” | podobne |
| 280 | truth-0038 „Jaką rzecz z domu rodzinnego chcesz powtórzyć u nas?” | truth-0080 „Jaką wartość z domu rodzinnego cenisz najbardziej?” | podobne |
| 281 | whatwould-0003 „Znajdujesz 200 zł na chodniku. Co robisz? :: Szukam właściciela / Oddaję na cel charytatywny / Zostawiam / Kolacja we dwoje” | whatwould-0026 „Znajdujesz w kurtce zapomnianą gotówkę. Co robisz? :: Randka / Oszczędności / Prezent dla drugiej połówki / Dla siebie” | podobne |
| 282 | who-0009 „Kto lepiej dogaduje się z rodziną drugiej osoby?” | who-0197 „Kto jest bardziej lubiany przez rodzinę drugiej osoby?” | podobne |
| 283 | who-0010 „Kto pierwszy rzuciłby wszystko i wyjechał na rok?” | who-0102 „Kto pierwszy będzie chciał wyjechać na dłużej?” | podobne |
| 284 | who-0010 „Kto pierwszy rzuciłby wszystko i wyjechał na rok?” | who-0219 „Kto bardziej chce kiedyś zamieszkać za granicą?” | podobne |
| 285 | who-0014 „Kto częściej zapomina odpisać na wiadomość?” | who-0121 „Kto szybciej odpisuje na wiadomości?” | podobne |
| 286 | who-0015 „Kto częściej inicjuje przytulanie?” | who-0118 „Kto częściej zaczyna czułe gesty w ciągu dnia?” | podobne |
| 287 | who-0016 „Kto pierwszy będzie chciał psa?” | who-0060 „Kto pierwszy będzie chciał przeprowadzki?” | podobne (automat) |
| 288 | who-0017 „Kto lepiej gotuje?” | who-0163 „Kto lepiej gotuje makaron?” | podobne |
| 289 | who-0019 „Kto lepiej pamięta daty ważnych chwil?” | who-0203 „Kto lepiej pamięta naszą pierwszą rozmowę?” | podobne |
| 290 | who-0034 „Kto zrobił najlepsze wspólne zdjęcie?” | who-0093 „Kto zrobił pierwsze wspólne selfie?” | podobne |
| 291 | who-0034 „Kto zrobił najlepsze wspólne zdjęcie?” | who-0204 „Kto ma więcej naszych wspólnych zdjęć?” | podobne |
| 292 | who-0049 „Kto pierwszy zaproponował wspólny wyjazd?” | who-0212 „Kto pierwszy zaproponował wspólne mieszkanie?” | podobne (automat) |
| 293 | who-0052 „Kto częściej mówi do zwierząt jak do ludzi?” | who-0173 „Kto prędzej rozmawiałby z roślinami?” | podobne |
| 294 | who-0056 „Kto prędzej zgubiłby się we własnym mieście?” | who-0125 „Kto ma lepszy zmysł orientacji?” | podobne |
| 295 | who-0064 „Kto częściej szuka własnego telefonu?” | who-0160 „Kto częściej gubi klucze?” | podobne |
| 296 | who-0064 „Kto częściej szuka własnego telefonu?” | who-0182 „Kto prędzej zgubiłby telefon, trzymając go w ręce?” | podobne |
| 297 | who-0093 „Kto zrobił pierwsze wspólne selfie?” | who-0204 „Kto ma więcej naszych wspólnych zdjęć?” | podobne |
| 298 | who-0102 „Kto pierwszy będzie chciał wyjechać na dłużej?” | who-0219 „Kto bardziej chce kiedyś zamieszkać za granicą?” | podobne |
| 299 | who-0106 „Kto bardziej boi się zmian?” | who-0187 „Kto lepiej radzi sobie ze zmianą?” | podobne |
| 300 | who-0109 „Kto lepiej wie, kiedy drugiej osobie potrzeba ciszy?” | who-0209 „Kto szybciej zauważa, że coś jest nie tak?” | podobne |
| 301 | who-0116 „Kto lepiej pamięta urodziny w rodzinie?” | who-0169 „Kto lepiej pamięta urodziny znajomych?” | podobne |
| 302 | who-0173 „Kto prędzej rozmawiałby z roślinami?” | who-0216 „Kto częściej rozmawia ze zwierzętami jak z ludźmi?” | podobne |
| 303 | wouldrather-0009 „Co wolisz? :: Przeżyć jeszcze raz pierwszą randkę / Zobaczyć nas za 10 lat” | wouldrather-0057 „Co wolisz? :: Wrócić do miejsca pierwszej randki / Odkryć zupełnie nowe miejsce” | podobne |
| 304 | wouldrather-0012 „Co wolisz? :: Podróż w czasie do przeszłości / Podróż w przyszłość” | wouldrather-0018 „Co wolisz? :: Wiedzieć wszystko o przyszłości / Nie wiedzieć nic i dać się zaskoczyć” | podobne |
| 305 | wouldrather-0012 „Co wolisz? :: Podróż w czasie do przeszłości / Podróż w przyszłość” | wouldrather-0086 „Co wolisz? :: Wiedzieć wszystko o przeszłości / Zobaczyć jeden dzień z przyszłości” | podobne |
| 306 | wouldrather-0014 „Co wolisz? :: Rozumieć zwierzęta / Mówić każdym językiem świata” | wouldrather-0076 „Co wolisz? :: Rozumieć koty / Rozumieć dzieci w wieku dwóch lat” | podobne |
| 307 | wouldrather-0018 „Co wolisz? :: Wiedzieć wszystko o przyszłości / Nie wiedzieć nic i dać się zaskoczyć” | wouldrather-0086 „Co wolisz? :: Wiedzieć wszystko o przeszłości / Zobaczyć jeden dzień z przyszłości” | podobne |
| 308 | wouldrather-0025 „Co wolisz? :: Czkawkę przez tydzień / Kichanie co godzinę” | wouldrather-0075 „Co wolisz? :: Zawsze mieć czkawkę na randce / Zawsze kichać przy zdjęciu” | podobne |
| 309 | wouldrather-0048 „Co wolisz? :: Odłożyć na wymarzoną podróż / Kupić coś trwałego do domu” | wouldrather-0081 „Co wolisz? :: Oszczędzać na dom / Wydawać na podróże” | podobne |
| 310 | wouldrather-0049 „Co wolisz? :: Prezenty-niespodzianki / Prezenty z listy życzeń” | wouldrather-0068 „Co wolisz? :: Jeden ogromny prezent / Wiele małych niespodzianek” | podobne |
| 311 | wouldrather-0050 „Co wolisz? :: Masaż od ciebie / Wspólna kąpiel” | wouldrather-0097 „Co wolisz? :: Wspólna kąpiel / Wspólne gotowanie w samej bieliźnie” | podobne |

---

## 11. Ocena ogólna

| Obszar | Ocena | Uzasadnienie |
|---|---:|---|
| Koncepcja i tożsamość | 8 | Wyraźny charakter (rysowane oczy, kolorystyka, ton), dobry miks gier i codziennych rytuałów |
| Rdzeń rozgrywki | 7 | Działa, tajność i synchronizacja dopracowane |
| Treść | 5,5 | Poprawna, ale przeciętna; duplikaty; 18+ za słabe |
| UX/UI | 6,5 | Spójne i nie wygląda „AI-owo”, ale błędy na małym ekranie i brak układu tabletowego |
| Technologia | 7 | Testy, lint i typy klienta zielone; mypy czerwony; offline web |
| Monetyzacja | 2 | Brak zakupów w sklepach, cztery obejścia limitu |
| Gotowość produkcyjna | 2 | Brak logowania i zakupów w produkcji, niezweryfikowane urządzenia |
| **Ogółem** | **5,5** | Dobry produkt w budowie, nie wersja premierowa |

---

## 12. Lista poprawek według priorytetu

**P0 — blokery premiery**
1. B-01: wysyłka kodów e-mail (dostawca + szablon) albo klucze Apple/Google w produkcji.
2. B-02: adapter App Store Server API + Google Play Developer API, StoreKit/Play Billing w kliencie, prawdziwe przywracanie, webhooki z weryfikacją podpisu (zamiast P-04).
3. B-03: liczenie rundy i XP w `engine.action()` dla truthdare/roulette (wspólna funkcja z `_reveal`).
4. B-04: liczyć rundę przy pierwszym wyświetleniu karty (lub pominięcie jako zużycie po np. 2 darmowych pominięciach dziennie).
5. B-05: kontrola limitu przy otwieraniu pierwszej rundy i maks. 1 aktywna sesja na parę bez Premium.
6. P-01/P-02: `env="prod"` jako wartość domyślna albo twarde wymaganie `BZ_ENV`; asercja `media_secret` w produkcji.
7. Test na fizycznych urządzeniach iOS i Android (build, widżety, push, haptyka, offline, VoiceOver/TalkBack).

**P1 — przed premierą**
8. Rozbudowa 18+ (rozdz. 6.1) i przeniesienie romantycznych kart do zwykłych talii.
9. L-01 (rapid-0088), L-02 (przeprojektować Test pamięci: jedna osoba odpowiada o sobie, druga zgaduje; usunąć wspólne fakty), L-05, L-06 (reguła Licytacji), L-08, L-09.
10. Wymiana 152 kart z oceną ≤ 4 i scalenie duplikatów z rozdz. 10.3.
11. Powiększenie małych talii (loyalty, whoright, honest, ranking, auction, afterdark) do ≥ 3 maksymalnych sesji.
12. L-03: `CardHistory` zapisywać przy odkryciu, nie przy tworzeniu sesji.
13. U-01…U-03 (mały ekran), U-08.
14. P-03: rate limiting logowania.

**P2 — po premierze lub przy okazji**
15. U-04 układ tabletowy (maks. szerokość treści, siatka 3–4 kolumny).
16. T-01 mypy do zera i do CI; T-02 obsługa błędu ładowania modułu w web (error boundary + „odśwież”); T-03 zrzuty e2e do katalogu tymczasowego; T-04.
17. L-07 (Szybka gra z timerem dla kart rapid), U-05…U-07.
18. Przegląd tłumaczeń karta po karcie (5 języków) i ujednolicenie wariantu PT (P-07).
19. Formy rodzajowe zależne od profilu zamiast neutralnych łamańców.

---

## 13. Liczby końcowe

- **Liczba wszystkich kart bazowych w bazie: 2007** (34 talie; każda w 6 językach = 12 042 wersji językowych).
- **Przeanalizowano karta po karcie: 2007 z 2007 kart w języku polskim (100%).**
- Tłumaczenia EN/DE/ES/PT/FR: sprawdzone automatycznie (komplet, brak pustych pól), **nie przeanalizowane karta po karcie**.
- **Audyt treści PL jest kompletny. Audyt całości NIE jest kompletny**: nie zweryfikowano urządzeń fizycznych, buildów natywnych, prawdziwych zakupów, push ani 5 wersji językowych treści.

---

## Załącznik A. Pełna tabela kart (2007)

Kolumny: ID | Oryginalna treść (PL; po „::” opcje, po „¦¦” pytanie do rozmowy; znak ¦ zastępuje | w tabeli markdown) | Ocena | Problem | Proponowana zmiana. Puste „Problem” = brak uwag (ocena bazowa talii, patrz rozdz. 1).


| ID | Oryginalna treść | Ocena | Problem | Proponowana zmiana |
|---|---|---:|---|---|
| afterdark-0001 | Kiedy najmocniej czujesz, że cię pragnę? | 8 |  |  |
| afterdark-0002 | Jaki nasz wspólny moment wspominasz najczęściej, gdy myślisz o bliskości? | 7 |  |  |
| afterdark-0003 | Jak mam pytać, zanim spróbujemy czegoś nowego? | 8 |  |  |
| afterdark-0004 | Jaki komplement na temat twojego ciała chcesz słyszeć częściej? | 8 |  |  |
| afterdark-0005 | Jaka atmosfera najbardziej cię nastraja: muzyka, światło, zapach — co dokładnie? | 7 |  |  |
| afterdark-0006 | Jaki sygnał oznacza dla ciebie „zwolnijmy” albo „stop”? ¦¦ Ustalcie słowo, które zawsze działa. | 8 | duplikat znaczeniowy afterdark-0034 i truth18-0014 |  |
| afterdark-0007 | Co sprawia, że wieczór we dwoje jest dla ciebie wyjątkowy? | 4 | nie jest 18+, pytanie o zwykły wieczór | „Co sprawia, że wieczór we dwoje kończy się w sypialni?” |
| afterdark-0008 | Jakie uwodzenie najbardziej na ciebie działa? | 7 |  |  |
| afterdark-0009 | Jaki jest twój ulubiony rodzaj pocałunku? | 6 |  |  |
| afterdark-0010 | Czego chcesz razem spróbować — bez presji? | 7 |  |  |
| afterdark-0011 | Jakie wspomnienie z nami rozgrzewa cię do dziś? | 8 |  |  |
| afterdark-0012 | Co jest dla ciebie ważniejsze: spontaniczność czy planowanie bliskości? | 7 |  |  |
| afterdark-0013 | Jaki gest w ciągu dnia nastraja cię na wieczór? | 8 |  |  |
| afterdark-0014 | Jak mogę lepiej czytać twoje sygnały? | 7 |  |  |
| afterdark-0015 | Co pomaga ci się rozluźnić po ciężkim dniu, zanim pojawi się bliskość? | 5 | bardziej o odpoczynku niż o intymności |  |
| afterdark-0016 | Gdzie poza domem marzy ci się nasza romantyczna noc? | 7 |  |  |
| afterdark-0017 | Jaka muzyka najlepiej buduje nastrój? | 4 | duplikat afterdark-0027 (muzyka); nie 18+ | Usunąć |
| afterdark-0018 | Co znaczy dla ciebie „czuć się bezpiecznie” w intymności? | 7 |  |  |
| afterdark-0019 | Jak chcesz rozmawiać o tym, co nam się podoba? | 6 | bliskie afterdark-0003/0014 (rozmowa o upodobaniach) |  |
| afterdark-0020 | Który zmysł jest dla ciebie najważniejszy w bliskości? | 7 |  |  |
| afterdark-0021 | Jaki prezent mógłby rozpocząć nasz wyjątkowy wieczór? | 5 |  |  |
| afterdark-0022 | Co lubisz robić zaraz po? | 7 |  |  |
| afterdark-0023 | Kiedy ostatnio coś cię między nami zaskoczyło pozytywnie? | 4 | nie jest 18+; ogólne | „Co ostatnio zaskoczyło cię w łóżku — pozytywnie?” |
| afterdark-0024 | Jak wyglądałby nasz leniwy poranek idealny? | 4 | nie 18+ — leniwy poranek | „Jak wyglądałby nasz idealny poranek, z którego nie wychodzimy z łóżka?” |
| afterdark-0025 | Jakie słowo ode mnie najbardziej cię rozgrzewa? | 8 |  |  |
| afterdark-0026 | Gdzie najbardziej lubisz pocałunki? | 7 |  |  |
| afterdark-0027 | Jaka muzyka pasuje do naszego wieczoru we dwoje? | 5 | nie 18+; bliskie afterdark-0017 |  |
| afterdark-0028 | Co sprawia, że czujesz się przy mnie najbardziej atrakcyjnie? | 7 |  |  |
| afterdark-0029 | O czym lubisz słyszeć szeptem? | 7 |  |  |
| afterdark-0030 | Jaki zapach kojarzy ci się z naszą bliskością? | 6 | duplikat dosłowny truth18-0010 |  |
| afterdark-0031 | Co lubisz, kiedy dzieje się wolniej? | 6 | mętne sformułowanie |  |
| afterdark-0032 | Jak dajesz mi znać, że masz ochotę na bliskość? | 8 |  |  |
| afterdark-0033 | Jakie pytanie o ochotę brzmi dla ciebie najlepiej? | 7 |  |  |
| afterdark-0034 | Jakie słowo-stop chcesz mieć na każdą okazję? | 5 | duplikat afterdark-0006 i truth18-0014 | Usunąć |
| auction-0001 | Ile minut masażu stóp oferujesz? | 5 | duplikat auction-0017 | Usunąć 0017 albo zmienić na „masaż pleców” |
| auction-0002 | Przez ile dni przejmujesz zmywanie? | 7 |  |  |
| auction-0003 | Ile komplementów powiesz dziś bez powtórzeń? | 8 |  |  |
| auction-0004 | Ile śniadań do łóżka obiecujesz w tym miesiącu? | 7 |  |  |
| auction-0005 | Ile wieczorów wybierania filmu oddajesz? | 7 | kategoria humor przy obowiązku |  |
| auction-0006 | Ile dni wynoszenia śmieci bierzesz na siebie? | 5 | duplikat znaczeniowy auction-0019 (śmieci); kategoria humor |  |
| auction-0007 | Ile minut drapania po plecach oferujesz? | 7 |  |  |
| auction-0008 | Ile kaw do łóżka obiecujesz w tym tygodniu? | 5 | duplikat znaczeniowy auction-0016 (kawa) |  |
| auction-0009 | Ile poranków bez budzika dla drugiej osoby załatwiasz? | 5 | niejasne („poranków bez budzika … załatwiasz”) | „Ile razy wstaniesz pierwszy/a, żeby druga połówka mogła pospać?” → neutralnie: „Ile poranków dasz drugiej połówce pospać dłużej?” |
| auction-0010 | Ile piosenek zaśpiewasz na życzenie? | 8 |  |  |
| auction-0011 | Ile minut czytania na głos przed snem oferujesz? | 7 |  |  |
| auction-0012 | Ile razy w tym miesiącu ugotujesz ulubione danie drugiej połówki? | 7 |  |  |
| auction-0013 | Ile wiadomości z komplementem wyślesz jutro? | 6 |  |  |
| auction-0014 | Ile spacerów w tym tygodniu zaproponujesz? | 6 |  |  |
| auction-0015 | Ile dni ścielenia łóżka bierzesz na siebie? | 6 |  |  |
| auction-0016 | Ile porannych kaw zrobisz drugiej połówce w tym tygodniu? | 6 |  |  |
| auction-0017 | Ile minut masażu stóp oferujesz dziś wieczorem? | 3 | duplikat auction-0001 | Usunąć |
| auction-0018 | Ile wieczorów bez telefonu wytrzymasz w tym miesiącu? | 6 |  |  |
| auction-0019 | Ile razy w tym tygodniu wyniesiesz śmieci bez przypominania? | 4 | duplikat auction-0006 | Usunąć |
| auction-0020 | Ile nowych przepisów wypróbujesz w tym miesiącu? | 6 |  |  |
| challenge-0001 | Wyślijcie sobie zdjęcie tego, co teraz widzicie. | 7 |  |  |
| challenge-0002 | Przytulcie się przez pełne 20 sekund. | 8 |  |  |
| challenge-0003 | Powiedzcie sobie jedną rzecz, którą w sobie podziwiacie. | 7 | duplikat challenge-0037 |  |
| challenge-0004 | Wymyślcie sobie nowe, głupie przezwisko na dziś. | 7 |  |  |
| challenge-0005 | Zjedzcie dziś posiłek bez telefonów. | 7 |  |  |
| challenge-0006 | Znajdźcie najstarsze wspólne zdjęcie i opowiedzcie jego historię. | 8 |  |  |
| challenge-0007 | Zróbcie razem 10-minutowe rozciąganie. | 6 | duplikat challenge-0033 |  |
| challenge-0008 | Wyślijcie sobie piosenkę, która opisuje dzisiejszy humor. | 6 | duplikat challenge-0020 |  |
| challenge-0009 | Ugotujcie coś z trzech składników, które już macie. | 7 | duplikat challenge-0032 |  |
| challenge-0010 | Napiszcie po jednym zdaniu o tym, co was dziś ucieszyło. | 6 |  |  |
| challenge-0011 | Wyjdźcie na 15 minut bez telefonów. | 6 | bliskie challenge-0024/0035 |  |
| challenge-0012 | Zróbcie wspólne zdjęcie w nowym miejscu. | 6 | bliskie challenge-0036 |  |
| challenge-0013 | Ustalcie jedną wspólną rzecz do zrobienia w weekend. | 6 |  |  |
| challenge-0014 | Opowiedzcie sobie jedno wspomnienie z dzieciństwa. | 6 | bliskie challenge-0038 |  |
| challenge-0015 | Posprzątajcie razem jedną szufladę. | 4 | nudne — obowiązek domowy | „Wyrzućcie razem pięć niepotrzebnych rzeczy i opowiedzcie, skąd je macie” |
| challenge-0016 | Zróbcie listę pięciu miejsc, które chcecie odwiedzić. | 6 | bliskie challenge-0031 |  |
| challenge-0017 | Zróbcie razem 10 przysiadów i przybijcie piątkę. | 5 |  |  |
| challenge-0018 | Wymieńcie się trzema rzeczami, za które dziś jesteście wdzięczni. | 6 |  |  |
| challenge-0019 | Zaplanujcie jeden posiłek na jutro razem. | 5 |  |  |
| challenge-0020 | Wyślijcie sobie piosenkę, która opisuje wasz dzień. | 4 | duplikat challenge-0008 | Usunąć |
| challenge-0022 | Zróbcie sobie nawzajem herbatę albo kawę bez pytania o szczegóły. | 7 |  |  |
| challenge-0023 | Wybierzcie razem jedno zdjęcie do wydrukowania. | 7 |  |  |
| challenge-0024 | Przejdźcie razem 3000 kroków bez telefonu w ręku. | 6 |  |  |
| challenge-0025 | Patrzcie sobie w oczy przez minutę bez słów. | 8 |  |  |
| challenge-0026 | Zatańczcie wolny taniec do jednej piosenki. | 8 |  |  |
| challenge-0027 | Narysujcie swoje portrety lewą ręką w minutę. | 8 |  |  |
| challenge-0028 | Zróbcie razem zdjęcie z najdziwniejszymi minami. | 7 |  |  |
| challenge-0029 | Opowiedzcie wspólnie bajkę, dodając po jednym zdaniu. | 8 |  |  |
| challenge-0030 | Wymieńcie się telefonami na 5 minut i wybierzcie sobie nawzajem tapetę. | 8 |  |  |
| challenge-0031 | Napiszcie wspólnie listę 10 rzeczy, które chcecie zrobić w tym roku. | 6 |  |  |
| challenge-0032 | Ugotujcie coś tylko z tego, co jest w szafce. | 4 | duplikat challenge-0009 | Usunąć |
| challenge-0033 | Zróbcie razem 5 minut rozciągania. | 4 | duplikat challenge-0007 | Usunąć |
| challenge-0034 | Każde z was poleca drugiemu jeden odcinek podcastu. | 6 |  |  |
| challenge-0035 | Wyjdźcie na 10 minut na zewnątrz i opiszcie trzy rzeczy, które widzicie. | 6 |  |  |
| challenge-0036 | Zróbcie razem selfie w miejscu, gdzie nigdy go nie robicie. | 5 | bliskie challenge-0012 | Usunąć |
| challenge-0037 | Powiedzcie sobie po jednej rzeczy, którą w sobie nawzajem podziwiacie. | 4 | duplikat challenge-0003 | Usunąć |
| challenge-0038 | Opowiedzcie sobie o jednym marzeniu z dzieciństwa. | 7 |  |  |
| challenge-0039 | Napiszcie po jednym zdaniu, jak chcecie się dziś czuć. | 7 |  |  |
| challenge-0040 | Mówcie do siebie przez 5 minut w stylu prognozy pogody. | 7 |  |  |
| challenge-0041 | Zagrajcie w kalambury z tytułami piosenek. | 8 |  |  |
| challenge-0042 | Stwórzcie razem okrzyk bojowy waszej pary. | 8 |  |  |
| challenge30-0001 | Dzień 1: powiedzcie sobie, za co jesteście wdzięczni. | 6 | bliskie challenge-0018 |  |
| challenge30-0002 | Dzień 2: 10 minut spaceru razem. | 5 | bliskie challenge30-0020 |  |
| challenge30-0003 | Dzień 3: wyślijcie sobie najgłupsze zdjęcie z galerii. | 7 |  |  |
| challenge30-0004 | Dzień 4: liścik z jednym zdaniem. | 5 | za krótkie — „liścik z jednym zdaniem”: do kogo, o czym? | „Dzień 4: zostawcie sobie liścik z jednym zdaniem, za co się kochacie.” |
| challenge30-0005 | Dzień 5: zapytajcie się o największe marzenie. | 7 |  |  |
| challenge30-0006 | Dzień 6: zjedzcie razem śniadanie bez pośpiechu. | 7 |  |  |
| challenge30-0007 | Dzień 7: wymieńcie trzy rzeczy, które ułatwiają wam tydzień. | 6 |  |  |
| challenge30-0008 | Dzień 8: zróbcie playlistę na wspólną podróż. | 7 |  |  |
| challenge30-0009 | Dzień 9: zapytajcie się nawzajem, czego się teraz uczycie. | 7 |  |  |
| challenge30-0010 | Dzień 10: przytulcie się przed wyjściem z domu. | 6 |  |  |
| challenge30-0011 | Dzień 11: ugotujcie danie z kraju, którego nie znacie. | 8 |  |  |
| challenge30-0012 | Dzień 12: napiszcie sobie po komplemencie na kartce. | 6 | bliskie challenge30-0004 |  |
| challenge30-0013 | Dzień 13: wieczór bez ekranów przez godzinę. | 6 |  |  |
| challenge30-0014 | Dzień 14: wspomnijcie najlepszy dzień tego roku. | 6 |  |  |
| challenge30-0015 | Dzień 15: zróbcie coś miłego dla kogoś trzeciego. | 7 |  |  |
| challenge30-0016 | Dzień 16: tańczcie do jednej piosenki w kuchni. | 8 | bliskie challenge-0026 |  |
| challenge30-0017 | Dzień 17: zaplanujcie mini wyjazd, nawet na jedną noc. | 7 |  |  |
| challenge30-0018 | Dzień 18: powiedzcie, czego potrzebujecie w tym tygodniu. | 7 |  |  |
| challenge30-0019 | Dzień 19: obejrzyjcie zdjęcia z początków związku. | 7 |  |  |
| challenge30-0020 | Dzień 20: wspólny spacer o zachodzie słońca. | 4 | duplikat challenge30-0002 (spacer) i dates-0002 | Zastąpić: „Dzień 20: zróbcie razem coś, czego żadne z was jeszcze nie robiło.” |
| challenge30-0021 | Dzień 21: zróbcie listę wspólnych marzeń. | 6 | bliskie challenge-0031 |  |
| challenge30-0022 | Dzień 22: niech każde przygotuje drugiemu niespodziankę za mniej niż 20 zł. | 8 |  |  |
| challenge30-0023 | Dzień 23: opowiedzcie, kto was ostatnio zainspirował. | 7 |  |  |
| challenge30-0024 | Dzień 24: zróbcie razem porządek w jednym kącie domu. | 5 | obowiązek domowy |  |
| challenge30-0025 | Dzień 25: posłuchajcie albumu od początku do końca. | 7 |  |  |
| challenge30-0026 | Dzień 26: zapytajcie się nawzajem o najlepszą radę w życiu. | 7 |  |  |
| challenge30-0027 | Dzień 27: wspólne gotowanie deseru. | 7 |  |  |
| challenge30-0028 | Dzień 28: napiszcie list do siebie za rok. | 8 |  |  |
| challenge30-0029 | Dzień 29: powiedzcie, co najbardziej doceniacie po tym miesiącu. | 8 |  |  |
| challenge30-0030 | Dzień 30: świętujcie — wybierzcie ulubione zadanie i powtórzcie je. | 7 |  |  |
| compat-0001 | Idealna niedziela :: W łóżku / Na wycieczce / Na mieście / Z rodziną | 6 | duplikat znaczeniowy compat-0021 |  |
| compat-0002 | Wspólne pieniądze to przede wszystkim… :: Bezpieczeństwo / Wolność / Przyjemności / Plany na przyszłość | 8 |  |  |
| compat-0003 | Liczba zwierząt w przyszłym domu :: Zero / Jedno / Dwa / Mini zoo | 6 | bliskie compat-0058 |  |
| compat-0004 | Temperatura w sypialni :: Chłodno / Średnio / Ciepło | 7 |  |  |
| compat-0005 | Najlepszy gatunek filmu na wspólny wieczór :: Komedia / Horror / Romans / Dokument | 6 |  |  |
| compat-0006 | Jak często odwiedzamy rodzinę? :: Co tydzień / Co miesiąc / Na święta / Kiedy wyjdzie | 8 |  |  |
| compat-0007 | Wymarzony styl domu :: Minimalizm / Przytulny chaos / Industrialny / Boho z roślinami | 6 |  |  |
| compat-0008 | Najlepszy sposób na rozwiązanie sporu :: Rozmowa / List / Spacer razem / Przerwa i powrót | 7 |  |  |
| compat-0009 | Prezenty urodzinowe :: Niespodzianka / Lista życzeń / Przeżycie zamiast rzeczy | 6 | bliskie compat-0047/0060 |  |
| compat-0010 | Najlepszy moment na czułości :: Rano / W ciągu dnia / Wieczorem / Spontanicznie | 6 | bliskie compat-0042 |  |
| compat-0011 | Porządek w domu :: Wszystko na swoim miejscu / Kontrolowany bałagan / Sprzątamy raz w tygodniu | 7 |  |  |
| compat-0012 | Gdzie za 10 lat? :: Tu, gdzie jesteśmy / Inne miasto / Inny kraj / Gdzie nas poniesie | 7 | bliskie knowme-0053 |  |
| compat-0013 | Idealny piątkowy wieczór :: Kanapa i film / Wyjście ze znajomymi / Kolacja we dwoje / Wcześnie spać | 6 |  |  |
| compat-0014 | Kto gotuje w tygodniu? :: Na zmianę / Kto wraca pierwszy / Gotujemy razem / Zamawiamy | 7 |  |  |
| compat-0015 | Ile czasu dla siebie potrzebujesz w tygodniu? :: Prawie wcale / Jeden wieczór / Kilka godzin dziennie / Cały dzień | 8 |  |  |
| compat-0016 | Wakacje to przede wszystkim… :: Odpoczynek / Zwiedzanie / Przygoda / Jedzenie | 6 |  |  |
| compat-0017 | Telefon przy wspólnym posiłku :: Odkładamy zawsze / Tylko w ważnych sprawach / Bez reguł | 7 |  |  |
| compat-0018 | Jak świętować rocznicę? :: Wyjazd / Kolacja / Prezent / Coś zupełnie nowego | 6 | bliskie compat-0060 (rocznica) |  |
| compat-0019 | Muzyka w domu :: Cały czas / Przy gotowaniu / Rzadko / Tylko słuchawki | 6 |  |  |
| compat-0020 | Goście w domu :: Często i spontanicznie / Raz w miesiącu / Tylko zaplanowani / Rzadko | 7 |  |  |
| compat-0021 | Najlepszy sposób na niedzielę :: Natura / Kultura / Sport / Nic nie robić | 5 | duplikat compat-0001 | Usunąć |
| compat-0022 | Pora snu w tygodniu :: Przed 22 / 22–23 / Po północy | 7 |  |  |
| compat-0023 | Duży zakup bez rozmowy jest okej do… :: Małej kwoty / Średniej kwoty / Zawsze rozmawiamy | 8 |  |  |
| compat-0024 | Oszczędzamy na… :: Podróże / Mieszkanie / Poduszkę bezpieczeństwa / Przyjemności | 7 |  |  |
| compat-0025 | Rachunek na randce :: Na pół / Na zmianę / Kto zaprasza, ten płaci | 8 |  |  |
| compat-0027 | Rodzinne tradycje :: Kontynuujemy wszystkie / Wybieramy niektóre / Tworzymy własne | 7 |  |  |
| compat-0028 | Dzieci w przyszłości :: Tak / Może / Raczej nie / Jeszcze nie wiem | 4 | opcje „Może” i „Jeszcze nie wiem” znaczą praktycznie to samo — zgodność zależy od przypadku | „…:: Tak / Raczej tak / Raczej nie / Nie / Jeszcze nie wiem” albo usunąć „Może” |
| compat-0029 | Praca zdalna czy biuro? :: Tylko zdalnie / Hybrydowo / Biuro | 6 |  |  |
| compat-0030 | Ślub to dla mnie… :: Ważny / Opcjonalny / Niepotrzebny | 7 |  |  |
| compat-0031 | Najlepszy sposób na pojednanie :: Rozmowa / Przytulenie / Wspólny spacer / Żart | 5 | duplikat znaczeniowy compat-0008 | Usunąć |
| compat-0032 | Okazywanie czułości publicznie :: Jak najwięcej / Trochę / Raczej w domu | 7 |  |  |
| compat-0033 | Pierwsza rzecz po przebudzeniu :: Telefon / Kawa / Prysznic / Przytulas | 7 |  |  |
| compat-0034 | Zakupy spożywcze :: Raz w tygodniu z listą / Codziennie po trochu / Online / Kto ma czas | 6 |  |  |
| compat-0035 | Pościel :: Jedna duża kołdra / Dwie osobne / Zależy od pory roku | 8 |  |  |
| compat-0036 | Wspólny kalendarz :: Tak, wszystko w nim / Tylko ważne rzeczy / Nie potrzebujemy | 7 |  |  |
| compat-0037 | Gotowanie razem :: Uwielbiam / Czasem / Wolę, gdy jedno gotuje | 6 |  |  |
| compat-0038 | Sprzątanie :: Razem w sobotę / Każde swoje strefy / Na bieżąco / Pomoc z zewnątrz | 7 |  |  |
| compat-0039 | Na bezludną wyspę bierzemy :: Nóż / Gitarę / Zapas przekąsek / Ładowarkę | 7 |  |  |
| compat-0040 | Nasze wspólne zwierzę totemiczne :: Wydra / Leniwiec / Lis / Pingwin | 6 |  |  |
| compat-0041 | Kto prowadzi w grze planszowej :: Strateg / Szczęściarz / Ten, kto czyta instrukcję / Nikt, kłócimy się | 6 | opcja „Ten, kto czyta instrukcję” — forma męska |  |
| compat-0042 | Najlepsza forma czułości na co dzień :: Pocałunek na powitanie / Trzymanie za rękę / Przytulenie w kuchni / Masaż ramion | 6 |  |  |
| compat-0043 | Randka raz na :: Tydzień / Dwa tygodnie / Miesiąc / Kiedy się da | 7 |  |  |
| compat-0044 | Przeprowadzka za granicę :: Chętnie / Na chwilę / Raczej nie | 7 |  |  |
| compat-0045 | Samochód w przyszłości :: Własny / Na minuty / Rower wystarczy | 5 | „Na minuty” — niezrozumiałe bez kontekstu | „Car sharing” |
| compat-0046 | Emerytura marzeń :: Nad morzem / W górach / W mieście / W podróży | 4 | emerytura — mało angażujące dla grupy docelowej |  |
| compat-0047 | Prezenty na święta :: Ustalony limit / Bez limitu / Tylko robione samemu / Jedna wspólna rzecz | 7 |  |  |
| compat-0048 | Poduszka finansowa :: Minimum trzy miesiące / Coś odkładamy / Żyjemy chwilą | 7 |  |  |
| compat-0049 | Święta spędzamy :: U jednej rodziny / Na zmianę / Sami / Ze znajomymi | 7 |  |  |
| compat-0050 | Rady rodziców w naszych sprawach :: Chętnie słucham / Tylko gdy pytamy / Wolę bez | 8 |  |  |
| compat-0051 | Gdy coś mnie gryzie, wolę :: Powiedzieć od razu / Poczekać do wieczora / Napisać / Przespać się z tym | 7 | bliskie knowme-0014 |  |
| compat-0052 | Kłótnia przy ludziach :: Nigdy / Zatrzymujemy i wracamy w domu / Zdarza się | 8 |  |  |
| compat-0053 | Hasła do telefonów :: Znamy nawzajem / Tylko awaryjnie / Każde swoje | 8 |  |  |
| compat-0054 | Wspólni znajomi :: Wszyscy wspólni / Część wspólna, część osobna / Głównie osobni | 7 |  |  |
| compat-0055 | Wymarzona podróż :: Safari / Rejs / Road trip / Miasta Azji | 6 |  |  |
| compat-0056 | Zdjęcia z wyjazdów :: Album drukowany / Tylko w telefonie / Ramki na ścianie | 6 |  |  |
| compat-0057 | Ulubiony sposób na podróż :: Samolot / Pociąg / Samochód / Rower | 5 | bliskie knowme-0046 i rapid-0036 |  |
| compat-0058 | Zwierzę w domu :: Kot / Pies / Rybki / Żadne | 5 | bliskie compat-0003 |  |
| compat-0059 | Idealna liczba dni urlopu w jednym kawałku :: 3 / 7 / 14 / Miesiąc | 6 |  |  |
| compat-0060 | Prezent na rocznicę :: Przeżycie / Rzecz / List / Nic, liczy się czas | 6 | bliskie compat-0018 |  |
| compat-0061 | Najlepszy sposób na zły dzień drugiej osoby :: Rozmowa / Przytulenie / Jedzenie / Danie przestrzeni | 7 |  |  |
| daily-0001 | Co ostatnio cię we mnie rozbawiło? | 8 |  |  |
| daily-0002 | Za co chcesz mi dziś podziękować? | 5 | presja („chcesz mi podziękować”) — wymusza wdzięczność | „Co ostatnio zrobiłem/zrobiłam dobrze?” → neutralnie: „Jaki mój ostatni gest zauważasz?” |
| daily-0003 | Jaki nasz wspólny moment z tego miesiąca zapamiętasz? | 7 | bliskie daily-0118, daily-0059 | — |
| daily-0004 | Co chcesz razem robić w ten weekend? | 6 | trzy wersje „weekendu”: 0004, 0048, 0121 | Zostawić 0004, pozostałe zastąpić |
| daily-0005 | Jaka mała rzecz poprawiłaby ci jutro dzień? | 7 |  |  |
| daily-0006 | Gdzie chcesz pojechać ze mną następnym razem? | 7 |  |  |
| daily-0007 | Kiedy ostatnio była między nami prawdziwa bliskość? | 7 |  |  |
| daily-0008 | Co dziś chodzi ci po głowie? | 5 | błędna kategoria (trust); bliskie daily-0033 | Kategoria → daily; scalić z 0033 |
| daily-0009 | Co dziś dało ci najwięcej energii? | 6 | cztery wersje „energii”: 0009, 0130, 0100, 0038 | Zostawić 0009 i 0130 |
| daily-0010 | Jaka piosenka chodzi ci dziś po głowie? | 6 | cztery wersje „piosenki dnia”: 0010, 0082, 0097, 0133 | Zostawić 0082 |
| daily-0011 | Na co masz teraz największy apetyt? | 6 |  |  |
| daily-0012 | Która część dnia była dziś najlepsza? | 6 | duplikat znaczeniowy daily-0094 | Usunąć 0012 |
| daily-0013 | Co dziś cię zaskoczyło? | 7 |  |  |
| daily-0014 | Czego potrzebujesz ode mnie tego wieczoru? | 7 | duplikat daily-0119 | — |
| daily-0015 | Jaki mały sukces masz dziś na koncie? | 6 | duplikat daily-0132 | — |
| daily-0016 | Co cię dziś wkurzyło, a teraz już śmieszy? | 8 |  |  |
| daily-0017 | Jedna rzecz z dzisiaj do odwołania — co to? | 7 |  |  |
| daily-0018 | Na co czekasz w tym tygodniu? | 7 |  |  |
| daily-0019 | Co ostatnio cię zainspirowało? | 6 |  |  |
| daily-0020 | Jaki zapach kojarzy ci się dziś z domem? | 6 | duplikat daily-0105 | — |
| daily-0021 | Jaką jedną rzecz chcesz dziś odpuścić? | 6 | duplikat daily-0117 | — |
| daily-0022 | Co dziś zrobiło ci się miło? | 4 | niegramatyczne („co dziś zrobiło ci się miło”) | „Co miłego cię dziś spotkało?” |
| daily-0023 | Jakie słowo opisuje twój dzień? | 6 | duplikat daily-0101/0041 (jedno słowo/kolor na dzień) | — |
| daily-0024 | Kto z bliskich zasługuje dziś na wiadomość z podziękowaniem? | 7 |  |  |
| daily-0025 | Co przyniosło ci dziś spokój? | 7 |  |  |
| daily-0026 | Jaki plan na jutro cieszy cię najbardziej? | 7 |  |  |
| daily-0027 | Co chcesz dziś usłyszeć ode mnie? | 7 | bliskie daily-0087 | — |
| daily-0028 | Jaki serial albo film masz teraz w głowie? | 6 | duplikat daily-0098 | — |
| daily-0029 | Jakie miejsce kusi cię dziś najbardziej? | 6 |  |  |
| daily-0030 | Co dziś było trudniejsze, niż się wydawało? | 7 |  |  |
| daily-0031 | Jakie zwierzę pasuje dziś do twojego humoru? | 6 | duplikat daily-0150 | — |
| daily-0032 | Jaka rzecz w domu sprawia ci ostatnio radość? | 6 |  |  |
| daily-0033 | O czym dziś myślisz najczęściej? | 6 |  |  |
| daily-0034 | Co możemy zrobić razem w 15 minut jeszcze dziś? | 8 |  |  |
| daily-0035 | Co cię dziś rozśmieszyło? | 6 | duplikat daily-0139 | — |
| daily-0036 | Jaki drobiazg mogę dla ciebie jutro zrobić? | 7 | duplikat daily-0099 | — |
| daily-0037 | Czego dziś się udało nauczyć? | 5 | niezręczne („czego dziś się udało nauczyć”); duplikat daily-0137 | Usunąć |
| daily-0038 | Poziom zmęczenia dziś w skali 1–10? | 6 |  |  |
| daily-0039 | Które moje zdanie z ostatnich dni zapamiętasz? | 8 |  |  |
| daily-0040 | Co by ci jutro ułatwiło poranek? | 7 |  |  |
| daily-0041 | Jaki kolor ma twój dzisiejszy humor? | 5 | duplikat daily-0101 | Usunąć |
| daily-0042 | Jaki dźwięk lubisz słyszeć w domu? | 7 |  |  |
| daily-0043 | Co mogłoby nas dziś połączyć bez słów? | 7 |  |  |
| daily-0044 | Na co dziś masz ochotę: ruch, odpoczynek czy ludzie? | 7 |  |  |
| daily-0045 | Za co możesz siebie dziś pochwalić? | 6 | cztery wersje „pochwal siebie”: 0045, 0070, 0112, 0142 | Zostawić 0045 |
| daily-0046 | Co jest teraz na szczycie twojej listy zachcianek? | 6 | duplikat daily-0110 | — |
| daily-0047 | Jakie wspomnienie wróciło do ciebie dzisiaj? | 6 | duplikat dosłowny daily-0128 (szyk zdania) | — |
| daily-0048 | Co chcesz zjeść razem w ten weekend? | 5 | trzecia wersja „weekendu” | „Jaka potrawa ma w tym tygodniu zrobić z nas mistrzów kuchni?” |
| daily-0049 | Kto dziś poprawił ci humor? | 6 |  |  |
| daily-0050 | Co cię dziś stresowało i jak mogę pomóc? | 8 |  |  |
| daily-0051 | Jaką przerwę dasz sobie jutro? | 6 |  |  |
| daily-0052 | Jakie zdjęcie z dzisiaj chcesz mi pokazać? | 7 |  |  |
| daily-0053 | Co dziś poszło lepiej, niż myślisz? | 7 |  |  |
| daily-0054 | Jak możemy zakończyć ten dzień przyjemnie? | 7 |  |  |
| daily-0055 | Jakie wspólne zdjęcie lubisz najbardziej i dlaczego? | 7 |  |  |
| daily-0056 | Jakie miejsce kojarzy ci się z naszym początkiem? | 7 |  |  |
| daily-0057 | Jaki zapach przypomina ci nasze wakacje? | 7 |  |  |
| daily-0058 | Jaka piosenka zawsze przypomina ci o mnie? | 8 |  |  |
| daily-0059 | Który nasz wspólny wieczór był najlepszy w tym roku? | 7 |  |  |
| daily-0060 | Jaki nasz żart rozumiemy tylko my? | 9 |  |  |
| daily-0061 | Jakie danie przypomina ci nasze pierwsze miesiące? | 7 |  |  |
| daily-0062 | Co pamiętasz z naszej pierwszej rozmowy? | 7 |  |  |
| daily-0063 | Co chcesz razem spróbować pierwszy raz w tym roku? | 6 | duplikat znaczeniowy truth-0076 | — |
| daily-0064 | Gdzie chcesz spędzić najbliższe wakacje? | 6 |  |  |
| daily-0065 | Jaką nową tradycję możemy zacząć? | 8 |  |  |
| daily-0066 | Czego chcesz się nauczyć w najbliższych miesiącach? | 6 |  |  |
| daily-0067 | Jak chcesz, żeby wyglądał nasz idealny weekend za rok? | 6 |  |  |
| daily-0068 | Na jaki wspólny cel chcesz zacząć odkładać? | 7 |  |  |
| daily-0069 | Jaką małą zmianę wprowadzimy od jutra? | 7 |  |  |
| daily-0070 | Za co możesz dziś sobie podziękować? | 5 | wersja „pochwal siebie” | Usunąć |
| daily-0071 | Kiedy ostatnio było ci dane poczucie, że ktoś cię rozumie? | 3 | nienaturalna polszczyzna („było ci dane poczucie”) — skutek przeróbki na formę neutralną | „Kiedy ostatnio czułeś(-aś)…” → neutralnie: „Kiedy ostatnio ktoś naprawdę cię zrozumiał?” |
| daily-0072 | O jakiej swojej potrzebie mówisz za rzadko? | 8 |  |  |
| daily-0073 | Co dziś wymagało od ciebie odwagi? | 8 |  |  |
| daily-0074 | Jaka myśl dodaje ci ostatnio otuchy? | 7 |  |  |
| daily-0075 | W czym czujesz się teraz silniejszą osobą niż rok temu? | 6 | „silniejszą osobą” — sztywne | „W czym jesteś dziś mocniejszy…” → „Co dziś przychodzi ci łatwiej niż rok temu?” |
| daily-0076 | Co sprawia, że czujesz się w domu? | 7 |  |  |
| daily-0077 | Jaki byłby tytuł filmu o twoim dniu? | 8 |  |  |
| daily-0078 | Gdyby dzisiejszy dzień był pogodą, jaki by był? | 6 | duplikat daily-0111 | — |
| daily-0079 | Jakie danie opisuje twój humor? | 5 | duplikat daily-0149 | Usunąć |
| daily-0080 | Kto dziś byłby twoim pomocnikiem z kreskówki? | 5 | niejasne („pomocnikiem z kreskówki”) | „Która postać z kreskówki ogarnęłaby dziś twoje sprawy?” |
| daily-0081 | Opisz swój dzień jednym dźwiękiem. | 7 |  |  |
| daily-0082 | Gdyby twój dzień miał ścieżkę dźwiękową, jaki utwór by grał? | 7 |  |  |
| daily-0083 | Jaka supermoc przydałaby ci się dzisiaj? | 7 |  |  |
| daily-0084 | Jaki gest ode mnie najbardziej cię dziś ucieszy? | 7 |  |  |
| daily-0085 | Przytulenie, rozmowa czy wspólna cisza — co dziś wybierasz? | 7 |  |  |
| daily-0086 | W którym momencie dnia myśli uciekły do mnie? | 6 | zakłada, że myśli „uciekły” — może zawstydzić, gdy nie uciekły | „Kiedy dziś o mnie pomyślałeś/aś?” → „W jakiej chwili dnia przydałbym/przydałabym się obok?” → neutralnie: „W jakiej chwili dnia chcesz mieć mnie obok?” |
| daily-0087 | Jaki komplement chcesz dziś usłyszeć? | 7 |  |  |
| daily-0088 | Co we mnie dzisiaj cię ujęło? | 7 |  |  |
| daily-0089 | Kogo z rodziny chcesz niedługo odwiedzić? | 6 |  |  |
| daily-0090 | Jaka rodzinna historia zawsze cię bawi? | 8 |  |  |
| daily-0091 | Jaki przepis z domu rodzinnego chcesz przejąć? | 7 |  |  |
| daily-0092 | Na co ostatnio warto było wydać pieniądze? | 6 |  |  |
| daily-0093 | Jaka darmowa przyjemność cieszy cię najbardziej? | 7 |  |  |
| daily-0094 | Jaka była najlepsza chwila twojego dnia? | 7 |  |  |
| daily-0095 | Jaka byłaby twoja dzisiejsza kolacja bez żadnych ograniczeń? | 7 |  |  |
| daily-0096 | Jaka drobna rzecz poprawiła ci dziś humor? | 6 |  |  |
| daily-0097 | Czego dziś słuchasz najczęściej? | 5 | wersja „piosenki dnia” | Usunąć |
| daily-0098 | Jaki serial albo książka teraz cię wciąga? | 6 |  |  |
| daily-0099 | Co mogę dziś dla ciebie zrobić? | 6 |  |  |
| daily-0100 | Na ile procent masz dziś baterii? | 7 |  |  |
| daily-0101 | Jaki kolor opisuje twój dzień? | 6 |  |  |
| daily-0103 | Jaką jedną rzecz chcesz jutro zrobić inaczej? | 6 | bliskie makeup-0010 | — |
| daily-0104 | Kogo dziś najbardziej masz ochotę przytulić? | 4 | pytanie o to, kogo przytulić — w aplikacji dla par odpowiedź jest oczywista albo kłopotliwa | „Ile przytuleń dziś potrzebujesz?” |
| daily-0105 | Jaki zapach przypomina ci dom? | 6 |  |  |
| daily-0106 | Co ostatnio cię zmotywowało? | 6 | bliskie daily-0019 | — |
| daily-0107 | Jaką aplikację otwierasz najczęściej? | 3 | nudne, nic nie wnosi do relacji | „Jakie powiadomienie ucieszyłoby cię dziś najbardziej?” |
| daily-0108 | Gdzie byłoby nasze dzisiejsze śniadanie, gdyby wszystko było możliwe? | 7 |  |  |
| daily-0109 | Jakie słowo dziś najczęściej powtarzasz? | 7 |  |  |
| daily-0110 | Co jest teraz na szczycie twojej listy marzeń? | 6 |  |  |
| daily-0111 | Jaka pogoda pasowałaby do twojego nastroju? | 6 |  |  |
| daily-0112 | Za co należy ci się dziś pochwała? | 5 | wersja „pochwal siebie” | Usunąć |
| daily-0113 | Co ostatnio zmieniło twoje zdanie? | 8 |  |  |
| daily-0114 | Czego teraz uczysz się o życiu? | 7 |  |  |
| daily-0115 | Co daje ci poczucie sensu? | 7 |  |  |
| daily-0116 | Z czym się teraz mierzysz, o czym mało mówisz? | 8 |  |  |
| daily-0117 | Co chcesz dziś odpuścić? | 5 | duplikat daily-0021 | Usunąć |
| daily-0118 | Jaki nasz moment z tego tygodnia chcesz zapamiętać? | 7 |  |  |
| daily-0119 | Czego dziś potrzebujesz ode mnie najbardziej? | 6 | duplikat daily-0014 | Usunąć |
| daily-0120 | Jakie słowo opisuje nas dzisiaj? | 7 |  |  |
| daily-0121 | Co chcesz zrobić razem w ten weekend? | 4 | duplikat daily-0004 (prawie dosłowny) | Usunąć |
| daily-0122 | Gdzie chcesz pojechać, gdy zrobi się ciepło? | 6 |  |  |
| daily-0123 | Jaki mały cel stawiasz sobie na ten miesiąc? | 6 |  |  |
| daily-0124 | Gdyby twój dzień był memem, jaki by był? | 7 |  |  |
| daily-0125 | Jaka postać z bajki pasuje dziś do twojego humoru? | 6 |  |  |
| daily-0126 | Jaki był najdziwniejszy moment dnia? | 7 |  |  |
| daily-0127 | Z kim chętnie zamienisz się dziś miejscami na godzinę? | 6 |  |  |
| daily-0128 | Jakie wspomnienie dziś wróciło do ciebie? | 4 | duplikat daily-0047 | Usunąć |
| daily-0129 | Jak wyglądał nasz dzień rok temu o tej porze? | 4 | trudno pamiętać; użytkownik nie wie, jak odpowiedzieć | „Co u nas zmieniło się od zeszłego roku?” |
| daily-0130 | Co dziś zabrało ci najwięcej energii? | 6 |  |  |
| daily-0131 | Jakie jedzenie poprawi ci dziś humor? | 5 | bliskie daily-0011 („apetyt”) | — |
| daily-0132 | Jaki był dziś twój mały sukces? | 5 | duplikat daily-0015 | Usunąć |
| daily-0133 | Jaka piosenka pasuje do dzisiejszego wieczoru? | 5 | wersja „piosenki dnia” | Usunąć |
| daily-0134 | Co chcesz jutro zjeść na śniadanie? | 6 |  |  |
| daily-0135 | Jaka rzecz w domu potrzebuje dziś twojej uwagi? | 5 | obowiązek domowy jako „pytanie dnia” — mało emocji | — |
| daily-0136 | Komu dziś chcesz wysłać miłą wiadomość? | 6 | bliskie daily-0024 | — |
| daily-0137 | Czego nowego dziś się uczysz? | 6 |  |  |
| daily-0138 | Ile szklanek wody już dziś za tobą? | 2 | nudne, pytanie z aplikacji zdrowotnej | „Co dziś zrobiłeś dla siebie?” → neutralnie: „Co dziś zrobiło ci dobrze?” |
| daily-0139 | Co dziś sprawiło, że się uśmiechasz? | 6 |  |  |
| daily-0140 | Jak chcesz spędzić dzisiejszy wieczór? | 6 |  |  |
| daily-0141 | Jaki film obejrzysz, jeśli wybór należy do ciebie? | 6 |  |  |
| daily-0142 | Za co dziś dziękujesz sobie? | 5 | wersja „pochwal siebie” | Usunąć |
| daily-0143 | Jakie uczucie dziś dominuje? | 7 |  |  |
| daily-0144 | Co dziś zostało niewypowiedziane? | 8 |  |  |
| daily-0145 | Co cię dziś poruszyło? | 7 |  |  |
| daily-0146 | Za czym we mnie dziś tęsknisz? | 7 |  |  |
| daily-0147 | Jakiego przytulenia dziś potrzebujesz? | 7 |  |  |
| daily-0148 | Jaki emotikon opisuje twój dzień? | 6 |  |  |
| daily-0149 | Gdyby twój dzień był daniem, co by to było? | 6 |  |  |
| daily-0150 | Jaka zwierzęca mina pasuje do twojego nastroju? | 5 | duplikat daily-0031 | Usunąć |
| dare-0001 | Zaśpiewaj refren ulubionej piosenki drugiej połówki. | 7 |  |  |
| dare-0002 | Zrób drugiej połówce minutowy masaż dłoni. | 6 | duplikat dare-0026 |  |
| dare-0003 | Przez 30 sekund mów jak lektor filmowy. | 6 | bliskie dare-0019 |  |
| dare-0004 | Pokaż najstarsze wspólne zdjęcie w telefonie. | 7 |  |  |
| dare-0005 | Napisz drugiej połówce trzy komplementy w ciągu minuty. | 6 |  |  |
| dare-0006 | Odegraj waszą pierwszą randkę w 20 sekund. | 8 |  |  |
| dare-0007 | Opowiedz historię waszego poznania jak bajkę dla dzieci. | 8 |  |  |
| dare-0008 | Przez minutę mów wyłącznie pytaniami. | 7 | duplikat dare-0023 |  |
| dare-0009 | Zrób reklamę drugiej połówki w 30 sekund. | 8 |  |  |
| dare-0010 | Zatańcz do pierwszej piosenki z losowej playlisty. | 6 | bliskie dare-0014/0024 |  |
| dare-0011 | Narysuj portret drugiej połówki w 60 sekund z zamkniętymi oczami. | 7 |  |  |
| dare-0012 | Wymyśl piosenkę o waszym kocie, psie albo kwiatku. | 7 |  |  |
| dare-0013 | Przedstaw się jak uczestnik teleturnieju. | 6 |  |  |
| dare-0014 | Pokaż swój najlepszy krok taneczny. | 5 | bliskie dare-0024 | Usunąć |
| dare-0015 | Przeczytaj ostatnią wysłaną wiadomość dramatycznym głosem. | 8 |  |  |
| dare-0016 | Powiedz trzy rzeczy, które lubisz w drugiej połówce, patrząc w oczy. | 7 |  |  |
| dare-0017 | Pocałuj drugą połówkę tam, gdzie wskaże. | 6 | oznaczone poziomem 1 w zwykłej talii, a jest odważniejsze niż większość kart 18+ — intensywność odwrócona | Przenieść do dare18 albo podnieść poziom |
| dare-0018 | Zrób drugiej połówce dwuminutowy masaż ramion. | 6 | bliskie roulette-0023 |  |
| dare-0019 | Opowiedz o swoim dniu głosem prezentera wiadomości. | 6 |  |  |
| dare-0021 | Udawaj przez minutę, że jesteś kotem domagającym się jedzenia. | 8 |  |  |
| dare-0022 | Zaśpiewaj listę zakupów jak operę. | 8 |  |  |
| dare-0023 | Mów przez dwie minuty wyłącznie pytaniami. | 4 | duplikat dare-0008 | Usunąć |
| dare-0024 | Pokaż swój najlepszy taniec z czasów szkolnych. | 6 |  |  |
| dare-0025 | Wyszeptaj drugiej połówce trzy rzeczy, które w niej uwielbiasz. | 7 |  |  |
| dare-0026 | Daj drugiej połówce minutowy masaż dłoni. | 4 | duplikat dare-0002 | Usunąć |
| dare-0027 | Opowiedz najzabawniejszą historię z dzieciństwa w minutę. | 6 |  |  |
| dare-0028 | Przez minutę udawaj drugą połówkę, która rano szuka kluczy. | 8 |  |  |
| dare-0029 | Zrób drugiej połówce szybki portret długopisem. | 5 | bliskie dare-0011 | Usunąć |
| dare-0030 | Pokaż ostatnie zdjęcie z twojej galerii. | 5 | może zmusić do pokazania prywatnego zdjęcia | „Pokaż najzabawniejsze zdjęcie z tego miesiąca” |
| dare-0031 | Powiedz trzy rzeczy, które dziś cię rozbawiły. | 6 |  |  |
| dare18-0001 | Pocałuj mnie w nowym miejscu — w granicach, które znamy. | 7 |  |  |
| dare18-0002 | Wyszeptaj mi do ucha, co lubisz we mnie najbardziej. | 5 | bliskie dare-0025 (zwykła talia) |  |
| dare18-0003 | Daj mi dwuminutowy masaż karku. | 3 | masaż karku — poziom zwykłej talii (dare-0018 „masaż ramion”) | „Rozmasuj mi plecy olejkiem przez dwie minuty” |
| dare18-0004 | Zatańcz dla mnie przez jedną piosenkę. | 5 | bez różnicy względem zwykłej talii | „Zatańcz dla mnie zmysłowo przez jedną piosenkę” |
| dare18-0005 | Zgaś światło i opowiedz mi, jak wyglądałby nasz idealny wieczór. | 5 |  |  |
| dare18-0006 | Przez minutę dotykaj tylko moich dłoni. | 5 |  |  |
| dare18-0007 | Napisz mi teraz wiadomość, którą przeczytam jutro rano. | 2 | zwykła wiadomość — zero 18+ | „Napisz mi wiadomość z tym, co chcesz ze mną zrobić — przeczytam jutro rano” |
| dare18-0008 | Wybierz playlistę na nasz wieczór. | 2 | wybór playlisty to nie wyzwanie 18+ | Zastąpić: „Rozbierz mnie z jednej rzeczy — tylko jeśli powiem „tak”.” |
| dare18-0009 | Pocałuj mnie powoli przez dziesięć sekund. | 6 |  |  |
| dare18-0010 | Zawiąż mi oczy szalikiem i nakarm mnie czymś słodkim. | 8 |  |  |
| dare18-0011 | Powiedz trzy rzeczy, które chcesz ze mną zrobić w tym miesiącu. | 6 |  |  |
| dare18-0012 | Przytul mnie od tyłu i nic nie mów przez minutę. | 6 |  |  |
| dare18-0013 | Przygotuj nam kąpiel albo prysznic z ulubionym zapachem. | 7 |  |  |
| dare18-0014 | Opisz mnie trzema zmysłowymi słowami. | 7 |  |  |
| dates-0001 | Piknik na podłodze w salonie | 7 |  |  |
| dates-0002 | Spacer o zachodzie słońca | 6 | duplikat challenge30-0020 |  |
| dates-0003 | Karaoke | 6 | duplikat dates-0054 |  |
| dates-0004 | Wycieczka do miasta, które będzie dla was nowe | 7 |  |  |
| dates-0005 | Wspólne gotowanie nowej kuchni świata | 6 | duplikat znaczeniowy dates-0038 |  |
| dates-0006 | Powtórka pierwszej randki | 7 | bliskie twotruths-0017/telepathy-0003 |  |
| dates-0007 | Kino plenerowe albo zwykłe | 5 | duplikat dates-0080 | Usunąć 0080 albo 0007 |
| dates-0008 | Wieczór planszówek | 6 | duplikat dates-0037 |  |
| dates-0009 | Wieczór gier wideo w kooperacji | 7 |  |  |
| dates-0010 | Wspólne pieczenie chleba | 7 |  |  |
| dates-0011 | Wieczór gwiazd na kocu | 6 | duplikat znaczeniowy dates-0047 |  |
| dates-0012 | Muzeum, które będzie dla was nowe | 7 |  |  |
| dates-0013 | Wycieczka rowerowa | 6 | duplikat dates-0046 |  |
| dates-0014 | Warsztaty ceramiki | 6 | duplikat dates-0057 |  |
| dates-0015 | Wieczór wspólnego czytania | 6 | duplikat znaczeniowy dates-0062 |  |
| dates-0016 | Śniadanie o wschodzie słońca | 6 | bliskie dates-0044 |  |
| dates-0017 | Spacer z aparatem i zadaniem foto | 6 | duplikat znaczeniowy dates-0048 |  |
| dates-0018 | Wspólne malowanie obrazu | 7 |  |  |
| dates-0019 | Lodowisko | 7 |  |  |
| dates-0020 | Kręgle | 6 | nakłada się z dates-0053 |  |
| dates-0021 | Escape room | 7 |  |  |
| dates-0022 | Wieczór tańca w salonie | 6 | duplikat znaczeniowy dates-0043 |  |
| dates-0023 | Wycieczka do lasu z termosem | 7 |  |  |
| dates-0024 | Wieczór degustacji czekolady | 7 |  |  |
| dates-0025 | Wspólne układanie puzzli | 6 | duplikat dates-0036 |  |
| dates-0026 | Wieczór quizów w pubie | 6 | duplikat restaurants-0037 |  |
| dates-0027 | Spontaniczny wyjazd pociągiem w nieznane | 7 |  |  |
| dates-0028 | Domowe spa | 6 | duplikat dates-0039 i 0086 |  |
| dates-0029 | Kolacja bez sztućców | 8 |  |  |
| dates-0030 | Wieczór filmów z dzieciństwa | 7 |  |  |
| dates-0031 | Wspólny wolontariat | 7 |  |  |
| dates-0032 | Kurs gotowania online | 7 |  |  |
| dates-0033 | Spacer po targu | 7 |  |  |
| dates-0034 | Wieczór starych zdjęć z kakao | 7 |  |  |
| dates-0035 | Domowe kino z biletami i przerwą na popcorn | 7 |  |  |
| dates-0036 | Wspólne układanie puzzli przy muzyce | 4 | duplikat dates-0025 | Usunąć |
| dates-0037 | Wieczór bez telefonów z planszówką | 4 | duplikat dates-0008 | Usunąć |
| dates-0038 | Gotowanie dania z kraju, którego nie znacie | 4 | duplikat dates-0005 | Usunąć |
| dates-0039 | Domowe spa: maseczki, herbata i spokojna muzyka | 4 | duplikat dates-0028 | Usunąć |
| dates-0040 | Wspólne pisanie listu do siebie za rok | 7 |  |  |
| dates-0041 | Nocny maraton ulubionych teledysków | 7 |  |  |
| dates-0042 | Budowanie fortu z koców | 8 |  |  |
| dates-0043 | Wieczór tańca w kuchni | 4 | duplikat dates-0022 | Usunąć |
| dates-0044 | Wschód słońca z termosem kawy | 5 | bliskie dates-0016 |  |
| dates-0045 | Spacer śladem miejsc z waszych początków | 7 |  |  |
| dates-0046 | Wycieczka rowerowa bez celu | 4 | duplikat dates-0013 | Usunąć |
| dates-0047 | Oglądanie gwiazd za miastem | 5 | duplikat dates-0011 | Usunąć |
| dates-0048 | Fotograficzny spacer: każde robi 10 zdjęć na temat | 5 | duplikat dates-0017 | Usunąć |
| dates-0049 | Darmowy dzień muzeów w waszym mieście | 7 |  |  |
| dates-0050 | Piknik w parku z tym, co jest w lodówce | 7 |  |  |
| dates-0051 | Lody w najstarszej lodziarni w okolicy | 7 |  |  |
| dates-0052 | Pchli targ z małym budżetem na prezent dla siebie nawzajem | 8 |  |  |
| dates-0053 | Kręgle albo bilard | 5 | nakłada się z dates-0020 |  |
| dates-0054 | Wieczór karaoke | 4 | duplikat dates-0003 | Usunąć |
| dates-0055 | Pociąg do pobliskiego miasteczka na cały dzień | 7 |  |  |
| dates-0056 | Śniadanie w kawiarni, której jeszcze nie znacie | 7 |  |  |
| dates-0057 | Warsztaty ceramiki dla dwojga | 4 | duplikat dates-0014 | Usunąć |
| dates-0058 | Ścianka wspinaczkowa | 7 |  |  |
| dates-0059 | Kajaki na rzece | 7 |  |  |
| dates-0061 | Lekcja tańca na próbę | 7 |  |  |
| dates-0062 | Wieczór czytania sobie nawzajem na głos | 5 | duplikat dates-0015 | Usunąć |
| dates-0063 | Domowe karaoke z YouTube | 4 | trzecie karaoke (0003, 0054) | Usunąć |
| dates-0064 | Wspólne planowanie wymarzonej podróży z mapą | 7 |  |  |
| dates-0065 | Wieczór origami albo rysowania | 7 |  |  |
| dates-0066 | Turniej gier karcianych do trzech wygranych | 7 |  |  |
| dates-0067 | Ślepa degustacja tego, co jest w kuchni | 8 |  |  |
| dates-0068 | Wieczór pytań bez telefonu przy świecy | 7 |  |  |
| dates-0069 | Wspólne sadzenie ziół na parapecie | 7 |  |  |
| dates-0070 | Domowa pizzeria: każde robi swoją pizzę | 7 |  |  |
| dates-0071 | Wieczór sushi robionego razem | 7 |  |  |
| dates-0072 | Fondue albo raclette w domu | 7 |  |  |
| dates-0073 | Wieczór koktajli bez przepisu | 7 |  |  |
| dates-0074 | Spacer po nieznanej dzielnicy | 7 |  |  |
| dates-0075 | Karmienie kaczek i lody na ławce | 5 | karmienie kaczek chlebem jest szkodliwe dla ptaków — niezalecane | „Lody na ławce w parku i liczenie psów” |
| dates-0076 | Darmowy koncert w parku | 7 |  |  |
| dates-0077 | Wspólne bieganie albo nordic walking | 7 |  |  |
| dates-0078 | Szukanie najlepszego widoku na mieście | 7 |  |  |
| dates-0079 | Mini golf | 7 |  |  |
| dates-0080 | Kino plenerowe | 4 | duplikat dates-0007 | Usunąć |
| dates-0081 | Gofry nad wodą | 7 |  |  |
| dates-0082 | Salon gier z automatami | 7 |  |  |
| dates-0083 | Rejs statkiem po rzece | 7 |  |  |
| dates-0084 | Lekcja gotowania dla par | 7 |  |  |
| dates-0085 | Jazda konna | 6 | drogie / wymaga umiejętności |  |
| dates-0086 | Spa dla dwojga | 5 | nakłada się z dates-0028/0039 |  |
| dates-0087 | Stand-up comedy | 7 | duplikat movies-0028 |  |
| desire-0001 | Wspólna kąpiel przy świecach | 7 | bliskie desire-0025 |  |
| desire-0002 | Masaż całego ciała z olejkiem | 8 |  |  |
| desire-0003 | Wieczór bez telefonów, tylko my | 3 | to nie pragnienie, tylko zwykła randka; dopasowanie nic nie mówi | Zastąpić: „Seks przy lustrze” |
| desire-0004 | Weekend w hotelu bez planu | 5 | duplikat znaczeniowy desire-0010; poziom 3 przy identycznym 0010 na poziomie 2 — niespójna intensywność | Usunąć |
| desire-0005 | Nowa bielizna jako niespodzianka | 6 | duplikat desire-0012; poziom 3 vs 2 dla tej samej rzeczy | Zostawić jedno |
| desire-0006 | Taniec przytulany w kuchni | 4 | duplikat desire-0013; nie jest pragnieniem 18+ | Usunąć |
| desire-0007 | Opaska na oczy | 8 |  |  |
| desire-0008 | Długie całowanie bez pośpiechu | 5 | duplikat desire-0023 | — |
| desire-0010 | Noc w hotelu tylko dla nas | 6 |  |  |
| desire-0011 | Wspólny prysznic | 7 |  |  |
| desire-0012 | Bielizna-niespodzianka | 5 | duplikat desire-0005 | Usunąć |
| desire-0013 | Taniec przy świecach | 4 | nie jest pragnieniem 18+ | Usunąć |
| desire-0014 | Pikantne wiadomości w ciągu dnia | 8 |  |  |
| desire-0015 | Poranek w łóżku bez pośpiechu | 6 |  |  |
| desire-0016 | Gra w role | 8 |  |  |
| desire-0017 | Kostki lodu | 8 |  |  |
| desire-0018 | Czytanie sobie nawzajem na głos czegoś zmysłowego | 7 |  |  |
| desire-0019 | Weekend bez ubrań w domu | 8 |  |  |
| desire-0020 | Nowe miejsce w domu | 8 |  |  |
| desire-0021 | Wspólne zakupy w sklepie dla dorosłych | 8 |  |  |
| desire-0022 | Masaż stóp z kremem | 5 |  |  |
| desire-0023 | Wolne, długie całowanie bez niczego więcej | 4 | duplikat desire-0008 | Usunąć |
| desire-0024 | Zdjęcia tylko dla nas dwojga | 8 |  |  |
| desire-0025 | Kąpiel z pianą i winem albo herbatą | 6 |  |  |
| desire-0026 | Przebieranki | 7 | bliskie desire-0016 (gra w role) |  |
| desire-0027 | Kolacja, na której karmimy się nawzajem | 7 |  |  |
| desire-0028 | Wieczór tylko przy świecach, bez prądu | 5 |  |  |
| desire-0029 | Spontaniczny wypad za miasto na noc | 4 | zwykły wypad, nie pragnienie 18+ | „Noc w miejscu, gdzie ktoś mógłby nas usłyszeć” |
| desire-0030 | Wspólne oglądanie romantycznego filmu pod kocem | 2 | romantyczny film pod kocem — nie należy do „Match pragnień” 18+ | Zastąpić: „Seks rano zanim zadzwoni budzik” |
| desire-0031 | Gra w rozbierane karty | 8 |  |  |
| desire-0032 | Wieczór masażu na zmianę | 7 |  |  |
| desire-0033 | Pocałunki w windzie | 7 |  |  |
| desire-0034 | Wspólna drzemka w środku dnia | 3 | drzemka — nie 18+ | Zastąpić: „Szybki numerek w środku dnia” |
| desire-0035 | Liścik z zaproszeniem na wspólny wieczór | 3 | liścik — nie 18+ | Zastąpić: „Pisanie do siebie bardzo pikantnych wiadomości” |
| desire-0036 | Wspólna sauna | 6 |  |  |
| desire-0037 | Śniadanie do łóżka i nigdzie nie wychodzimy | 5 |  |  |
| desire-0038 | Kąpiel nocą w jeziorze | 7 |  |  |
| desire-0039 | Wspólne pisanie zmysłowego opowiadania | 8 |  |  |
| desire-0040 | Spanie bez piżamy | 7 |  |  |
| desire-0041 | Kolacja w samej bieliźnie | 7 |  |  |
| desire-0042 | Pocałunki pod kocem w kinie domowym | 5 |  |  |
| desire-0043 | Wieczór bez słów, tylko dotyk | 8 |  |  |
| desire-0044 | Weekend w domku w lesie | 3 | domek w lesie — pomysł na wyjazd, nie pragnienie 18+ | Przenieść do dates |
| desire-0045 | Wspólne zdjęcia przy świecach | 6 | bliskie desire-0024 |  |
| draw-0001 | Rower | 6 |  |  |
| draw-0002 | Parasol | 6 |  |  |
| draw-0003 | Pingwin | 6 |  |  |
| draw-0004 | Pizza | 6 |  |  |
| draw-0005 | Latarnia morska | 7 |  |  |
| draw-0006 | Ślimak | 6 |  |  |
| draw-0007 | Kanapa | 6 |  |  |
| draw-0008 | Namiot | 6 |  |  |
| draw-0009 | Słoń na deskorolce | 8 |  |  |
| draw-0010 | Kot w kartonie | 8 |  |  |
| draw-0011 | Wulkan | 6 |  |  |
| draw-0012 | Bałwan | 6 |  |  |
| draw-0013 | Rakieta | 6 | bliskie draw-0075 (Rakieta z kwiatów) |  |
| draw-0014 | Żółw | 6 |  |  |
| draw-0015 | Gitara elektryczna | 6 |  |  |
| draw-0016 | Hamak | 6 |  |  |
| draw-0017 | Kaktus | 6 |  |  |
| draw-0018 | Pociąg | 6 | bliskie draw-0125 (Pociąg parowy) |  |
| draw-0019 | Żaglówka | 6 |  |  |
| draw-0020 | Ośmiornica | 6 |  |  |
| draw-0021 | Lody w rożku | 6 |  |  |
| draw-0022 | Zamek z piasku | 6 |  |  |
| draw-0023 | Robot kuchenny | 5 | „Robot kuchenny” — trudne do narysowania i zgadnięcia |  |
| draw-0024 | Smok | 5 | trzy smoki: 0024, 0078, 0127 | Zostawić 0078 |
| draw-0025 | Latawiec | 6 |  |  |
| draw-0026 | Grzyb | 6 |  |  |
| draw-0027 | Kosmonauta | 6 |  |  |
| draw-0028 | Wieloryb | 6 |  |  |
| draw-0029 | Okulary przeciwsłoneczne | 6 |  |  |
| draw-0030 | Hot dog | 6 |  |  |
| draw-0031 | Tęcza | 6 |  |  |
| draw-0032 | Pająk | 6 |  |  |
| draw-0033 | Helikopter | 6 |  |  |
| draw-0034 | Choinka | 6 |  |  |
| draw-0035 | Ząb | 7 |  |  |
| draw-0036 | Korona | 6 |  |  |
| draw-0037 | Flaming | 6 |  |  |
| draw-0038 | Sowa | 6 |  |  |
| draw-0039 | Mikrofon | 6 |  |  |
| draw-0040 | Namiot cyrkowy | 6 | bliskie draw-0008 (Namiot) |  |
| draw-0041 | Wiatrak | 6 |  |  |
| draw-0042 | Śrubokręt | 5 |  |  |
| draw-0043 | Pszczoła | 6 |  |  |
| draw-0044 | Kangur | 6 |  |  |
| draw-0045 | Rogalik | 6 |  |  |
| draw-0046 | Statek piracki | 6 |  |  |
| draw-0047 | Lampa | 6 |  |  |
| draw-0048 | Krokodyl | 6 |  |  |
| draw-0049 | Most | 6 |  |  |
| draw-0050 | Pralka | 5 |  |  |
| draw-0051 | Motyl | 6 |  |  |
| draw-0052 | Arbuz | 6 |  |  |
| draw-0053 | Syrena | 6 |  |  |
| draw-0054 | Kanapka | 6 |  |  |
| draw-0055 | Kubek kawy | 6 |  |  |
| draw-0056 | Wieża Eiffla | 6 |  |  |
| draw-0057 | Gęś | 6 |  |  |
| draw-0058 | Balon na ogrzane powietrze | 6 |  |  |
| draw-0059 | Klucz | 6 |  |  |
| draw-0060 | Drabina | 6 |  |  |
| draw-0061 | Jeż | 6 |  |  |
| draw-0062 | Fotel bujany | 6 |  |  |
| draw-0063 | Ślimak z plecakiem | 8 |  |  |
| draw-0064 | Kapibara w wannie | 8 |  |  |
| draw-0065 | Pies w okularach | 8 |  |  |
| draw-0066 | Tort urodzinowy | 6 |  |  |
| draw-0067 | Śpiący kot na laptopie | 8 |  |  |
| draw-0068 | Para na tandemie | 8 |  |  |
| draw-0069 | Krowa na księżycu | 8 |  |  |
| draw-0070 | Pies w kaloszach | 8 |  |  |
| draw-0071 | Dinozaur na rowerze | 8 |  |  |
| draw-0072 | Kot w koronie | 8 |  |  |
| draw-0073 | Żyrafa w szaliku | 8 |  |  |
| draw-0074 | Pingwin na plaży | 8 |  |  |
| draw-0075 | Rakieta z kwiatów | 6 |  |  |
| draw-0076 | Robot pijący kawę | 8 |  |  |
| draw-0077 | Ślimak-wyścigowiec | 8 |  |  |
| draw-0078 | Smok piekący ciasto | 8 |  |  |
| draw-0079 | Ryba w okularach | 8 |  |  |
| draw-0080 | Chmura z parasolem | 8 |  |  |
| draw-0081 | Wielbłąd na nartach | 8 |  |  |
| draw-0082 | Miś na hulajnodze | 8 |  |  |
| draw-0083 | Banan-superbohater | 8 |  |  |
| draw-0084 | Ośmiornica grająca na perkusji | 8 |  |  |
| draw-0085 | Sowa czytająca książkę | 8 |  |  |
| draw-0086 | Jeż z balonem | 8 |  |  |
| draw-0087 | Lody na kaloryferze | 8 |  |  |
| draw-0088 | Krokodyl u dentysty | 8 |  |  |
| draw-0089 | Czajnik | 6 |  |  |
| draw-0090 | Plecak | 6 |  |  |
| draw-0091 | Kanapa z kotem | 5 | bliskie draw-0007 (Kanapa) i 0067 (kot) | Usunąć |
| draw-0092 | Taksówka | 6 |  |  |
| draw-0093 | Muszla | 6 |  |  |
| draw-0094 | Świeca | 6 |  |  |
| draw-0095 | Budzik | 6 |  |  |
| draw-0096 | Hulajnoga | 6 |  |  |
| draw-0097 | Toster | 6 |  |  |
| draw-0098 | Trampolina | 6 |  |  |
| draw-0099 | Kierownica | 4 | kierownica bez kontekstu jest trudna do odgadnięcia |  |
| draw-0100 | Okulary do pływania | 5 |  |  |
| draw-0101 | Ognisko | 6 |  |  |
| draw-0102 | Karuzela | 6 |  |  |
| draw-0103 | Spadochron | 6 |  |  |
| draw-0104 | Kamera | 6 |  |  |
| draw-0105 | Akwarium | 6 |  |  |
| draw-0106 | Huśtawka | 6 |  |  |
| draw-0107 | Iglo | 6 |  |  |
| draw-0108 | Słuchawki | 6 |  |  |
| draw-0109 | Kompas | 6 |  |  |
| draw-0110 | Piramida | 6 |  |  |
| draw-0111 | Skrzynia skarbów | 6 |  |  |
| draw-0112 | Ananas | 6 |  |  |
| draw-0113 | Gofr | 6 |  |  |
| draw-0114 | Mrówka | 6 |  |  |
| draw-0115 | Skrzypce | 6 |  |  |
| draw-0116 | Łódź podwodna | 6 |  |  |
| draw-0117 | Tukan | 6 |  |  |
| draw-0118 | Sanki | 6 |  |  |
| draw-0119 | Domek na drzewie | 6 |  |  |
| draw-0120 | Gitara | 4 | duplikat draw-0015 (Gitara elektryczna) | Usunąć |
| draw-0121 | Księżyc i gwiazdy | 5 | bliskie telepathy (Gwiazdy) |  |
| draw-0122 | Rolki | 6 |  |  |
| draw-0123 | Hamburger | 6 |  |  |
| draw-0124 | Jednorożec | 6 |  |  |
| draw-0125 | Pociąg parowy | 6 |  |  |
| draw-0126 | Kosz piknikowy | 6 |  |  |
| draw-0127 | Ognisty smok | 4 | duplikat draw-0024 | Usunąć |
| draw-0128 | Szachy | 6 |  |  |
| finish-0001 | Najbardziej doceniam w tobie, gdy… | 7 | bliskie finish-0009 |  |
| finish-0002 | Serial o naszej parze nazywałby się… | 7 | duplikat znaczeniowy finish-0031 |  |
| finish-0003 | Za rok o tej porze chcę, żebyśmy… | 7 |  |  |
| finish-0004 | Moje zakochanie urosło jeszcze bardziej, kiedy… | 8 |  |  |
| finish-0005 | Nasz idealny leniwy dzień zaczyna się od… | 6 | bliskie finish-0042 |  |
| finish-0006 | Czuję się przy tobie bezpiecznie, bo… | 7 | bliskie finish-0023 |  |
| finish-0007 | Moje marzenie na kiedyś: razem z tobą… | 6 | duplikat finish-0037 |  |
| finish-0008 | Gdy się kłócimy, najbardziej pomaga mi, kiedy ty… | 8 |  |  |
| finish-0009 | Najbardziej podziwiam w tobie… | 7 |  |  |
| finish-0010 | Wiem, że mnie rozumiesz, kiedy… | 8 |  |  |
| finish-0011 | Najtrudniej jest mi powiedzieć ci, że… | 9 |  |  |
| finish-0012 | Najmocniej czuję twoją miłość, gdy… | 6 | duplikat finish-0026 i knowme-0004 |  |
| finish-0013 | Marzy mi się, żebyśmy częściej… | 7 |  |  |
| finish-0014 | Nasz związek nauczył mnie, że… | 8 |  |  |
| finish-0015 | Nasze moce jako pary superbohaterów to… | 7 | duplikat finish-0030 |  |
| finish-0016 | Nasz związek w jednym słowie: … | 6 |  |  |
| finish-0017 | Gdyby nasz zwierzak umiał mówić, pierwsze zdanie brzmiałoby… | 5 | zakłada posiadanie zwierzęcia |  |
| finish-0018 | Nasz wspólny talent, który się marnuje, to… | 8 |  |  |
| finish-0019 | Najdziwniejsza rzecz, jaka nam się razem przytrafiła, to… | 8 |  |  |
| finish-0020 | Za dziesięć lat w niedzielę rano będziemy… | 7 |  |  |
| finish-0021 | Nasz wymarzony dom ma na pewno… | 6 |  |  |
| finish-0022 | Podróż, którą musimy odbyć, zanim skończymy 40 lat, to… | 6 |  |  |
| finish-0023 | Czuję się przy tobie spokojnie, kiedy… | 6 |  |  |
| finish-0025 | Najlepsza rada od ciebie to… | 7 |  |  |
| finish-0026 | Wiem, że mnie kochasz, gdy… | 5 | duplikat finish-0012 | Usunąć |
| finish-0027 | Moim ulubionym naszym zwyczajem jest… | 8 |  |  |
| finish-0028 | Gdy jesteśmy daleko, najbardziej brakuje mi… | 7 |  |  |
| finish-0029 | Dzięki tobie umiem… | 8 |  |  |
| finish-0030 | Nasz duet superbohaterów nazywa się… | 4 | duplikat finish-0015 | Usunąć |
| finish-0031 | Gdyby nasz związek był filmem, tytuł brzmiałby… | 4 | duplikat finish-0002 | Usunąć |
| finish-0032 | Twoje najzabawniejsze powiedzonko to… | 8 |  |  |
| finish-0033 | Nasz dom bez ciebie byłby jak… | 7 |  |  |
| finish-0034 | Twoje zwierzęce wcielenie to… | 5 | bliskie knowme-0015 |  |
| finish-0036 | Nasza najbliższa przygoda we dwoje to… | 6 |  |  |
| finish-0037 | Kiedyś marzy mi się z tobą… | 4 | duplikat finish-0007 | Usunąć |
| finish-0038 | Najbardziej lubię, gdy mnie dotykasz… | 7 |  |  |
| finish-0039 | Czuję się przy tobie atrakcyjnie, gdy… | 7 |  |  |
| finish-0040 | Pamiętam, jak pierwszy raz… | 7 |  |  |
| finish-0041 | Naszym najlepszym dniem w zeszłym roku był… | 6 |  |  |
| finish-0042 | Idealny poranek z tobą zaczyna się od… | 6 |  |  |
| finish-0043 | Najbardziej rozśmiesza mnie, gdy ty… | 7 |  |  |
| finish-0044 | W naszym domu najbardziej lubię… | 6 |  |  |
| finish-0045 | Gdy wracam do domu, chcę, żebyś… | 6 |  |  |
| finish-0046 | Jedna rzecz, która nigdy jeszcze nie padła między nami, to… | 8 |  |  |
| finish-0047 | Mam przy tobie więcej siły, gdy… | 7 |  |  |
| finish-0048 | Najtrudniej jest mi prosić o… | 8 |  |  |
| finish-0049 | Oby między nami nigdy nie zabrakło… | 7 |  |  |
| finish-0050 | Nasza wspólna firma sprzedawałaby… | 7 |  |  |
| finish-0051 | Hasło naszej pary to… | 7 |  |  |
| flags-0001 | Druga połówka czyta twoje wiadomości bez pytania. | 6 | oczywista odpowiedź (red) |  |
| flags-0002 | Ktoś zawsze robi ci herbatę, gdy wracasz bez sił. | 5 | oczywista odpowiedź (green) — brak tematu do dyskusji |  |
| flags-0003 | Po kłótni ktoś znika na cały dzień bez słowa. | 7 | bliskie flags-0022 |  |
| flags-0004 | Ktoś ma 47 otwartych kart w przeglądarce i każda jest „potrzebna”. | 8 |  |  |
| flags-0005 | Ktoś dzwoni do mamy codziennie. | 9 |  |  |
| flags-0006 | Ktoś dzieli rachunek co do grosza na pierwszej randce. | 9 |  |  |
| flags-0007 | Ktoś pyta, z kim piszesz, za każdym razem, gdy bierzesz telefon. | 7 |  |  |
| flags-0008 | Ktoś pamięta drobiazgi z waszej rozmowy sprzed miesiąca. | 6 |  |  |
| flags-0009 | Ktoś nigdy nie odkłada telefonu przy wspólnym obiedzie. | 7 |  |  |
| flags-0010 | Ktoś mówi „nie” bez tłumaczenia się i bez wyrzutów. | 7 |  |  |
| flags-0011 | Ktoś wkłada ketchup do lodówki, a ktoś do szafki. | 8 |  |  |
| flags-0012 | Ktoś przyznaje się do błędu bez wymówek. | 5 | oczywista odpowiedź |  |
| flags-0013 | Ktoś pyta o zdanie przed podjęciem decyzji, która dotyczy was obu. | 5 | oczywista odpowiedź |  |
| flags-0014 | Ktoś obiecuje oddzwonić i zawsze to robi. | 5 | oczywista odpowiedź |  |
| flags-0015 | Ktoś sprawdza twoją lokalizację bez twojej wiedzy. | 5 | oczywista odpowiedź |  |
| flags-0016 | Ktoś mówi przy znajomych o waszych prywatnych sprawach. | 7 |  |  |
| flags-0017 | Ktoś przyznaje, że nie wie, i pyta. | 5 | oczywista odpowiedź |  |
| flags-0018 | Ktoś w kłótni wypomina sprawy sprzed lat. | 6 |  |  |
| flags-0019 | Ktoś proponuje przerwę i naprawdę wraca do rozmowy. | 6 |  |  |
| flags-0020 | Ktoś obraża się, gdy usłyszy „nie”. | 6 |  |  |
| flags-0021 | Ktoś przeprasza i mówi, co zrobi inaczej. | 5 | oczywista odpowiedź |  |
| flags-0022 | Ktoś milczy przez dwa dni zamiast powiedzieć, co jest nie tak. | 6 |  |  |
| flags-0023 | Ktoś zjada ostatni kawałek pizzy bez pytania. | 8 |  |  |
| flags-0024 | Ktoś ogląda dalej wasz wspólny serial bez ciebie. | 9 |  |  |
| flags-0025 | Ktoś zostawia jeden łyk w kartonie soku i odkłada do lodówki. | 8 |  |  |
| flags-0026 | Ktoś śpiewa każdą piosenkę w radiu, nie znając słów. | 7 |  |  |
| flags-0027 | Ktoś ma 2000 nieprzeczytanych maili i jest spokojny. | 8 |  |  |
| flags-0028 | Ktoś zawsze pamięta, jaką kawę pijesz. | 5 | oczywista odpowiedź |  |
| flags-0029 | Ktoś sprząta po sobie bez przypominania. | 5 | oczywista odpowiedź |  |
| flags-0030 | Ktoś każdego wieczoru pyta, jak minął ci dzień. | 5 | oczywista odpowiedź; odwrotność flags-0064 |  |
| flags-0031 | Ktoś zawsze spóźnia się na wspólne plany o godzinę. | 6 |  |  |
| flags-0032 | Ktoś planuje cały urlop bez pytania o twoje zdanie. | 7 |  |  |
| flags-0033 | Ktoś dotrzymuje tajemnicy, którą mu powierzysz. | 5 | oczywista odpowiedź |  |
| flags-0034 | Ktoś zmienia hasło do telefonu, gdy tylko się zbliżasz. | 7 |  |  |
| flags-0035 | Ktoś mówi ci prawdę, nawet gdy jest niewygodna. | 5 | oczywista odpowiedź |  |
| flags-0036 | Ktoś zabrania ci spotykać się z przyjaciółmi. | 4 | oczywista odpowiedź (przemoc kontrolująca) — w lekkiej grze brzmi niestosownie, bez tematu do dyskusji | Usunąć albo przenieść do treści edukacyjnych |
| flags-0037 | Ktoś przedstawia cię znajomym z dumą. | 6 |  |  |
| flags-0038 | Ktoś kłamie w drobnych sprawach „dla świętego spokoju”. | 8 |  |  |
| flags-0039 | Ktoś podnosi głos przy każdej różnicy zdań. | 5 | oczywista odpowiedź |  |
| flags-0040 | Ktoś mówi „rozumiem, że to cię zabolało”. | 6 |  |  |
| flags-0041 | Ktoś w kłótni mówi „zawsze” i „nigdy”. | 7 |  |  |
| flags-0042 | Ktoś po sprzeczce sam proponuje rozmowę przy herbacie. | 6 |  |  |
| flags-0043 | Ktoś w złości obraża twoją rodzinę. | 4 | oczywista odpowiedź |  |
| flags-0044 | Ktoś trzyma 14 słoików bez pokrywek „na wszelki wypadek”. | 8 |  |  |
| flags-0045 | Ktoś nazywa każdą roślinę w domu imieniem. | 7 |  |  |
| flags-0046 | Ktoś zawsze zostawia ostatnie ciastko „dla ciebie”. | 6 | duplikat flags-0061 |  |
| flags-0047 | Ktoś ogląda spoilery przed obejrzeniem filmu. | 8 |  |  |
| flags-0048 | Ktoś wkłada mleko do miski przed płatkami. | 8 |  |  |
| flags-0049 | Ktoś ma osobny budzik na każde 5 minut od 6:00. | 8 |  |  |
| flags-0050 | Ktoś szanuje, że potrzebujesz wieczoru dla siebie. | 5 | oczywista odpowiedź |  |
| flags-0051 | Ktoś publikuje wasze zdjęcia bez pytania. | 8 |  |  |
| flags-0052 | Ktoś pyta, zanim cię przytuli przy ludziach. | 8 |  |  |
| flags-0053 | Ktoś decyduje, w co się ubierzesz. | 5 | oczywista odpowiedź |  |
| flags-0054 | Ktoś ukrywa duże wydatki. | 5 | oczywista odpowiedź |  |
| flags-0055 | Ktoś proponuje wspólny budżet na wspólne cele. | 6 |  |  |
| flags-0056 | Ktoś pożycza pieniądze i zapomina oddać. | 6 |  |  |
| flags-0057 | Ktoś staje po twojej stronie przy swojej rodzinie. | 7 |  |  |
| flags-0058 | Ktoś opowiada rodzicom każdą waszą sprzeczkę. | 8 |  |  |
| flags-0059 | Ktoś cieszy się, gdy dobrze się bawisz bez jego towarzystwa. | 6 |  |  |
| flags-0060 | Ktoś przegląda twoje polubienia w mediach społecznościowych. | 7 |  |  |
| flags-0061 | Ktoś zawsze zostawia ci ostatni kawałek ciasta. | 4 | duplikat flags-0046 | Usunąć |
| flags-0062 | Ktoś odpisuje „k” na długą wiadomość. | 8 |  |  |
| flags-0063 | Ktoś pamięta o twoich ważnych terminach. | 5 | oczywista odpowiedź |  |
| flags-0064 | Ktoś nigdy nie pyta, jak minął twój dzień. | 5 | oczywista odpowiedź; odwrotność flags-0030 | Usunąć |
| flags-0065 | Ktoś zaprasza cię do swoich planów z przyjaciółmi. | 6 |  |  |
| flags-0066 | Ktoś żartuje z twoich słabości przy innych. | 7 |  |  |
| food-0001 | Pizza | 7 |  |  |
| food-0002 | Sushi | 7 |  |  |
| food-0003 | Burgery | 7 |  |  |
| food-0004 | Pad thai | 7 |  |  |
| food-0005 | Pierogi | 7 |  |  |
| food-0006 | Tacos | 7 |  |  |
| food-0007 | Curry | 5 | „Curry” obejmuje 0028, 0032, 0045 — przy swipe mylące |  |
| food-0008 | Wielka sałatka z grillowanym halloumi | 6 | zbyt szczegółowe |  |
| food-0009 | Ramen | 7 |  |  |
| food-0010 | Makaron carbonara | 7 |  |  |
| food-0011 | Naleśniki | 6 | nakłada się z food-0029 |  |
| food-0012 | Falafel z hummusem | 7 |  |  |
| food-0013 | Kebab | 7 |  |  |
| food-0014 | Gołąbki | 7 |  |  |
| food-0015 | Risotto z grzybami | 7 |  |  |
| food-0016 | Pho | 7 |  |  |
| food-0017 | Paella | 7 |  |  |
| food-0018 | Lasagne | 7 |  |  |
| food-0019 | Dim sum | 7 |  |  |
| food-0020 | Bowl z łososiem | 7 |  |  |
| food-0021 | Zapiekanka | 7 |  |  |
| food-0022 | Shakshuka | 7 |  |  |
| food-0023 | Placki ziemniaczane | 7 |  |  |
| food-0024 | Chili con carne | 7 |  |  |
| food-0025 | Gnocchi | 7 |  |  |
| food-0026 | Burrito | 7 |  |  |
| food-0027 | Zupa krem z dyni | 7 |  |  |
| food-0028 | Tajskie zielone curry | 4 | duplikat food-0045 (tajskie zielone curry / curry tajskie) | Usunąć 0045 |
| food-0029 | Naleśniki z twarogiem | 6 |  |  |
| food-0030 | Grillowane warzywa | 7 |  |  |
| food-0031 | Fondue serowe | 7 |  |  |
| food-0032 | Kurczak tikka masala | 7 |  |  |
| food-0033 | Bibimbap | 7 |  |  |
| food-0034 | Gyros | 7 |  |  |
| food-0035 | Śniadanie na obiad | 8 | ciekawy pomysł |  |
| food-0036 | Quesadilla | 6 | nakłada się z food-0047 |  |
| food-0037 | Pasta z pesto | 7 |  |  |
| food-0038 | Bao z pieczonym mięsem | 7 |  |  |
| food-0039 | Deska serów i winogron | 7 |  |  |
| food-0040 | Zupa miso | 7 |  |  |
| food-0041 | Tortilla hiszpańska | 7 |  |  |
| food-0042 | Pierś z kurczaka z ryżem | 4 | nudne, „dietetyczne” — nie budzi chęci wyjścia |  |
| food-0043 | Pierożki gyoza | 7 |  |  |
| food-0045 | Curry tajskie | 3 | duplikat food-0028 | Usunąć |
| food-0046 | Żurek | 7 |  |  |
| food-0047 | Quesadilla z jalapeño | 5 | wariant food-0036 | Usunąć |
| food-0048 | Sałatka grecka | 7 |  |  |
| food-0049 | Bowl z warzywami i tofu | 6 | nakłada się z food-0020 |  |
| food-0050 | Skrzydełka z grilla | 7 |  |  |
| food-0051 | Hot dogi | 7 |  |  |
| forbidden-0001 | serio | 7 | bliskie forbidden-0007 i 0025 (serio/naprawdę/szczerze) |  |
| forbidden-0002 | dokładnie | 6 |  |  |
| forbidden-0003 | generalnie | 7 |  |  |
| forbidden-0004 | okej | 8 |  |  |
| forbidden-0005 | kawa | 6 |  |  |
| forbidden-0006 | zmęczenie | 6 |  |  |
| forbidden-0007 | naprawdę | 6 |  |  |
| forbidden-0008 | właściwie | 8 |  |  |
| forbidden-0009 | nie wiem | 8 |  |  |
| forbidden-0010 | w sumie | 8 |  |  |
| forbidden-0011 | jutro | 6 |  |  |
| forbidden-0012 | jedzenie | 5 |  |  |
| forbidden-0013 | telefon | 6 |  |  |
| forbidden-0014 | praca | 6 |  |  |
| forbidden-0015 | super | 6 |  |  |
| forbidden-0016 | no | 9 |  |  |
| forbidden-0017 | kochanie | 7 |  |  |
| forbidden-0018 | tak | 3 | „tak” przez cały dzień — praktycznie niemożliwe; licznik traci sens | „dokładnie tak” |
| forbidden-0019 | nie | 3 | „nie” przez cały dzień — praktycznie niemożliwe | „nie no” |
| forbidden-0020 | dzisiaj | 6 |  |  |
| forbidden-0021 | film | 6 |  |  |
| forbidden-0022 | dlaczego | 6 |  |  |
| forbidden-0023 | zaraz | 8 |  |  |
| forbidden-0024 | wiesz | 8 |  |  |
| forbidden-0025 | szczerze | 6 |  |  |
| forbidden-0026 | mama | 4 | może być bolesne dla osób, które straciły mamę albo nie mają z nią kontaktu | Usunąć |
| forbidden-0027 | pogoda | 5 |  |  |
| forbidden-0028 | kot | 6 |  |  |
| forbidden-0029 | pies | 6 |  |  |
| forbidden-0030 | dom | 6 |  |  |
| forbidden-0031 | spać | 6 |  |  |
| forbidden-0032 | głód | 6 |  |  |
| forbidden-0033 | weekend | 6 |  |  |
| forbidden-0034 | jakby | 9 |  |  |
| forbidden-0035 | spoko | 8 |  |  |
| forbidden-0036 | herbata | 6 |  |  |
| forbidden-0043 | może | 6 | bliskie forbidden-0051 (chyba) |  |
| forbidden-0044 | zawsze | 7 |  |  |
| forbidden-0045 | nigdy | 7 |  |  |
| forbidden-0046 | dobrze | 5 |  |  |
| forbidden-0050 | też | 5 | trudne do uniknięcia |  |
| forbidden-0051 | chyba | 6 |  |  |
| honest-0001 | Co jest dla ciebie trudne w naszym związku, ale o tym nie mówisz? ¦¦ Podziękujcie sobie za szczerość, zanim zaczniecie odpowiadać. | 9 |  |  |
| honest-0002 | Kiedy ostatnio było ci przykro, że cię nie słucham? ¦¦ Słuchajcie bez przerywania. | 8 |  |  |
| honest-0003 | Jaki mój nawyk najbardziej cię bawi, a jaki najbardziej męczy? ¦¦ Jeden mały krok na ten tydzień? | 6 | dwa pytania w jednym | Rozdzielić na dwie karty |
| honest-0004 | Czego się obawiasz, myśląc o naszej przyszłości? ¦¦ Co może was uspokoić? | 7 | duplikat znaczeniowy honest-0019 |  |
| honest-0005 | Czego chcesz więcej w codziennej czułości? ¦¦ Wybierzcie po jednej rzeczy na ten tydzień. | 7 |  |  |
| honest-0006 | Co myślisz o tym, jak wydajemy pieniądze? ¦¦ Co jedno zdanie mogłoby zmienić? | 8 |  |  |
| honest-0007 | Jaki moment z nami chcesz przeżyć jeszcze raz i dlaczego? | 6 | bliskie truth-0045 |  |
| honest-0008 | Jaka granica jest dla ciebie ważna, a może jej nie widzę? ¦¦ Jak dawać znać, gdy ją przekraczam? | 8 |  |  |
| honest-0009 | W jakiej sytuacji czujesz się niepewnie w naszej relacji? ¦¦ Czego wtedy potrzebujesz? | 8 |  |  |
| honest-0010 | Co z twojego domu rodzinnego chcesz przenieść do naszego, a czego nie? | 6 | bliskie truth-0038/0039 |  |
| honest-0011 | Po czym w moim zachowaniu czujesz miłość? ¦¦ Powiedz konkretnie. | 8 |  |  |
| honest-0012 | Jaką rozmowę odkładamy od dawna? ¦¦ Umówcie termin. | 9 |  |  |
| honest-0013 | Kiedy czujesz, że jesteśmy drużyną? ¦¦ Co to wzmacnia? | 8 |  |  |
| honest-0014 | Co z twojego dnia chcesz mi opowiadać, nawet bez pytania? ¦¦ Jak o to pytać? | 6 |  |  |
| honest-0015 | W czym mogę cię bardziej wspierać w tym miesiącu? ¦¦ Jeden konkret. | 7 |  |  |
| honest-0016 | Co w naszej codzienności chcesz zmienić jako pierwsze? ¦¦ Mały krok na start? | 7 |  |  |
| honest-0017 | Jakie słowa w kłótni najbardziej cię ranią? ¦¦ Jak ich unikać? | 9 |  |  |
| honest-0018 | Co mogę zmienić, żeby twój głos był lepiej słyszany? ¦¦ Słuchaj do końca, zanim odpowiesz. | 7 |  |  |
| honest-0019 | Czego się boisz, kiedy myślisz o naszej przyszłości? ¦¦ Nie oceniajcie — tylko słuchajcie. | 5 | duplikat honest-0004 | Usunąć |
| honest-0020 | Jaka rzecz, którą robię, czasem cię rani, choć tego nie zauważam? ¦¦ Podziękujcie sobie za odwagę. | 9 |  |  |
| honest-0021 | O jaką rzecz chcesz mnie poprosić, ale się wstydzisz? ¦¦ Możecie odpowiedzieć „przemyślę to”. | 8 |  |  |
| honest-0022 | Kiedy ostatnio pojawiło się w tobie poczucie pominięcia przeze mnie? ¦¦ Bez tłumaczenia się — najpierw zrozumienie. | 3 | nienaturalne („pojawiło się w tobie poczucie pominięcia przeze mnie”) | „Kiedy ostatnio czułeś/aś się przeze mnie pominięty/a?” → neutralnie: „Kiedy ostatnio zabrakło ci mojej uwagi?” |
| honest-0023 | Co jest dla ciebie najtrudniejsze w mówieniu „nie” mnie? ¦¦ Ustalcie jedno zdanie, które to ułatwi. | 8 |  |  |
| honest-0024 | Czy jest coś z przeszłości, co nadal między nami wisi? ¦¦ Możecie umówić się na dalszą rozmowę później. | 9 |  |  |
| knowme-0001 | Idealny poranek w weekend to… :: Długi sen / Śniadanie na mieście / Spacer albo sport / Kawa w łóżku ¦¦ Zróbcie taki poranek w tę sobotę. | 7 | bliskie knowme-0039 | — |
| knowme-0002 | Po kłótni najbardziej potrzebuję… :: Chwili ciszy / Przytulenia / Rozmowy od razu / Żartu na rozluźnienie ¦¦ Zapiszcie to w swojej instrukcji obsługi. | 8 |  |  |
| knowme-0003 | Moja ulubiona pora dnia to… :: Poranek / Popołudnie / Wieczór / Noc ¦¦ Co robicie zwykle o tej porze? | 6 |  |  |
| knowme-0004 | Najbardziej czuję twoją miłość, gdy… :: Słyszę miłe słowa / Spędzamy czas razem / Dostaję drobny prezent / Ktoś mi pomaga / Jest bliskość fizyczna ¦¦ Co możecie zrobić w tym tygodniu? | 7 | „Ktoś mi pomaga” — w karcie o „twojej” miłości powinno być „Pomagasz mi” | „…Słyszę miłe słowa / Spędzamy czas razem / Dostaję drobny prezent / Pomagasz mi / Jest bliskość fizyczna” |
| knowme-0005 | Gdyby dało się wyjechać jutro, wybieram… :: Góry / Morze / Wielkie miasto / Dzicz bez zasięgu ¦¦ Zaplanujcie jedno takie miejsce. | 7 |  |  |
| knowme-0006 | Przy zmęczeniu najlepiej działa na mnie… :: Drzemka / Jedzenie / Cisza / Rozmowa ¦¦ Jak możecie to sobie ułatwiać? | 6 | bliskie knowme-0036 | — |
| knowme-0007 | Nagle 1000 zł ekstra na koncie? Wtedy… :: Odkładam / Wydaję na podróż / Kupuję coś wymarzonego / Dzielę po trochu na wszystko ¦¦ Na co warto razem odłożyć razem? | 8 |  |  |
| knowme-0008 | Najlepsza część naszej pierwszej randki to… :: Rozmowa / Miejsce / Pożegnanie / Moment, gdy stres odpuścił ¦¦ Opowiedzcie ją sobie z dwóch stron. | 7 |  |  |
| knowme-0009 | Moja idealna kolacja na wynos to… :: Pizza / Sushi / Kebab albo burger / Coś azjatyckiego ¦¦ Zamówcie to w tym tygodniu. | 6 |  |  |
| knowme-0010 | Najbardziej boję się… :: Samotności / Porażki / Utraty bliskich / Nudy i stagnacji ¦¦ Jak możecie się w tym wspierać? | 8 |  |  |
| knowme-0011 | Moja supermoc byłaby… :: Teleportacja / Czytanie w myślach / Niewidzialność / Zatrzymywanie czasu ¦¦ Do czego przydałaby się wam razem? | 7 |  |  |
| knowme-0012 | Za pięć lat najbardziej chcę… :: Mieszkać gdzie indziej / Rozwijać karierę / Mieć więcej czasu wolnego / Założyć rodzinę albo dom ¦¦ Które plany macie wspólne? | 6 | opcja łączy dwie różne rzeczy („rodzinę albo dom”) | Rozdzielić: „Założyć rodzinę” / „Kupić dom” |
| knowme-0013 | Najchętniej spędzam wolny wieczór… :: Na kanapie / Ze znajomymi / Na mieście / Na czymś kreatywnym ¦¦ Zaplanujcie najbliższy wolny wieczór. | 6 | bliskie knowme-0044 | — |
| knowme-0014 | Gdy coś mnie gryzie, zwykle… :: Mówię od razu / Czekam, aż ktoś zapyta / Najpierw przemyślę to w ciszy / Udaję, że wszystko gra ¦¦ Jak dać sobie znać, że warto zapytać? | 7 | duplikat znaczeniowy knowme-0072 | — |
| knowme-0015 | Moje zwierzęce alter ego to… :: Kot / Pies / Leniwiec / Wydra ¦¦ Dlaczego właśnie tym? | 7 |  |  |
| knowme-0016 | Święta najbardziej lubię spędzać… :: Z dużą rodziną / Tylko we dwoje / Ze znajomymi / W podróży ¦¦ Jak chcecie spędzić najbliższe? | 7 |  |  |
| knowme-0017 | Moja ukryta przyjemność to… :: Słodycze o północy / Reality show / Długie kąpiele / Śpiewanie w aucie ¦¦ Kiedy ostatnio był na nią czas? | 8 |  |  |
| knowme-0018 | Najbardziej potrzebuję przestrzeni, gdy… :: Mam stres / Brakuje mi energii / Wracam z pracy / Czuję złość ¦¦ Jak dać sobie tę przestrzeń bez urazy? | 8 |  |  |
| knowme-0019 | Pierwsze, co zwróciło twoją uwagę we mnie, to… :: Uśmiech / Oczy / Głos / Poczucie humoru ¦¦ Przyznajcie się, co było naprawdę. | 3 | odwrócona perspektywa: w trybie „moja odpowiedź + zgadnij drugą osobę” pytanie dotyczy drugiej osoby („twoją uwagę we mnie”) — gracze nie wiedzą, czyją odpowiedź podają | „Pierwsze, co zwróciło moją uwagę w tobie, to…” |
| knowme-0020 | Gdy nie mogę zasnąć, zwykle… :: Scrolluję telefon / Czytam / Myślę o wszystkim naraz / Wstaję coś zjeść ¦¦ Jaki rytuał przed snem możecie wprowadzić? | 8 |  |  |
| knowme-0021 | Opisz jednym słowem nasz ostatni wspólny wyjazd. ¦¦ Porównajcie słowa — skąd taka różnica albo zgodność? | 6 | brak opcji — wynik rozstrzygany ręcznie; jedno słowo trudno „zgadnąć” dokładnie | — |
| knowme-0022 | Jedna rzecz, której chcę spróbować w tym roku. ¦¦ Którą z nich zrobicie razem? | 6 | brak opcji; zdanie bez „…” — nie wygląda jak pytanie | „Jedna rzecz, której chcę spróbować w tym roku, to…” |
| knowme-0023 | Moja ulubiona piosenka ostatnio to… ¦¦ Puśćcie ją sobie teraz. | 5 | brak opcji; prawie niemożliwe do zgadnięcia | Dodać opcje gatunków albo przenieść do „Pytania dnia” |
| knowme-0024 | Co daje mi ostatnio najwięcej dumy? ¦¦ Powiedzcie sobie, z czego jesteście dumni nawzajem. | 5 | duplikat knowme-0037 („duma”); brak opcji | Usunąć |
| knowme-0025 | Moja ulubiona pora roku to… :: Wiosna / Lato / Jesień / Zima | 6 | bliskie ranking-0009 | — |
| knowme-0026 | W wolny dzień budzę się o… :: Przed 8 / 8–10 / 10–12 / Po południu | 7 |  |  |
| knowme-0027 | Mój ulubiony deser :: Czekoladowy / Owocowy / Lody / Sernik | 3 | duplikat knowme-0061; opcje się nakładają (sernik może być owocowy, lody czekoladowe) | Usunąć |
| knowme-0028 | Najchętniej słucham… :: Popu / Rocka / Hip-hopu / Elektroniki / Wszystkiego | 6 |  |  |
| knowme-0029 | Gdy pada deszcz, najchętniej… :: Śpię / Czytam / Oglądam serial / Idę na spacer mimo to | 7 |  |  |
| knowme-0030 | Moja ulubiona przekąska na wieczór :: Chipsy / Popcorn / Owoce / Czekolada | 6 | bliskie ranking-0017 | — |
| knowme-0031 | Na urlopie najbardziej cieszy mnie… :: Jedzenie / Widoki / Spanie / Nowi ludzie | 7 |  |  |
| knowme-0032 | Moja wymarzona praca w innym życiu :: Gotowanie / Muzyka / Podróże / Ogrodnictwo | 6 |  |  |
| knowme-0033 | Najbardziej relaksuje mnie… :: Kąpiel / Sport / Gry / Natura | 6 | duplikat znaczeniowy knowme-0064 | — |
| knowme-0034 | Mój styl na imprezie :: Parkiet / Kuchnia i rozmowy / Wychodzę najwcześniej / Organizuję wszystko | 8 |  |  |
| knowme-0035 | Najbardziej doceniam w ludziach… :: Szczerość / Humor / Lojalność / Ciekawość | 5 | duplikat knowme-0071 (te same opcje) | Usunąć |
| knowme-0036 | Gdy jest mi źle, najbardziej pomaga… :: Rozmowa / Cisza / Ruch / Coś dobrego do jedzenia | 7 |  |  |
| knowme-0037 | Moja największa duma :: Praca / Relacje / Pasja / Pokonanie trudności | 7 |  |  |
| knowme-0038 | Najważniejsze w związku jest dla mnie… :: Zaufanie / Śmiech / Bliskość / Wspólne cele | 7 |  |  |
| knowme-0039 | Mój idealny dzień wolny zaczyna się od… :: Kawy / Treningu / Długiego snu / Śniadania na mieście | 6 |  |  |
| knowme-0040 | Najbardziej irytuje mnie w domu… :: Bałagan / Hałas / Pusta lodówka / Zimno | 7 |  |  |
| knowme-0041 | W kinie biorę… :: Popcorn słony / Popcorn słodki / Nachosy / Nic | 6 |  |  |
| knowme-0042 | Mój sposób na nudę to… :: Telefon / Sprzątanie / Wyjście z domu / Gotowanie | 6 |  |  |
| knowme-0043 | Moja ulubiona kuchnia świata to… :: Włoska / Japońska / Meksykańska / Indyjska / Polska | 6 |  |  |
| knowme-0044 | W weekend najchętniej… :: Wyjechać / Spotkać ludzi / Zostać w domu / Nadrobić sprawy | 6 |  |  |
| knowme-0045 | Najlepiej pracuje mi się… :: Rano / Po południu / Wieczorem / W nocy | 6 |  |  |
| knowme-0046 | Mój ulubiony środek transportu… :: Rower / Pociąg / Samochód / Pieszo | 6 |  |  |
| knowme-0047 | Moja rola w apokalipsie zombie… :: Strategia / Kuchnia / Pierwsza ofiara / Przywództwo | 8 |  |  |
| knowme-0048 | Moja przekąskowa wersja to… :: Chipsy / Czekolada / Orzechy / Owoc | 3 | niezrozumiałe („przekąskowa wersja”); duplikat knowme-0030 | Usunąć |
| knowme-0049 | Mój talent na teleturniej to… :: Ciekawostki / Szybkość / Blef / Szczęście | 6 |  |  |
| knowme-0050 | Moja piosenka na karaoke to… :: Ballada / Hit z lat 80. / Rap / Disco | 7 |  |  |
| knowme-0051 | Najbardziej lubię, gdy okazujesz mi czułość przez… :: Słowa / Dotyk / Gesty / Czas | 6 | bliskie knowme-0004 | — |
| knowme-0052 | Najlepszy moment na przytulenie to… :: Po pracy / Rano w kuchni / Przed snem / Bez okazji | 7 |  |  |
| knowme-0053 | Za dziesięć lat chcę mieszkać… :: Tu, gdzie teraz / W większym mieście / Na wsi / Za granicą | 7 |  |  |
| knowme-0054 | Moje następne wielkie marzenie to… :: Podróż / Dom / Nowa praca / Nowa pasja | 6 | bliskie knowme-0012 | — |
| knowme-0055 | Gdy mam gorszy dzień, kupuję sobie… :: Coś słodkiego / Ubranie / Książkę albo grę / Nic | 7 |  |  |
| knowme-0056 | Najlepsze wakacje w dzieciństwie to były… :: Nad morzem / W górach / U rodziny / Na obozie | 7 |  |  |
| knowme-0057 | Mój ulubiony przedmiot w szkole to… :: Matematykę / Język / Wf / Plastykę / Przerwy | 3 | błąd gramatyczny: opcje w bierniku („Matematykę”, „Plastykę”) po „to…” | „…:: Matematyka / Język / WF / Plastyka / Przerwy” |
| knowme-0058 | Najbardziej motywuje mnie… :: Uznanie / Pieniądze / Ciekawość / Ludzie | 7 |  |  |
| knowme-0059 | Gdy muszę podjąć trudną decyzję… :: Robię listę za i przeciw / Słucham intuicji / Pytam bliskich / Odkładam ją | 8 |  |  |
| knowme-0060 | Sekret zdradzam najszybciej… :: Tobie / Przyjaciołom / Rodzinie / Nikomu | 7 |  |  |
| knowme-0061 | Mój ulubiony deser to… :: Sernik / Lody / Tiramisu / Szarlotka | 7 |  |  |
| knowme-0062 | Głód zmienia mnie w… :: Marudę / Cichą myszkę / Gadułę / Nic się nie zmienia | 8 |  |  |
| knowme-0063 | Mój ulubiony dzień tygodnia to… :: Piątek / Sobota / Niedziela / Środa | 6 |  |  |
| knowme-0064 | Najlepiej odpoczywam przy… :: Muzyce / Serialu / Książce / Ruchu | 6 |  |  |
| knowme-0065 | W restauracji zawsze zamawiam… :: To samo co zwykle / Coś nowego / To, co poleca kelner / Najtańsze danie | 7 |  |  |
| knowme-0066 | Moje miejsce na kanapie to… :: Lewy róg / Prawy róg / Środek / Leżąc w poprzek | 8 |  |  |
| knowme-0067 | Mój najgorszy nawyk przy stole to… :: Telefon / Mlaskanie / Jedzenie z cudzego talerza / Za szybkie jedzenie | 7 |  |  |
| knowme-0068 | W horrorze ginę jako… :: Pierwsza osoba / W połowie / Na samym końcu / Przeżywam | 8 |  |  |
| knowme-0069 | Mój talent bezużyteczny to… :: Ruszanie uszami / Pamięć do tekstów reklam / Gwizdanie / Zgadywanie godziny | 7 |  |  |
| knowme-0070 | Moje imię w wersji superbohatera to… :: Kapitan Drzemka / Błyskawica / Cień / Pan Kanapka | 6 |  |  |
| knowme-0071 | Najbardziej cenię w ludziach… :: Szczerość / Humor / Lojalność / Ciekawość świata | 7 |  |  |
| knowme-0072 | Gdy coś mnie martwi, najpierw… :: Mówię o tym / Zamykam się w sobie / Szukam rozwiązań / Odwracam uwagę | 6 | duplikat znaczeniowy knowme-0014 | Usunąć |
| knowme-0073 | Moim największym źródłem energii są… :: Ludzie / Natura / Sen / Sukcesy | 7 |  |  |
| knowme-0074 | Najbardziej romantyczny gest to dla mnie… :: List / Kwiaty / Wspólny wyjazd / Kolacja zrobiona w domu | 7 |  |  |
| knowme-0075 | Najbardziej lubię, gdy mówisz mi… :: Że się liczę / Że we mnie wierzysz / Że tęsknisz / Że ci się podobam | 8 |  |  |
| knowme-0076 | Moja wymarzona praca za 10 lat to… :: To, co teraz / Coś kreatywnego / Własna firma / Mniej pracy, więcej życia | 7 |  |  |
| knowme-0077 | Największy wydatek, na który odkładam, to… :: Mieszkanie / Podróż / Samochód / Nic konkretnego | 6 |  |  |
| knowme-0078 | Moja pierwsza praca to było… :: Sklep / Gastronomia / Biuro / Praca sezonowa | 6 |  |  |
| knowme-0079 | W mojej rodzinie najważniejsze święto to… :: Boże Narodzenie / Wielkanoc / Urodziny / Żadne konkretne | 6 |  |  |
| knowme-0080 | Gdy ktoś mnie zawiedzie, potrzebuję… :: Przeprosin / Czasu / Wyjaśnienia / Zmiany zachowania | 8 |  |  |
| loyalty-0001 | Ktoś z twojej przeszłości pisze po latach „tęsknię”. Co robisz? :: Mówię drugiej połówce i nie odpisuję / Odpisuję grzecznie i mówię drugiej połówce / Ignoruję i nikomu nie mówię ¦¦ Co byłoby dla was w porządku? | 8 |  |  |
| loyalty-0002 | Ktoś ze znajomych zwierza ci się z sekretu, który dotyczy też twojej drugiej połówki. :: Mówię drugiej połówce / Zachowuję dla siebie / Proszę tę osobę, żeby sama powiedziała ¦¦ Gdzie jest granica tajemnicy? | 9 |  |  |
| loyalty-0003 | Ktoś atrakcyjny zaprasza cię na kawę „po koleżeńsku”. :: Idę i mówię drugiej połówce / Proponuję wspólne wyjście we troje / Odmawiam ¦¦ Co dla każdego z was znaczy flirt? | 8 |  |  |
| loyalty-0004 | Druga połówka prosi o kod do twojego telefonu. :: Daję bez problemu / Pytam, dlaczego / Wolę zachować prywatność ¦¦ Jaką prywatność chcecie mieć? | 9 |  |  |
| loyalty-0005 | Rodzina prosi o zachowanie pewnej sprawy w tajemnicy przed drugą połówką. :: Mówię mimo to / Szanuję prośbę rodziny / Najpierw przekonuję rodzinę ¦¦ Wobec kogo najpierw czujecie lojalność? | 8 |  |  |
| loyalty-0006 | Ktoś ze znajomych prosi o krycie przed swoją drugą połówką. :: Odmawiam / Kryję raz / Mówię, że to nie moja sprawa ¦¦ Gdzie jest granica przyjaźni? | 7 |  |  |
| loyalty-0007 | Ktoś w pracy regularnie pisze do ciebie wieczorami prywatnie. :: Mówię drugiej połówce / Stawiam granicę / Ignoruję ¦¦ Co jest dla was okej? | 8 |  |  |
| loyalty-0008 | Na wyjeździe służbowym nocujecie w tym samym hotelu z kimś z twojej przeszłości uczuciowej. :: Mówię od razu / Mówię po powrocie / Nie mówię, bo nic się nie dzieje ¦¦ Czego oczekujecie? | 8 |  |  |
| loyalty-0009 | Ktoś z twojej przeszłości pisze „tęsknię” w środku nocy. :: Mówię od razu / Odpisuję grzecznie i mówię rano / Blokuję bez słowa ¦¦ Czego się po sobie spodziewacie? | 4 | duplikat loyalty-0001 (była osoba pisze „tęsknię”) | Usunąć |
| loyalty-0010 | Na imprezie ktoś nieznajomy mocno z tobą flirtuje. :: Ucinam od razu / Rozmawiam, ale stawiam granicę / Szukam drugiej połówki ¦¦ Gdzie jest dla was granica? | 7 | duplikat loyalty-0019 |  |
| loyalty-0011 | Druga połówka prosi o zachowanie waszych planów przed rodziną w sekrecie. :: Dotrzymuję / Pytam dlaczego / Mówię tylko najbliższym ¦¦ Co jest tylko wasze? | 7 |  |  |
| loyalty-0012 | Ktoś z przyjaciół krytykuje twoją drugą połówkę za plecami. :: Bronię / Słucham i mówię swoje zdanie / Zmieniam temat ¦¦ Jak chcecie być bronieni? | 8 |  |  |
| loyalty-0013 | Dostajesz od kogoś z pracy prezent, który wydaje się zbyt osobisty. :: Oddaję / Mówię drugiej połówce / Przyjmuję i nic nie mówię ¦¦ Co jest dla was okej? | 7 |  |  |
| loyalty-0014 | Znajomy prosi o numer twojej drugiej połówki „w sprawie niespodzianki”. :: Daję / Pytam najpierw drugą połówkę / Przekazuję wiadomości osobiście ¦¦ Jak dbacie o prywatność? | 5 | opcja „Przekazuję wiadomości osobiście” — niejasna |  |
| loyalty-0015 | Widzisz, że druga połówka zostawiła otwarty czat na twoim laptopie. :: Zamykam bez czytania / Daję znać / Zerkam ¦¦ Co mówi o was ta odpowiedź? | 8 |  |  |
| loyalty-0016 | Dostajesz propozycję wspólnego projektu z kimś, z kim coś cię kiedyś łączyło. :: Biorę i mówię od razu / Odmawiam / Pytam drugą połówkę o zdanie ¦¦ Jak o tym rozmawiać? | 8 |  |  |
| loyalty-0017 | Ktoś z przeszłości pisze „tęsknię za naszymi rozmowami”. :: Odpisuję neutralnie / Pokazuję drugiej połówce / Nie odpisuję ¦¦ Co byłoby dla was w porządku? | 4 | trzecia wersja „ktoś z przeszłości pisze, że tęskni” (0001, 0009) | Usunąć |
| loyalty-0018 | Znajomi planują wyjazd bez par. :: Jadę / Pytam drugą połówkę / Odmawiam ¦¦ Jakie macie zasady? | 6 | „bez par” — niejasne (bez partnerów?) | „Znajomi planują wyjazd tylko w swoim gronie, bez drugich połówek.” |
| loyalty-0019 | Ktoś na imprezie wyraźnie z tobą flirtuje. :: Ucinam od razu / Mówię, że mam drugą połówkę / Rozmawiam dalej, bez flirtu ¦¦ Gdzie jest wasza granica? | 4 | duplikat loyalty-0010 | Usunąć |
| makeup-0001 | Co mnie zabolało? | 6 |  |  |
| makeup-0002 | Czego teraz potrzebuję? | 5 | duplikat makeup-0009 |  |
| makeup-0003 | Co mogę zrobić lepiej? | 5 | duplikat makeup-0004 |  |
| makeup-0004 | Co mogę zrobić, żeby było lepiej dzisiaj? | 6 |  |  |
| makeup-0005 | Co jest dla mnie ważne, żeby do ciebie dotarło? | 7 |  |  |
| makeup-0006 | Za co dziękuję ci mimo kłótni? | 8 |  |  |
| makeup-0007 | Jaką zasadę ustalimy na następny raz? | 8 |  |  |
| makeup-0008 | Które twoje słowa dotarły do mnie inaczej, niż miały? | 8 |  |  |
| makeup-0009 | Czego potrzebujesz teraz: rozmowy, przytulenia czy chwili ciszy? | 7 |  |  |
| makeup-0010 | Jaką jedną rzecz możemy zrobić jutro inaczej? | 6 | bliskie makeup-0007 |  |
| makeup-0011 | Co w tej kłótni było naprawdę o czymś innym? | 9 |  |  |
| makeup-0012 | Które moje zdanie zabolało najbardziej? | 4 | niejasna perspektywa: „moje zdanie” — czyje? karty mieszają 1. i 2. osobę (0001–0007 „mnie”, 0009/0013/0015 „ty”) | „Które moje słowa najbardziej cię zabolały?” |
| makeup-0013 | Co doceniasz w tym, jak próbujemy to naprawić? | 7 |  |  |
| makeup-0014 | Jaki sygnał da znać, że potrzebujemy przerwy w rozmowie? | 8 |  |  |
| makeup-0015 | Co z tej rozmowy jest dla ciebie najważniejsze do zapamiętania? | 6 |  |  |
| memorytest-0001 | Jakie jest ulubione danie drugiej połówki? | 5 | pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) |  |
| memorytest-0002 | Jak miał na imię pierwszy zwierzak drugiej połówki (albo wymarzony)? | 3 | duplikat memorytest-0023; „(albo wymarzony)” miesza fakt z marzeniem; pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) | Usunąć |
| memorytest-0003 | W jakim mieście urodziła się twoja druga połówka? | 5 | pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) |  |
| memorytest-0004 | Jaki jest ulubiony kolor drugiej połówki? | 5 | pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) |  |
| memorytest-0005 | Jaki film druga połówka może oglądać w kółko? | 6 | pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) |  |
| memorytest-0006 | Co druga połówka zamawia w kawiarni? | 6 | pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) |  |
| memorytest-0007 | Jaki jest ulubiony napój drugiej połówki latem? | 5 | pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) |  |
| memorytest-0008 | Jaka piosenka zawsze poprawia humor drugiej połówce? | 6 | pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) |  |
| memorytest-0009 | Czego druga połówka boi się najbardziej? | 6 | pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) |  |
| memorytest-0010 | Jak druga połówka lubi spędzać urodziny? | 6 | pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) |  |
| memorytest-0011 | Jaki jest wymarzony kierunek podróży drugiej połówki? | 6 | pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) |  |
| memorytest-0012 | Jaką książkę albo serial druga połówka poleca wszystkim? | 6 | pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) |  |
| memorytest-0013 | Jakiego jedzenia druga połówka nie znosi? | 6 | pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) |  |
| memorytest-0014 | Jak ma na imię osoba, z którą druga połówka przyjaźni się najbliżej? | 4 | duplikat znaczeniowy memorytest-0025; pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) | Usunąć |
| memorytest-0015 | O której druga połówka najchętniej chodzi spać? | 5 | pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) |  |
| memorytest-0016 | Jaki zapach druga połówka lubi najbardziej? | 5 | pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) |  |
| memorytest-0017 | Jak druga połówka pije kawę albo herbatę? | 6 | pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) |  |
| memorytest-0018 | Jaki był pierwszy koncert drugiej połówki? | 6 | pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) |  |
| memorytest-0019 | Dokąd prowadził nasz pierwszy wspólny wyjazd? | 4 | wspólny fakt — obie osoby znają tę samą odpowiedź; typowanie cudzej odpowiedzi nic nie sprawdza | Przenieść do „Nasza historia” |
| memorytest-0020 | Jakie jedzenie było na naszej pierwszej randce? | 4 | j.w. — wspólny fakt |  |
| memorytest-0021 | Jaki był nasz pierwszy wspólny film? | 4 | j.w. — wspólny fakt |  |
| memorytest-0022 | Jakiego koloru była rzecz, którą druga połówka miała na sobie przy pierwszym spotkaniu? | 4 | zawiłe („kolor rzeczy, którą miała na sobie”); pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) | „W jakim kolorze druga połówka była na pierwszym spotkaniu?” |
| memorytest-0023 | Jak nazywało się pierwsze zwierzę drugiej połówki? | 5 | pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) |  |
| memorytest-0025 | Z kim druga połówka przyjaźni się najdłużej? | 5 | pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) |  |
| memorytest-0026 | Jaki rozmiar butów nosi druga połówka? | 5 | pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) |  |
| memorytest-0027 | Jakiej pizzy druga połówka zawsze zamawia? | 3 | błąd gramatyczny („Jakiej pizzy … zamawia”) | „Jaką pizzę druga połówka zawsze zamawia?” |
| memorytest-0028 | Jakie było nasze pierwsze wspólne zdjęcie? | 4 | wspólny fakt |  |
| memorytest-0029 | Jaki prezent dała ci druga połówka jako pierwszy? | 5 | pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) |  |
| memorytest-0030 | Jakiego przedmiotu w szkole druga połówka nie znosi do dziś? | 5 | pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) |  |
| mission-0001 | Użyj w rozmowie słowa „flaming” trzy razy. | 6 | ten sam szablon „wpleć słowo X” co mission-0009, 0026, 0019 |  |
| mission-0002 | Dotknij ramienia drugiej połówki pięć razy w ciągu dnia. | 5 | dziwne, mechaniczne |  |
| mission-0003 | Zrób drugiej połówce napój, o który nikt nie prosił. | 7 |  |  |
| mission-0004 | Zanuć tę samą melodię co najmniej trzy razy. | 6 | bliskie mission-0015 |  |
| mission-0005 | Zapytaj drugą połówkę o coś z dzieciństwa. | 6 | bliskie mission-0011 |  |
| mission-0006 | Zostaw drugiej połówce karteczkę w nieoczywistym miejscu. | 7 | duplikat mission-0023 |  |
| mission-0007 | Przybij drugiej połówce piątkę bez powodu dwa razy. | 7 |  |  |
| mission-0008 | Wspomnij przy drugiej połówce wasz pierwszy wspólny wyjazd. | 6 |  |  |
| mission-0009 | Wpleć dziś słowo „ananas” dwa razy w rozmowę. | 5 | szablon „wpleć słowo” |  |
| mission-0010 | Spraw, żeby druga połówka zaśmiała się trzy razy przed kolacją. | 7 |  |  |
| mission-0011 | Zapytaj o ulubiony film z dzieciństwa, nie zdradzając misji. | 6 |  |  |
| mission-0012 | Użyj w rozmowie cytatu z filmu. | 7 |  |  |
| mission-0013 | Przytul drugą połówkę od tyłu raz w ciągu dnia. | 7 |  |  |
| mission-0014 | Pochwal coś, co druga połówka ma na sobie. | 7 |  |  |
| mission-0015 | Zanuć piosenkę z waszej pierwszej randki. | 7 |  |  |
| mission-0016 | Zaproponuj wspólny spacer bez podawania powodu. | 6 |  |  |
| mission-0017 | Powiedz „dziękuję” za coś drobnego trzy razy. | 7 |  |  |
| mission-0018 | Spraw, żeby druga połówka sama zaproponowała herbatę. | 7 |  |  |
| mission-0019 | Przemyć dziś w rozmowie cytat z bajki niepostrzeżenie. | 6 |  |  |
| mission-0020 | Zrób dziś trzy komplementy obcym przedmiotom na głos. | 8 |  |  |
| mission-0021 | Zakończ trzy wiadomości dziś słowem „bum”. | 8 |  |  |
| mission-0022 | Spraw, żeby druga połówka powiedziała „pomidor”, nie prosząc o to wprost. | 9 |  |  |
| mission-0023 | Zostaw w domu ukrytą karteczkę z komplementem. | 5 | duplikat mission-0006 | Usunąć |
| mission-0024 | Wymyśl dziś dla was nową ksywkę i użyj jej trzy razy. | 8 |  |  |
| mission-0025 | Zrób dziś coś miłego dla drugiej połówki tak, żeby pozostało tajemnicą, od kogo to. | 7 |  |  |
| mission-0026 | Przemyć dziś w rozmowie słowo „kosmos” trzy razy. | 5 | szablon „wpleć słowo” — trzeci raz | Usunąć |
| mission-0027 | Spraw, żeby druga połówka zaśpiewała choć fragment piosenki. | 7 |  |  |
| mission-0028 | Zrób dziś zdjęcie drugiej połówki w zabawnym momencie. | 7 |  |  |
| mission-0030 | Przez cały dzień zakończ każdą wiadomość komplementem. | 7 |  |  |
| movies-0001 | Komedia romantyczna | 7 |  |  |
| movies-0002 | Horror na noc | 7 |  |  |
| movies-0003 | Dokument przyrodniczy | 7 |  |  |
| movies-0004 | Animacja dla dorosłych dzieci | 4 | niejasne („Animacja dla dorosłych dzieci”) | „Animacja, na której płaczą dorośli” |
| movies-0005 | Thriller kryminalny | 7 |  |  |
| movies-0006 | Science fiction | 7 |  |  |
| movies-0007 | Klasyk sprzed 1990 | 6 | nakłada się z movies-0054 |  |
| movies-0008 | Sitcom na kilka odcinków | 6 | duplikat znaczeniowy movies-0050 |  |
| movies-0009 | Film o podróży w czasie | 7 |  |  |
| movies-0010 | Musical | 7 |  |  |
| movies-0011 | Film o napadzie | 7 |  |  |
| movies-0012 | Dokument kulinarny | 5 | duplikat movies-0048 (dokument kulinarny/o jedzeniu) | Usunąć 0048 |
| movies-0013 | Komedia z lat 90. | 7 |  |  |
| movies-0014 | Film na faktach | 7 |  |  |
| movies-0015 | Western | 7 |  |  |
| movies-0016 | Kino skandynawskie | 6 |  |  |
| movies-0017 | Film sportowy | 7 |  |  |
| movies-0018 | Serial kryminalny na jeden sezon | 5 | nakłada się z movies-0053 |  |
| movies-0019 | Anime | 7 |  |  |
| movies-0020 | Film świąteczny | 7 |  |  |
| movies-0021 | Thriller psychologiczny | 7 |  |  |
| movies-0022 | Film katastroficzny | 7 |  |  |
| movies-0023 | Dramat sądowy | 7 |  |  |
| movies-0024 | Film o miłości na odległość | 4 | duplikat movies-0034 (miłość na odległość) | Usunąć |
| movies-0025 | Film, który już znacie i chcecie zobaczyć znowu | 7 |  |  |
| movies-0026 | Film niemy z muzyką na żywo | 5 | mało realne w domu |  |
| movies-0027 | Film przygodowy z poszukiwaniem skarbu | 7 |  |  |
| movies-0028 | Stand-up | 7 |  |  |
| movies-0029 | Komedia o podróży, która idzie nie tak | 7 |  |  |
| movies-0030 | Komedia o zamianie ciał | 7 |  |  |
| movies-0031 | Parodia filmów akcji | 7 |  |  |
| movies-0032 | Melodramat na łzy | 7 |  |  |
| movies-0033 | Romans kostiumowy | 7 |  |  |
| movies-0034 | Historia miłosna na odległość | 5 | duplikat movies-0024 |  |
| movies-0035 | Film o drugiej szansie w miłości | 7 |  |  |
| movies-0036 | Thriller z zaskakującym zakończeniem | 7 |  |  |
| movies-0037 | Kryminał w stylu „kto zabił?” | 7 |  |  |
| movies-0038 | Horror o nawiedzonym domu | 7 |  |  |
| movies-0039 | Horror komediowy | 7 |  |  |
| movies-0040 | Kosmiczna przygoda | 7 |  |  |
| movies-0041 | Dystopia | 7 |  |  |
| movies-0042 | Film o sztucznej inteligencji | 7 |  |  |
| movies-0043 | Fantasy z magią i smokami | 7 |  |  |
| movies-0044 | Baśń dla dorosłych | 7 |  |  |
| movies-0045 | Animacja studia ze łzami w oczach | 3 | niezrozumiałe („Animacja studia ze łzami w oczach”) — prawdopodobnie aluzja do konkretnego studia | „Animacja, przy której się wzruszycie” |
| movies-0046 | Film poklatkowy | 7 |  |  |
| movies-0047 | Dokument kryminalny | 7 |  |  |
| movies-0048 | Dokument o jedzeniu | 4 | duplikat movies-0012 | Usunąć |
| movies-0049 | Dokument muzyczny | 7 |  |  |
| movies-0050 | Sitcom do obejrzenia od początku | 5 | duplikat movies-0008 | Usunąć |
| movies-0051 | Reality show o gotowaniu | 6 |  |  |
| movies-0052 | Miniserial na jeden weekend | 6 |  |  |
| movies-0053 | Serial kryminalny | 5 | nakłada się z movies-0018 |  |
| movies-0054 | Klasyk czarno-biały | 7 |  |  |
| movies-0055 | Film z waszego dzieciństwa | 7 |  |  |
| ranking-0001 | Ułóż od najważniejszego: co sprawia, że dzień jest dobry? :: Sen / Jedzenie / Czas razem / Ruch / Spokój w pracy | 8 |  |  |
| ranking-0002 | Ułóż od najważniejszego plany na najbliższe lata :: Podróże / Mieszkanie / Kariera / Zdrowie / Rodzina | 7 | bliskie ranking-0013 |  |
| ranking-0003 | Ułóż od najgorszego zachowania w kinie :: Rozmowy / Telefon / Szeleszczenie / Kopanie w fotel | 8 |  |  |
| ranking-0004 | Ułóż od najmilszego sposoby okazywania miłości :: Słowa / Dotyk / Prezenty / Pomoc / Wspólny czas | 6 | te same opcje co ranking-0020 (języki miłości) |  |
| ranking-0005 | Ułóż od najbardziej kuszącego :: Safari / Zorza polarna / Rejs po Morzu Śródziemnym / Road trip po USA | 6 |  |  |
| ranking-0006 | Ułóż od tego, na co najchętniej wydajecie :: Jedzenie na mieście / Podróże / Ubrania / Technologia / Hobby | 6 | „wydajecie” — ranking jest indywidualny, a pytanie o parę | „…na co najchętniej wydajesz” |
| ranking-0007 | Uszereguj obowiązki od najmniej lubianego :: Zmywanie / Pranie / Odkurzanie / Zakupy / Wynoszenie śmieci | 7 |  |  |
| ranking-0008 | Uszereguj idealne śniadania :: Jajecznica / Owsianka / Naleśniki / Kanapki / Jogurt z owocami | 6 |  |  |
| ranking-0009 | Uszereguj pory roku :: Wiosna / Lato / Jesień / Zima | 4 | nudne; duplikat knowme-0025 | Usunąć |
| ranking-0010 | Uszereguj sposoby na leniwą niedzielę :: Serial / Spacer / Gotowanie / Drzemka / Gry | 5 | duplikat znaczeniowy ranking-0016 | Usunąć |
| ranking-0011 | Uszereguj, co najbardziej buduje zaufanie :: Szczerość / Dotrzymywanie słowa / Obecność w trudnych chwilach / Przejrzystość / Szacunek dla granic | 8 |  |  |
| ranking-0012 | Uszereguj, co najbardziej pomaga po kłótni :: Przeprosiny / Przytulenie / Rozmowa / Czas osobno / Żart | 8 |  |  |
| ranking-0013 | Uszereguj wartości na przyszłość :: Zdrowie / Wolność / Bezpieczeństwo / Przygoda / Rodzina | 7 |  |  |
| ranking-0014 | Uszereguj najgorsze supermoce :: Kichanie konfetti / Czytanie myśli gołębi / Teleport tylko do łazienki / Niewidzialność tylko łokci | 8 |  |  |
| ranking-0015 | Uszereguj najbardziej irytujące dźwięki :: Mlaskanie / Skrzypienie drzwi / Budzik / Kapanie kranu / Klikanie długopisem | 8 |  |  |
| ranking-0016 | Uszereguj idealny leniwy dzień :: Spanie do południa / Serial / Spacer / Gotowanie / Gry | 6 |  |  |
| ranking-0017 | Uszereguj przekąski na wieczór filmowy :: Popcorn / Chipsy / Czekolada / Owoce / Nachos | 5 | bliskie knowme-0030 |  |
| ranking-0018 | Uszereguj sposoby na podróż :: Samolot / Pociąg / Samochód / Autokar / Prom | 5 | bliskie compat-0057 |  |
| ranking-0019 | Uszereguj gesty czułości :: Pocałunek w czoło / Trzymanie za rękę / Przytulenie od tyłu / Głaskanie po włosach / Masaż | 7 |  |  |
| ranking-0020 | Uszereguj języki miłości :: Słowa / Czas / Dotyk / Pomoc / Prezenty | 3 | duplikat ranking-0004 (identyczne opcje) | Usunąć |
| ranking-0021 | Uszereguj najgorsze miejsca na randkę :: Poczekalnia u dentysty / Pralnia / Parking / Kolejka w urzędzie / Winda | 8 |  |  |
| rapid-0001 | Szybko! :: Kawa / Herbata | 6 | duplikat znaczeniowy wouldrather-0007 |  |
| rapid-0002 | Szybko! :: Pies / Kot | 6 | duplikat rapid-0062 |  |
| rapid-0003 | Szybko! :: Pizza / Sushi | 6 |  |  |
| rapid-0004 | Szybko! :: Morze / Góry | 6 |  |  |
| rapid-0005 | Szybko! :: Rano / Wieczorem | 6 |  |  |
| rapid-0006 | Szybko! :: Skarpetki do sandałów / Ananas na pizzy | 8 |  |  |
| rapid-0007 | Szybko! :: Film / Serial | 6 |  |  |
| rapid-0008 | Szybko! :: Słodkie / Słone | 6 |  |  |
| rapid-0009 | Szybko! :: Lato / Zima | 6 |  |  |
| rapid-0010 | Szybko! :: Prysznic / Kąpiel | 5 | banalne |  |
| rapid-0011 | Szybko! :: Książka / Podcast | 6 |  |  |
| rapid-0012 | Szybko! :: Karaoke / Taniec | 5 | duplikat znaczeniowy rapid-0157 | Usunąć 0157 |
| rapid-0013 | Szybko! :: Pobudka o 6 / Pobudka o 10 | 7 |  |  |
| rapid-0014 | Szybko! :: Śniadanie na słodko / Śniadanie na słono | 6 |  |  |
| rapid-0015 | Szybko! :: Miód / Dżem | 4 | nudne | „Szybko! :: Ostatni kawałek pizzy dla mnie / Ostatni kawałek dla ciebie” → neutralnie bez ja/ty: „Ostatni kawałek: dzielimy / losujemy” |
| rapid-0016 | Szybko! :: Kino / Teatr | 6 |  |  |
| rapid-0017 | Szybko! :: Frytki / Ziemniaki puree | 6 | bliskie rapid-0139 |  |
| rapid-0018 | Szybko! :: Ketchup / Majonez | 6 | bliskie rapid-0138 |  |
| rapid-0019 | Szybko! :: Lody / Ciasto | 6 |  |  |
| rapid-0020 | Szybko! :: Kanapa / Łóżko | 6 |  |  |
| rapid-0021 | Szybko! :: Spacer / Rower | 6 |  |  |
| rapid-0022 | Szybko! :: Gotowanie / Sprzątanie | 6 |  |  |
| rapid-0023 | Szybko! :: Zakupy w sklepie / Zakupy online | 6 |  |  |
| rapid-0024 | Szybko! :: Woda gazowana / Woda niegazowana | 4 | nudne | — |
| rapid-0025 | Szybko! :: Zielona herbata / Czarna herbata | 4 | nudne | — |
| rapid-0026 | Szybko! :: Pisanie / Dzwonienie | 6 | bliskie rapid-0027 i 0147 |  |
| rapid-0027 | Szybko! :: Wiadomość głosowa / Wiadomość tekstowa | 6 |  |  |
| rapid-0028 | Szybko! :: Poranek / Popołudnie | 5 | bliskie rapid-0005 | Usunąć |
| rapid-0029 | Szybko! :: Pomidorowa / Rosół | 6 |  |  |
| rapid-0030 | Szybko! :: Kubek / Filiżanka | 3 | nudne, bez znaczenia | „Szybko! :: Jeden wspólny kubek / Każde swój ulubiony” |
| rapid-0031 | Szybko! :: Pełna lodówka / Pusta lodówka i zamawianie | 7 |  |  |
| rapid-0032 | Szybko! :: Budzik / Bez budzika | 6 |  |  |
| rapid-0033 | Szybko! :: Paryż / Rzym | 6 |  |  |
| rapid-0034 | Szybko! :: Japonia / Meksyk | 6 |  |  |
| rapid-0035 | Szybko! :: Dom na wsi / Mieszkanie w centrum | 6 | bliskie rapid-0064/0116/0161 (dom czy miasto) |  |
| rapid-0036 | Szybko! :: Pociąg / Samolot | 6 |  |  |
| rapid-0037 | Szybko! :: Namiot / Hotel | 6 |  |  |
| rapid-0038 | Szybko! :: Safari / Rejs | 6 |  |  |
| rapid-0039 | Szybko! :: Narty / Snowboard | 6 |  |  |
| rapid-0040 | Szybko! :: Zorza polarna / Wodospady | 6 |  |  |
| rapid-0041 | Szybko! :: Wyspa tropikalna / Skandynawski fiord | 6 |  |  |
| rapid-0042 | Szybko! :: Kamper / Jacht | 6 | duplikat rapid-0162 |  |
| rapid-0043 | Szybko! :: Supermoc latania / Supermoc niewidzialności | 6 |  |  |
| rapid-0044 | Szybko! :: Zombie / Wampiry | 7 |  |  |
| rapid-0045 | Szybko! :: Piraci / Ninja | 6 |  |  |
| rapid-0046 | Szybko! :: Jedno dziecko / Gromadka | 2 | zakłada posiadanie dzieci, brak opcji „bez dzieci” — wyklucza część par | „Szybko! :: Dzieci kiedyś / Bez dzieci / Jeszcze nie wiem” (albo usunąć z trybu szybkiego) |
| rapid-0047 | Szybko! :: Disco polo / Opera | 7 |  |  |
| rapid-0048 | Szybko! :: Wąsy / Broda | 3 | niejasne, czyje wąsy; opcje związane z płcią | Usunąć |
| rapid-0049 | Szybko! :: Dinozaury / Smoki | 6 |  |  |
| rapid-0050 | Szybko! :: Krawat / Mucha | 4 | element stroju związany z płcią, niejasne, dla kogo | Usunąć |
| rapid-0051 | Szybko! :: Karaoke solo / Karaoke w duecie | 6 |  |  |
| rapid-0052 | Szybko! :: Ananas / Kokos | 6 |  |  |
| rapid-0053 | Szybko! :: Przytulanie / Całowanie | 7 |  |  |
| rapid-0054 | Szybko! :: Masaż pleców / Masaż stóp | 6 |  |  |
| rapid-0055 | Szybko! :: Liścik / Niespodzianka | 6 |  |  |
| rapid-0056 | Szybko! :: Świece / Lampki | 6 |  |  |
| rapid-0057 | Szybko! :: Trzymanie za rękę / Ramię w ramię | 4 | „Ramię w ramię” — niejasne jako alternatywa | „Trzymanie za rękę / Pod rękę” |
| rapid-0058 | Szybko! :: Komplement / Prezent | 6 |  |  |
| rapid-0059 | Szybko! :: Wolny taniec / Szalony taniec | 7 |  |  |
| rapid-0060 | Szybko! :: Pocałunek na dzień dobry / Pocałunek na dobranoc | 7 |  |  |
| rapid-0061 | Szybko! :: Ślub duży / Ślub kameralny | 5 | zakłada ślub; trzecia wersja wesela w grze (wouldrather 0047/0079/0099, rapid-0124) | Usunąć |
| rapid-0062 | Szybko! :: Kot / Pies w przyszłym domu | 5 | duplikat rapid-0002 | Usunąć |
| rapid-0063 | Szybko! :: Ogród / Balkon | 6 |  |  |
| rapid-0064 | Szybko! :: Miasto / Wieś | 6 |  |  |
| rapid-0065 | Szybko! :: Kupić / Wynająć | 7 |  |  |
| rapid-0066 | Szybko! :: Nowe auto / Podróż dookoła świata | 6 |  |  |
| rapid-0067 | Szybko! :: Oszczędzać / Wydawać | 6 |  |  |
| rapid-0068 | Szybko! :: Gotówka / Karta | 6 |  |  |
| rapid-0069 | Szybko! :: Markowe / Okazje | 6 |  |  |
| rapid-0070 | Szybko! :: Budżet w aplikacji / Budżet w głowie | 6 |  |  |
| rapid-0071 | Szybko! :: Święta u nas / Święta u rodziny | 6 |  |  |
| rapid-0072 | Szybko! :: Duża rodzina / Mała rodzina | 4 | niejasne: rodzina pochodzenia czy własna? | „Szybko! :: Rodzinne święta w 20 osób / Święta we dwoje” |
| rapid-0073 | Szybko! :: Niedzielny obiad / Niedzielny brunch | 6 |  |  |
| rapid-0074 | Szybko! :: Pierwsza randka / Pierwszy wyjazd | 6 |  |  |
| rapid-0075 | Szybko! :: Zdjęcia w telefonie / Wydrukowane zdjęcia | 6 |  |  |
| rapid-0076 | Szybko! :: Pamiątki z podróży / Tylko wspomnienia | 6 |  |  |
| rapid-0077 | Szybko! :: Rozmowa od razu / Rozmowa jutro | 7 |  |  |
| rapid-0078 | Szybko! :: Przeprosiny słowami / Przeprosiny gestem | 6 |  |  |
| rapid-0079 | Szybko! :: Szczerość / Delikatność | 8 |  |  |
| rapid-0080 | Szybko! :: Przygoda / Stabilność | 7 |  |  |
| rapid-0081 | Szybko! :: Wspomnienia / Plany | 6 |  |  |
| rapid-0082 | Szybko! :: Rozum / Serce | 7 |  |  |
| rapid-0083 | Szybko! :: Wspólny kalendarz / Osobne kalendarze | 7 |  |  |
| rapid-0084 | Szybko! :: Wspólne hasło do Netflixa / Osobne konta | 7 |  |  |
| rapid-0085 | Szybko! :: Wieczór we dwoje / Wieczór osobno | 7 |  |  |
| rapid-0086 | Szybko! :: Goście w domu / Spotkanie na mieście | 6 |  |  |
| rapid-0087 | Szybko! :: Randka w kawiarni / Randka na spacerze | 6 |  |  |
| rapid-0088 | Szybko! :: Pierwszy krok ja / Pierwszy krok ty | 1 | BŁĄD LOGICZNY: „ja/ty” znaczy co innego dla każdej osoby, a zgodność liczona jest po indeksie opcji — gdy obie osoby zgadzają się, kto zrobił pierwszy krok, gra pokazuje niezgodność | Przenieść do „Kto z nas?” jako „Kto zrobił pierwszy krok?” |
| rapid-0089 | Szybko! :: Lajki u byłych są okej / Lajki u byłych nie są okej | 8 |  |  |
| rapid-0090 | Szybko! :: Mówić o zazdrości / Przemilczeć zazdrość | 8 |  |  |
| rapid-0091 | Szybko! :: Jajecznica / Jajko na miękko | 6 |  |  |
| rapid-0092 | Szybko! :: Czekolada gorzka / Czekolada mleczna | 6 |  |  |
| rapid-0093 | Szybko! :: Okno otwarte / Okno zamknięte w nocy | 7 |  |  |
| rapid-0094 | Szybko! :: Jedna kołdra / Dwie kołdry | 8 |  |  |
| rapid-0095 | Szybko! :: Sushi / Pierogi | 6 |  |  |
| rapid-0096 | Szybko! :: Winda / Schody | 6 |  |  |
| rapid-0097 | Szybko! :: Kawa z mlekiem / Czarna kawa | 6 |  |  |
| rapid-0098 | Szybko! :: Pizza na cienkim / Pizza na grubym | 6 |  |  |
| rapid-0099 | Szybko! :: Słuchawki / Głośnik | 6 |  |  |
| rapid-0100 | Szybko! :: Papierowa książka / E-book | 6 |  |  |
| rapid-0101 | Szybko! :: Ciepła kołdra / Lekki koc | 6 |  |  |
| rapid-0102 | Szybko! :: Lody waniliowe / Lody czekoladowe | 6 |  |  |
| rapid-0103 | Szybko! :: Szybkie zakupy z listą / Spacer po sklepie bez listy | 6 |  |  |
| rapid-0104 | Szybko! :: Burger / Kebab | 6 |  |  |
| rapid-0105 | Szybko! :: Planować / Improwizować | 7 |  |  |
| rapid-0106 | Szybko! :: Mieć płetwy / Mieć rogi | 6 |  |  |
| rapid-0107 | Szybko! :: Pingwiny / Flamingi | 6 |  |  |
| rapid-0108 | Szybko! :: Śpiewać jak robot / Mówić jak pirat | 6 |  |  |
| rapid-0109 | Szybko! :: Kosmos / Głębia oceanu | 7 |  |  |
| rapid-0110 | Szybko! :: Czarodziej / Rycerz | 6 |  |  |
| rapid-0111 | Szybko! :: Żelki / Lizaki | 6 |  |  |
| rapid-0112 | Szybko! :: Kostium kota / Kostium dinozaura | 6 |  |  |
| rapid-0113 | Szybko! :: Islandia / Bali | 6 |  |  |
| rapid-0114 | Szybko! :: Nowy Jork / Tokio | 6 |  |  |
| rapid-0115 | Szybko! :: Lot balonem / Skok ze spadochronem | 7 |  |  |
| rapid-0116 | Szybko! :: Domek w górach / Mieszkanie nad morzem | 6 |  |  |
| rapid-0117 | Szybko! :: Podróż w przeszłość / Podróż w przyszłość o 100 lat | 6 | bliskie wouldrather-0012 |  |
| rapid-0118 | Szybko! :: Pocałunek w czoło / Pocałunek w policzek | 6 |  |  |
| rapid-0119 | Szybko! :: Wspólne gotowanie / Wspólny taniec | 6 |  |  |
| rapid-0120 | Szybko! :: Wspólny prysznic / Masaż olejkiem | 7 |  |  |
| rapid-0121 | Szybko! :: Wiadomość z czułym słowem / Zdjęcie z buziakiem | 6 |  |  |
| rapid-0122 | Szybko! :: Mały pies / Duży pies | 6 |  |  |
| rapid-0123 | Szybko! :: Stare mieszkanie z duszą / Nowe mieszkanie z windą | 6 |  |  |
| rapid-0124 | Szybko! :: Wesele latem / Wesele zimą | 4 | zakłada ślub; kolejna wersja wesela | Usunąć |
| rapid-0125 | Szybko! :: Wspólne konto / Osobne konta | 7 |  |  |
| rapid-0126 | Szybko! :: Drogi urlop raz / Tanie wyjazdy często | 6 |  |  |
| rapid-0127 | Szybko! :: Wspólne święta z obiema rodzinami / Święta na zmianę | 7 |  |  |
| rapid-0128 | Szybko! :: Pierwszy pocałunek / Pierwsze „kocham cię” | 7 |  |  |
| rapid-0129 | Szybko! :: Wspólne zdjęcia / Wspólne filmiki | 6 |  |  |
| rapid-0130 | Szybko! :: Pisać o problemie / Mówić o problemie | 6 |  |  |
| rapid-0131 | Szybko! :: Spokój / Ekscytacja | 7 |  |  |
| rapid-0132 | Szybko! :: Kilka bliskich osób / Wiele znajomych | 7 |  |  |
| rapid-0133 | Szybko! :: Wiedzieć wszystko / Mieć swoje sekrety | 8 |  |  |
| rapid-0134 | Szybko! :: Wspólne hobby / Osobne hobby | 7 |  |  |
| rapid-0135 | Szybko! :: Miłość od pierwszego wejrzenia / Miłość z przyjaźni | 8 |  |  |
| rapid-0137 | Szybko! :: Pierogi ruskie / Pierogi z mięsem | 6 |  |  |
| rapid-0138 | Szybko! :: Ketchup / Musztarda | 5 | bliskie rapid-0018 |  |
| rapid-0139 | Szybko! :: Frytki / Ziemniaki z wody | 5 | bliskie rapid-0017 | Usunąć |
| rapid-0140 | Szybko! :: Poranna kawa w łóżku / Poranna kawa przy oknie | 6 |  |  |
| rapid-0141 | Szybko! :: Spacer w deszczu / Herbata pod kocem | 6 |  |  |
| rapid-0142 | Szybko! :: Zmywarka / Zmywanie ręczne | 6 |  |  |
| rapid-0144 | Szybko! :: Sobota / Niedziela | 6 |  |  |
| rapid-0146 | Szybko! :: Pomarańczowy sok / Jabłkowy sok | 3 | nudne | Usunąć |
| rapid-0147 | Szybko! :: Wiadomość tekstowa / Emoji | 5 | bliskie rapid-0026/0027 |  |
| rapid-0148 | Szybko! :: Ciepła herbata / Zimna lemoniada | 6 |  |  |
| rapid-0149 | Szybko! :: Tramwaj / Autobus | 4 | nudne, zależy od miasta | Usunąć |
| rapid-0150 | Szybko! :: Długie włosy / Krótkie włosy | 3 | niejasne: czyje włosy — swoje czy drugiej osoby? Może dotknąć wyglądu | Usunąć |
| rapid-0151 | Szybko! :: Wschód słońca / Zachód słońca | 6 | bliskie telepathy-0106 |  |
| rapid-0152 | Szybko! :: Koncert / Festiwal | 6 |  |  |
| rapid-0153 | Szybko! :: Piraci / Kosmici | 5 | bliskie rapid-0045 |  |
| rapid-0154 | Szybko! :: Smok / Jednorożec | 5 | bliskie rapid-0049 |  |
| rapid-0155 | Szybko! :: Mówić tylko szeptem / Mówić tylko krzykiem | 6 |  |  |
| rapid-0156 | Szybko! :: Ogon / Skrzydła | 4 | duplikat wouldrather-0008/0074 (ogon/skrzydła) | Usunąć |
| rapid-0157 | Szybko! :: Taniec / Śpiew | 4 | duplikat rapid-0012 | Usunąć |
| rapid-0158 | Szybko! :: Rozmawiać ze zwierzętami / Znać wszystkie języki | 5 | duplikat wouldrather-0014 | Usunąć |
| rapid-0159 | Szybko! :: Przytulanie na łyżeczkę / Spanie twarzą w twarz | 8 |  |  |
| rapid-0160 | Szybko! :: Randka niespodzianka / Randka zaplanowana razem | 7 |  |  |
| rapid-0161 | Szybko! :: Dom z ogrodem / Mieszkanie z tarasem | 5 | bliskie rapid-0035 | Usunąć |
| rapid-0162 | Szybko! :: Kamper / Żaglówka | 4 | duplikat rapid-0042 | Usunąć |
| rapid-0163 | Szybko! :: Praca na etacie / Własna firma | 7 |  |  |
| rapid-0164 | Szybko! :: Stare listy / Stare zdjęcia | 6 |  |  |
| rapid-0165 | Szybko! :: Safari w Afryce / Zorza polarna | 6 |  |  |
| rapid-0166 | Szybko! :: Podróż pociągiem przez kontynent / Rejs dookoła świata | 5 | bliskie wouldrather-0042 | Usunąć |
| rapid-0167 | Szybko! :: Przeprosić od razu / Przeprosić po namyśle | 7 |  |  |
| restaurants-0001 | Włoska trattoria | 7 |  |  |
| restaurants-0002 | Bar z ramenem | 7 |  |  |
| restaurants-0003 | Food trucki | 6 | duplikat restaurants-0028 |  |
| restaurants-0004 | Kolacja degustacyjna | 6 |  |  |
| restaurants-0005 | Kawiarnia ze śniadaniami | 7 |  |  |
| restaurants-0006 | Bar mleczny | 6 | nakłada się z restaurants-0022 |  |
| restaurants-0007 | Wegańska knajpka | 7 |  |  |
| restaurants-0008 | Bar z przekąskami i planszówkami | 6 | duplikat restaurants-0034 |  |
| restaurants-0009 | Bistro z kuchnią francuską | 7 |  |  |
| restaurants-0010 | Pierogarnia | 7 |  |  |
| restaurants-0011 | Steakhouse | 7 |  |  |
| restaurants-0012 | Restauracja gruzińska | 7 |  |  |
| restaurants-0013 | Bar tapas | 7 |  |  |
| restaurants-0014 | Knajpka z widokiem | 6 | duplikat znaczeniowy restaurants-0031 |  |
| restaurants-0015 | Lodziarnia rzemieślnicza | 7 |  |  |
| restaurants-0016 | Hala z jedzeniem | 6 | duplikat restaurants-0030 |  |
| restaurants-0017 | Restauracja indyjska | 7 |  |  |
| restaurants-0018 | Pizzeria neapolitańska | 7 |  |  |
| restaurants-0019 | Kawiarnia z ciastami | 7 |  |  |
| restaurants-0020 | Restauracja meksykańska | 7 |  |  |
| restaurants-0021 | Restauracja koreańska z grillem | 6 | duplikat restaurants-0026 |  |
| restaurants-0022 | Bar mleczny z deserami | 4 | „Bar mleczny z deserami” — wariant 0006 | Usunąć |
| restaurants-0023 | Piknik z jedzeniem na wynos | 7 |  |  |
| restaurants-0024 | Restauracja sushi z taśmą | 7 |  |  |
| restaurants-0025 | Wietnamska knajpka | 7 |  |  |
| restaurants-0026 | Koreański grill | 3 | duplikat restaurants-0021 | Usunąć |
| restaurants-0027 | Pizzeria z piecem opalanym drewnem | 7 |  |  |
| restaurants-0028 | Food truck | 3 | duplikat restaurants-0003 | Usunąć |
| restaurants-0029 | Kebab po północy | 7 |  |  |
| restaurants-0030 | Hala z jedzeniem z wielu kuchni | 4 | duplikat restaurants-0016 | Usunąć |
| restaurants-0031 | Restauracja z widokiem na miasto | 4 | duplikat restaurants-0014 | Usunąć |
| restaurants-0032 | Brunch z naleśnikami | 7 |  |  |
| restaurants-0033 | Piekarnia z kawą | 7 |  |  |
| restaurants-0034 | Bar z grami planszowymi | 4 | duplikat restaurants-0008 | Usunąć |
| restaurants-0035 | Winiarnia z przekąskami | 7 |  |  |
| restaurants-0036 | Bar z koktajlami na dachu | 8 |  |  |
| restaurants-0037 | Pub z quizem | 8 |  |  |
| restaurants-0038 | Wegańska burgerownia | 6 | nakłada się z restaurants-0007/0039 |  |
| restaurants-0039 | Bistro roślinne | 5 | nakłada się z restaurants-0007 |  |
| restaurants-0040 | Karczma z regionalną kuchnią | 7 |  |  |
| restaurants-0041 | Restauracja z kuchnią kraju, który jest dla was nowy | 8 |  |  |
| restaurants-0042 | Kawiarnia z kotami | 7 |  |  |
| roulette-0001 | Zadanie: opowiedz suchar, ale z pełną powagą. | 8 |  |  |
| roulette-0002 | Nagroda: 5 minut drapania po plecach. | 6 |  |  |
| roulette-0003 | Zadanie: zrób herbatę drugiej połówce w ciągu 3 minut. | 6 |  |  |
| roulette-0004 | Nagroda: wybierasz dzisiejszy film. | 6 |  |  |
| roulette-0005 | Zadanie: naśladuj drugą połówkę przez 20 sekund. | 8 |  |  |
| roulette-0006 | Nagroda: przytulenie na życzenie w dowolnym momencie dnia. | 7 |  |  |
| roulette-0007 | Zadanie: opowiedz o swoim dniu w trzech słowach. | 6 |  |  |
| roulette-0008 | Nagroda: druga osoba robi ci kolację. | 7 | kategoria humor przy nagrodzie |  |
| roulette-0009 | Zadanie: pokaż swoje najśmieszniejsze zdjęcie w telefonie. | 5 | pokazywanie zdjęć z telefonu może być niekomfortowe |  |
| roulette-0010 | Nagroda: jutro to ty wybierasz muzykę w aucie. | 6 | zakłada auto |  |
| roulette-0011 | Zadanie: zrób 10 przysiadów, licząc na głos w obcym języku. | 7 |  |  |
| roulette-0012 | Nagroda: 10 minut przytulania bez telefonu. | 6 |  |  |
| roulette-0013 | Zadanie: wymyśl toast na cześć waszej pary. | 7 |  |  |
| roulette-0014 | Nagroda: jedno „tak” na dowolną drobną prośbę. | 8 |  |  |
| roulette-0015 | Zadanie: zrób przez minutę reklamę waszej lodówki. | 8 |  |  |
| roulette-0016 | Zadanie: powiedz zdanie od tyłu. | 5 | niejasne: „zdanie od tyłu” — jakie zdanie? słowa czy litery? | „Zadanie: powiedz od tyłu, litera po literze, swoje imię i nazwisko.” |
| roulette-0017 | Zadanie: zrób portret drugiej połówki z przedmiotów na stole. | 8 |  |  |
| roulette-0018 | Zadanie: wymyśl rap o waszym kocie, psie albo roślinie. | 6 | zakłada zwierzę albo roślinę |  |
| roulette-0019 | Zadanie: przez 30 sekund mów jak przewodnik po waszym mieszkaniu. | 8 |  |  |
| roulette-0020 | Zadanie: zaśpiewaj „sto lat” w stylu metalowym. | 8 |  |  |
| roulette-0021 | Zadanie: zrób zdjęcie, jakby to była okładka albumu. | 7 |  |  |
| roulette-0022 | Zadanie: wymyśl nazwę dla waszej przyszłej łodzi. | 6 |  |  |
| roulette-0023 | Zadanie: zrób drugiej połówce 2-minutowy masaż ramion. | 5 | duplikat znaczeniowy dare-0018 |  |
| roulette-0024 | Zadanie: posprzątaj jedną rzecz, której druga połówka nie lubi sprzątać. | 7 |  |  |
| roulette-0025 | Zadanie: przygotuj przekąskę w 5 minut. | 6 |  |  |
| roulette-0026 | Nagroda: druga osoba zmywa dziś za ciebie. | 6 |  |  |
| roulette-0027 | Nagroda: wybierasz jutrzejsze śniadanie. | 6 |  |  |
| roulette-0028 | Nagroda: 15 minut tylko dla siebie bez pytań. | 7 |  |  |
| roulette-0029 | Nagroda: druga osoba przynosi ci napój pod koc. | 7 |  |  |
| roulette-0030 | Nagroda: jedno „pomiń” na dowolny obowiązek w tym tygodniu. | 7 |  |  |
| roulette-0031 | Nagroda: pocałunek w miejscu, które wybierzesz. | 7 |  |  |
| roulette-0032 | Nagroda: wieczór, na którym to ty decydujesz o wszystkim. | 7 |  |  |
| telepathy-0001 | Morze | 6 | bliskie telepathy-0034 (Ocean) i 0069 (Morze Śródziemne) |  |
| telepathy-0002 | Niedziela | 6 |  |  |
| telepathy-0003 | Pierwsza randka | 8 |  |  |
| telepathy-0004 | Śniadanie | 6 |  |  |
| telepathy-0005 | Wakacje | 6 |  |  |
| telepathy-0006 | Zima | 6 |  |  |
| telepathy-0007 | Kot | 6 |  |  |
| telepathy-0008 | Pocałunek | 7 |  |  |
| telepathy-0009 | Kolor | 6 |  |  |
| telepathy-0010 | Owoc | 6 |  |  |
| telepathy-0011 | Kawa | 6 |  |  |
| telepathy-0012 | Deszcz | 6 |  |  |
| telepathy-0013 | Pociąg | 6 |  |  |
| telepathy-0014 | Lody | 6 |  |  |
| telepathy-0015 | Plaża | 6 |  |  |
| telepathy-0016 | Księżyc | 7 |  |  |
| telepathy-0017 | Pies | 6 |  |  |
| telepathy-0018 | Piątek | 6 |  |  |
| telepathy-0019 | Kino | 6 |  |  |
| telepathy-0020 | Ogień | 5 | bliskie telepathy-0100 (Ognisko) |  |
| telepathy-0021 | Góry | 6 |  |  |
| telepathy-0022 | Czekolada | 6 |  |  |
| telepathy-0023 | Samolot | 6 |  |  |
| telepathy-0024 | Koc | 6 |  |  |
| telepathy-0025 | Gitara | 6 |  |  |
| telepathy-0026 | Wiosna | 6 |  |  |
| telepathy-0027 | Pizza | 6 |  |  |
| telepathy-0028 | Las | 6 |  |  |
| telepathy-0029 | Urodziny | 7 |  |  |
| telepathy-0030 | Rower | 6 |  |  |
| telepathy-0031 | Śnieg | 6 |  |  |
| telepathy-0032 | Taniec | 6 |  |  |
| telepathy-0033 | Książka | 6 |  |  |
| telepathy-0034 | Ocean | 6 |  |  |
| telepathy-0035 | Kwiaty | 6 |  |  |
| telepathy-0036 | Muzyka | 6 |  |  |
| telepathy-0037 | Słońce | 6 |  |  |
| telepathy-0038 | Herbata | 6 |  |  |
| telepathy-0039 | Poduszka | 6 |  |  |
| telepathy-0040 | Wakacje nad jeziorem | 4 | bliskie telepathy-0005 (Wakacje) i 0103 (Jezioro); dwuczłonowe hasło utrudnia skojarzenie w 5 s | Usunąć |
| telepathy-0041 | Ślub | 6 | zakłada plany ślubne — ok jako skojarzenie |  |
| telepathy-0042 | Prezent | 6 |  |  |
| telepathy-0043 | Burza | 6 |  |  |
| telepathy-0044 | Pierścionek | 6 |  |  |
| telepathy-0045 | Ser | 4 | nijakie hasło | „Fondue” |
| telepathy-0046 | Ptak | 6 |  |  |
| telepathy-0047 | Ogród | 6 |  |  |
| telepathy-0048 | Taksówka | 5 |  |  |
| telepathy-0049 | Zegar | 5 |  |  |
| telepathy-0050 | Lustro | 7 |  |  |
| telepathy-0051 | Wino | 6 |  |  |
| telepathy-0052 | Pomarańcza | 6 |  |  |
| telepathy-0053 | Wyspa | 6 |  |  |
| telepathy-0054 | Kanapa | 6 |  |  |
| telepathy-0055 | Mapa | 6 |  |  |
| telepathy-0056 | Gwiazdy | 6 |  |  |
| telepathy-0057 | Jesień | 6 |  |  |
| telepathy-0058 | Kuchnia | 6 |  |  |
| telepathy-0059 | Telefon | 5 |  |  |
| telepathy-0060 | Sen | 6 |  |  |
| telepathy-0061 | Paryż | 6 |  |  |
| telepathy-0062 | Rakieta | 6 |  |  |
| telepathy-0063 | Tęcza | 6 |  |  |
| telepathy-0064 | Ciasto | 6 |  |  |
| telepathy-0065 | Koncert | 6 |  |  |
| telepathy-0066 | Mydło | 3 | nudne, brak wspólnego skojarzenia | Usunąć |
| telepathy-0067 | Zamek | 6 |  |  |
| telepathy-0068 | Kapelusz | 6 |  |  |
| telepathy-0069 | Morze Śródziemne | 4 | zbyt bliskie telepathy-0001 (Morze) | Usunąć |
| telepathy-0070 | Pierwszy pocałunek | 8 |  |  |
| telepathy-0071 | Pingwin | 6 |  |  |
| telepathy-0072 | Dinozaur | 6 |  |  |
| telepathy-0073 | Skarpetki | 6 |  |  |
| telepathy-0074 | Banan | 6 |  |  |
| telepathy-0075 | Pirat | 6 |  |  |
| telepathy-0076 | Jednorożec | 6 |  |  |
| telepathy-0077 | Kosmita | 6 |  |  |
| telepathy-0078 | Kaczka | 6 |  |  |
| telepathy-0079 | Robot | 6 |  |  |
| telepathy-0080 | Duch | 6 |  |  |
| telepathy-0081 | Smok | 6 |  |  |
| telepathy-0082 | Kapcie | 6 |  |  |
| telepathy-0083 | Popcorn | 6 |  |  |
| telepathy-0084 | Żyrafa | 6 |  |  |
| telepathy-0085 | Balon | 6 |  |  |
| telepathy-0086 | Czarodziej | 6 |  |  |
| telepathy-0087 | Leniwiec | 6 |  |  |
| telepathy-0088 | Ośmiornica | 6 |  |  |
| telepathy-0089 | Karaoke | 6 |  |  |
| telepathy-0090 | Tost | 6 |  |  |
| telepathy-0091 | Poniedziałek | 7 |  |  |
| telepathy-0092 | Śniadanie w łóżku | 7 |  |  |
| telepathy-0093 | Lotnisko | 6 |  |  |
| telepathy-0094 | Plecak | 6 |  |  |
| telepathy-0095 | Kominek | 6 |  |  |
| telepathy-0096 | Truskawki | 6 |  |  |
| telepathy-0097 | Rower wodny | 6 |  |  |
| telepathy-0098 | Kolacja przy świecach | 7 |  |  |
| telepathy-0099 | Biblioteka | 6 | bliskie telepathy-0033 (Książka) |  |
| telepathy-0100 | Ognisko | 6 |  |  |
| telepathy-0101 | Fotel | 6 |  |  |
| telepathy-0102 | Kanapka | 6 |  |  |
| telepathy-0103 | Jezioro | 6 |  |  |
| telepathy-0104 | Rynek | 6 |  |  |
| telepathy-0105 | Sylwester | 7 |  |  |
| telepathy-0106 | Zachód słońca | 6 |  |  |
| telepathy-0107 | Piżama | 6 |  |  |
| telepathy-0108 | Kubek | 4 | nijakie hasło | Usunąć |
| telepathy-0109 | Lodówka | 5 |  |  |
| telepathy-0110 | Ciasteczka | 5 | bliskie telepathy-0064 (Ciasto) |  |
| telepathy-0111 | Spacer | 6 |  |  |
| telepathy-0112 | Mgła | 6 |  |  |
| telepathy-0113 | Pociąg nocny | 5 | bliskie telepathy-0013 (Pociąg) | Usunąć |
| telepathy-0114 | Gry planszowe | 5 | bliskie wouldrather-0011 |  |
| telepathy-0115 | Wanna | 6 |  |  |
| telepathy-0116 | Bałwan | 5 | bliskie telepathy-0031 (Śnieg) |  |
| telepathy-0117 | Hamak | 6 |  |  |
| telepathy-0118 | Kawiarnia | 5 | bliskie telepathy-0011 (Kawa) |  |
| telepathy-0119 | Las sosnowy | 4 | bliskie telepathy-0028 (Las) | Usunąć |
| telepathy-0120 | Kemping | 6 |  |  |
| telepathy-0121 | Latarnia | 6 |  |  |
| telepathy-0122 | Zupa | 6 |  |  |
| telepathy-0123 | Teatr | 6 |  |  |
| telepathy-0124 | Balkon | 6 |  |  |
| telepathy-0125 | Port | 6 |  |  |
| telepathy-0126 | Przyprawy | 5 |  |  |
| telepathy-0127 | Kartka pocztowa | 6 |  |  |
| telepathy-0128 | Szalik | 6 |  |  |
| telepathy-0129 | Rogal | 6 |  |  |
| telepathy-0130 | Ogórek | 5 |  |  |
| telepathy-0131 | Arbuz | 6 |  |  |
| telepathy-0132 | Grill | 6 |  |  |
| telepathy-0133 | Jesienne liście | 4 | bliskie telepathy-0057 (Jesień) | Usunąć |
| telepathy-0134 | Wodospad | 6 |  |  |
| telepathy-0135 | Muszelka | 6 |  |  |
| telepathy-0136 | Słonecznik | 6 |  |  |
| telepathy-0137 | Wędrówka | 6 |  |  |
| telepathy-0138 | Piknik | 6 |  |  |
| telepathy-0139 | Kwiaciarnia | 4 | bliskie telepathy-0035 (Kwiaty) | Usunąć |
| telepathy-0140 | Toast | 3 | myli się z telepathy-0090 „Tost” (toast/tost) — w 5 s gracze wpiszą różne rzeczy z powodu dwuznaczności | „Szampan” |
| telepathy-0141 | Kangur | 6 |  |  |
| telepathy-0142 | Wampir | 6 |  |  |
| telepathy-0143 | Gumowa kaczka | 7 |  |  |
| telepathy-0144 | Lama | 6 |  |  |
| telepathy-0145 | Jeżozwierz | 6 |  |  |
| telepathy-0146 | Ninja | 6 |  |  |
| telepathy-0147 | Mumia | 6 |  |  |
| telepathy-0148 | Wróżka | 6 |  |  |
| telepathy-0149 | Taco | 6 |  |  |
| telepathy-0150 | Kapibara | 7 |  |  |
| telepathy-0151 | Kalendarz | 4 | nijakie hasło | Usunąć |
| telepathy-0152 | Róża | 6 |  |  |
| telepathy-0153 | Tort | 5 | bliskie telepathy-0064 (Ciasto) i 0110 (Ciasteczka) |  |
| telepathy-0154 | Most | 6 |  |  |
| telepathy-0155 | Klucz | 6 |  |  |
| telepathy-0156 | Miód | 6 |  |  |
| telepathy-0157 | Rzeka | 6 |  |  |
| telepathy-0158 | Motyl | 6 |  |  |
| telepathy-0159 | Okno | 6 |  |  |
| telepathy-0160 | Chleb | 6 |  |  |
| telepathy-0161 | Jabłko | 6 |  |  |
| telepathy-0162 | Serce | 7 |  |  |
| telepathy-0163 | Pustynia | 6 |  |  |
| telepathy-0164 | Bajka | 6 |  |  |
| telepathy-0165 | Wulkan | 6 |  |  |
| telepathy-0166 | Kaktus | 6 |  |  |
| telepathy-0167 | Nocne niebo | 5 | bliskie telepathy-0056 (Gwiazdy) |  |
| telepathy-0168 | Kompas | 6 |  |  |
| telepathy-0169 | Karuzela | 6 |  |  |
| telepathy-0170 | Puzzle | 6 |  |  |
| truth-0001 | Jaka była twoja pierwsza myśl o mnie po naszym spotkaniu? | 7 | bliskie truth-0007 i 0059 (pierwsze wrażenie) |  |
| truth-0002 | Jaka randkowa wpadka z twojej przeszłości jest najbardziej żenująca? | 8 |  |  |
| truth-0003 | Co od dawna chcesz mi powiedzieć, ale jeszcze nie padło? | 9 |  |  |
| truth-0004 | Jaki mój nawyk po cichu kopiujesz? | 8 |  |  |
| truth-0005 | Kiedy ostatnio pojawiła się u ciebie zazdrość? | 8 |  |  |
| truth-0006 | Jakie marzenie z dzieciństwa wciąż chcesz spełnić? | 7 |  |  |
| truth-0007 | Jaki szczegół we mnie rzucił ci się w oczy jako pierwszy? | 6 | bliskie truth-0001 |  |
| truth-0008 | Która nasza rozmowa najbardziej utkwiła ci w pamięci? | 7 |  |  |
| truth-0009 | Jaki prezent od kogoś bliskiego pamiętasz najbardziej? | 5 | „od kogoś bliskiego” — ogólnikowe, nie dotyczy pary | „Jaki prezent od kogoś był totalnie nietrafiony?” |
| truth-0010 | Jaka była najśmieszniejsza sytuacja z naszego wspólnego wyjazdu? | 7 |  |  |
| truth-0011 | Jaką piosenkę śpiewasz, gdy nikt nie słyszy? | 6 | bliskie truth-0069 |  |
| truth-0012 | Jakie jest twoje najdziwniejsze połączenie jedzenia? | 6 |  |  |
| truth-0013 | Kiedy ostatnio słuchanie było tylko na niby i dlaczego? | 3 | nienaturalne zdanie po przeróbce na formę neutralną („słuchanie było tylko na niby”) | „Przy jakim temacie udajesz, że słuchasz?” |
| truth-0014 | Jaka jest twoja najbardziej bezużyteczna umiejętność? | 7 |  |  |
| truth-0015 | Jaki serial oglądasz w tajemnicy przed światem? | 7 |  |  |
| truth-0016 | Jaka najgłupsza rzecz wydawała ci się kiedyś prawdą? | 7 |  |  |
| truth-0017 | Czego mnie nauczyło bycie z tobą, choć o tym nie wiesz? | 2 | odwrócona perspektywa: „czego MNIE nauczyło bycie z TOBĄ” — odpowiadająca osoba ma mówić o cudzych odczuciach; zdanie nie ma sensu | „Czego nauczyło cię bycie ze mną?” |
| truth-0018 | Kiedy ostatnio poczucie docenienia było naprawdę mocne? | 3 | nienaturalne („poczucie docenienia było naprawdę mocne”) | „Kiedy ostatnio ktoś naprawdę cię docenił?” |
| truth-0019 | Jaka decyzja z przeszłości najbardziej cię ukształtowała? | 7 | bliskie truth-0063 |  |
| truth-0020 | Co sprawia, że czujesz się bezpiecznie w naszym związku? | 6 | duplikat znaczeniowy truth-0024 |  |
| truth-0021 | O czym marzysz, ale boisz się powiedzieć na głos? | 8 |  |  |
| truth-0022 | Czego nowego ostatnio o sobie wiesz? | 4 | nienaturalne („czego nowego o sobie wiesz”) | „Czego ostatnio dowiedziałeś się o sobie?” → neutralnie: „Co ostatnio odkrywasz w sobie?” |
| truth-0023 | Kiedy ostatnio była w tobie prawdziwa duma? | 4 | nienaturalne („była w tobie prawdziwa duma”) | „Co ostatnio napawa cię dumą?” |
| truth-0024 | Co sprawia, że czujesz się przy mnie bezpiecznie? | 5 | duplikat truth-0020 | Usunąć |
| truth-0025 | Jaką lekcję z poprzednich lat chcesz zabrać w przyszłość? | 6 |  |  |
| truth-0026 | Czego najbardziej potrzebujesz, gdy jest ci smutno? | 7 |  |  |
| truth-0027 | Która twoja cecha jest najczęściej źle rozumiana? | 8 |  |  |
| truth-0028 | Za czym tęsknisz z dzieciństwa? | 6 |  |  |
| truth-0029 | Co chcesz, żeby zawsze było dla mnie jasne na twój temat? | 6 | ciężkie, niejasne sformułowanie | „Co chcesz, żebym zawsze o tobie pamiętał/a?” → neutralnie: „Czego nigdy nie mam o tobie zapomnieć?” |
| truth-0030 | W którym momencie pojawiło się w tobie zaufanie do mnie? | 8 |  |  |
| truth-0031 | Co mogę robić, żeby trudne rzeczy łatwiej do mnie trafiały? | 5 | zawiłe („trudne rzeczy łatwiej do mnie trafiały”) | „Jak mam reagować, żeby łatwiej było mi mówić trudne rzeczy?” |
| truth-0032 | Czy jest coś, o co boisz się mnie zapytać? | 9 |  |  |
| truth-0033 | Jaka obietnica między nami jest dla ciebie najważniejsza? | 8 |  |  |
| truth-0034 | Jak wyobrażasz sobie nasz zwykły wtorek za pięć lat? | 7 |  |  |
| truth-0035 | Jakiej umiejętności chcesz się nauczyć w tym roku? | 5 | banalne, bliskie daily-0066 | — |
| truth-0036 | Gdzie chcesz spędzić swoje 50. urodziny? | 5 | odległe dla 20–30-latków | — |
| truth-0037 | Jaką wspólną tradycję chcesz stworzyć? | 6 | bliskie daily-0065 |  |
| truth-0038 | Jaką rzecz z domu rodzinnego chcesz powtórzyć u nas? | 7 |  |  |
| truth-0039 | A czego zdecydowanie nie chcesz powtarzać? | 3 | zależy od poprzedniej karty („A czego…”) — losowana osobno nie ma kontekstu | „Czego z domu rodzinnego nie chcesz powtarzać u nas?” |
| truth-0040 | Kto z rodziny najbardziej cię ukształtował? | 7 |  |  |
| truth-0041 | Jak mają wyglądać nasze święta za kilka lat? | 6 |  |  |
| truth-0042 | Na co wydajesz pieniądze bez żalu? | 6 |  |  |
| truth-0043 | Jaki był twój najgłupszy zakup? | 7 |  |  |
| truth-0044 | Co znaczy dla ciebie „mieć wystarczająco”? | 7 |  |  |
| truth-0045 | Jaki nasz wspólny dzień chcesz przeżyć jeszcze raz? | 7 |  |  |
| truth-0046 | Który prezent ode mnie najmocniej został ci w pamięci? | 6 |  |  |
| truth-0047 | Kiedy był nasz największy wspólny atak śmiechu? | 7 |  |  |
| truth-0048 | Jaka piosenka kojarzy ci się z nami? | 6 | bliskie daily-0058 |  |
| truth-0049 | Jaki jest twój najdziwniejszy nawyk, o którym nie wiem? | 8 |  |  |
| truth-0050 | Jaka głupota z twojej przeszłości miała komuś zaimponować? | 8 |  |  |
| truth-0051 | Jaka jest twoja najbardziej nietrafiona opinia z przeszłości? | 7 |  |  |
| truth-0052 | W jakiej piosence źle słyszysz słowa? | 7 |  |  |
| truth-0053 | Jaki drobny gest daje ci poczucie, że jest miłość? | 4 | nienaturalne („poczucie, że jest miłość”) | „Jaki drobny gest mówi ci najwięcej o miłości?” |
| truth-0054 | Który komplement ode mnie został ci w pamięci? | 7 |  |  |
| truth-0055 | Kiedy czujesz się przy mnie najbardziej sobą? | 8 |  |  |
| truth-0056 | Czego potrzebujesz tylko dla siebie w tygodniu? | 6 |  |  |
| truth-0057 | Jakiego tematu wolisz przy znajomych nie poruszać? | 7 |  |  |
| truth-0058 | Co pomaga ci, gdy czujesz zazdrość? | 7 |  |  |
| truth-0059 | Co cię we mnie zaskoczyło w pierwszym miesiącu? | 6 | bliskie truth-0001 |  |
| truth-0060 | Jaką wiadomość ode mnie pamiętasz z początków? | 7 |  |  |
| truth-0061 | Jakie marzenie czeka u ciebie na później? | 4 | mętne („czeka u ciebie na później”); bliskie truth-0006 | Usunąć |
| truth-0062 | Rok przerwy od wszystkiego — jak by wyglądał? | 7 |  |  |
| truth-0063 | Jaka decyzja najbardziej zmieniła twoje życie? | 6 | bliskie truth-0019 |  |
| truth-0064 | Co jest dla ciebie trudne do przyjęcia jako komplement? | 7 |  |  |
| truth-0065 | Co robisz, gdy nikt nie patrzy? | 7 |  |  |
| truth-0066 | Jakie przekonanie zmieniło się u ciebie w ostatnich latach? | 7 |  |  |
| truth-0067 | O czym myślisz tuż przed zaśnięciem? | 7 |  |  |
| truth-0069 | Jaką piosenkę znasz na pamięć, choć się tego wstydzisz? | 7 |  |  |
| truth-0070 | Kim byłaby twoja postać w serialu o naszym życiu? | 7 |  |  |
| truth-0071 | Jaka jest najdziwniejsza rzecz w twojej galerii zdjęć? | 7 |  |  |
| truth-0072 | Co we mnie zauważasz, czego inni nie widzą? | 8 |  |  |
| truth-0073 | Kiedy ostatnio pojawiła się w tobie myśl „mam szczęście”? | 6 |  |  |
| truth-0074 | Jaki nasz rytuał jest dla ciebie najważniejszy? | 7 |  |  |
| truth-0075 | Gdzie widzisz nas za dwa lata? | 5 | banalne | — |
| truth-0076 | Czego chcesz spróbować pierwszy raz w tym roku? | 5 | duplikat znaczeniowy daily-0063 | Usunąć |
| truth-0077 | Jaką rzecz łatwiej ci napisać niż powiedzieć? | 8 |  |  |
| truth-0078 | Co sprawia, że wiesz, że możesz na mnie liczyć? | 6 |  |  |
| truth-0079 | Jaki zakup sprawił ci najwięcej radości w tym roku? | 6 |  |  |
| truth-0080 | Jaką wartość z domu rodzinnego cenisz najbardziej? | 6 | bliskie truth-0038 |  |
| truth18-0001 | Kiedy ostatnio w ciągu dnia pojawiła się u ciebie taka myśl o mnie? | 3 | eufemizm („taka myśl”) — niejasne, o co chodzi; nie jest 18+ | „Kiedy ostatnio w ciągu dnia pomyślałeś/aś o seksie ze mną?” → neutralnie: „Kiedy ostatnio w ciągu dnia myśl o seksie ze mną cię rozproszyła?” |
| truth18-0002 | Jaki mój ubiór najbardziej na ciebie działa? | 6 |  |  |
| truth18-0003 | Jaki komplement o moim ciele chcesz mi powiedzieć? | 6 |  |  |
| truth18-0004 | Co sprawia, że czujesz się przy mnie pewnie w sypialni? | 7 |  |  |
| truth18-0005 | Jakie miejsce w domu jest twoim zdaniem niedocenione? | 2 | nie wiadomo, o co pytanie („miejsce niedocenione”); poza kontekstem w ogóle nie brzmi jak 18+ | „W jakim miejscu w domu chcesz się ze mną kochać, a jeszcze się nie zdarzyło?” |
| truth18-0006 | Jaka pora dnia jest dla ciebie najlepsza na bliskość? | 5 | bliższe zwykłym talim niż 18+ |  |
| truth18-0007 | Co mam robić częściej? | 4 | za ogólne („co mam robić częściej?”) | „Co mam robić częściej w łóżku?” |
| truth18-0008 | Jaki mój dotyk najbardziej cię uspokaja? | 4 | „uspokaja” — nie 18+, tylko czułość | „Jaki mój dotyk najszybciej cię rozpala?” |
| truth18-0009 | Jakie słowa chcesz częściej słyszeć w intymnych chwilach? | 7 |  |  |
| truth18-0010 | Jaki zapach kojarzy ci się z naszą bliskością? | 3 | duplikat dosłowny afterdark-0030 | Usunąć |
| truth18-0011 | Co najbardziej cię kręci w moim charakterze? | 6 |  |  |
| truth18-0012 | O czym marzysz, ale to jeszcze nie padło? | 5 | ogólne; bliskie truth-0021 | „Jaką fantazję chcesz mi kiedyś opowiedzieć?” |
| truth18-0013 | Jak mogę ci pokazać, że chcę bliskości, bez presji? | 8 |  |  |
| truth18-0014 | Jakie jest twoje słowo na „stop” albo „zwolnij”? | 8 |  |  |
| truth18-0015 | Kiedy najmocniej czujesz moje pożądanie? | 7 |  |  |
| truth18-0016 | Jaka scena z filmu kiedyś cię zarumieniła? | 7 |  |  |
| truth18-0017 | Co jest dla ciebie ważne w rozmowie o granicach? | 7 |  |  |
| truth18-0018 | Jaka nasza wspólna noc była najbardziej pamiętna? | 7 |  |  |
| twotruths-0001 | Temat: dzieciństwo | 6 | duplikat znaczeniowy twotruths-0022 |  |
| twotruths-0002 | Temat: najdziwniejsze wpadki | 6 | duplikat twotruths-0010 |  |
| twotruths-0003 | Temat: podróże | 7 |  |  |
| twotruths-0004 | Temat: jedzenie | 5 | duplikat twotruths-0023 i 0015 |  |
| twotruths-0005 | Temat: szkoła | 6 | duplikat twotruths-0021 |  |
| twotruths-0006 | Temat: pierwsza praca | 8 |  |  |
| twotruths-0007 | Temat: zwierzęta | 7 |  |  |
| twotruths-0008 | Temat: talenty | 6 | duplikat twotruths-0024 |  |
| twotruths-0009 | Temat: rodzina | 7 |  |  |
| twotruths-0010 | Temat: wpadki w miejscach publicznych | 7 |  |  |
| twotruths-0011 | Temat: sport | 7 |  |  |
| twotruths-0012 | Temat: muzyka i koncerty | 8 |  |  |
| twotruths-0013 | Temat: sny | 7 |  |  |
| twotruths-0014 | Temat: nasza znajomość | 4 | „nasza znajomość” — partner zna odpowiedzi, kłamstwo łatwo wykryć; gra bez sensu | Zastąpić: „Temat: zanim się poznaliśmy” |
| twotruths-0015 | Temat: kuchnia i gotowanie | 5 | bliskie twotruths-0004 |  |
| twotruths-0016 | Temat: święta | 7 |  |  |
| twotruths-0017 | Temat: pierwsze randki | 4 | duplikat znaczeniowy telepathy-0003 i dates-0006; jeśli o waszych randkach — partner zna prawdę | „Temat: randki przed naszym związkiem” |
| twotruths-0018 | Temat: rzeczy, których się boję | 8 |  |  |
| twotruths-0019 | Temat: dziwne prace i zlecenia | 8 |  |  |
| twotruths-0020 | Temat: najgorsze fryzury | 9 |  |  |
| twotruths-0021 | Temat: moje szkolne lata | 4 | duplikat twotruths-0005 | Usunąć |
| twotruths-0022 | Temat: wakacje z dzieciństwa | 5 | duplikat twotruths-0001 | Usunąć |
| twotruths-0023 | Temat: jedzenie, którego nie znoszę | 6 |  |  |
| twotruths-0024 | Temat: moje ukryte talenty | 4 | duplikat twotruths-0008 | Usunąć |
| twotruths-0025 | Temat: spotkania ze znanymi osobami | 8 |  |  |
| whatwould-0001 | Druga połówka zapomina o ważnej dla ciebie dacie. Co robisz? :: Mówię wprost, że mi przykro / Udaję, że nic się nie stało / Żartuję i odpuszczam / Przypominam z wyprzedzeniem następnym razem ¦¦ Co by wam najbardziej pomogło? | 8 |  |  |
| whatwould-0002 | Na imprezie ktoś myli cię z celebrytą. Co robisz? :: Wchodzę w rolę / Prostuję od razu / Rozdaję autografy / Uciekam ¦¦ Która wersja jest najbardziej w twoim stylu? | 8 |  |  |
| whatwould-0003 | Znajdujesz 200 zł na chodniku. Co robisz? :: Szukam właściciela / Oddaję na cel charytatywny / Zostawiam / Kolacja we dwoje ¦¦ Co naprawdę by się wydarzyło? | 7 |  |  |
| whatwould-0004 | Rodzina krytykuje twoją drugą połówkę przy stole. Co robisz? :: Od razu staję w obronie / Rozmawiam z rodziną później / Zmieniam temat / Pytam drugą połówkę, czego potrzebuje ¦¦ Jak chcecie się wspierać? | 9 |  |  |
| whatwould-0005 | Jest piątek, brak sił u was obu, a znajomi czekają na obiecane wyjście. Co robisz? :: Idziemy na godzinę / Odwołujemy / Zapraszamy ich do nas / Idzie jedno z nas | 6 | nieco ciężkie sformułowanie („brak sił u was obu”) |  |
| whatwould-0006 | Ktoś mocno flirtuje z twoją drugą połówką na imprezie. Co robisz? :: Podchodzę i dołączam do rozmowy / Mówię o tym później / Ufam i nie reaguję / Robię żart ¦¦ Co jest dla was w porządku? | 8 |  |  |
| whatwould-0007 | Dostajesz propozycję pracy marzeń w innym kraju. Co robisz? :: Od razu pytam drugą połówkę / Najpierw sprawdzam szczegóły / Odmawiam / Proponuję wyjazd razem ¦¦ Jak podjąć taką decyzję razem? | 7 | duplikat whatwould-0024 |  |
| whatwould-0008 | Gotujesz dla drugiej połówki i wszystko się przypala. Co robisz? :: Podaję z dumą / Zamawiam pizzę / Robię kanapki / Ogłaszam piknik na podłodze | 8 |  |  |
| whatwould-0009 | Pociąg odwołany, jesteście w obcym mieście do rana. Co robisz? :: Szukam hotelu / Zwiedzamy nocą / Czekam na dworcu / Dzwonię po znajomych ¦¦ Co by was rozbawiło? | 7 |  |  |
| whatwould-0010 | Druga połówka chce adoptować psa, ty masz wątpliwości. Co robisz? :: Mówię o obawach / Proponuję próbę z wolontariatem / Zgadzam się / Proszę o czas ¦¦ Jak podjąć decyzję razem? | 7 |  |  |
| whatwould-0011 | Wygrywasz weekend dla dwojga, ale termin koliduje z urodzinami kogoś bliskiego. Co robisz? :: Zmieniam termin / Jedziemy mimo to / Oddaję komuś / Świętuję z tą osobą wcześniej ¦¦ Co jest dla was ważniejsze? | 7 |  |  |
| whatwould-0012 | Ktoś bliski prosi o pożyczkę na większą kwotę. Co robisz? :: Najpierw rozmawiam w parze / Pożyczam od razu / Odmawiam / Daję mniej ¦¦ Jakie macie zasady? | 8 |  |  |
| whatwould-0013 | Masz bardzo zły dzień, a druga połówka chce wyjść na imprezę. Co robisz? :: Mówię, że potrzebuję wsparcia / Idę mimo to / Zostaję, druga połówka idzie / Proponuję krótkie wyjście ¦¦ Jak dbać o siebie nawzajem? | 8 |  |  |
| whatwould-0014 | Na wakacjach jedno chce zwiedzać, drugie leżeć na plaży. Co robisz? :: Dzielimy dni / Każde robi swoje rano / Kompromis: pół na pół / Ustępuję ¦¦ Jak to wygląda u was? | 7 |  |  |
| whatwould-0015 | Znajduje się zdjęcie z twojej starej imprezy, na którym wyglądasz absurdalnie. Co robisz? :: Śmieję się i pokazuję / Kasuję / Ustawiam jako tapetę / Proszę, żeby nikt nie widział ¦¦ Jakie zdjęcia są u was zakazane? | 5 | „Znajduje się zdjęcie” — nienaturalne | „Ktoś wrzuca twoje stare, absurdalne zdjęcie z imprezy. Co robisz?” |
| whatwould-0016 | Druga połówka dostaje awans i musi pracować więcej. Co robisz? :: Cieszę się i planujemy na nowo / Mówię o obawach / Biorę więcej obowiązków / Proponuję stały wieczór dla nas ¦¦ Jak zadbać o czas razem? | 8 |  |  |
| whatwould-0017 | Budzisz się w ciele drugiej połówki na jeden dzień. Co robisz najpierw? :: Patrzę w lustro / Dzwonię do szefostwa / Jem ulubione śniadanie drugiej połówki / Wracam spać ¦¦ Co by was zdradziło? | 8 |  |  |
| whatwould-0018 | Wygrywacie dożywotni zapas jednego produktu. Co wybierasz? :: Kawę / Czekoladę / Papier toaletowy / Pizzę ¦¦ Czemu właśnie to? | 7 |  |  |
| whatwould-0019 | W waszym mieszkaniu pojawia się gadająca papuga, która powtarza wasze sekrety. Co robisz? :: Uczę ją komplementów / Szukam właściciela / Robię z niej gwiazdę internetu / Uciekam ¦¦ Jaki sekret by zdradziła? | 8 |  |  |
| whatwould-0020 | Macie jeden dzień bez żadnych obowiązków i budżetu. Co robisz? :: Śpię do południa / Jedziemy nad wodę / Gotujemy coś wielkiego / Nic nie planujemy ¦¦ Kiedy to zrobić? | 6 |  |  |
| whatwould-0021 | Druga połówka zapomina o ważnej dla ciebie dacie. Co robisz? :: Mówię wprost, że mi przykro / Udaję, że nic się nie stało / Przypominam z humorem / Czekam, aż przypomni sobie bez mnie ¦¦ Co by wam pomogło? | 2 | ta sama sytuacja co whatwould-0001 (identyczne pytanie, prawie te same opcje) | Usunąć |
| whatwould-0022 | W środku kłótni dzwoni ktoś z rodziny. Co robisz? :: Odbieram i wracam do rozmowy / Nie odbieram / Proponuję przerwę na spokojnie ¦¦ Jak przerwy wpływają na wasze kłótnie? | 7 |  |  |
| whatwould-0023 | Nie zgadzacie się, gdzie spędzić święta. Co robisz? :: Losujemy / Na zmianę co rok / Robimy własne święta / Dzielimy dni ¦¦ Jak decydujecie w takich sprawach? | 7 |  |  |
| whatwould-0024 | Dostajesz ofertę pracy marzeń w innym kraju. Co robisz? :: Rozmawiamy przed decyzją / Jadę na próbę / Odmawiam / Proponuję pracę zdalną ¦¦ Co jest dla was nienegocjowalne? | 4 | duplikat whatwould-0007 | Usunąć |
| whatwould-0025 | Wygrywacie mieszkanie, ale w mieście, którego nie znacie. Co robisz? :: Przeprowadzamy się / Wynajmujemy / Sprzedajemy / Jedziemy zobaczyć ¦¦ Gdzie chcecie kiedyś żyć? | 7 |  |  |
| whatwould-0026 | Znajdujesz w kurtce zapomnianą gotówkę. Co robisz? :: Randka / Oszczędności / Prezent dla drugiej połówki / Dla siebie ¦¦ Na co by poszło u was? | 6 | bliskie whatwould-0003 |  |
| who-0001 | Kto pierwszy przeprasza po kłótni? ¦¦ To kto przeprosił ostatnio? | 8 |  |  |
| who-0002 | Kto zasypia pierwszy podczas filmu? ¦¦ Przy jakim filmie ostatnio zmorzył was sen? | 7 |  |  |
| who-0003 | Kto częściej śmieje się z własnych żartów? ¦¦ Który żart był ostatnio najgorszy? | 7 |  |  |
| who-0004 | Kto szybciej gubi klucze? ¦¦ Gdzie się znalazły ostatnim razem? | 5 | „szybciej gubi” — nienaturalne; duplikat znaczeniowy who-0160 | Usunąć (zostaje 0160 „częściej gubi klucze”) |
| who-0005 | Kto pierwszy napisał po pierwszym spotkaniu? ¦¦ Pamiętacie, co było w tej wiadomości? | 7 |  |  |
| who-0006 | Kto częściej kupuje coś pod wpływem chwili? ¦¦ Jaki był najdziwniejszy taki zakup? | 6 | duplikat znaczeniowy who-0194 | Zostawić 0006, 0194 zastąpić: „Kto częściej żałuje zakupu następnego dnia?” |
| who-0007 | Kto zajmuje więcej miejsca w łóżku? ¦¦ Co by pomogło w nocnej walce o kołdrę? | 8 |  |  |
| who-0008 | Kogo szybciej dopada zazdrość? ¦¦ Co wtedy najbardziej pomaga? | 8 |  |  |
| who-0009 | Kto lepiej dogaduje się z rodziną drugiej osoby? ¦¦ Jaka chwila z rodziną zapadła wam w pamięć? | 7 | bliskie who-0197 | — |
| who-0010 | Kto pierwszy rzuciłby wszystko i wyjechał na rok? ¦¦ Dokąd prowadziłaby ta podróż? | 8 |  |  |
| who-0011 | Kto dłużej się szykuje przed wyjściem? ¦¦ Ile minut to realnie trwa? | 7 |  |  |
| who-0012 | Kto lepiej dotrzymuje tajemnic? ¦¦ Czy jest coś, co warto dziś sobie powiedzieć? | 7 | duplikat who-0208 („dochowuje tajemnic”) | — |
| who-0013 | Kto ma gorszy gust muzyczny? ¦¦ Puśćcie sobie nawzajem jedną piosenkę. | 8 |  |  |
| who-0014 | Kto częściej zapomina odpisać na wiadomość? ¦¦ Ile nieprzeczytanych macie teraz? | 7 | odwrotność who-0121 | — |
| who-0015 | Kto częściej inicjuje przytulanie? ¦¦ Kiedy przytulenie jest dla was najważniejsze? | 7 | bliskie who-0118 | — |
| who-0016 | Kto pierwszy będzie chciał psa? ¦¦ Jak by się nazywał? | 7 |  |  |
| who-0017 | Kto lepiej gotuje? ¦¦ Jakie danie chcecie zrobić razem? | 6 | ogólne; who-0163 to wąski wariant | — |
| who-0018 | Kto dłużej się obraża? ¦¦ Co skraca ten czas? | 8 |  |  |
| who-0019 | Kto lepiej pamięta daty ważnych chwil? ¦¦ Jaka data jest dla was najważniejsza? | 7 | bliskie who-0203 | — |
| who-0020 | Kto gada przez sen? ¦¦ Co najdziwniejszego padło w nocy? | 7 |  |  |
| who-0021 | Kto częściej wybiera, co jemy? ¦¦ Co dziś na kolację? | 7 |  |  |
| who-0022 | Kto łatwiej mówi „nie”? ¦¦ W czym chcecie się nawzajem wspierać? | 8 |  |  |
| who-0023 | Kto ma bardziej szalone marzenie? ¦¦ Opowiedzcie je w jednym zdaniu. | 7 |  |  |
| who-0024 | Kto pierwszy powiedział „kocham cię”? ¦¦ Gdzie to było? | 8 |  |  |
| who-0025 | Kto częściej spóźnia się na umówioną godzinę? ¦¦ Jaka jest wasza rekordowa obsuwa? | 7 |  |  |
| who-0026 | Kto szybciej prosi o pomoc, gdy jest trudno? ¦¦ Jak można o nią prosić łatwiej? | 8 |  |  |
| who-0027 | Kto gorzej znosi przegraną w planszówkach, nawet z dzieckiem? ¦¦ Zagrajcie dziś w coś. | 4 | „nawet z dzieckiem” — dziwne założenie, nie każda para ma kontakt z dziećmi | „Kto gorzej znosi przegraną w planszówkach?” |
| who-0028 | Kto lepiej oszczędza? ¦¦ Na co chcecie razem odkładać? | 7 |  |  |
| who-0029 | Kto bardziej marudzi rano? ¦¦ Co sprawia, że poranek jest lepszy? | 7 |  |  |
| who-0030 | Kto częściej mówi o swoich uczuciach? ¦¦ Co ułatwia wam takie rozmowy? | 8 |  |  |
| who-0031 | Kto prędzej wpadnie w panikę na widok pająka? ¦¦ Kto wtedy ratuje sytuację? | 7 |  |  |
| who-0032 | Kto lepiej odnajdzie się na emeryturze? ¦¦ Jak wygląda wasz idealny wtorek za 40 lat? | 4 | emerytura — odległa i nudna dla 20–30-latków | „Kto prędzej rzuciłby pracę dla pasji?” |
| who-0033 | Kto częściej zostawia naczynia „na później”? ¦¦ Jak dzielicie domowe obowiązki? | 8 |  |  |
| who-0034 | Kto zrobił najlepsze wspólne zdjęcie? ¦¦ Pokażcie je sobie. | 6 | bliskie who-0093 i who-0204 (zdjęcia) | — |
| who-0035 | Kto częściej wysyła czułe wiadomości w ciągu dnia? ¦¦ Napiszcie jedną teraz. | 7 | duplikat who-0201 | — |
| who-0036 | Kto szybciej podnosi głos? ¦¦ Jaki sygnał mógłby oznaczać „zróbmy przerwę”? | 7 |  |  |
| who-0037 | Kto lepiej tańczy, gdy nikt nie patrzy? ¦¦ Pokaz za 3, 2, 1… | 7 |  |  |
| who-0038 | Kto będzie bardziej na luzie w roli rodzica? ¦¦ Co chcecie przekazać dalej? | 4 | zakłada, że para chce mieć dzieci — wyklucza pary bez dzieci | „Kto lepiej dogaduje się z dziećmi znajomych?” (i usunąć who-0199) |
| who-0039 | Kto szybciej wydaje ostatnie pieniądze z portfela na przekąski? ¦¦ Jaka przekąska jest waszą ulubioną? | 4 | zawiłe, nienaturalne sformułowanie | „Kto częściej wydaje drobne na przekąski?” |
| who-0040 | Kto bardziej się zmienił, odkąd jesteście razem? ¦¦ Na lepsze — w czym? | 8 |  |  |
| who-0041 | Kto przeżyłby dłużej na bezludnej wyspie? ¦¦ Jaką jedną rzecz warto zabrać? | 7 |  |  |
| who-0042 | Kto lepiej doradza w trudnych sprawach? ¦¦ Jaka rada od drugiej połówki była najlepsza? | 7 |  |  |
| who-0043 | Kto robi więcej zdjęć jedzenia? ¦¦ Które było najładniejsze? | 7 |  |  |
| who-0044 | U kogo na pierwszej randce było więcej nerwów? ¦¦ Co zdradzało nerwy? | 7 |  |  |
| who-0045 | Kto prędzej założy własny biznes? ¦¦ Co by to było? | 7 |  |  |
| who-0046 | Kto dłużej scrolluje telefon przed snem? ¦¦ Wprowadzicie dziś przerwę od ekranu? | 6 | duplikat who-0170 | — |
| who-0047 | Kto częściej zerka na telefon drugiej osoby? ¦¦ Jakie zasady prywatności są dla was w porządku? | 8 |  |  |
| who-0048 | Kto prędzej zostanie memem w internecie? ¦¦ Jaki byłby podpis? | 7 |  |  |
| who-0049 | Kto pierwszy zaproponował wspólny wyjazd? ¦¦ Co z tamtej podróży pamiętacie najlepiej? | 7 |  |  |
| who-0050 | Kto lepiej radzi sobie ze stresem w pracy lub na studiach? ¦¦ Jak możecie się dziś odciążyć? | 7 |  |  |
| who-0051 | Kto pierwszy zaplanuje urlop na przyszły rok? ¦¦ Gdzie i kiedy? | 6 | duplikat who-0220 | — |
| who-0052 | Kto częściej mówi do zwierząt jak do ludzi? ¦¦ Jakie zwierzę chcecie zagadać? | 6 | duplikat who-0216 | — |
| who-0053 | Kto bardziej potrzebuje czasu tylko dla siebie? ¦¦ Jak o niego prosić, żeby nikt nie poczuł się odrzucony? | 7 | duplikat who-0213 | — |
| who-0054 | Kto lepiej ogarnia planowanie zakupów? ¦¦ Czego brakuje dziś w lodówce? | 6 | „ogarnia planowanie zakupów” — urzędowo | „Kto pamięta, czego brakuje w domu?” |
| who-0055 | Kto trudniej przyznaje się do błędu? ¦¦ Co pomaga, żeby to było łatwiejsze? | 8 |  |  |
| who-0056 | Kto prędzej zgubiłby się we własnym mieście? ¦¦ Jaka była najgłupsza pomyłka trasy? | 7 | odwrotność who-0125 | — |
| who-0057 | Kto bardziej lubi długie pocałunki? ¦¦ Kiedy był ostatni taki? | 7 |  |  |
| who-0058 | Kto lepiej negocjuje ceny? ¦¦ Jaka była wasza najlepsza okazja? | 6 | duplikat who-0195 | — |
| who-0059 | Kto częściej wraca do starych wspólnych zdjęć? ¦¦ Które przegląda najczęściej? | 7 |  |  |
| who-0060 | Kto pierwszy będzie chciał przeprowadzki? ¦¦ Gdzie byłby wasz nowy dom? | 7 |  |  |
| who-0061 | Kto częściej śpiewa pod prysznicem? ¦¦ Jaki jest hit sezonu? | 7 |  |  |
| who-0062 | Kto pierwszy sięga po pilota? ¦¦ Kto potem wybiera? | 7 |  |  |
| who-0063 | Kto robi lepszą kawę? ¦¦ Jaki jest sekret? | 7 |  |  |
| who-0064 | Kto częściej szuka własnego telefonu? ¦¦ Gdzie zwykle się znajduje? | 6 | bliskie who-0160/0182 (gubienie rzeczy) | — |
| who-0065 | Kto lepiej składa pranie? ¦¦ Czy jest na to metoda? | 6 | duplikat who-0171 | — |
| who-0066 | Kto częściej otwiera lodówkę „tylko popatrzeć”? ¦¦ Co zwykle tam szuka? | 8 |  |  |
| who-0067 | Kto ma więcej nieprzeczytanych wiadomości? ¦¦ Ile dokładnie? | 6 |  |  |
| who-0068 | Kto szybciej zasypia po przyłożeniu głowy do poduszki? ¦¦ Jak to wygląda? | 7 |  |  |
| who-0069 | Kto częściej mówi „jeszcze pięć minut”? ¦¦ Ile to naprawdę trwa? | 8 |  |  |
| who-0070 | Kto ma więcej kubków w szafce? ¦¦ Który jest ulubiony? | 5 | mało ciekawe, odpowiedź oczywista | „Kto ma ulubiony kubek, którego nikt inny nie może używać?” |
| who-0071 | Kto lepiej pakuje walizkę? ¦¦ Co zawsze zostaje w domu? | 7 |  |  |
| who-0072 | Kto częściej zamawia to samo danie? ¦¦ Jakie? | 7 |  |  |
| who-0073 | Kto pierwszy marznie? ¦¦ Kto oddaje bluzę? | 7 |  |  |
| who-0074 | Kto dłużej wybiera film na wieczór? ¦¦ Jak przyspieszyć wybór? | 8 |  |  |
| who-0075 | Kto lepiej ogarnia rachunki i terminy? ¦¦ Jak dzielicie te sprawy? | 6 |  |  |
| who-0076 | Kto częściej robi drugie śniadanie do pracy? ¦¦ Co jest hitem? | 5 | „drugie śniadanie do pracy” — nie dotyczy wielu osób | „Kto częściej robi jedzenie dla obojga na wynos z domu?” → „Kto częściej szykuje jedzenie na następny dzień?” |
| who-0077 | Kto częściej podjada w nocy? ¦¦ Co znika najszybciej? | 7 |  |  |
| who-0078 | Kto ma więcej roślin pod opieką? ¦¦ Która ma imię? | 6 |  |  |
| who-0079 | Kto przegrałby konkurs na najgorszy żart? ¦¦ Opowiedzcie po jednym. | 7 |  |  |
| who-0080 | Kto pierwszy uciekłby z nawiedzonego domu? ¦¦ A kto zostałby z ciekawości? | 8 |  |  |
| who-0081 | Kto częściej mówi do siebie na głos? ¦¦ O czym najczęściej? | 7 |  |  |
| who-0082 | Kto lepiej naśladuje głosy? ¦¦ Pokaż jeden. | 7 |  |  |
| who-0083 | Kto prędzej założyłby profil z kotami dla tysięcy obserwujących? ¦¦ Jak nazywałby się profil? | 4 | zawiłe; duplikat who-0181 | Usunąć (zostaje 0181) |
| who-0084 | Kto dłużej udaje, że zna drogę? ¦¦ Gdzie to było? | 9 |  |  |
| who-0085 | Kto częściej tańczy w kuchni? ¦¦ Do jakiej piosenki? | 7 |  |  |
| who-0086 | Kto wygrałby w konkursie na najdziwniejszą minę? ¦¦ Pokażcie naraz. | 7 |  |  |
| who-0087 | Kto ma bardziej absurdalne hasło do Wi-Fi? ¦¦ Bez zdradzania całego. | 6 |  |  |
| who-0088 | Kto prędzej zjadłby coś, co spadło na podłogę? ¦¦ Ile sekund to „jeszcze można”? | 6 | duplikat who-0178 | Usunąć (zostaje 0178) |
| who-0089 | Kto częściej nadaje rzeczom imiona? ¦¦ Jak nazywa się wasze auto albo odkurzacz? | 8 |  |  |
| who-0090 | Kto bardziej przeżywa finał ulubionego serialu? ¦¦ Który finał był najgorszy? | 7 |  |  |
| who-0091 | Kto lepiej pamięta stroje z waszej pierwszej randki? ¦¦ Sprawdźcie zdjęcia. | 7 |  |  |
| who-0092 | Kto pierwszy zaproponował wspólne mieszkanie albo nocowanie? ¦¦ Jak to było? | 4 | łączy dwie różne rzeczy („mieszkanie albo nocowanie”); duplikat who-0212 | „Kto pierwszy został na noc?” |
| who-0093 | Kto zrobił pierwsze wspólne selfie? ¦¦ Gdzie ono jest? | 6 | bliskie who-0034/0204 | — |
| who-0094 | Kto lepiej pamięta wasz pierwszy wspólny posiłek? ¦¦ Co było na talerzach? | 7 |  |  |
| who-0095 | Kto częściej wspomina wasz pierwszy wspólny wyjazd? ¦¦ Co z niego najbardziej zostało? | 6 |  |  |
| who-0096 | Kto pierwszy wysłał zdjęcie zwierzaka zamiast „dzień dobry”? ¦¦ Jakiego? | 5 | sztuczne, wąski scenariusz | „Kto pierwszy wysłał zdjęcie bez żadnego powodu?” |
| who-0097 | Kto prędzej nauczy się nowego języka? ¦¦ Którego? | 7 |  |  |
| who-0098 | Kto pierwszy zaproponuje wspólny kredyt albo duży zakup? ¦¦ Jak o tym rozmawiać? | 6 |  |  |
| who-0099 | Kogo bardziej wzruszą ważne uroczystości? ¦¦ Na jakich? | 5 | błędna kategoria (future) — to cecha, nie przyszłość | Kategoria → deep |
| who-0100 | Kto pierwszy zacznie planować starość razem? ¦¦ Gdzie chcecie ją spędzić? | 5 | „planować starość” — mało emocji dla młodych par | „Kto pierwszy zacznie mówić o wspólnej przyszłości na serio?” |
| who-0101 | Kto prędzej zmieni branżę? ¦¦ Na jaką? | 6 |  |  |
| who-0102 | Kto pierwszy będzie chciał wyjechać na dłużej? ¦¦ Dokąd? | 6 | bliskie who-0010 i who-0219 | — |
| who-0103 | Kto częściej potrzebuje zapewnienia, że wszystko gra? ¦¦ Jak to dawać? | 8 |  |  |
| who-0104 | Komu łatwiej mówić o tym, co boli? ¦¦ Co pomaga drugiej osobie się otworzyć? | 8 |  |  |
| who-0105 | Kto częściej bierze na siebie więcej, niż powinien? ¦¦ Jak to zauważać? | 8 |  |  |
| who-0106 | Kto bardziej boi się zmian? ¦¦ Jakiej zmiany najbardziej? | 7 | bliskie who-0187 | — |
| who-0107 | Kto szybciej wybacza? ¦¦ Co ułatwia wybaczenie? | 7 | duplikat who-0186 | — |
| who-0108 | Kto częściej myśli o przyszłości, a kto o teraz? ¦¦ Jak się uzupełniacie? | 2 | pytanie o dwie osoby naraz („a kto o teraz”) — w trybie wybiera się jedną osobę, odpowiedź niejednoznaczna | „Kto częściej martwi się na zapas?” |
| who-0109 | Kto lepiej wie, kiedy drugiej osobie potrzeba ciszy? ¦¦ Po czym to poznać? | 7 | bliskie who-0209 | — |
| who-0110 | Kto częściej dotrzymuje drobnych obietnic? ¦¦ Którą ostatnio? | 8 |  |  |
| who-0111 | Kto pierwszy mówi, gdy coś jest nie tak? ¦¦ Co pomaga mówić wcześniej? | 8 |  |  |
| who-0112 | Kto częściej mówi „to była okazja”? ¦¦ Jaka była ostatnia? | 8 |  |  |
| who-0113 | Kto lepiej pilnuje wspólnego budżetu? ¦¦ Co działa najlepiej? | 7 |  |  |
| who-0114 | Kto prędzej wyda premię na podróż? ¦¦ Dokąd? | 7 |  |  |
| who-0115 | Kto częściej dzwoni do rodziny? ¦¦ Do kogo najczęściej? | 6 | duplikat znaczeniowy who-0198 | — |
| who-0116 | Kto lepiej pamięta urodziny w rodzinie? ¦¦ Czyje są najbliżej? | 6 | bliskie who-0169 | — |
| who-0117 | Kto ma więcej rodzinnych tradycji do przeniesienia? ¦¦ Którą chcecie zachować? | 7 |  |  |
| who-0118 | Kto częściej zaczyna czułe gesty w ciągu dnia? ¦¦ Który lubicie najbardziej? | 7 | bliskie who-0015 | — |
| who-0119 | Kto lepiej wyczuwa nastrój na bliskość? ¦¦ Po czym? | 8 |  |  |
| who-0120 | Kto częściej mówi komplementy? ¦¦ Jaki był ostatni? | 7 |  |  |
| who-0121 | Kto szybciej odpisuje na wiadomości? ¦¦ A kto czyta i zapomina? | 7 |  |  |
| who-0122 | Kto lepiej parkuje? ¦¦ Był jakiś pamiętny wyczyn? | 7 |  |  |
| who-0123 | Kto częściej robi zakupy spożywcze? ¦¦ Co zawsze ląduje w koszyku? | 6 |  |  |
| who-0124 | Kto zostawia więcej otwartych szafek? ¦¦ Ile naraz? | 7 |  |  |
| who-0125 | Kto ma lepszy zmysł orientacji? ¦¦ Kiedy to uratowało dzień? | 7 |  |  |
| who-0126 | Kto częściej ustawia drzemkę w budziku? ¦¦ Ile razy? | 7 |  |  |
| who-0127 | Kto robi lepsze kanapki? ¦¦ Jaki jest przepis? | 6 |  |  |
| who-0128 | Kto częściej zapomina zabrać parasol? ¦¦ Ile parasoli już zginęło? | 6 |  |  |
| who-0129 | Kto lepiej wybiera prezenty dla znajomych? ¦¦ Jaki był hit? | 7 |  |  |
| who-0130 | Kto ma więcej aplikacji na telefonie? ¦¦ Ilu z nich używa? | 5 | nikt nie wie bez sprawdzania; mało emocji | „Kto ma w telefonie aplikację, której się wstydzi?” |
| who-0131 | Kto szybciej się nudzi w kolejce? ¦¦ Co wtedy robi? | 6 |  |  |
| who-0132 | Kto lepiej śpi w podróży? ¦¦ Gdzie była najdziwniejsza drzemka? | 6 |  |  |
| who-0133 | Kto prędzej rządziłby na wieczorze karaoke? ¦¦ Jaka piosenka popisowa? | 7 |  |  |
| who-0134 | Kto częściej śmieje się w nieodpowiednim momencie? ¦¦ Kiedy było najgorzej? | 8 |  |  |
| who-0135 | Kto prędzej przegrałby z robotem w kamień-papier-nożyce? ¦¦ Zagrajcie raz. | 4 | wynik losowy — nie mówi nic o osobie | „Kto prędzej przegrałby kłótnię z asystentem głosowym?” |
| who-0136 | Kto ma więcej zdjęć zachodów słońca w telefonie? ¦¦ Pokażcie najlepsze. | 6 |  |  |
| who-0137 | Kto szybciej uwierzy w teorię spiskową? ¦¦ Jaką? | 8 |  |  |
| who-0138 | Kto gorzej sprawdziłby się w roli szpiega? ¦¦ Co by zdradziło? | 8 |  |  |
| who-0139 | Kto dłużej wytrzymałby bez kawy albo herbaty? ¦¦ Ile dni? | 7 |  |  |
| who-0140 | Kto prędzej adoptowałby trzecie zwierzę „przez przypadek”? ¦¦ Jakie? | 8 |  |  |
| who-0141 | Kto częściej mówi „zaraz” i znika na godzinę? ¦¦ Co się dzieje w tym czasie? | 8 |  |  |
| who-0142 | Kto szybciej proponuje rozwiązanie po sprzeczce? ¦¦ Jakie działa najlepiej? | 7 |  |  |
| who-0143 | Kto częściej potrzebuje chwili, zanim porozmawia? ¦¦ Ile czasu? | 7 |  |  |
| who-0144 | Kto lepiej słucha bez przerywania? ¦¦ Co w tym pomaga? | 8 |  |  |
| who-0145 | Kto łatwiej przyznaje „masz rację”? ¦¦ Kiedy ostatnio? | 8 |  |  |
| who-0146 | Kto prędzej przeprowadziłby się nad morze? ¦¦ Nad które? | 7 |  |  |
| who-0147 | Kto ma dłuższą listę miejsc do zobaczenia? ¦¦ Co jest na jej szczycie? | 7 |  |  |
| who-0148 | Kto prędzej nauczy się surfować? ¦¦ Gdzie? | 6 |  |  |
| who-0149 | Kto marzy o większej przygodzie? ¦¦ Jak by wyglądała? | 6 | ogólnikowe | — |
| who-0150 | Kto prędzej napisałby książkę? ¦¦ O czym? | 7 |  |  |
| who-0151 | Kto lepiej mówi, czego potrzebuje? ¦¦ Jak to ułatwić drugiej osobie? | 7 |  |  |
| who-0152 | Kto częściej zgadza się na coś, na co nie ma ochoty? ¦¦ Jak to zmienić? | 8 |  |  |
| who-0153 | Kto bardziej pilnuje czasu tylko dla was? ¦¦ Jak go chronić? | 7 |  |  |
| who-0154 | Kto pierwszy zaproponował drugie spotkanie? ¦¦ Jak to było? | 7 |  |  |
| who-0155 | Kto szybciej wiedział, że to coś poważnego? ¦¦ Po czym? | 8 |  |  |
| who-0156 | Kto pierwszy przedstawił drugą osobę znajomym? ¦¦ Jak zareagowali? | 7 |  |  |
| who-0157 | Kogo bardziej stresował pierwszy wspólny wyjazd? ¦¦ Co budziło obawy? | 7 |  |  |
| who-0158 | Kto częściej pyta „kto to?” przy wiadomości? ¦¦ Co daje spokój? | 8 |  |  |
| who-0159 | Kto łatwiej mówi o zazdrości wprost? ¦¦ Jak to przyjmować? | 8 |  |  |
| who-0160 | Kto częściej gubi klucze? | 7 |  |  |
| who-0162 | Kto pierwszy zasypia na filmie? | 5 | duplikat znaczeniowy who-0002 | Usunąć |
| who-0163 | Kto lepiej gotuje makaron? | 6 |  |  |
| who-0164 | Kto częściej zostawia mokry ręcznik na łóżku? | 8 |  |  |
| who-0165 | Kto wybiera muzykę w samochodzie? | 7 |  |  |
| who-0166 | Kto częściej zamawia jedzenie na wynos? | 6 |  |  |
| who-0167 | Kto ma więcej butów? | 6 |  |  |
| who-0168 | Kto szybciej się męczy na spacerze? | 6 |  |  |
| who-0169 | Kto lepiej pamięta urodziny znajomych? | 6 | bliskie who-0116 | — |
| who-0170 | Kto dłużej ogląda telefon przed snem? | 5 | duplikat who-0046 | Usunąć |
| who-0171 | Kto lepiej składa ubrania? | 5 | duplikat who-0065 | Usunąć |
| who-0172 | Kto zawsze wie, co jest w lodówce? | 7 |  |  |
| who-0173 | Kto prędzej rozmawiałby z roślinami? | 6 | bliskie who-0052/0216 | — |
| who-0174 | Kto prędzej wygrałby konkurs jedzenia pierogów? | 7 |  |  |
| who-0175 | Kto prędzej przebrałby się za dinozaura na imprezę? | 7 |  |  |
| who-0176 | Kto prędzej przespałby własny ślub? | 6 | zakłada ślub | „Kto prędzej przespałby własne urodziny?” |
| who-0177 | Kto prędzej założyłby skarpetki do sandałów? | 7 |  |  |
| who-0178 | Kto prędzej zjadłby coś z podłogi „bo zasada pięciu sekund”? | 7 |  |  |
| who-0179 | Kto prędzej pomyliłby sól z cukrem? | 7 |  |  |
| who-0180 | Kto prędzej wpadłby do fontanny? | 7 |  |  |
| who-0181 | Kto prędzej prowadziłby w sieci konto swojego kota? | 7 |  |  |
| who-0182 | Kto prędzej zgubiłby telefon, trzymając go w ręce? | 7 |  |  |
| who-0183 | Kto szybciej przyznaje się do słabości? | 8 |  |  |
| who-0184 | Kto bardziej przejmuje się opinią innych? | 8 |  |  |
| who-0185 | Kto częściej myśli o sensie życia? | 7 |  |  |
| who-0186 | Kto łatwiej wybacza? | 5 | duplikat who-0107 | Usunąć |
| who-0187 | Kto lepiej radzi sobie ze zmianą? | 6 | bliskie who-0106 | — |
| who-0188 | Kto bardziej boi się porażki? | 8 |  |  |
| who-0189 | Kto prędzej otworzyłby kawiarnię? | 7 |  |  |
| who-0190 | Kto prędzej zbuduje dom własnymi rękami? | 6 |  |  |
| who-0191 | Kto prędzej zacznie biegać maratony? | 6 |  |  |
| who-0192 | Kto prędzej zacznie pomagać w schronisku? | 6 |  |  |
| who-0193 | Kto prędzej wróci na studia? | 6 |  |  |
| who-0194 | Kto częściej kupuje pod wpływem impulsu? | 5 | duplikat who-0006 | j.w. |
| who-0195 | Kto lepiej się targuje? | 5 | duplikat who-0058 | Usunąć |
| who-0196 | Kto wie, ile płacicie za prąd? | 8 |  |  |
| who-0197 | Kto jest bardziej lubiany przez rodzinę drugiej osoby? | 7 |  |  |
| who-0198 | Kto częściej dzwoni do rodziców? | 5 | duplikat who-0115 | Usunąć |
| who-0199 | Kto lepiej dogaduje się z dziećmi? | 6 |  |  |
| who-0200 | Kto lepiej całuje na dzień dobry? | 8 |  |  |
| who-0201 | Kto częściej pisze czułe wiadomości? | 5 | duplikat who-0035 | Usunąć |
| who-0202 | Kto bardziej lubi trzymać się za ręce? | 7 |  |  |
| who-0203 | Kto lepiej pamięta naszą pierwszą rozmowę? | 6 | „naszą” — inna osoba gramatyczna niż reszta talii („waszą”) | „Kto lepiej pamięta waszą pierwszą rozmowę?” |
| who-0204 | Kto ma więcej naszych wspólnych zdjęć? | 6 |  |  |
| who-0206 | Kto szybciej się uspokaja? | 7 |  |  |
| who-0207 | Kto częściej mówi „nieważne”, choć jest ważne? | 9 |  |  |
| who-0208 | Kto lepiej dochowuje tajemnic? | 5 | duplikat who-0012 | Usunąć |
| who-0209 | Kto szybciej zauważa, że coś jest nie tak? | 7 |  |  |
| who-0210 | Kto prędzej poleciałby w kosmos? | 6 |  |  |
| who-0211 | Kto prędzej zamieszkałby na łodzi? | 6 |  |  |
| who-0212 | Kto pierwszy zaproponował wspólne mieszkanie? | 6 | bliskie who-0092 | — |
| who-0213 | Kto częściej potrzebuje czasu w samotności? | 5 | duplikat who-0053 | Usunąć |
| who-0214 | Kto robi lepszą jajecznicę? ¦¦ Jaki jest sekret? | 7 |  |  |
| who-0216 | Kto częściej rozmawia ze zwierzętami jak z ludźmi? ¦¦ Jakie było ostatnie takie zdanie? | 6 | duplikat who-0052 | Usunąć |
| who-0217 | Kto wygrałby w teleturnieju? ¦¦ W jakiej kategorii? | 5 | ogólnikowe | „Kto wygrałby teleturniej o waszym związku?” |
| who-0218 | Kto pierwszy napisał po pierwszej randce? ¦¦ Co było w tej wiadomości? | 5 | duplikat who-0005; błędna kategoria (intimacy zamiast start) | Usunąć |
| who-0219 | Kto bardziej chce kiedyś zamieszkać za granicą? ¦¦ Gdzie? | 6 | bliskie who-0010/0102 | — |
| who-0220 | Kto pierwszy zaplanuje następny urlop? ¦¦ Dokąd? | 5 | duplikat who-0051 | Usunąć |
| whoright-0001 | Ala chce zostawiać naczynia do rana, Bartek chce zmywać od razu. :: Ala — zmęczenie wieczorem jest ważniejsze / Bartek — rano lepiej mieć czystą kuchnię ¦¦ A jak to wygląda u was? | 7 | duplikat znaczeniowy whoright-0016 (naczynia na noc) |  |
| whoright-0002 | Kuba wydał wspólne oszczędności na drogi rower bez pytania. Ola jest zła. :: Kuba — to on najwięcej odłożył / Ola — wspólne pieniądze wymagają rozmowy ¦¦ Jakie zasady chcecie mieć? | 5 | jednostronne — zabranie wspólnych oszczędności bez pytania trudno bronić, brak sporu |  |
| whoright-0003 | Marta chce święta u swoich rodziców, Tomek chce u swoich. Trzeci rok z rzędu. :: Marta — jej rodzina jest dalej / Tomek — w zeszłym roku było u Marty ¦¦ Jak dzielicie święta? | 4 | niejasne: „trzeci rok z rzędu” — czego? argumenty nie odpowiadają sobie |  |
| whoright-0004 | Igor lajkuje zdjęcia byłej. Zosia uważa, że to brak szacunku. :: Igor — to tylko lajk / Zosia — liczy się to, jak to odbiera druga strona ¦¦ Gdzie jest wasza granica? | 8 |  |  |
| whoright-0005 | W trakcie kłótni Ewa wychodzi z pokoju. Paweł czuje się zostawiony. :: Ewa — potrzebuje przerwy, żeby się nie unieść / Paweł — wyjście bez słowa boli ¦¦ Jak zrobić przerwę, która nie rani? | 8 |  |  |
| whoright-0006 | Ala chce dzielić rachunki po równo, Bartek proporcjonalnie do zarobków. :: Ala — równo to sprawiedliwie / Bartek — proporcjonalnie to uczciwie ¦¦ Jak to jest u was? | 7 | kategoria conflict, a temat to pieniądze | Kategoria → money |
| whoright-0007 | Mia chce mówić o problemach od razu, Leo potrzebuje dnia na przemyślenie. :: Mia — odkładanie zżera / Leo — na chłodno rozmowa jest lepsza ¦¦ Jak się spotkać w połowie? | 8 |  |  |
| whoright-0008 | Nina chce urlop z przyjaciółmi, Olek uważa, że urlop to czas dla pary. :: Nina — przyjaźnie też potrzebują czasu / Olek — urlopów jest mało ¦¦ Jak to pogodzić? | 8 |  |  |
| whoright-0009 | Kasia uważa, że łóżko trzeba ścielić codziennie, Tomek — że to strata czasu. :: Kasia — porządek od rana / Tomek — i tak się pomnie ¦¦ Jak jest u was? | 7 |  |  |
| whoright-0010 | Ewa chce oglądać serial razem odcinek po odcinku, Kuba ogląda dalej sam. :: Ewa — serial to wspólna rzecz / Kuba — nie można czekać tydzień ¦¦ Jaka jest wasza zasada? | 7 | bliskie flags-0024 |  |
| whoright-0011 | Ola chce zapraszać gości co weekend, Marek woli weekendy we dwoje. :: Ola — ludzie dają energię / Marek — weekend to odpoczynek ¦¦ Jak to wyważyć? | 7 |  |  |
| whoright-0012 | Zosia daje prezenty bez okazji, Piotr tylko na święta i urodziny. :: Zosia — niespodzianki cieszą najbardziej / Piotr — okazje mają sens ¦¦ Co wam bardziej pasuje? | 7 |  |  |
| whoright-0013 | Ania uważa, że po pracy trzeba od razu pogadać, Kamil potrzebuje pół godziny ciszy. :: Ania — rozmowa zbliża / Kamil — cisza pozwala wrócić ¦¦ Jak to wygląda u was? | 8 |  |  |
| whoright-0014 | Julia chce wspólne konto w aplikacji muzycznej, Adam chce swoje, bo „psuje mu rekomendacje”. :: Julia — dzielmy się / Adam — algorytm jest święty ¦¦ Kto ma rację? | 8 |  |  |
| whoright-0015 | Natalia chce planować urlop pół roku wcześniej, Igor tydzień przed. :: Natalia — taniej i spokojniej / Igor — spontan to przygoda ¦¦ Jak to łączyć? | 7 |  |  |
| whoright-0016 | Ola zostawia naczynia „do namoczenia” na noc, Kasia zmywa od razu. :: Ola — namaczanie to metoda / Kasia — rano nikt nie chce tego widzieć ¦¦ Jak jest u was? | 4 | duplikat whoright-0001 | Usunąć |
| whoright-0017 | Marek chce psa, Tomek mówi, że najpierw kwiatek, żeby sprawdzić, czy przeżyje. :: Marek — pies to radość / Tomek — test kwiatka ma sens ¦¦ A u was? | 8 |  |  |
| whoright-0018 | Ewa liczy kalorie na randce, Michał uważa, że na randce się nie liczy. :: Ewa — cel to cel / Michał — randka to wyjątek ¦¦ Jak to u was działa? | 7 |  |  |
| whoright-0019 | Magda czyta zakończenie książki na początku, Ula uważa to za zbrodnię. :: Magda — wolę wiedzieć / Ula — spoilery są zakazane ¦¦ Kto ma rację? | 8 |  |  |
| wouldrather-0001 | Co wolisz? :: Wieczór w domu / Wieczór na mieście ¦¦ Zaplanujcie najbliższy piątek. | 5 | banalne, przewidywalne | „Co wolisz? :: Wieczór w domu bez telefonów / Wieczór na mieście bez planu” |
| wouldrather-0002 | Gdzie wolisz wakacje? :: Plecak i spontan / Hotel i plan co do godziny ¦¦ Jak wyglądałby kompromis? | 8 |  |  |
| wouldrather-0003 | Co wolisz? :: Zawsze mówić tylko rymem / Zawsze śpiewać zamiast mówić ¦¦ Spróbujcie przez minutę. | 6 | duplikat wouldrather-0073 | — |
| wouldrather-0004 | Gdzie wolisz zamieszkać? :: Duże miasto / Dom pod lasem ¦¦ Co was ciągnie w każde z tych miejsc? | 6 | trzy wersje „miasto czy dom”: 0004, 0044, 0069 | Zostawić 0044 |
| wouldrather-0005 | Co wolisz? :: Jeden wielki wyjazd w roku / Wiele krótkich weekendów ¦¦ Policzcie, co jest realne. | 7 |  |  |
| wouldrather-0006 | Co wolisz? :: Długi pocałunek / Długie przytulenie ¦¦ Wybierzcie teraz jedno. | 7 |  |  |
| wouldrather-0007 | Co wolisz rano? :: Kawa / Herbata ¦¦ Kto komu dziś zrobi? | 4 | banalne; duplikat rapid-0001 | Usunąć (zostaje w „Szybko!”) |
| wouldrather-0008 | Co wolisz? :: Mieć ogon / Mieć skrzydła, ale tylko na 10 cm ¦¦ Dokąd pierwszy lot? | 7 | duplikat wouldrather-0074 | — |
| wouldrather-0009 | Co wolisz? :: Przeżyć jeszcze raz pierwszą randkę / Zobaczyć nas za 10 lat ¦¦ Co chcecie zobaczyć? | 7 | bliskie wouldrather-0101 i 0057 | — |
| wouldrather-0010 | Po kłótni wolisz… :: Rozmowę od razu / Ochłonąć i wrócić jutro ¦¦ Ustalcie wspólną zasadę. | 8 |  |  |
| wouldrather-0011 | Co wolisz? :: Planszówki / Gry wideo ¦¦ Zagrajcie w tym tygodniu. | 6 | bliskie telepathy-0114 | — |
| wouldrather-0012 | Co wolisz? :: Podróż w czasie do przeszłości / Podróż w przyszłość ¦¦ Dokąd dokładnie? | 6 | bliskie wouldrather-0018/0086 | — |
| wouldrather-0013 | Co wolisz? :: Niedzielny obiad z rodziną / Niedzielny brunch ze znajomymi ¦¦ Jak często każde z nich? | 6 | bliskie rapid-0073 | — |
| wouldrather-0014 | Co wolisz? :: Rozumieć zwierzęta / Mówić każdym językiem świata ¦¦ Pierwsza rozmowa byłaby z…? | 7 | bliskie wouldrather-0076 | — |
| wouldrather-0015 | Co wolisz? :: Gotować razem / Zamówić jedzenie ¦¦ A dziś? | 6 |  |  |
| wouldrather-0016 | Co wolisz? :: Wspólne konto na wszystko / Każde swoje plus wspólne na rachunki ¦¦ Jak to wygląda dziś u was? | 8 |  |  |
| wouldrather-0017 | Co wolisz? :: Zawsze 10 minut za wcześnie / Zawsze 10 minut za późno ¦¦ Kto jest bliżej którego? | 7 | duplikat wouldrather-0065 | — |
| wouldrather-0018 | Co wolisz? :: Wiedzieć wszystko o przyszłości / Nie wiedzieć nic i dać się zaskoczyć ¦¦ Dlaczego? | 7 |  |  |
| wouldrather-0019 | Co wolisz? :: Plaża w upale / Góry we mgle ¦¦ Która wersja jest bardziej wasza? | 7 |  |  |
| wouldrather-0020 | Co wolisz? :: Liścik pod poduszką / Niespodziewaną wiadomość głosową ¦¦ Zróbcie to sobie w tym tygodniu. | 7 | duplikat wouldrather-0078 | — |
| wouldrather-0021 | Co wolisz? :: Rok bez muzyki / Rok bez seriali ¦¦ Bez czego byłoby trudniej? | 8 |  |  |
| wouldrather-0022 | Co wolisz? :: Kamper i rok w drodze / Mieszkanie w innym kraju przez rok ¦¦ Który kraj? | 8 |  |  |
| wouldrather-0023 | Co wolisz? :: Pobudka o 6 i cały dzień przed tobą / Spanie do 11 ¦¦ Kto co wybrał? | 6 | trzy wersje „wstawanie”: 0023, 0033, 0071 | Zostawić 0023 |
| wouldrather-0024 | Co wolisz? :: Bolesną prawdę / Miłe przemilczenie ¦¦ Gdzie jest dla was granica? | 8 | duplikat wouldrather-0096 | — |
| wouldrather-0025 | Co wolisz? :: Czkawkę przez tydzień / Kichanie co godzinę ¦¦ Kto by to lepiej zniósł? | 7 | bliskie wouldrather-0075 | — |
| wouldrather-0026 | Co wolisz? :: Mówić wszystko, co myślisz / Nie móc mówić przez dzień ¦¦ Co by się wydarzyło? | 8 |  |  |
| wouldrather-0027 | Co wolisz? :: Mieć głos jak lektor / Mieć śmiech jak z kreskówki ¦¦ Pokażcie próbkę. | 6 | duplikat wouldrather-0090 | — |
| wouldrather-0028 | Co wolisz? :: Zawsze mieć mokre skarpetki / Zawsze mieć piasek w butach ¦¦ Co gorsze na randce? | 7 |  |  |
| wouldrather-0029 | Co wolisz? :: Mieszkać w zamku z duchem / Mieszkać na łodzi z mewami ¦¦ Kto by się szybciej poddał? | 7 |  |  |
| wouldrather-0030 | Co wolisz? :: Jeść tylko na słodko / Jeść tylko na słono ¦¦ Jaki byłby pierwszy posiłek? | 7 |  |  |
| wouldrather-0031 | Co wolisz? :: Mieć przycisk pauzy w życiu / Mieć przycisk przewijania ¦¦ Kiedy go użyć? | 8 |  |  |
| wouldrather-0032 | Co wolisz? :: Śpiewać w każdej rozmowie telefonicznej / Tańczyć przy każdym wejściu do pokoju ¦¦ Spróbujcie dziś raz. | 7 |  |  |
| wouldrather-0033 | Co wolisz? :: Wstać wcześniej i mieć spokojny poranek / Spać dłużej i biegać ¦¦ Jak wygląda wasz typowy poranek? | 5 | wersja „wstawania”; „i biegać” — niejasne | Usunąć |
| wouldrather-0034 | Co wolisz? :: Sprzątać po trochu codziennie / Raz w tygodniu wielkie porządki ¦¦ Jak dzielicie obowiązki? | 6 |  |  |
| wouldrather-0035 | Co wolisz? :: Gotować na kilka dni / Gotować codziennie świeżo ¦¦ Co by się sprawdziło w tym tygodniu? | 6 |  |  |
| wouldrather-0036 | Co wolisz? :: Wspólna playlista w aucie / Cisza i rozmowa ¦¦ Jaka piosenka musi się tam znaleźć? | 6 |  |  |
| wouldrather-0037 | Co wolisz? :: Zakupy z listą / Zakupy na czuja ¦¦ Kto co wybrał? | 6 |  |  |
| wouldrather-0038 | Co wolisz? :: Wieczór z książką / Wieczór z serialem ¦¦ Co teraz czytacie albo oglądacie? | 5 | banalne | — |
| wouldrather-0039 | Co wolisz? :: Zwiedzić wszystkie stolice Europy / Spędzić miesiąc w jednym miejscu ¦¦ Od czego zacząć? | 7 |  |  |
| wouldrather-0040 | Co wolisz? :: Domek na drzewie / Domek na plaży ¦¦ Jak by wyglądała w środku? | 6 |  |  |
| wouldrather-0041 | Co wolisz? :: Nauczyć się grać na instrumencie / Nauczyć się tańca towarzyskiego ¦¦ Jaki instrument albo taniec? | 7 |  |  |
| wouldrather-0042 | Co wolisz? :: Podróż pociągiem przez kontynent / Rejs przez ocean ¦¦ Kto spakowałby się szybciej? | 6 | bliskie rapid-0166 | — |
| wouldrather-0043 | Co wolisz? :: Własna kawiarnia / Własna księgarnia ¦¦ Jak by się nazywała? | 7 |  |  |
| wouldrather-0044 | Co wolisz? :: Duży dom daleko od miasta / Małe mieszkanie w centrum ¦¦ Co jest ważniejsze: miejsce czy przestrzeń? | 6 |  |  |
| wouldrather-0045 | Co wolisz? :: Pracować cztery dni po 10 godzin / Pięć dni po 8 godzin ¦¦ Co z wolnym piątkiem? | 7 |  |  |
| wouldrather-0046 | Co wolisz? :: Psa ze schroniska / Kota ze schroniska ¦¦ Jak by się nazywał? | 6 |  |  |
| wouldrather-0047 | Co wolisz? :: Wesele z tańcami do rana / Kolacja dla najbliższych ¦¦ Albo coś zupełnie innego? | 6 | trzy wersje „wesele”: 0047, 0079, 0099 | Zostawić 0047 |
| wouldrather-0048 | Co wolisz? :: Odłożyć na wymarzoną podróż / Kupić coś trwałego do domu ¦¦ Ile miesięcy oszczędzania? | 6 | bliskie wouldrather-0081 | — |
| wouldrather-0049 | Co wolisz? :: Prezenty-niespodzianki / Prezenty z listy życzeń ¦¦ Jaki prezent był najlepszy? | 7 | bliskie wouldrather-0068 | — |
| wouldrather-0050 | Co wolisz? :: Masaż od ciebie / Wspólna kąpiel ¦¦ Kiedy ostatnio? | 7 | bliskie wouldrather-0097 | — |
| wouldrather-0051 | Co wolisz? :: Czułość z samego rana / Czułość późnym wieczorem ¦¦ Co by to ułatwiło? | 7 |  |  |
| wouldrather-0052 | Co wolisz? :: Słyszeć „kocham cię” częściej / Częściej czuć dotyk ¦¦ Jak to wprowadzić w tym tygodniu? | 8 |  |  |
| wouldrather-0053 | Co wolisz? :: Rozmawiać przy stole / Rozmawiać na spacerze ¦¦ Gdzie trudne rozmowy idą wam lepiej? | 6 |  |  |
| wouldrather-0054 | Co wolisz? :: Usłyszeć „masz rację” / Usłyszeć „rozumiem cię” ¦¦ Co bardziej koi po kłótni? | 9 |  |  |
| wouldrather-0055 | Co wolisz? :: Święta w domu rodzinnym / Święta tylko we dwoje ¦¦ Jak to pogodzić? | 7 |  |  |
| wouldrather-0056 | Co wolisz? :: Mieszkać blisko rodziny / Mieszkać daleko i odwiedzać ¦¦ Co jest dla was w porządku? | 7 |  |  |
| wouldrather-0057 | Co wolisz? :: Wrócić do miejsca pierwszej randki / Odkryć zupełnie nowe miejsce ¦¦ Kiedy to zrobicie? | 6 |  |  |
| wouldrather-0058 | Co wolisz? :: Album ze zdjęciami / Pudełko z pamiątkami ¦¦ Co by tam trafiło jako pierwsze? | 6 |  |  |
| wouldrather-0059 | Co wolisz? :: Wiedzieć, co druga osoba myśli / Wiedzieć, co czuje ¦¦ Dlaczego? | 8 |  |  |
| wouldrather-0060 | Co wolisz? :: Długa szczera rozmowa / Długie milczenie we dwoje ¦¦ Kiedy każde z nich jest potrzebne? | 8 |  |  |
| wouldrather-0061 | Co wolisz? :: Wspólna lokalizacja w telefonach / Pełna prywatność lokalizacji ¦¦ Co daje wam spokój? | 8 |  |  |
| wouldrather-0062 | Co wolisz? :: Wyjazd tylko ze znajomymi / Każdy wyjazd razem ¦¦ Co jest dla was okej? | 5 | fałszywa alternatywa („tylko ze znajomymi” vs „każdy razem”) | „Co wolisz? :: Raz w roku wyjazd bez siebie / Wszystkie wyjazdy razem” |
| wouldrather-0063 | Co wolisz? :: Poznać się w aplikacji / Poznać się przez znajomych ¦¦ Jak to było u was? | 7 |  |  |
| wouldrather-0064 | Co wolisz? :: Usłyszeć o czyimś flircie od razu / Nie wiedzieć o niewinnym flircie ¦¦ Gdzie jest wasza granica? | 8 |  |  |
| wouldrather-0065 | Co wolisz? :: Zawsze za wcześnie / Zawsze na ostatnią chwilę ¦¦ Kto z was jest którym typem? | 5 | duplikat wouldrather-0017 | Usunąć |
| wouldrather-0066 | Co wolisz? :: Kolacja w domu przy świecach / Street food na festiwalu ¦¦ Kiedy następnym razem? | 7 |  |  |
| wouldrather-0067 | Co wolisz? :: Ciepły deszcz / Mroźne słońce ¦¦ Jaka pogoda jest najlepsza na randkę? | 7 |  |  |
| wouldrather-0068 | Co wolisz? :: Jeden ogromny prezent / Wiele małych niespodzianek ¦¦ Co bardziej cieszy? | 6 |  |  |
| wouldrather-0069 | Co wolisz? :: Mieszkanie w centrum / Dom z ogrodem daleko ¦¦ A za dziesięć lat? | 4 | duplikat wouldrather-0044 | Usunąć |
| wouldrather-0070 | Co wolisz? :: Rozmowa telefoniczna / Wiadomość głosowa ¦¦ Co jest bardziej wasze? | 6 |  |  |
| wouldrather-0071 | Co wolisz? :: Wcześnie spać i wcześnie wstać / Późno spać i późno wstać ¦¦ Jak się dogadujecie? | 4 | duplikat wouldrather-0023 | Usunąć |
| wouldrather-0072 | Co wolisz? :: Wakacje w tym samym miejscu co rok / Co rok nowe miejsce ¦¦ Gdzie w tym roku? | 7 |  |  |
| wouldrather-0073 | Co wolisz? :: Mówić tylko rymami przez dzień / Śpiewać każde zdanie przez godzinę ¦¦ Spróbujcie przez minutę. | 4 | duplikat wouldrather-0003 | Usunąć |
| wouldrather-0074 | Co wolisz? :: Mieć ogon / Mieć skrzydła wielkości dłoni ¦¦ Do czego by się przydały? | 4 | duplikat wouldrather-0008 | Usunąć |
| wouldrather-0075 | Co wolisz? :: Zawsze mieć czkawkę na randce / Zawsze kichać przy zdjęciu ¦¦ Co gorsze? | 6 | bliskie wouldrather-0025 | — |
| wouldrather-0076 | Co wolisz? :: Rozumieć koty / Rozumieć dzieci w wieku dwóch lat ¦¦ Jakie byłyby pierwsze słowa? | 7 |  |  |
| wouldrather-0078 | Co wolisz? :: Liścik pod poduszką / Wiadomość w środku dnia ¦¦ Kiedy następny? | 4 | duplikat wouldrather-0020 | Usunąć |
| wouldrather-0079 | Co wolisz? :: Ślub w małym gronie / Wielkie wesele ¦¦ Co jest dla was ważne? | 5 | wersja „wesela” | Usunąć |
| wouldrather-0080 | Co wolisz? :: Pracować z domu / Pracować w biurze ¦¦ Jak to wpływa na wasz czas? | 5 | banalne | „Co wolisz? :: Praca z domu i brak ludzi / Biuro i plotki przy kawie” |
| wouldrather-0081 | Co wolisz? :: Oszczędzać na dom / Wydawać na podróże ¦¦ Jaki macie plan? | 6 |  |  |
| wouldrather-0082 | Co wolisz? :: Tydzień bez telefonu / Tydzień bez słodyczy ¦¦ Co byłoby trudniejsze? | 7 |  |  |
| wouldrather-0083 | Co wolisz? :: Gotować codziennie / Sprzątać codziennie ¦¦ Jak dzielicie te zadania? | 6 | bliskie rapid-0022 | — |
| wouldrather-0084 | Co wolisz? :: Wieczór gier / Wieczór filmowy ¦¦ Na co w ten piątek? | 6 |  |  |
| wouldrather-0085 | Co wolisz? :: Mieszkać nad sklepem z pączkami / Mieszkać nad kawiarnią ¦¦ Co byłoby groźniejsze dla diety? | 7 |  |  |
| wouldrather-0086 | Co wolisz? :: Wiedzieć wszystko o przeszłości / Zobaczyć jeden dzień z przyszłości ¦¦ Co chcecie zobaczyć? | 6 | bliskie wouldrather-0018 | — |
| wouldrather-0087 | Co wolisz? :: Wieczny poranek / Wieczny wieczór ¦¦ Jaka pora jest wasza? | 7 |  |  |
| wouldrather-0088 | Co wolisz? :: Prezent zrobiony własnoręcznie / Prezent kupiony ¦¦ Jaki był najlepszy? | 6 |  |  |
| wouldrather-0089 | Co wolisz? :: Miasto nocą / Las o świcie ¦¦ Kiedy tam pójdziecie? | 7 |  |  |
| wouldrather-0090 | Co wolisz? :: Mieć głos lektora z filmów / Mieć śmiech jak syrena alarmowa ¦¦ Zademonstrujcie. | 5 | duplikat wouldrather-0027 | Usunąć |
| wouldrather-0091 | Co wolisz? :: Zawsze nosić piżamę / Zawsze nosić strój wieczorowy ¦¦ W czym wyglądacie lepiej? | 7 |  |  |
| wouldrather-0092 | Co wolisz? :: Kłócić się tylko śpiewając / Godzić się tylko tańcząc ¦¦ Spróbujcie raz. | 8 |  |  |
| wouldrather-0093 | Co wolisz? :: Jeść tylko zupy / Jeść tylko kanapki ¦¦ Przez jak długo dałoby się wytrzymać? | 6 |  |  |
| wouldrather-0094 | Co wolisz? :: Głęboka miłość kilku osób / Sympatia wszystkich ¦¦ Co daje więcej spokoju? | 7 |  |  |
| wouldrather-0095 | Co wolisz? :: Spokojne życie / Życie pełne przygód ¦¦ Gdzie jesteście teraz? | 6 |  |  |
| wouldrather-0096 | Co wolisz? :: Usłyszeć bolesną prawdę / Nie wiedzieć ¦¦ Jak chcecie to mieć w związku? | 5 | duplikat wouldrather-0024 | Usunąć |
| wouldrather-0097 | Co wolisz? :: Wspólna kąpiel / Wspólne gotowanie w samej bieliźnie ¦¦ Kiedy? | 7 |  |  |
| wouldrather-0098 | Co wolisz? :: Pocałunek w szyję / Pocałunek w dłoń ¦¦ Pokażcie. | 7 |  |  |
| wouldrather-0099 | Co wolisz? :: Jedno duże wesele / Dwie podróże ¦¦ Co jest dla was ważniejsze? | 5 | wersja „wesela” | Usunąć |
| wouldrather-0100 | Co wolisz? :: Starzeć się na wsi / Starzeć się w mieście ¦¦ Jak to sobie wyobrażacie? | 6 |  |  |
| wouldrather-0101 | Co wolisz? :: Przeżyć jeszcze raz naszą pierwszą randkę / Przeżyć jeszcze raz najlepszy wspólny wyjazd ¦¦ Dlaczego ten? | 5 | duplikat znaczeniowy wouldrather-0009 | Usunąć |

_Koniec tabeli: 2007 wierszy = 2007 kart bazowych._
