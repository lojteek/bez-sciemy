# Gdzie jemy? — dostawca danych i koszty

Stan: 30.12.2026. Ceny z cennika Google Maps Platform w wersji opisanej przez serwisy zewnętrzne. **Przed uruchomieniem sprawdź je na oficjalnej stronie** (https://developers.google.com/maps/billing-and-pricing/pricing). Nic płatnego nie zostało włączone: bez klucza backend używa lokalnego adaptera demo (`BZ_PLACES_BACKEND=fixture`), którego karty są oznaczone „Demo”.

## Wybór dostawcy

| Dostawca | Pokrycie (PL, DE, ES, PT, FR, EN) | Oceny i liczba opinii | Zdjęcia | Cena | Decyzja |
|---|---|---|---|---|---|
| Google Places API (New) | najlepsze, także małe miasta | tak | tak (z autorami) | ok. 35–40 USD / 1000 wyszukiwań | **wybrany** |
| Foursquare Places | dobre w dużych miastach, słabsze w PL | własne oceny, mniej opinii | tak | ok. 15 USD / 1000 (po 10 tys. darmowych) | zapasowy; adapter da się dopisać |
| OpenStreetMap / Overpass | nierówne, brak ocen | nie | nie | darmowe | nie spełnia wymogu ocen i zdjęć |
| Scrapowanie Google Maps | — | — | — | — | **zabronione** (regulamin) i niewykonane |

Warstwa `RestaurantProvider` (`backend/app/eat/providers.py`) ukrywa dostawcę: `search`, `details`, `photo_url`, `geocode`. Zmiana dostawcy to nowa klasa i wartość `BZ_PLACES_BACKEND`, bez zmian w aplikacji.

## Jak backend ogranicza koszty (zaimplementowane)

- Klucz tylko na serwerze (`BZ_GOOGLE_PLACES_KEY`); aplikacja nigdy go nie widzi. Zdjęcia idą przez `/eat/sessions/{id}/photo`, które zwraca krótkotrwały adres.
- Maska pól (`X-Goog-FieldMask`): płacimy za najniższe potrzebne SKU. Pola „atmosfery” (rezerwacje, ogródek, dostawa, na wynos, wege) są dokładane tylko wtedy, gdy para włączy taki filtr.
- Jedno wyszukiwanie zwraca do 20 lokali; obie osoby dostają **ten sam zestaw**, więc druga osoba nie generuje nowych zapytań. Kolejna strona jest pobierana dopiero, gdy jest potrzebna.
- Szczegóły lokalu są pobierane dopiero po dotknięciu „szczegóły” albo przy dopasowaniu; zdjęcie dopiero, gdy karta jest widoczna. Adres zdjęcia jest pamiętany 50 minut i wspólny dla obu osób.
- Cache zgodny z regulaminem: bezterminowo tylko `place_id`; treść kart (nazwa, ocena, adres) jest kasowana po `BZ_PLACES_SESSION_TTL_H` (24 h), potem zostaje samo `place_id`. Współrzędne odwiedzonych lokali są usuwane po 30 dniach (`purge_geo`). Okresy przechowywania trzeba jeszcze potwierdzić w aktualnych warunkach Google.
- Limity: na parę `BZ_PLACES_COUPLE_DAILY_CALLS` (40 wyszukiwań dziennie), w sesji najwyżej 3 wywołania na partię. Globalny bezpiecznik `BZ_PLACES_DAILY_CALL_CAP` (2000 płatnych wywołań dziennie) zwraca czytelny błąd, zamiast naliczać dalej.
- Monitoring: tabela `api_usage` liczy wywołania na dzień i SKU.
- Atrybucja: oznaczenie źródła danych pod kartami i autorzy zdjęć na każdym zdjęciu. Przed publikacją sprawdź, czy wygląd oznaczenia spełnia wytyczne Google (logo).
- Awaria lub limit dostawcy: sesja zostaje, a użytkownik dostaje komunikat; nie ma pustych ani zmyślonych kart.

## Założenia kalkulacji

Na jedną sesję (para, oboje przesuwają):

| Element | Standard (20 kart) | Intensywnie (40 kart) | Cena USD / 1000 |
|---|---|---|---|
| Wyszukiwanie (Text Search Enterprise; w 20% z atmosferą) | 1,2 | 2,4 | 35 / 40 |
| Geokodowanie miasta lub adresu (Text Search Pro) | 0,3 | 0,3 | 32 |
| Zdjęcia (1 na kartę + dodatkowe po dotknięciu) | 25 | 50 | 7 (nie potwierdzone dla API New) |
| Szczegóły lokalu (Enterprise + Atmosphere) | 3 | 6 | 25 |
| **Koszt sesji** | **≈ 0,30 USD** | **≈ 0,60 USD** | |

Darmowe limity miesięczne odjęte: 1000 wyszukiwań Enterprise, 5000 Pro, 1000 zdjęć, 1000 szczegółów. Rabaty progowe powyżej 100 tys. wywołań nie są uwzględnione, więc przy 10 000 par wynik jest zawyżony.

## Wynik (30 dni)

| Aktywne pary dziennie | 1 sesja na parę dziennie | Intensywnie: 3 sesje × 40 kart |
|---|---|---|
| 100 | ≈ 2 950 wywołań/dzień · **≈ 780 USD/mies.** | ≈ 17 600/dzień · **≈ 5 200 USD/mies.** |
| 1 000 | ≈ 29 500/dzień · **≈ 8 800 USD/mies.** | ≈ 176 000/dzień · **≈ 53 000 USD/mies.** |
| 10 000 | ≈ 295 000/dzień · **≈ 90 000 USD/mies.** | ≈ 1,76 mln/dzień · **≈ 536 000 USD/mies.** |

„1 sesja na parę dziennie” to górna granica, której obecne limity nie pozwalają osiągnąć: darmowo 1 sesja po 10 kart tygodniowo, w Premium 10 sesji miesięcznie. Gdyby restauracje wybierało dziennie 10% aktywnych par, koszty są dziesięć razy niższe.

## Wnioski i zalecenia przed włączeniem klucza

1. **Zdjęcia to ok. 60% kosztu.** Najtańsza zmiana: zdjęcie ładowane dopiero przy dłuższym spojrzeniu na kartę (np. po 400 ms) albo tylko dla pierwszych 10 kart, dalej zdjęcia po dotknięciu.
2. Przy więcej niż ok. 60 sesjach dziennie zadziała obecny bezpiecznik 2000 wywołań. Podnieś `BZ_PLACES_DAILY_CALL_CAP` świadomie, razem z budżetem i alertem w Google Cloud Billing.
3. W Google Cloud ustaw limit zapytań dla Places API i alert budżetowy. Klucz ogranicz do Places API i adresu IP serwera.
4. Rozważ Foursquare jako tańszy drugi adapter w krajach, gdzie ma dobre pokrycie.

Źródła cen (zewnętrzne, do potwierdzenia): bizcollect.dev/blog/google-places-api-pricing, openplacesapi.com/blog/google-places-api-pricing, developers.google.com/maps/billing-and-pricing/sku-details/places.

## Wprowadzone limity (30.12.2026)

| Plan | Limit | Na karcie | Maks. koszt Google na parę / mies. | Typowo |
|---|---|---|---|---|
| Free | 1 sesja tygodniowo, 10 kart | 1 zdjęcie | ok. 0,65 USD | ok. 0,30 USD |
| Premium | 10 sesji miesięcznie, do 40 kart | 1 zdjęcie | ok. 2,20 USD (sesje po 20 kart) | ok. 1,30 USD |

Kolejne zdjęcia są pobierane dopiero w szczegółach lokalu, a szczegóły tylko po dotknięciu. Na parze Premium zostaje ok. 13,80 zł z planu miesięcznego (19,99 zł po VAT i prowizji 15%) i ok. 5,20 zł miesięcznie z planu rocznego. Plan miesięczny pokrywa koszt z zapasem; roczny wychodzi mniej więcej na zero przy typowym użyciu, licząc tylko „Gdzie jemy?”. Limity są w `backend/app/routers/eat.py` (`FREE_PER_WEEK`, `PREMIUM_PER_MONTH`) i łatwo je zmienić po pierwszym miesiącu na prawdziwych danych z `api_usage`.
