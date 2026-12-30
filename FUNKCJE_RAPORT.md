# Raport: Gdzie jemy?, Myślę o Tobie, Wspólny ogródek

Stan na 30.12.2026, gałąź `claude/sharp-ptolemy-9iantn`. Nic nie zostało opublikowane ani wdrożone, nie włączono żadnej płatnej usługi i nie wysłano prawdziwych zaproszeń.

## 1. Co zaimplementowano

### Gdzie jemy? (Restaurant Match)
- **Integracja z „Co jemy?”:** ekran `/eat` daje dwa warianty. „Co zamawiamy?” to dotychczasowa gra z potrawami, a „Gdzie jemy?” to prawdziwe restauracje.
- **Sesja:** jedna osoba zaprasza, druga dostaje powiadomienie push („… chce z Tobą wybrać restaurację”). Działa też tryb asynchroniczny: druga osoba może przesuwać później, a pierwsza widzi wtedy ekran oczekiwania.
- **Lokalizacja:**
  - Do wyboru: GPS, lokalizacja drugiej osoby (za jej zgodą), punkt pośrodku (za zgodą obu osób), miasto, adres albo punkt na schemacie.
  - Odmowa GPS przełącza na wybór miasta i niczego nie blokuje.
- **Filtry:**
  - Promień 1–50 km albo całe miasto, minimalna ocena, liczba opinii i budżet. Przedziały budżetu są dopasowane do waluty kraju; gdy dostawca podaje tylko poziom cen, pokazujemy poziom $–$$$$.
  - 24 rodzaje kuchni.
  - Otwarte teraz albo o wybranej godzinie, rezerwacje, ogródek, dostawa, na wynos, wege, dostępność i „jeszcze nieodwiedzone razem”.
  - Wykluczenia kuchni każdej z osób.
- **Dostawca:**
  - Warstwa `RestaurantProvider` z adapterem Google Places API (New) i adapterem demo. Klucz jest tylko na serwerze, zapytania mają maski pól.
  - Limity i bezpiecznik dzienny, liczniki kosztów w `api_usage`, cache zgodny z warunkami, zdjęcia i szczegóły pobierane dopiero w razie potrzeby, atrybucja.
  - Szczegóły w `docs/GDZIE_JEMY_KOSZTY.md`.
- **Karty:**
  - Zdjęcie (dotknięcie pokazuje kolejne), autor zdjęcia, nazwa, kuchnia, ocena, liczba opinii, poziom cen, odległość i status otwarcia.
  - Pełna karta z adresem, godzinami, stroną, telefonem i mapą.
  - Gesty: w prawo tak, w lewo nie, w górę super. Do tego przyciski i cofnięcie przed dopasowaniem, z haptyką.
- **Algorytm:**
  - Sesje po 10, 20 albo 40 kart. Ten sam zestaw dla obu osób, w innej kolejności, bez duplikatów.
  - Ocena ważona liczbą opinii (lokal 5,0 z 3 opinii nie wyprzedza lokalu 4,8 z 1000), do tego odległość, budżet, różnorodność kuchni i historia.
  - Limit sieciówek.
  - Gdy wyników jest za mało, aplikacja proponuje szerszy promień, ale sama go nie zmienia.
- **Dopasowanie:**
  - Oczy zbliżają się do siebie, pojawia się serce, zdjęcie i „Mamy to!”. Osobny wariant, gdy obie osoby dały super.
  - Akcje: jedziemy tutaj, nawigacja, telefon, menu, rezerwacja (tylko z prawdziwym linkiem), kalendarz, zapis na później, szukamy dalej.
- **Prywatność wyborów:** widać wyłącznie wzajemne „tak”. Odrzucenia i jednostronne wybory nigdy nie trafiają do drugiej osoby: ani w API, ani w zdarzeniach WebSocket, ani w pushach.
- **Kilka dopasowań:** losowanie, pojedynek (Premium) albo wspólny ranking.
- **Brak dopasowań:** nowa pula, szersze filtry albo losowa kuchnia.
- **„Jak było?”:**
  - Prywatna ocena w gwiazdkach, ulubione danie, komentarz, koszt, „chcę wrócić” i zdjęcie.
  - Średnia pokazuje się dopiero po ocenie obu osób.
  - Na oś czasu trafia tylko potwierdzona wizyta.
  - Historia i statystyki są w `/eat/history`.

### Myślę o Tobie
- **Gest:** serce z rysowanymi oczami na ekranie „Dziś” i w `/thought`. Czas mierzy serwer. Gdy druga osoba dotknie serca w ciągu 5 minut, jest dopasowanie.
- **Pięć poziomów** zależnie od różnicy czasu, każdy z własną animacją.
- **Powiadomienia:**
  - Pierwsze dotknięcie nikogo nie powiadamia.
  - Bez dopasowania druga osoba dostaje raz delikatne „ktoś o Tobie myślał”; nadawca nie dostaje nic.
- **Odporność:**
  - Idempotencja: dwa identyczne dotknięcia liczą się jako jedno.
  - Jednoczesne dotknięcia dają jedno dopasowanie.
  - Gest wysłany offline i dostarczony za późno zostaje odrzucony.
  - 10 minut przerwy po dopasowaniu; rozłączenie pary anuluje oczekujący gest.
- **Statystyki i Premium:**
  - Statystyki w strefie czasowej pary; rozszerzone są w Premium.
  - Style serca w Premium.
  - Buziak i zapis karty po dopasowaniu.

### Wspólny ogródek
- **Scena:** izometryczny ogródek `/us/garden`. Niebo zmienia się z porą dnia, są tła i otoczenia. Istniejący zwierzak spaceruje, śpi pod drzewem i reaguje na podlewanie (bez drugiego zwierzaka).
- **Rośliny:** 24 gatunki w czterech rzadkościach i 5 etapach wzrostu. Wzrost wymaga czasu i wody, więc wielokrotne klikanie nic nie da. Rośliny nigdy nie umierają, a bez wody wzrost tylko się zatrzymuje.
- **Ekonomia:**
  - Woda: dzienny limit 100 na parę, magazyn 200.
  - Monety są wspólne ze sklepem zwierzaka.
  - Zadania dnia, nasiono dnia i znalezisko zwierzaka.
  - Całą ekonomią steruje serwer: idempotencja, blokady przy jednoczesnym podlewaniu i podwójnych zakupach.
  - Nasiono dnia sprawia, że nie da się utknąć bez monet.
- **Rozbudowa:**
  - Miejsca na rośliny przybywają z poziomem: 3, 5, 7, 10, 15 i 20; drugi obszar od poziomu 30.
  - Dekoracje, doniczki, tła i domek zwierzaka.
  - Tryb układu: przeciąganie po siatce z wykrywaniem kolizji i wersjonowaniem przy pracy na dwóch telefonach.
- **Drzewo związku** `/us/tree`:
  - 10 etapów liczonych od prawdziwej daty początku związku, także sprzed instalacji aplikacji.
  - Zawieszki ze wspomnieniami, datami i krótkimi wiadomościami; dotknięcie otwiera wspomnienie.
- **Premium:** dodatkowe gatunki, dekoracje i otoczenia. Kupione rzeczy zostają po wygaśnięciu Premium.

### Nawigacja i widżety
- Nie ma nowej zakładki.
  - **Dziś:** karta „Myślę o Tobie” oraz skróty do ogródka i „Gdzie jemy?”.
  - **Gry:** karta „Gdzie jemy?”.
  - **My:** ogródek, drzewo, historia restauracji i telepatia.
- **5 nowych widżetów, wszystkie w darmowym planie:** Myślę o Tobie, Ogródek, Roślina, Drzewo związku i Zwierzak w ogródku.
  - Wersje: backend, iOS (WidgetKit), Android (Glance) i podgląd w aplikacji.
  - Widżet nigdy nie pokazuje oczekującego gestu drugiej osoby, a na ekranie blokady ukrywa własne nazwy roślin.
- **Gest z widżetu:**
  - Serce otwiera aplikację z `?tap=1`, a ta sama wysyła gest.
  - Roślina otwiera ogródek na roślinie, która czeka na wodę.
  - Podlewanie i wysyłanie gestu **bez otwierania aplikacji nie jest zrobione**, bo wymagałoby przekazania tokenu logowania do rozszerzenia widżetu.
- Wszystkie teksty są w 6 językach (PL, EN, DE, ES, PT, FR), polski w formach neutralnych.

## 2. Co przetestowano

| Test | Wynik |
|---|---|
| Backend `uv run pytest` | **129/129** |
| Backend `ruff check` | bez uwag |
| Mobile `tsc`, `eslint --max-warnings=0` | czysto |
| Mobile `npm test` (w tym neutralność PL) | **14/14** |
| Android: warstwa danych widżetów, JVM | **7/7** |
| E2E na dwóch kontach w przeglądarce (`mobile/e2e/features.cjs`, 23 kroki) | wszystkie przechodzą; konsola bez błędów |

Testy backendu obejmują przypadki ze specyfikacji:
- **Okno 5 minut:** granice 299, 300 i 301 s, dwa identyczne dotknięcia, jednoczesne dotknięcia, gest offline, rozłączenie pary, strefy czasowe.
- **Ogródek:** jednoczesne podlewanie, podwójne zakupy, podwójne nagrody, wzrost niezależny od zegara telefonu.
- **Gdzie jemy?:**
  - Ujawnianie tylko wzajemnego „tak”.
  - Brak restauracji i awaria dostawcy, które nie zużywają limitu.
  - Zgody na lokalizację.
  - Limity Free i Premium oraz globalny bezpiecznik.
  - Maska pól i błędy adaptera Google, sprawdzane na atrapie HTTP.

E2E przechodzi pełną ścieżkę na dwóch kontach:
- **Myślę o Tobie:** dopasowanie z animacją u obu osób, na żywo przez WebSocket.
- **Ogródek:** sadzenie i podlewanie, w tym idempotencja.
- **Gdzie jemy?:**
  - Sesja na kartach demo: przyciski i gest przesunięcia.
  - „Mamy to!” u obu osób; druga osoba nie widzi cudzych wyborów, a cofnięcie po dopasowaniu jest zablokowane.
  - „Jedziemy tutaj” i prywatna ocena.

Zrzuty przed i po z działającej aplikacji web: `design-audit/features/before` i `design-audit/features/after`.

**Nie przetestowano:**
- Nic nie było uruchamiane na fizycznym telefonie ani na symulatorze iOS lub Androida.
- Widżetów iOS nie skompilowano (brak Xcode w tym środowisku).
- Kompilacji widżetów Glance nie powtórzono po zmianach, bo w kontenerze nie ma Android SDK; zmiana to nowe receivery i warstwa danych, która przechodzi testy JVM.
- Adapter Google nie wykonał żadnego prawdziwego zapytania (brak klucza; nie włączam płatnych usług).

## 3. Co wymaga kluczy API i konfiguracji zewnętrznej

- **Google Places API (New):**
  - Projekt Google Cloud z płatnościami, klucz ograniczony do Places API i IP serwera.
  - `BZ_PLACES_BACKEND=google`, `BZ_GOOGLE_PLACES_KEY=…`.
  - Alert budżetowy i limit zapytań w konsoli Google; świadomie ustawiony `BZ_PLACES_DAILY_CALL_CAP`.
- **Push** (zaproszenie do sesji, delikatne „ktoś o Tobie myślał”): `BZ_PUSH_BACKEND=expo` i token Expo.
- **Widżety iOS:** App Group `group.app.bezsciemy.shared` w Apple Developer, build w Xcode. Android: zwykły build.
- **Produkty Premium** w sklepach: jak dotąd (`docs/STORE.md`).

## 4. Przewidywane koszty

Dotyczą wyłącznie „Gdzie jemy?” (Google Places). Pozostałe funkcje działają na istniejącym serwerze.

- Jedna sesja kosztuje ok. 0,30 USD (20 kart) albo ok. 0,60 USD (40 kart).
- Przy jednej sesji na parę dziennie: 100 par to ok. 780 USD miesięcznie, 1000 par ok. 8800 USD, 10 000 par ok. 90 000 USD.
- Przy intensywnym użyciu koszty są około 6 razy wyższe.
- Zdjęcia to ok. 60% kosztu.

Pełne wyliczenie, założenia i zalecenia są w `docs/GDZIE_JEMY_KOSZTY.md`. Ceny pochodzą z serwisów zewnętrznych i trzeba je potwierdzić w oficjalnym cenniku.

## 5. Symulacja ekonomii ogródka

`backend/tools/garden_sim.py`, 30, 90 i 365 dni:

| Profil | 30 dni | 90 dni | 365 dni |
|---|---|---|---|
| Codziennie (Free) | poziom 13, 10 miejsc | poziom 20, 20 miejsc | poziom 35; ok. 14 400 niewydanych monet |
| 3× w tygodniu | poziom 9 | poziom 14 | poziom 26 |
| 1× w tygodniu | poziom 5 | poziom 9 | poziom 16, rośliny epickie |

- Premium przyspiesza głównie wybór, a nie tempo: wyniki Free i Premium są zbliżone, więc darmowy plan nie jest karany.
- Nikt nie zostaje bez monet: minimum w symulacji wynosiło 41–98 monet.
- **Problem:** po roku codziennej gry monety się kumulują (ok. 14 tys.), czyli tracą wartość. Potrzebne są nowe sposoby ich wydawania, np. kosztowniejsze otoczenia, sezonowe dekoracje albo rozbudowa drugiego obszaru.

## 6. Problemy, które zostały

1. **Koszt Google Places:** ograniczony limitami i jednym zdjęciem na karcie, ale plan roczny przy typowym użyciu wychodzi mniej więcej na zero na tej funkcji.
2. **Monety po roku tracą wartość:** ok. 14 tys. przy codziennej grze.
3. **Punkt na mapie** to schematyczny wybór przesunięcia od środka (w aplikacji nie ma biblioteki map z kafelkami). Dokładne miejsce można wskazać adresem.
4. **Warunki Google:** okres przechowywania treści kart (24 h) i wygląd atrybucji trzeba potwierdzić przed publikacją.
5. **Widżety:** podlewanie i gest bez otwierania aplikacji nie są zrobione.
6. **Brak testów na urządzeniach:** fizycznych, symulatorach i w kompilacji widżetów iOS.
7. Limity „Gdzie jemy?” zaostrzone ze względu na koszty: darmowo 1 sesja tygodniowo, w Premium 10 miesięcznie, 1 zdjęcie na karcie (dalsze w szczegółach). Do weryfikacji po pierwszym miesiącu na prawdziwych danych.

## 7. Jak uruchomić i przetestować

```bash
cd backend && uv sync && uv run alembic upgrade head && uv run uvicorn app.main:app --port 8000
```

```bash
cd mobile && EXPO_PUBLIC_API_URL=http://localhost:8000 npx expo start --web
```

- Bez klucza Google „Gdzie jemy?” działa na lokalnych kartach oznaczonych „Demo”. Konta demo Wojtek i Ola tworzą sparowaną parę, więc najlepiej zalogować się w dwóch oknach przeglądarki (jedno incognito).
- Myślę o Tobie: dotknij serca na obu kontach w ciągu 5 minut. Ogródek: My → Wspólny ogródek. Drzewo: ikona liścia w ogródku.
- Testy:
  - backend: `cd backend && uv run pytest -q`;
  - mobile: `cd mobile && npx tsc --noEmit && npx eslint src && npm test`;
  - E2E: `node mobile/e2e/features.cjs <katalog-zrzutów>` (wymaga API i eksportu web na :8081);
  - Android: `cd mobile/native/android-widget/jvm-test && gradle test`.
- Na iPhonie: `cd mobile && npx expo run:ios --device "iPhone 18"`.
