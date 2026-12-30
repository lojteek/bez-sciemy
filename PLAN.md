# PLAN — Bez Ściemy

Źródło wymagań: `docs/SPEC.md` (CLAUDE-START.md) + wzorce `docs/design/01-Menu.png`, `02-Rozgrywka.png`, `03-Razem.png`.
Statusy: **✅ gotowe i przetestowane** · **🟡 częściowo** · **⬜ otwarte** · **📱 wymaga urządzenia/kluczy**.
Test odbiorczy wskazuje automatyczny test (backend `backend/tests/…`, mobile `mobile/src/**/*.test.ts`, E2E `mobile/e2e/duo.cjs`) lub procedurę ręczną.

Ostatnia aktualizacja: 2026-12-30.

## Stos (uzasadnienie)

Puste repo → stos z SPEC: Expo SDK 58 (RN 0.88, React 19.3) + development build, TS strict, Expo Router, Reanimated 4, react-native-svg; FastAPI + SQLAlchemy 2 async + asyncpg, Alembic, Redis (pub/sub dla WS, z fallbackiem w pamięci), kolejka zadań w Postgres (`FOR UPDATE SKIP LOCKED` — brak dodatkowej usługi), S3 (MinIO lokalnie), Docker Compose. `lojteek/bez-hamulcow` przejrzane tylko do odczytu (wzorce auth/pokojów/push/zakupów); nic nie skopiowano z identyfikatorów, sekretów ani danych.

## Fundamenty i nawigacja

| ID | Wymaganie | Status | Implementacja | Test odbiorczy |
|---|---|---|---|---|
| F-01 | 4 zakładki z ikoną i podpisem, stan zachowany | ✅ | `mobile/src/app/(tabs)/_layout.tsx` | zrzut `today.png`, E2E nawigacji |
| F-02 | Paleta, grotesk z PL znakami, 8 pt, margines 20 | ✅ | `ui/theme.ts`, Bricolage Grotesque + Inter | zrzuty vs 01/02 |
| F-03 | Autorskie wektorowe oczy, nierówna kreska, mruganie, śledzenie dotyku, redukcja ruchu | ✅ | `ui/Eyes.tsx`, `lib/brush.ts` | `/dev/eyes` zrzut |
| F-04 | Stany: ładowanie, brak danych, offline, błąd z ponowieniem, cofnięcie, odmowa uprawnień, oczekiwanie | 🟡 | `ui/kit.tsx` (QueryView, OfflineBanner, toast+Undo), cache SWR | ręcznie — offline w web; brak testu na urządzeniu |
| F-05 | Dostępność: etykiety, role, 44/48 pt, Dynamic Type | 🟡 | `HIT=48`, role/labels w komponentach | ⬜ audyt VoiceOver/TalkBack 📱 |
| F-06 | Rozgrywka pełnoekranowa z wyjściem i wznowieniem | ✅ | `app/game/[id].tsx`, wznowienie na Dziś/Gry | E2E `duo.cjs` |
| F-07 | 6 języków UI (PL EN DE ES PT FR), neutralne formy | ✅ | `i18n/dict/*`, `i18n/modes.ts` | `i18n.test.ts` (klucze, placeholdery, brak form „-łeś/-łaś”) |
| F-08 | Flagi dla niedokończonych modułów | ✅ | `backend/app/flags.py`, `GET /flags`, `mobile/src/api/flags.ts`; zakupy bez adaptera sklepów → „Zakupy wkrótce”, Apple/Google bez kluczy w prod ukryte, `BZ_FLAGS_OFF` | `test_flags_hide_unfinished_modules_and_block_verify`, zrzuty web obu stanów |

## Etap 1 — para i pierwsza pełna gra

| ID | Wymaganie | Status | Implementacja | Test |
|---|---|---|---|---|
| E1-01 | Onboarding: wartości, język, Apple/Google/e-mail, imię, zdjęcie, data | ✅ (Apple/Google przez adapter dev) | `app/welcome.tsx`, `onboarding/*`, `routers/auth.py` | `test_auth_couple.py`, zrzuty |
| E1-02 | Parowanie: kod, QR, link jednorazowy z wygaśnięciem, potwierdzenie | ✅ | `routers/couple.py`, `onboarding/pair.tsx`, `p/[token].tsx` | `test_auth_couple.py` (wygasły kod, reużycie, 3. osoba) |
| E1-03 | Solo, ponowna instalacja, oczekiwanie na partnera | 🟡 | `startSolo`, `paired` → 409 | ⬜ token deep-linku po wylogowaniu |
| E1-04 | Konta demo + trzecia osoba | ✅ | `seed.py`, `/auth/demo` (wyłączone w prod) | `duo.cjs`, fixture `pair` |
| E1-05 | „Kto z nas?” — serwerowy stan, sekretne wybory, odkrycie, wynik, rewanż | ✅ | `games/engine.py`, `game/[id].tsx` | `test_who_full_flow_and_secrecy`, E2E `who` |
| E1-06 | Brak wycieku cudzej odpowiedzi (API, zdarzenia, push, logi) | ✅ | prywatne payloady, `_sys` | testy szyny zdarzeń w `test_games.py` |
| E1-07 | Stałe ID osób, idempotencja, wersje zdarzeń, reconnect ze snapshotem, timeout, pominięcie, anulowanie | ✅ | engine + `api/live.ts` | `test_games.py` (16+ przypadków) |
| E1-08 | Karta do relacji 1080×1920 | ✅ | `backend/app/share.py` | `test_share_card_png_1080x1920_after_finish` |
| E1-09 | „Znasz mnie?” — własna odp. + typ, % trafnych z rozstrzygniętych, osobno zgodność, licznik/mianownik, zero prób | ✅ | `modes.py summarize`, `Summary.tsx` | `test_games.py`, E2E `knowme` |
| E1-10 | Eksport bez prywatnych odpowiedzi i zdjęć domyślnie | ✅ | `routers/privacy.py` | `test_export_excludes_private_by_default_and_never_partner` |

## Etap 2 — codzienna bliskość

| ID | Wymaganie | Status | Implementacja | Test |
|---|---|---|---|---|
| E2-01 | 20 nastrojów, wiadomość, potrzeba, wygasanie, czyszczenie, na żywo | ✅ | `closeness.py`, `app/mood.tsx` | `test_mood_live_expiry_and_clear` |
| E2-02 | Edytor oczu (brwi, rzęsy, okulary, akcesoria) | ✅ | `app/us/eyes.tsx`, `ui/Eyes.tsx` | ekran web |
| E2-03 | Reakcje: buziak, przytulenie, serce, „Tęsknię” (przytrzymanie), haptyka | ✅ | `react.tsx`, `ReactionOverlay.tsx` | `test_reactions_limit_hold_idem_and_safe_push` |
| E2-04 | Love Touch — wspólna sesja za zgodą, znormalizowane pozycje | ✅ web / 📱 haptyka | WS `touch*` w `ws.py`, `app/love-touch.tsx` | `e2e/touch.cjs` (zgoda jednostronna = czekanie, dopasowanie u obu) |
| E2-05 | Limit reakcji, cisza nocna, wyciszenia, bezpieczny push z linkiem | ✅ | `notify.py`, `adapters/push.py` | `test_reaction_rate_limit`, `test_reactions_limit_hold_idem_and_safe_push` |
| E2-06 | Pytanie i wyzwanie dnia, historia, wspólne odkrycie | ✅ | `daily/[kind].tsx` | `test_daily_question_async_reveal` |
| E2-07 | Wyzwanie 30 dni z przerwą | ✅ | `challenge30`, `app/us/challenge30.tsx` | `test_challenge30_pause_resume` |
| E2-08 | Seria, XP, poziomy, odznaki (nagrody zostają po przerwie) | ✅ API + ekran | `progress.py` | `test_streak_requires_both` |
| E2-09 | Zwierzak: imię, karmienie, zabawa, ubrania, dom, bez kar, ochrona przed podwójnym naliczaniem | ✅ | `routers/pet.py`, `app/us/pet.tsx` | `test_pet_feed_idempotent_and_decorate` |
| E2-10 | Wydarzenia sezonowe, motywy, kosmetyki oddzielone od nagród | ✅ | `app/seasons.py`, `routers/seasons.py`, `settings/theme.tsx` | `test_seasonal_theme_and_items` |

## Etap 3 — katalog gier i treść

| ID | Wymaganie | Status | Implementacja | Test |
|---|---|---|---|---|
| E3-01 | 30 trybów z regułami, zakończeniem, pominięciem | ✅ API, ✅ ekran gry dla wszystkich typów odpowiedzi | `games/modes.py`, `src/game/*` | `test_games.py`; E2E: who, knowme, food |
| E3-02 | 18+: osobna zgoda obu dorosłych, wyłączenie | ✅ API + ekran | `adult_consent`, `adult_ok` | `test_adult_requires_both_consents_and_premium` |
| E3-03 | Match pragnień: tylko wzajemne „tak”, wycofanie | ✅ | `mutual_desires`, `withdraw_desires` | `test_desire_reveals_only_mutual_yes` |
| E3-04 | Minigry: rysowanie, telepatia, 2 prawdy, zdjęcie (kafelki), refleks, data, licytacja, ruletka, pamięć, zakazane słowo | ✅ API / 🟡 UI (zbudowane, E2E tylko część) | engine, `Answer.tsx`, `DrawPad.tsx` | `test_games.py` |
| E3-05 | Wspólny wybór (jedzenie, filmy, restauracje, randki), dogrywka, własne karty | ✅ | `like` + `custom-cards` | E2E `food` |
| E3-06 | Generator randek: czas, dom/wyjście, pogoda (deklaracja), budżety 0–50/50–150/150–300/bez limitu/własny, godziny, koszty, zamiana, plan na deszcz | ✅ | `routers/dates.py`, `content/dateplan.json`, `app/us/dates.tsx` | `test_date_plan_budget_rain_and_swap` |
| E3-07 | Treść: 2000 unikalnych kart (próg), 5000–10000 (pełny) | ✅ próg: **2007** bazowe, 100% w 6 językach; 🟡 pełny zakres 5000–10 000 otwarty | `content/src/*.txt`, `tools/build.py` | `build.py --check`, `build/COVERAGE.md` |
| E3-08 | Walidator braków tłumaczeń, import CSV, raport pokrycia, wykrywanie kopii/parafraz | ✅ | `content/tools/build.py` | `build.py --check` |

## Etap 4 — widżety natywne

| ID | Wymaganie | Status | Implementacja | Test |
|---|---|---|---|---|
| E4-01 | 13 rodzajów widżetów, projekty zapisywane niezależnie | ✅ | `routers/widgets.py`, `(tabs)/widgets.tsx` | `test_widgets_free_limits_and_snapshot_privacy` |
| E4-02 | Migawka bez prywatnych treści, odległość tylko za zgodą obojga | ✅ | `/widgets/snapshot` | j.w. + `test_distance_consent_both_and_revocation` |
| E4-03 | SwiftUI/WidgetKit + Kotlin/Glance, App Groups, intencje, linki | ✅ Android (kompilacja) / 📱 iOS | `plugins/withWidgets.js`, `native/ios-widget/*.swift`, `native/android/*` | Android: `jvm-test` 6/6, `compile-check`; iOS niekompilowany (brak Xcode) |
| E4-04 | Macierz dostępności | ✅ | `docs/WIDGETS.md` (13 widżetów × rozmiary × platformy × link) | — |

## Etap 5 — My

| ID | Wymaganie | Status | Implementacja | Test |
|---|---|---|---|---|
| E5-01 | Oś czasu, albumy, kamienie milowe, mapa z ręcznymi pinezkami | ✅ | `routers/space.py`, `app/us/timeline.tsx`, `us/map.tsx`, `us/memory/[id].tsx` | `test_memories_albums_map_timeline_search` |
| E5-02 | Duet zdjęć (oba po wysłaniu obu, kolaż za zgodą) | ✅ API + ekran | `closeness.py` | `test_photo_duet_both_required` |
| E5-03 | Sekretne zdjęcie (rozmyty podgląd, oryginał po zadaniu, odrzucenie, usunięcie) | ✅ API + ekran | `space.py` | `test_secret_photo_original_only_after_unlock` |
| E5-04 | Kalendarz z przypomnieniami, odliczaniem, powtarzaniem (29.02, 31.) | ✅ API + ekran | `space.py`, `worker.py` | `test_occurrences_edge_cases`, `test_calendar_reminder_job_and_virtual_events`, `test_worker_delivers_capsule_and_rolls_reminders` |
| E5-05 | Marzenia z postępem, prezenty z ukrytym „kupione”, kupony | ✅ API + ekran | `space.py` | `test_gift_purchase_is_hidden_from_wisher`, `test_coupons_and_dreams` |
| E5-06 | Skarbonka: cele, wpłaty, waluty, podział kosztów, bez transferów | ✅ API + ekran | `space.py` | `test_piggy_goals_and_split_balance` |
| E5-07 | Instrukcja obsługi | ✅ API + ekran | `space.py` | `test_manual` |
| E5-08 | Prywatne radio, „Otwórz, kiedy…”, kapsuła czasu wg serwera | ✅ API + ekran | `space.py`, `worker.py` | `test_open_when_letters_are_sealed_until_opened`, `test_time_capsule_locked_for_both_and_free_limit`, `test_voice_requires_own_audio` |
| E5-09 | Wspólne płótno live (kolory, cofanie własnych, czyszczenie) | ✅ API + ekran | `space.py` | `test_canvas_seq_idem_undo_clear` |
| E5-10 | Pogódźmy się (odkrycie po potwierdzeniu obojga, przerwanie) | ✅ API + ekran | `closeness.py` | `test_makeup_reveal_after_both_confirm_and_abort` |
| E5-11 | Statystyki + podsumowanie miesięczne/roczne | ✅ | `routers/stats.py`, `app/us/stats.tsx`, `us/recap.tsx` | `test_stats_summary_numbers_only` |
| E5-12 | Wyszukiwanie funkcji, przypinane skróty | ✅ | `/space/search`, wyszukiwarka funkcji w `(tabs)/us.tsx` (`feature-search`) | ekran web |

## Etap 6 — Premium, prywatność, odbiór

| ID | Wymaganie | Status | Implementacja | Test |
|---|---|---|---|---|
| E6-01 | Jedna osoba płaci, oboje korzystają; uprawnienie przy kupującym | ✅ | `premium.py` | `test_one_pays_both_use_and_entitlement_stays_with_buyer` |
| E6-02 | Limity darmowe (5 rund/dzień, 3 losowania/mies., 1 kapsuła, 3 widżety) | ✅ | `progress.py`, routery | `test_free_limit_between_rounds`, `test_date_generator_limits_and_save`, `test_time_capsule_locked_for_both_and_free_limit`, `test_widgets_free_limits_and_snapshot_privacy` |
| E6-03 | Bez paywalla w trakcie rundy | ✅ | limit sprawdzany przy starcie gry | `test_games.py` |
| E6-04 | Weryfikacja serwerowa, przywracanie, anulowanie, zwroty, wygaśnięcie | ✅ sandbox / 📱 sklepy | `adapters/purchases.py` | `test_cancel_refund_expire_and_restore` |
| E6-05 | Paywall i ustawienia w aplikacji | ✅ sandbox / 📱 sklepy | `app/premium.tsx`, `settings/*` | zrzuty web (flaga włączona i wyłączona) |
| E6-06 | Kontrola dostępu, prywatne media z czasowym URL, EXIF, minimalne logi | ✅ | `media.py`, `storage.py` | `test_exif_stripped` |
| E6-07 | Rozłączenie, blokada, zgłoszenie, usunięcie konta, retencja | ✅ API + ekran | `couple.py`, `privacy.py` | `test_delete_account_ends_couple_and_revokes`, `test_disconnect_cancels_games`, `test_disconnect_new_couple_inherits_nothing`, `test_block_and_report` |
| E6-08 | Symulacja 1000 sesji (powtórki, punktacja) | ✅ | `tests/test_simulation.py` (`BZ_SIM=1000`) | 6250 rund, 1850 powtórzeń, 3077 kontroli tajności, 0 wycieków |
| E6-09 | E2E na dwóch klientach | 🟡 web (Playwright, 2 konteksty) / 📱 urządzenia | `mobile/e2e/duo.cjs`, `touch.cjs` | who, knowme, food, Love Touch przechodzą |
| E6-10 | README, .env.example, docker-compose, dokumentacja sklepów/push/podpisu | ✅ (compose nieuruchomiony — brak Dockera) | README, `docker-compose.yml`, `backend/.env.example`, `docs/STORE.md`, `docs/WIDGETS.md` | — |
