# Wspólny zwierzak — postęp przebudowy

Specyfikacja: dwie wiadomości z 30.12.2026. Ta ze zmianą zakresu ogranicza gatunki do psa i kota.
Pełna przebudowa obejmuje grę virtual pet z pokojami, gestami, ekonomią i wspólną opieką.

Statusy:
- **gotowe**: działa i jest sprawdzone testem lub zrzutem.
- **częściowo**: działa, ale z opisanymi brakami.
- **brak**: jeszcze nie zaczęte.

Nic tutaj nie było testowane na fizycznym telefonie. Sprawdzone są tylko web (Playwright) oraz testy jednostkowe i integracyjne.

## Etapy

| Etap | Zakres | Status |
|---|---|---|
| E1 | Audyt starego zwierzaka, zachowanie danych (stary stan „chmurka” = nieadoptowany, imię/monety/ubranka zostają) | gotowe |
| E2 | Pies i kot (rigi), kuchnia, animacje, karmienie gestem, adopcja | gotowe (szczegóły niżej) |
| E3 | Łazienka (maska brudu), sypialnia, salon z fizyką | gotowe (szczegóły niżej, znane braki na końcu sekcji) |
| E4 | Garderoba, dekorowanie, sklep i ekonomia, sztuczki (minimalne liczby przedmiotów ze specyfikacji) | gotowe (szczegóły niżej, znane braki na końcu sekcji) |
| E5 | Synchronizacja wspólnej opieki | gotowe (szczegóły niżej, znane braki na końcu sekcji) |
| E6 | Etapy rozwoju (tylko pies i kot, zgodnie ze zmianą specyfikacji) | gotowe (szczegóły niżej, znane braki na końcu sekcji) |
| E7 | 10 minigier | gotowe (szczegóły niżej, znane braki na końcu sekcji) |
| E8 | Ogródek, widżety, powiadomienia, Premium | gotowe w aplikacji i na serwerze; widżety natywne bez kompilacji iOS (szczegóły niżej) |
| E9 | Testy, balans, optymalizacja, dźwięki | gotowe w web i na serwerze; brak pomiaru na telefonie (szczegóły niżej) |

Szczegóły statusów częściowych:
- **E9**: płynność i zużycie procesora zmierzone w Chromium (Playwright). Na telefonie aplikacja tylko działa (zainstalowana przez Maca), bez pomiaru FPS.

**Uwaga 1.** Stary sklepik ubranek (PATCH `/pet` z `outfit`/`home`) nadal działa na serwerze dla zgodności. Stare ubranka przechodzą do nowych slotów (`normalize_outfit`), a stare przedmioty z nagród zostają w ekwipunku.

## E9 — co jest zrobione

### Dźwięki (`sfx.ts`, `assets/sfx/`)
- 10 krótkich, autorskich efektów, syntezowanych skryptem `mobile/scripts/make-sfx.py` (bez cudzych próbek): pyk, dzwonek, chrupanie, chlup z bąbelkami, piszczałka, moneta, szuranie w ziemi, radosne „ćwir” zwierzaka, odbicie piłki i fanfara niespodzianki. Razem ok. 120 KB.
- Podpięte do 24 miejsc w grze: karmienie (chrupanie przy każdym kęsie, „ćwir” przy ulubionym jedzeniu), kąpiel, zabawki w salonie (piszczałka, odbicie, bańki), kopanie, podlewanie, motyle, prezent, sztuczki, łaskotki, podniesienie i upuszczenie zwierzaka, zakupy.
- Przełącznik na dolnym pasku gry, obok historii. Wyciszenie zapamiętuje się na urządzeniu.
- Na iOS dźwięki szanują fizyczny przełącznik wyciszenia (`playsInSilentMode: false`) i nie przerywają muzyki z innych aplikacji (`mixWithOthers`).
- Ten sam dźwięk gra najwyżej co 70 ms, więc szybkie pocieranie nie robi „karabinu”. Odtwarzacze są zwalniane przy wyjściu z gry.
- Haptyka została bez zmian (była od E2).

### Balans rozwoju (`tools/pet_sim.py`, `catalog.LEVEL_XP`, pula „wypoczęty”)
Symulacja z E8 pokazała, że przy codziennej opiece zwierzak był dorosły po 19 dniach, a poziom 50 miał po 40 dniach. To za szybko jak na rozwój, który ma trwać miesiące. Zmiany:
- **Krzywa poziomów:** `7.5 · n^2.1` zamiast `12 · n^1.55`.
- **Pula „wypoczęty”:** za każdy pełny dzień bez opieki (bez pierwszego) zwierzak zbiera 60 XP, maksymalnie 240. Kolejne czynności opieki dostają drugie tyle XP, aż pula się skończy. Przy codziennej grze nic się nie zmienia, a pary grające rzadziej nie zostają daleko w tyle. XP pary i monety bez premii. W arkuszu „Rozwój” widać informację o premii.
- **Migracja `9d3e4f506172`:** przelicza `care_xp`, więc żaden zwierzak nie traci poziomu ani postępu do następnego. Działa w obie strony (sprawdzone `alembic downgrade -1` i `upgrade head`).

Wynik symulacji (Free; Premium daje te same liczby rozwoju, bo dotyczy tylko kosmetyki):

| profil | wersja | dni | poziom | etapy (dzień: mały/młody/dorosły/dojrzały) | sklep kupione | monety zwierzaka | + ogródek |
|---|---|---|---|---|---|---|---|
| codziennie | Free | 30 | 17 | 1 / 13 / — / — | 56/167 | 59 | 1910 |
| codziennie | Free | 90 | 28 | 1 / 13 / 68 / — | 117/167 | 92 | 528 |
| codziennie | Free | 365 | 50 | 1 / 13 / 68 / 189 | 167/167 | 12049 | 26430 |
| 3× w tygodniu | Free | 30 | 12 | 2 / 28 / — / — | 18/167 | 41 | 1105 |
| 3× w tygodniu | Free | 90 | 20 | 2 / 28 / — / — | 45/167 | 28 | 2335 |
| 3× w tygodniu | Free | 365 | 38 | 2 / 28 / 142 / — | 115/167 | 46 | 4242 |
| 1× w tygodniu | Free | 30 | 7 | 12 / — / — / — | 6/167 | 36 | 306 |
| 1× w tygodniu | Free | 90 | 12 | 12 / 89 / — / — | 19/167 | 18 | 1100 |
| 1× w tygodniu | Free | 365 | 23 | 12 / 89 / — / — | 56/167 | 18 | 1627 |

- Kolumna etapów podaje dzień, w którym zwierzak wchodzi w etap mały / młody / dorosły / dojrzały.
- Przy codziennej grze: dorosły ok. 2 miesiące, dojrzały ok. pół roku, poziom 50 po ok. roku.
- Przy grze 3× w tygodniu: młody po miesiącu, dorosły po ok. 5 miesiącach.
- Przy grze raz w tygodniu: mały po 2 tygodniach, młody po ok. 3 miesiącach.
- Sklep wystarcza na mniej więcej cały rok codziennej gry (sklep zwierzaka 11 840 monet w wersji Free).
- **Problem, który został:** po roku codziennej gry portfel (zwierzak i ogródek razem) ma ok. 26 tys. niewydanych monet. Ten sam problem był już opisany przy ogródku. Potrzebne są nowe sposoby wydawania, np. sezonowe przedmioty. Nie dodawałem ich w E9.

### Optymalizacja
- **Wspólna pętla (`loop.ts`)** dla salonu, ogródka i łazienki:
  - fizyka liczy się w każdej klatce, więc gesty są płynne, ale stan do Reacta idzie najwyżej 30 razy na sekundę;
  - w tle aplikacji pętla stoi całkiem, a po powrocie rusza bez skoku czasu;
  - przy ograniczeniu ruchu rysowanie spada do 15 kl./s (rig zwierzaka do 12 kl./s, jak wcześniej).
- **`React.memo`** dla statycznych rysunków: tło salonu, tapety, podłogi, meble, zabawki na tacce, przybory łazienki, pluszaki, tło ogródka (niebo, płotek, ścieżka), drzewo, rośliny, domek. Krok fizyki nie przerysowuje już całego pokoju.
- Pomiar: Chromium, czas JavaScriptu na sekundę przy bezczynnym zwierzaku, mediana z 3 pomiarów po 3 s. Wersja E8 (commit `069aa33`) zbudowana obok w osobnym katalogu:

| Pokój | E8 (przed) | E9 (po) |
|---|---|---|
| Salon | 268–284 ms/s | 149 ms/s (−47%) |
| Ogródek | 218–227 ms/s | 141 ms/s (−35%) |
| Łazienka | 93–108 ms/s | 100 ms/s (bez zmian) |
| Kuchnia | 103–104 ms/s | 100 ms/s (bez zmian) |
| Pętle w tle | 60 wywołań/s | 0 |

- Klatki: 60 kl./s, 95. percentyl czasu klatki 17 ms, zero długich zadań (>50 ms) w salonie, łazience i ogródku. Liczba zmian DOM w scenie zwierzaka wynosi ok. 22/s, a przy ograniczeniu ruchu ok. 10/s.
- To pomiar w przeglądarce na komputerze. Telefon może wyglądać inaczej. Na iPhonie aplikacja działa, ale nie mierzyłem tam FPS.

### Poprawki wizualne
- Górny pasek gry: imię ma własną linijkę, a poziom z etapem stoi obok paska postępu. Wcześniej na 390 px obcinało się „Poziom 7 · Ma...”, a na 320 px nawet imię („Pest...”).
- Na ekranach węższych niż 360 px pasek pokazuje sam poziom bez nazwy etapu. Sprawdzone na 320×568, 390×844 i 430×932.

### Testy E9
- Backend: `tests/test_pet_e9.py` (3 testy):
  - migracja zachowuje poziom i postęp dla każdej ilości XP i działa w obie strony;
  - rozwój trwa miesiące nawet przy maksymalnej opiece;
  - pula „wypoczęty” działa tylko po przerwie, ma sufit i jest wydawana.
- Cały backend: **178 testów przechodzi**, ruff czysty.
- Mobile: tsc, eslint (0 ostrzeżeń) i 14 testów przechodzą.
- `mobile/e2e/petpolish.cjs` (nowy, wszystko ok):
  - łaskotki grają dźwięk, wyciszenie działa i zapamiętuje się po przeładowaniu;
  - 60 kl./s i ograniczone przerysowania w salonie, łazience i ogródku;
  - pętle stoją w tle i ruszają po powrocie;
  - informacja o premii „wypoczęty”;
  - ograniczenie ruchu zmniejsza liczbę przerysowań o połowę;
  - górny pasek mieści się na 320 i 430 px;
  - brak błędów konsoli.
- Regresja: `pet`, `petstage`, `petshop`, `petlive`, `petgames`, `petgarden` i `touch` (Love Touch) przechodzą.
- Poprawione testy:
  - `petstage` miał wpisaną na sztywno starą krzywą;
  - `petshop` i `petgarden` nie przechodziły przy drugim uruchomieniu tego samego dnia (dzienny limit nagród sztuczki, wymagany poziom efektu). Teraz same czyszczą ten stan.
- Zrzuty: `design-audit/pet/e9/`.

### Znane braki E9
- Brak pomiaru FPS i pamięci na fizycznym telefonie.
- Monety po roku codziennej gry tracą wartość (opis wyżej).
- Dźwięki są proste, syntezowane. Brak szczekania, miauczenia i mruczenia: syntezowane brzmiały sztucznie, więc zwierzak ma jeden neutralny, radosny dźwięk.

## E8 — co jest zrobione

### Ogródek w świecie zwierzaka (`rooms/Garden.tsx`, pokój „Ogródek”)
Ten sam wspólny ogródek pary (rośliny, woda, drzewo związku i domek z `/garden`). Wszystko robi się gestem:
- **Kopanie:** kopczyk stoi w innym miejscu każdego dnia (`dig_spot` z serwera). Pocierasz go palcem w lewo i w prawo, pies kopie (kot drapie), a znalezisko (woda, monety albo nasionko) przyznaje serwer raz dziennie (`/garden/pet-find`). Potem dołek zostaje do jutra.
- **Podlewanie:** konewkę z tacki przeciągasz nad roślinę. Leje się woda, zwierzak podbiega i macha ogonem, a woda schodzi z prawdziwego zapasu (`/garden/water`, te same limity co w ogródku). Komunikat mówi, gdy roślina jest napojona albo za wcześnie na kolejne podlanie.
- **Motyle:** dwa motyle (nocą świetliki) latają i uciekają przed palcem. Stuknięcie wysyła zwierzaka w pogoń, a 3 złapania liczą się jako zabawa (najwyżej raz na 8 s).
- **Kwiaty:** stuknięta roślina = zwierzak podchodzi i ją wącha. Jeśli jeszcze nie kwitnie, pokazuje się podpowiedź.
- **Drzewo związku:** stuknięcie = odpoczynek w cieniu (pies kładzie się, kot zwija w bochenek).
- **Domek** (gdy jest w ogródku): stuknięcie = zwierzak chowa się do środka, widać tylko oczy. Drugie stuknięcie = wychodzi.
- Bez dotyku zwierzak sam spaceruje między roślinami, drzewem i domkiem co 9–15 s.
- Z ekranu ogródka (zakładka My) przycisk „Odwiedź zwierzaka” lub „Pestka chce kopać” otwiera ten pokój. Stary przycisk „znajdź” bez gestu usunięty.
- Druga osoba widzi na swoim telefonie, że zwierzak jest w ogródku (`DOING garden`).

### Niespodzianka (`rooms/Surprise.tsx`, `petgame/surprise.py`)
- Mniej więcej co 3 dni (dzień wynika z daty i pary, bez losowania), najwcześniej 2 dni po adopcji, w salonie stoi prezent.
- Otwiera się go, podnosząc wieczko palcem w górę. Za krótkie pociągnięcie: wieczko wraca na miejsce.
- W środku są monety (8–20) albo przysmak do spiżarni. Nagroda jest raz na dzień dla pary (XpLedger, `POST /pet/surprise/open`), a drugi telefon dostaje „już otwarte”.

### Powiadomienia (opcjonalne, nowa kategoria „Zwierzak” w ustawieniach)
- „{name} ma znalezisko z ogródka. Zajrzyj!” — do drugiej osoby po kopaniu.
- „{name} ma dla zwierzaka nową zabawkę” — po kupnie zabawki, najwyżej raz dziennie.
- „{name} ma dla Was niespodziankę” — raz w dniu niespodzianki, do drugiej osoby.
- „Odblokowaliście nowy etap rozwoju” — był już w E6.
- Wszystkie idą przez `notify()`: cisza nocna, wyciszone kategorie i limit. Push zawiera tylko imię.
- W ustawieniach doszły też brakujące przełączniki kategorii „Myślę o Tobie”, „Gdzie jemy?” i „Ogródek”.

### Widżety (6 rodzajów zwierzaka)
| Widżet | Rozmiary | Plan |
|---|---|---|
| Zwierzak (`pet`) | mały, średni | za darmo |
| Humor zwierzaka (`pet_mood`) | mały, blokada | za darmo |
| Zwierzak w pokoju (`pet_room`) — tapeta salonu z gry, dzień/noc | średni, duży | Premium |
| Zwierzak i Wy (`pet_names`) — z imionami pary | mały, średni | Premium |
| Zwierzak w ogródku (`garden_pet`) — kwitnące rośliny pary | mały, średni | za darmo (był, teraz z prawdziwym wyglądem) |
| Śpiący nocą | — | nie jest osobnym rodzajem: każdy widżet zwierzaka pokazuje sen, gdy zwierzak śpi w grze, a nocą (22–6) niebo i okno robią się ciemne |

- Stan pochodzi z serwera (`/widgets/snapshot` → `pet`: imię, gatunek, etap, nastrój z potrzeb, sen, noc). Wygląd to ten sam rig co w grze (sierść, uszy, strój, etap) w pozie ze stanu: śpi, ma ciężkie powieki albo się uśmiecha (`pet/WidgetArt.tsx`).
- Na iOS i Androidzie widżet nie narysuje rigu SVG. Dlatego aplikacja renderuje ten sam rysunek poza ekranem i zapisuje PNG do wspólnego magazynu (`WidgetImages.tsx` → `setImage`, App Group na iOS, katalog prywatny na Androidzie, tylko 3 dozwolone nazwy plików). Odświeżanie następuje przy każdej zmianie stanu widocznego na widżecie.
- Swift: `PetWidgetBody` i 4 nowe rodzaje. Kotlin: 4 nowe rodzaje, odbiorniki, obraz w Glance i pliki `widget_pet*_info.xml`. Plugin rejestruje nowe odbiorniki, a teksty w 6 językach są wygenerowane przez `gen_native_strings.py`.

### Premium zwierzaka
- **Efekty (nowa kategoria, slot `aura`, zakładka „Efekty” w garderobie):** 8 rodzajów cząstek, każda narysowana osobno (`pet/Aura.tsx`). Co kilka sekund unoszą się delikatnie, a przy głaskaniu i stuknięciu wybuchają. Przy „ogranicz ruch” zostaje jeden błysk.
  - Za monety: serduszka, bańki, iskierki.
  - W Premium: śnieg, gwiazdki, płatki róż, konfetti, tęcza.
- Wcześniejsze kosmetyki Premium zostają (czapki, okulary, kostiumy, skrzydła, meble, tapeta galaktyka, marmur, łóżko zamek). Pełnią rolę „specjalnych mebli” i „motywów pomieszczeń”. Unikalne widżety Premium: pokój i imiona.
- Kupione rzeczy Premium zostają i dają się zakładać po wygaśnięciu Premium (test).
- Podstawowa opieka i podstawowe jedzenie nie mają żadnej blokady Premium (test sprawdza, że Premium mają wyłącznie kosmetyki).
- „Wyjątkowe gatunki” celowo pominięte: zmiana specyfikacji dopuszcza tylko psa i kota.

### Testy E8
- Backend `tests/test_pet_e8.py`, 7 testów:
  - niespodzianka tylko w jej dniu, nagroda raz (drugi telefon nie dostaje), powiadomienie raz i tylko do drugiej osoby;
  - push o zabawce raz dziennie, a o ubraniu nie;
  - znalezisko powiadamia drugą osobę, wyciszona kategoria nie wysyła pusha;
  - widżety: darmowe i Premium, brak przed adopcją, głodny i śpiący w grze = głodny i śpiący na widżecie;
  - efekty: zakup, slot, Premium, zostają po wygaśnięciu;
  - Premium tylko dla kosmetyków.
- Cały backend: 175 testów zaliczonych.
- Android `native/android-widget/jvm-test`: 8/8 (nowy test zwierzaka: imię, stan, obraz, kłódka bez Premium, imiona pary).
- E2E `mobile/e2e/petgarden.cjs` przechodzi w całości:
  - kopanie pocieraniem → karta znaleziska, zapis na serwerze, powiadomienie u drugiej osoby;
  - konewka przeciągnięta na roślinę, motyl, drzewo;
  - prezent: krótkie pociągnięcie nie otwiera, długie otwiera, nagroda z serwera, drugi telefon nic nie dostaje;
  - zakładka „Efekty”, efekt przy zwierzaku i wybuch przy stuknięciu, konfetti tylko w Premium;
  - podgląd 5 widżetów zwierzaka z prawdziwym imieniem, a po uśpieniu w bazie podgląd pokazuje „słodki sen”;
  - brak błędów konsoli.
  - Wymaga API z `BZ_DEV_PET_SURPRISE=1`: przełącznik tylko dla dev/test, w produkcji ignorowany.
- `e2e/pet.cjs`, `petshop.cjs`, `petlive.cjs`, `petstage.cjs` i `petgames.cjs` nadal przechodzą.
- Zrzuty: `design-audit/pet/e8/`.

### Znane braki E8
- **iOS: widżety Swift nie były kompilowane** (brak Xcode w tym środowisku). Kod jest napisany wg API WidgetKit, ale pierwszy build na Macu może wymagać poprawek.
- **Android: w tej zmianie brak kompilacji Kotlin/Glance**, bo w kontenerze nie ma Android SDK. Przechodzą tylko testy JVM warstwy danych (8/8). Wcześniejszy `compile-check` z E-widżetów przechodził.
- Nic nie było sprawdzane na fizycznym telefonie, w tym zapis PNG do App Group i odświeżanie widżetu.
- Obraz widżetu odświeża się, gdy aplikacja jest otwarta na zakładce Widżety (tam renderowany jest rysunek). Gdy zwierzak zaśnie przy zamkniętej aplikacji, tekst widżetu zmienia się po następnej synchronizacji, ale obraz dopiero po otwarciu aplikacji.
- Wspólne kopanie na dwóch telefonach naraz nie jest osobną mechaniką: znalezisko i tak jest jedno dziennie dla pary.

## E7 — co jest zrobione

### Salon gier (nowy pokój „Gry” w świecie zwierzaka, bez nowej zakładki w aplikacji)
- 10 autorskich minigier ze zwierzakiem (ten sam rig, strój i etap rozwoju co w pokojach).
- Na karcie gry: rekord własny, rekord drugiej osoby (przyjazna rywalizacja, bez rankingu opiekunów) i rekord wspólny.
- „Dziś do zdobycia: N/80”: monety z minigier mają dzienny limit, więc gry nie zastępują opieki.
- Gdy zwierzak śpi, gry są wyłączone z komunikatem.

### Gry (`mobile/src/pet/games/`), każda z prawdziwym sterowaniem i rosnącą trudnością
1. **Łapanie przekąsek**: zwierzak idzie za palcem i łapie jedzenie. Kamyki i kasztany zabierają serce, złota gwiazdka daje 3 punkty. Co 10 punktów jedzenie spada szybciej, a złych rzeczy przybywa.
2. **Skoki po platformach**: zwierzak sam się odbija, palec kieruje w bok. Wyżej deski są rzadsze, ruchome i kruche, sprężyny wybijają wysoko. Wynik w metrach.
3. **Bieg przez przeszkody**: stuknięcie to skok, drugie w powietrzu to wyższy skok. Kartony, kałuże i płotki zabierają serce, monety w łukach dają punkty. Bieg przyspiesza, przeszkody pojawiają się parami.
4. **Memory**: pary obrazków, punkty za serie. Ułożona plansza daje +15 s i większą planszę (6, potem 8, potem 10 par).
5. **Łapanie baniek**: zadanie u góry („jedzenie” albo „zabawki”) zmienia się co kilka sekund. Zła bańka zabiera serce. Gra trwa 60 s, a od 3. poziomu bańki falują.
6. **Gdzie jest {imię}?**: koszyki mieszają się coraz szybciej i jest ich coraz więcej (3 → 5).
7. **Gotowanie na czas**: zamówienie składników po kolei, zły składnik wysypuje miskę. Przepisy są coraz dłuższe, a czasu coraz mniej.
8. **Tor przeszkód**: zwierzaka prowadzi się palcem po krętej ścieżce, z gwiazdkami i chorągiewkami (punkty powrotu). Każdy tor jest węższy i ma więcej toczących się piłek.
9. **Piłka w górę**: podbijanie spadającej piłki, przy czym kierunek zależy od miejsca stuknięcia. Piłka spada coraz szybciej, maleje, a od 3. poziomu wieje wiatr.
10. **Wspólna wieża**: kołyszący się klocek, przy czym to, co wystaje poza wieżę, odpada. Idealne trafienie zostawia pełną szerokość. Co 5 klocków klocek kołysze się szybciej.

### Każda gra ma
- Instrukcję z ilustracją i odliczanie 3-2-1.
- Pasek z wynikiem, poziomem, sercami (tam, gdzie są) i rekordem.
- Ekran końca: wynik, „Nowy rekord!”, porównanie z rekordem drugiej osoby, monety albo informację o limicie, „Jeszcze raz” i „Inna gra”.
- Zapis wyniku przy wyjściu w trakcie gry.
- Pętlę animacji, która staje, gdy aplikacja jest w tle.

### Tryby
- **Solo**: wszystkie gry.
- **Rywalizacja o rekord**:
  - rekord drugiej osoby widać na karcie gry i w instrukcji („Rekord do pobicia: Wojtek – 12”);
  - po jego pobiciu druga osoba dostaje jedno powiadomienie dziennie na grę („Nowy rekord w minigrze… Spróbujesz go pobić?”);
  - w historii opieki pojawia się wpis.
- **Razem na dwóch telefonach** (memory i wieża):
  - zaproszenie z paskiem „Dołącz / Później”, który działa w każdym pokoju;
  - ten sam poziom z ziarna od serwera i ruchy na zmianę (w memory pomyłka oddaje ruch);
  - przez kanał na żywo idą tylko ruchy (odkryta karta, miejsce zrzutu klocka jako ułamek szerokości ekranu), nie klatki;
  - gdy druga osoba wyjdzie, gra toczy się dalej solo.

### Serwer (`backend/app/routers/petgames.py`, `petgame/minigames.py`, migracja `8c2d3e4f5061_petgames`)
- Start gry daje ziarno i czas startu.
- Wynik sprawdzany jest względem czasu gry: wynik niemożliwy w tym czasie zostaje odrzucony, bez rekordu i bez monet.
- Gra krótsza niż 5 s nie daje nagrody.
- Monety przyznawane są raz na grę (ponowiony zapis zwraca ten sam wynik) i w dziennym limicie 80. Gra wspólna daje ×1,5, też w tym limicie.
- Gra wspólna: dołączyć może tylko druga osoba z pary, w ciągu 3 minut i tylko raz. Oba telefony mogą zapisać wynik, ale nagroda jest jedna.
- Gra cieszy zwierzaka (+radość, −energia), ale nie daje punktów rozwoju, żeby dorastanie dalej trwało miesiące.

### Testy E7
- Backend `tests/test_petgames.py`, 7 testów:
  - katalog i sufit nagrody;
  - odrzucenie niemożliwego wyniku;
  - jednorazowa nagroda przy powtórzonym zapisie;
  - krótka gra bez nagrody;
  - limit dzienny;
  - rekordy i jedno powiadomienie o pobitym rekordzie;
  - gra wspólna: obca para, dołączenie do własnej gry, równoczesny zapis z obu telefonów;
  - śpiący zwierzak;
  - przekaz ruchów tylko do salonu gier.
- Cały backend: 168 testów zaliczonych.
- E2E `mobile/e2e/petgames.cjs` przechodzi w całości. Każda z 10 gier rozegrana sterowaniem jak palcem:
  - automat łapie przekąski, skacze po deskach, przeskakuje przeszkody, przebija właściwe bańki, podbija piłkę;
  - rozwiązuje memory, gotuje zamówienia, prowadzi po torze, układa wieżę;
  - wynik trafia do salonu gier, monety do wspólnego portfela, a rekord widać u drugiej osoby;
  - wspólna wieża i wspólne memory na dwóch kontach: ten sam wynik, oddanie ruchu, wyjście drugiej osoby;
  - po wyczerpaniu limitu gra nie daje monet;
  - brak błędów konsoli.
- `e2e/pet.cjs`, `petshop.cjs`, `petlive.cjs` i `petstage.cjs` nadal przechodzą.
- Zrzuty: `design-audit/pet/e7/`.

### Znane braki E7
- Nie sprawdzane na fizycznym telefonie (płynność 60 kl./s, dotyk wieloma palcami).
- Brak dźwięków (dźwięki są w planie E9).
- Grę „Gdzie jest…?” test tylko kończy, nie wygrywa: automat nie widzi, pod którym koszykiem jest zwierzak.
- Gry wspólne są dwie (memory i wieża). Pozostałe osiem to solo z rywalizacją o rekord.

## E6 — co jest zrobione

Pozostałe gatunki z pierwszej specyfikacji świadomie pominięte: zmiana specyfikacji ogranicza zwierzaki do psa i kota. E6 dotyczy więc etapów rozwoju obu gatunków.

### Wygląd (`types.ts` BUILD, `parts.tsx`, rigi przód i profil)
Każdy etap zmienia budowę i detale, nie tylko skalę:
- **Szczeniak / Kociątko**: duża głowa, krótkie łapki i duże stopy („dorasta do łap”), krótki ogon, trzy loki na czubku głowy, drugi błysk w oku, chwiejne łapki przy staniu.
- **Mały piesek / Mały kotek**: jeden lok, wciąż duże stopy, proporcje pośrednie.
- **Młody**: smukły nastolatek, węższy tułów, dłuższe nogi, największe uszy.
- **Dorosły**: pełne proporcje.
- **Dojrzały**: siwe, krzaczaste brwi, siwy pyszczek, lekko opadające powieki, jaśniejsza kryza na piersi, cięższy tułów.
- Loki chowają się pod czapką, a kryza pod ubraniem lub obrożą.

### Zachowania (`behaviors.ts`, `brain.ts`)
- 12 nowych zachowań przypisanych do etapów:
  - maluch: przewracanie się, czkawka, zasypianie na siedząco, pierwsze „hau”/„miau”;
  - mały i młody: szaleńcze bieganie po pokoju, czajenie się i skok na muchę;
  - młody: popisywanie się obrotem;
  - dorosły i dojrzały: zadowolone westchnienie, uważne rozglądanie się ze skinieniem;
  - dojrzały: błoga drzemka z podglądaniem, ostrożne kładzenie się.
- Razem: pies 69, kot 75 zachowań.
- Etap zmienia częstotliwość istniejących zachowań: maluch więcej ziewa i leży, młody ciągle biega i skacze, dojrzały rzadko biega, częściej leży i powoli mruga.
- Etap zmienia też ruch:
  - wysokość skoków: maluch ×0,55, młody ×1,15, dojrzały ×0,7;
  - tempo: dojrzały robi wszystko wolniej.
- Zachowania aktywne nie pojawiają się w wannie ani w łóżku.

### Umiejętności i potrzeby (serwer)
- Sztuczki odblokowują się etapami.
  - Maluch: siad, leżeć/dotknij celu, daj łapę/obrót.
  - Mały: obrót, aport, na tylnych łapkach.
  - Młody: zostań, skok, wskakiwanie, tunel.
  - Dorosły: przybij piątkę.
- Zablokowana sztuczka mówi, z którym etapem przyjdzie.
- Tempo potrzeb zależy od etapu i łączy się z charakterem:
  - maluch szybciej się męczy, głodnieje i tęskni;
  - młody szybciej się nudzi;
  - dojrzały wolniej się męczy i nudzi.
- Wejście w nowy etap (w opiece, gotowaniu albo treningu, kto by go nie wykonał):
  - zdarzenie `grow` w historii opieki;
  - powiadomienie dla obu osób („Nowy etap rozwoju zwierzaka. Zajrzyjcie!”), wysyłane po zapisie zmian, w 6 językach.

### Aplikacja (`Growth.tsx`)
- Nazwy etapów osobne dla psa i kota, w 6 językach (Szczeniak → Dojrzały pies, Kociątko → Dojrzały kot).
- Ekran „Rozwój” (stuknięcie w poziom w nagłówku):
  - pięć etapów z wyglądem tego samego zwierzaka w każdym wieku, przyszłe etapy przygaszone;
  - opis charakteru etapu i sztuczki, które odblokowuje;
  - postęp do następnego etapu.
- Uroczyste wejście w nowy etap: poprzednia postać kurczy się w błysku gwiazdek, a nowa rośnie. Do tego nazwa etapu, opis, nowe sztuczki i „Super!”.
  - Pokazuje się raz na urządzeniu, także wtedy, gdy zwierzak urósł przy opiece drugiej osoby albo przeskoczył kilka etapów.
  - Zapamiętany etap nigdy się nie cofa. Ten błąd znalazł test: stary stan z pamięci podręcznej pokazywał animację drugi raz.

### Testy E6
- Backend `tests/test_petstage.py`, 4 testy:
  - tempo potrzeb według etapu i charakteru;
  - każdy etap odblokowuje sztuczki;
  - nowy etap daje jedno zdarzenie i powiadomienie dla obu osób;
  - poziom w obrębie etapu to nie wzrost.
- Cały backend: 161 testów zaliczonych.
- E2E `mobile/e2e/petstage.cjs` przechodzi w całości:
  - pies i kot na każdym z 5 etapów w salonie;
  - ekran „Rozwój”;
  - sztuczka zablokowana do etapu;
  - animacja nowego etapu u psa i u kota (skok z kociątka do dojrzałego);
  - brak powtórki po ponownym wejściu;
  - przywrócenie stanu, brak błędów konsoli.
- `e2e/pet.cjs`, `e2e/petshop.cjs` i `e2e/petlive.cjs` nadal przechodzą.
- Zrzuty: `design-audit/pet/e6/`.

### Znane braki E6
- Nie sprawdzane na fizycznym telefonie.
- Kolor oczu kociątka nie zmienia się z wiekiem (prawdziwe kocięta mają niebieskie oczy). Zostaje kolor wybrany przy adopcji.
- Zachowania zależne od etapu widać w ruchu. Zrzuty pokazują tylko pojedyncze klatki, nie ma nagrań.

## E5 — co jest zrobione

Zasada: prawdziwy stan gry (potrzeby, monety, ekwipunek, wystrój) trzyma baza i zmienia go tylko REST z blokadą wiersza. Kanał na żywo (WebSocket) przenosi wyłącznie lekkie sygnały, bez klatek animacji: palec najwyżej ~12 razy na sekundę, rzut jako jedno zdarzenie z prędkością. Animację i fizykę liczy każdy telefon u siebie.

### Serwer (`petgame/live.py`, `ws.py`)
- `PetHub` w pamięci procesu WS przechowuje:
  - pokój i czynność każdej osoby;
  - ostatni ruch palca;
  - blokady przedmiotów (wygasają same po 12 s, zwalniają się przy zmianie pokoju i rozłączeniu);
  - wspólne chwile.
- Nowe komunikaty: `pet_room`, `pet_hand`, `pet_lock`, `pet_throw`, `pet_act`. Serwer wysyła `pet.room`, `pet.hand`, `pet.lock`, `pet.throw`, `pet.together`. `hello` po połączeniu zawiera migawkę pokoi i blokad.
- Palec i rzut trafiają tylko do drugiej osoby w tym samym pokoju. Wartości są przycinane do zakresu, a częstotliwość ograniczona.
- Wspólna chwila: ta sama czynność (głaskanie, kąpiel, czesanie, gotowanie, zabawa) obu osób w tym samym pokoju w ciągu 2,5 s.
  - Bonus przyznaje serwer od razu w `apply_together`: +5 bliskości, +3 radości, 3 monety do wspólnego portfela.
  - Raz na wspólną chwilę (idempotentnie), najwyżej 6 razy dziennie, przerwa 20 s.
  - W historii nie ma, kto „zaczął”. Nie ma rankingu opiekunów.
- Nowe wpisy historii: `decor` (zapis wystroju) i `together`.
- Ograniczenie: stan na żywo jest w pamięci jednego procesu WS, tak samo jak obecność i Love Touch. Przy kilku procesach WS trzeba go przenieść do Redis.

### Aplikacja (`pet/together.ts`, `PartnerLayer.tsx`, zmiany w pokojach)
- Znacznik obecności na pasku pokoi: „Ola jest w kuchni” → „Ola jest tutaj” → „Ola urządza pokój”. Stuknięcie przenosi do pokoju drugiej osoby.
  - Wejście drugiej osoby do mojego pokoju: zwierzak się cieszy i pojawia się komunikat „Ola dołącza · Salon”.
- Palec drugiej osoby: miękkie kółko z inicjałem i imieniem, z ikoną niesionej rzeczy (zabawka, jedzenie, ubranie, mebel). Znika po puszczeniu i po zmianie pokoju.
- Wspólne głaskanie, kąpiel, czesanie i mieszanie w garnku: serduszka nad zwierzakiem i komunikat, np. „Wspólne głaskanie · Pestka jest w siódmym niebie”.
- Salon:
  - Rzut zabawki widać na drugim telefonie (ta sama pozycja i prędkość, lot liczony lokalnie).
  - Mocny rzut w górę przelatuje przez sufit na telefon drugiej osoby i spada z góry, z komunikatem „Zabawka leci od: Ola!”.
- Blokada: zabawki trzymanej przez drugą osobę nie da się wziąć („Ola trzyma tę zabawkę”). Jeśli obie osoby złapią ją w tej samej chwili, serwer przyznaje ją jednej, a druga ją puszcza.
- Historia opieki (przycisk zegara): ostatnie 30 zdarzeń, np. karmienie, gotowanie, kąpiel, zakupy, sztuczki, wystrój, wspólne chwile. Kto: „Ty”, imię albo zwierzak.
- Bez internetu: opieka (głaskanie, czesanie, kąpiel, zabawa, sen) trafia do kolejki z kluczem idempotencji. Kolejka wysyła się po ponownym połączeniu i co 12 s, a powtórzenie nie liczy się podwójnie. Widoczny jest znacznik „Bez internetu · do wysłania: N”.
- Ponowne połączenie: klient przypomina serwerowi swój pokój, pobiera świeży stan (`/pet`, `/today`, `/garden`) i wysyła kolejkę.
- Poprawki przy okazji:
  - komunikaty (toast) bez „Cofnij” nie blokują już dotyku, wcześniej zasłaniały tackę w grze;
  - ping WebSocketu miał zły format.
- Jednoczesne karmienie i podwójne wydanie monet obsługiwała już blokada wiersza z E2/E4. Jest na to test.

### Testy E5
- Backend `tests/test_petlive.py`, 7 testów:
  - pokoje i zwalnianie blokad;
  - palec tylko do tego samego pokoju, z limitem częstotliwości;
  - blokada „kto pierwszy”, wygasanie, cudzej nie zdejmie;
  - rzut z przycinaniem;
  - wspólna chwila (okno, pokój, przerwa);
  - bonus raz na chwilę i dzienny limit;
  - jednoczesne karmienie z dwóch telefonów.
  - Cały backend: 157 testów zaliczonych.
- E2E `mobile/e2e/petlive.cjs` (dwa konta, Playwright, web), cały przechodzi, 3 przebiegi z rzędu:
  - obecność w różnych pokojach i w tym samym;
  - palec drugiej osoby w tym samym miejscu sceny;
  - wspólne głaskanie: serduszka i dokładnie jeden bonus;
  - blokada piłki i rzut przez sufit na drugi telefon;
  - zmiana pokoju (palec znika);
  - głaskanie bez internetu w kolejce, zapisane po powrocie sieci;
  - historia;
  - wyjście z gry (znacznik znika);
  - brak błędów konsoli.
- `e2e/pet.cjs` i `e2e/petshop.cjs` nadal przechodzą.
- Zrzuty: `design-audit/pet/e5/e5-01…e5-08.png`.

### Znane braki E5
- Nic nie było sprawdzane na dwóch fizycznych telefonach.
- Przymiarka ubrań i szkic wystroju drugiej osoby nie są widoczne na żywo; widać palec z niesioną rzeczą, a wynik po zapisie.
- Na telefonach o różnych proporcjach palec drugiej osoby jest przeliczany proporcjonalnie do sceny, więc może być lekko przesunięty względem przedmiotów.
- Kuchnia: w jednym ręcznym teście głaskanie myszką nie zadziałało przy zwierzaku (możliwe, że przez nakładkę). Do sprawdzenia na telefonie.

## E4 — co jest zrobione

### Backend (`petgame/shop.py`, `routers/petshop.py`, migracja `7b1c2d3e4f50_petshop`)
- Katalog: 178 przedmiotów. Minimum ze specyfikacji jest spełnione z wyjątkiem jedzenia (54, wymagane 50 — już było z E2):
  - 20 czapek, 15 okularów, 43 ubrania (w tym 5 strojów);
  - 20 zabawek, 30 mebli, 20 dekoracji, 10 tapet, 10 podłóg, 10 łóżek.
- Każdy przedmiot ma cenę, kategorię, slot oraz wymagany poziom zwierzaka. Część to Premium, wyłącznie kosmetyki.
- Zakup: idempotentny, blokuje wiersz portfela ogródka, więc dwa telefony naraz płacą raz. Monety pochodzą ze wspólnego portfela ogródka. Kupione rzeczy zostają po wygaśnięciu Premium.
- Ubieranie: 7 slotów (głowa, twarz, kokardka, szyja, tułów, łapy, grzbiet). Serwer sprawdza, czy rzecz jest kupiona i pasuje do slotu.
- Stylizacje: do 12 sztuk. Można zapisać, oznaczyć jako ulubioną, usunąć, a także zaproponować drugiej osobie, która przyjmuje propozycję, zakładając ją.
- Wystrój: 6 pokoi, tapeta, podłoga, łóżko (tylko sypialnia) i do 12 przedmiotów na pokój.
  - Wersja wystroju chroni przed nadpisaniem zmian drugiej osoby (409, a klient pobiera świeży stan).
  - Przedmiot postawiony w jednym pokoju znika z innego.
- Sztuczki: pies 8, kot 8, z wymaganym poziomem.
  - Próba ma szansę zależną od opanowania i charakteru.
  - Nagroda (smakołyk) jest możliwa tylko 30 s po udanej próbie.
  - Przyrost maleje wraz z opanowaniem; obowiązuje dzienny limit na sztuczkę.
  - Monety i XP za trening idą przez `_care_reward`, z małym XP, żeby nie skracać krzywej poziomów.

### Ubrania na postaci (`wear.tsx`)
- Wszystkie 98 ubrań, czapek i okularów to osobne rysunki wektorowe na rigach psa, kota i profilu (SideRig).
- Każda rzecz rysuje się w warstwie swojej części ciała, więc rusza się z głową, tułowiem i łapami w każdej pozie i etapie.
- Szczegóły:
  - koszulki i bluzy są przycinane do sylwetki;
  - kaptury mają uszy, peleryna i skrzydła są za ciałem;
  - buty zastępują łapki, a zawieszka pokazuje pierwszą literę imienia.

### Garderoba (`rooms/Wardrobe.tsx`)
- Zwierzak siedzi przed lustrem z odbiciem w tej samej pozie i ubraniu.
- Rzecz bierze się z tacki ruchem w górę i przeciąga na właściwą część ciała.
  - Zły cel: rzecz wraca, a w dymku nad zwierzakiem pojawia się podpowiedź („To się zakłada na głowę”).
  - Nie kupiona rzecz: przymiarka tylko na podglądzie z paskiem „Kup · N” / „Anuluj”.
- Stuknięcie w chip po lewej zdejmuje rzecz.
- Przyciski: Losuj (z posiadanych), Zapisz, Zaproponuj, Stylizacje (lista z ulubionymi i propozycjami od drugiej osoby na górze).
- 8 kart: czapki, okulary, ubrania, stroje, szyja, kokardki, buty, plecaki. Rzeczy zablokowane poziomem lub Premium są oznaczone.

### Urządzanie (`Decorator.tsx`, `rooms/DecorArt.tsx`, `rooms/DecorLayer.tsx`)
- Przycisk w HUD otwiera tryb urządzania bieżącego pokoju.
- Tapetę, podłogę, łóżko, mebel lub dekorację przeciąga się z tacki do pokoju.
  - Ustawiony przedmiot przesuwa się palcem, stuknięcie go odwraca, a zrzucenie na tackę zabiera.
  - Meble stają na podłodze, a dekoracje ścienne wiszą nad nią.
- „Kup i zapisz · N” kupuje brakujące rzeczy i zapisuje pokój. Druga osoba widzi zmianę po odświeżeniu stanu.
- Tapety i podłogi działają we wszystkich 6 pokojach, a 10 łóżek w sypialni.

### Zabawki ze sklepu (salon)
- 20 zabawek ma własne rysunki i fizykę swojego rodzaju (piłka, pluszak, frisbee, kłębek, balon, karton). Kupione trafiają na tackę salonu.
- Sklep z zabawkami: pierwsze stuknięcie pokazuje cenę, drugie kupuje.

### Pokój zabaw — trening sztuczek (`rooms/Play.tsx`)
- Wybierasz sztuczkę i rysujesz jej gest palcem nad zwierzakiem; widać ślad palca.
  - Gesty: w dół, w górę, w lewo, w prawo, kółko, zygzak, przytrzymanie, podwójne stuknięcie.
- Zwierzak próbuje i wykonuje sztuczkę albo robi minę „nie wyszło”.
- Po udanej próbie smakołyk trzeba przeciągnąć do pyszczka; dopiero to podnosi opanowanie (pasek 0–100%).
- Nowe animacje: `trick_sit`, `trick_down`, `trick_spin`, `trick_stay`, `trick_jump`, `trick_high_five`, `trick_stand`, `trick_perch`, `trick_tunnel`, `trick_target`, `trick_fail`, `trick_proud`. Do tego `give_paw` i `bring_toy` z E2.
- Opanowane sztuczki zwierzak co jakiś czas pokazuje sam w salonie i pokoju zabaw.

### Testy E4
- Backend: `tests/test_petshop.py`, 9 testów:
  - minimalne liczby w katalogu;
  - podwójny zakup z dwóch telefonów;
  - poziom, Premium i zachowanie rzeczy po wygaśnięciu Premium;
  - sloty, stylizacje i propozycje;
  - wersje wystroju, sztuczki z idempotencją i limitem, krzywa.
  - Cały backend: 150 testów zaliczonych.
- E2E `mobile/e2e/petshop.cjs` (dwa konta, Playwright, web) — cały przechodzi:
  - zły cel z podpowiedzią;
  - przymiarka, zakup i pobranie 40 monet;
  - okulary, buty i koszulka zakładane gestem, zdejmowanie;
  - zapis stylizacji i propozycja od drugiej osoby przyjęta przez pierwszą;
  - urządzanie salonu (tapeta, podłoga, fotel przesunięty palcem, zegar) z zakupem przy zapisie, a druga osoba widzi fotel;
  - łóżko w sypialni, zakup kaczki i rzut;
  - sztuczka „siad” gestem w dół i smakołyk do pyszczka podnosi opanowanie;
  - brak błędów konsoli.
- Wcześniejszy `e2e/pet.cjs` (E2–E3) nadal przechodzi.
- Zrzuty: `design-audit/pet/e4/e4-01…e4-15.png`.

### Znane braki E4
- Nic nie było sprawdzane na fizycznym telefonie.
- Kot w garderobie i pokoju zabaw nie ma własnego przebiegu e2e. Ubrania na kocie są sprawdzone tylko na zrzutach podglądu rigów.
- Stroje z kapturem nie mają osobnej miniatury z uszami na tacce, tylko tułów.
- Kot nie wskakuje jeszcze na postawione meble. Meble są dekoracją, bez fizyki.
- Przymiarka wystroju i ubrań nie jest synchronizowana na żywo; druga osoba widzi wynik po zapisie.

## E3 — co jest zrobione

Pokoje w grze: Kuchnia → Salon → Łazienka → Sypialnia (zakładki u dołu albo przesunięcie palcem od brzegu ekranu).

### Wspólne
- `rooms/Tray.tsx`: jedna tacka przedmiotów dla wszystkich pokoi. Przedmiot bierze się ruchem w górę, a puszczenie przekazuje prędkość palca (rzut).
- Brud widać w każdym pokoju. Wynika z higieny (`dirtFromHygiene`), od najbardziej typowych miejsc (łapy, brzuch) po głowę.
- Gdy zwierzak się porusza, mózg nakłada ruch: krok, podskok, pochylenie, wzrok w kierunku ruchu, a u psa język przy biegu.
- Naprawiony błąd zmiany pokoju gestem. Rodzic liczył przesunięcie z danych, które nie zerowały się między gestami, i przechwytywał co drugi dotyk. Teraz liczy je od własnego punktu startu.
- W przeglądarce przeciąganie nie zaznacza tekstu. Zaznaczanie przewijało tackę i przerywało gest.

### Łazienka (`rooms/Bath.tsx`, `BathArt.tsx`)
- Zwierzak siedzi w wannie, przód wanny jest rysowany nad nim. Do tego kafelki, lustro, półka, ręcznik, okno dzień/noc, kaczka.
- Przybory z tacki: mydło, prysznic, ręcznik, szczotka.
- Każda z 18 plam ma własny stan: brud, piana, namydlona, mokra, czysta.
  - Mydło zamienia brud w pianę tylko tam, gdzie przesuwa się palec.
  - Prysznic spłukuje pianę. Plama jest czysta dopiero po namydleniu i spłukaniu, bo sama woda prawie nie myje.
  - Ręcznik wyciera mokrą sierść. Mokry zwierzak ma kropelki na sierści.
- Pokrycie to odsetek naprawdę umytych plam, widoczny na pasku z bieżącym krokiem.
- Kąpiel trafia na serwer dopiero wtedy, gdy jest czysto (≥85%), sucho i minęło co najmniej 12 s. Serwer sam odrzuca niepełną kąpiel (422).
- Po spłukaniu zwierzak się otrząsa.
- Szczotka działa na suchą sierść i po wyczesaniu daje osobną nagrodę (`care brush`).

### Sypialnia (`rooms/Bedroom.tsx`)
- Usypianie:
  1. przytrzymaj zwierzaka i przenieś go do łóżka;
  2. przeciągnij kołdrę w górę;
  3. zgaś lampkę: pokój ciemnieje, zwierzak ziewa i zasypia (`care sleep`).
- Śpiący ma pozę snu i „z”. Energia rośnie na serwerze także przy zamkniętej aplikacji.
- Wypoczęty zwierzak (energia > 85) nie chce spać.
- Pluszaki z półki (miś, króliczek, gwiazdka) stuknięciem kładzie się do łóżka.
- Stuknięcie w zwierzaka albo w kołdrę budzi go (`care wake`).

### Salon (`physics.ts`, `rooms/Living.tsx`, `ToyArt.tsx`)
- Fizyka 2D z krokiem do 1/120 s: grawitacja, opór, odbicia ze sprężystością, tarcie toczenia, obrót od toczenia, ściany i sufit.
- Każda zabawka ma własne parametry:
  - frisbee szybuje;
  - balon i bańki unoszą się i falują;
  - karton prawie się nie odbija;
  - kłębek zostawia nitkę.
- Rzut ma prędkość palca. Zabawkę leżącą w pokoju można złapać i rzucić znowu, a bańkę przebić palcem.
- Zwierzak sam wybiera najbliższą zabawkę i do niej biegnie. Prędkość zależy od charakteru.
  - Pies aportuje piłkę i pluszaka (niesie w pysku na środek), łapie frisbee w locie, podbija balon, łapie bańki.
  - Kot trąca piłkę i kłębek łapą, czai się i skacze na laser, wchodzi do kartonu.
  - Piórko macha nad zwierzakiem, a ten łapie je łapą albo skacze.
- Nagroda (`care play` z rodzajem zabawki): za oddany aport, 3 trącenia, 6 baniek, 5 łapnięć piórka albo 5 s gonienia lasera. Każda zabawka nagradza najwyżej raz na 8 s.
- Zmęczony zwierzak (409 `pet_tired`) kładzie się, a salon podpowiada sypialnię.

### Testy E3
- `mobile/e2e/pet.cjs` (dwa konta, web), wszystko przechodzi:
  - łazienka: samo mydło daje 0% → po namydleniu i spłukaniu 100% → mokry zwierzak nie jest jeszcze zaliczony → po ręczniku serwer zapisuje higienę 100; serwer odrzuca kąpiel z pokryciem 0,3;
  - salon: piłka porusza się (fizyka), aport podnosi radość (np. 83 → 96);
  - sypialnia: przeniesienie do łóżka, kołdra, lampka → serwer: śpi; stuknięcie budzi;
  - brak błędów konsoli.
- Backend: 141 testów przechodzi, ruff czysty. Mobile: tsc, eslint (0 ostrzeżeń), testy jednostkowe.
- Zrzuty: `design-audit/pet/pet-11…21` (pies), `cat-kitchen/living/bath/bedroom.png` (kot).
- Testowane tylko w przeglądarce. Nie na fizycznym telefonie.

### Chód i bieg z profilu (`SideRig.tsx`)
- Osobne rysunki psa i kota z boku, a nie obrócony widok z przodu.
  - Pies: dłuższy pysk z nosem na końcu, uszy opadające, stojące albo złamane, cięższy tułów, ogon zwinięty, długi, krótki albo puszysty.
  - Kot: okrągła głowa z krótkim noskiem, trójkątne, zaokrąglone albo zagięte uszy, wąsy, smuklejszy tułów, długi ogon w kształcie S.
- Uwzględnia umaszczenie (łatka przy oku, maska, siodło, cętki, skarpetki, pręgi, trzy kolory, smoking), kolor oczu i nosa, obrożę z zawieszką, kokardkę i etap rozwoju (szczeniak i kociątko mają większą głowę i krótsze łapy).
- Każda z czterech łap ma dwa odcinki i stopę. Bliższe łapy wychodzą spod tułowia, a linia uda i łopatki kołysze się z krokiem. Dalsze łapy są w cieniu.
- Cykl kroku:
  - stęp: kolejność boczna (TL → PL → TP → PP), lekkie bujanie;
  - galop: pary łap prawie razem, tułów rozciąga się i ściska, faza lotu nad ziemią, pochylenie ciała, uszy w tył, język psa na wierzchu.
- Mózg przełącza się na profil, gdy zwierzak się przemieszcza, w stronę ruchu. Przy zatrzymaniu przez 0,22 s utrzymuje krok, żeby widoki nie migały.
- Zrzuty: `design-audit/pet/gait-sheet.png` (8 faz × stęp/galop × pies/kot × etapy), `dog-run-0…3.png`, `cat-run-0…3.png` (salon, pogoń za piłką).
- Znany brak: zwrot z profilu do widoku z przodu jest natychmiastowy, bez klatki obrotu.

### Znane braki E3
- Kot nie wskakuje jeszcze na meble (kanapa jest tłem, nie platformą).
- Rzucanie piłki między dwoma telefonami: E5.
- Brak dźwięków (plusk, mruczenie, piszczałka piłki).
- Pora dnia w oknie zależy tylko od zegara telefonu, a w sypialni także od lampki.

## E2 — co jest zrobione

### Backend (`backend/app/petgame/`, `routers/pet.py`)
- Potrzeby 0–100 liczone na serwerze z upływu czasu. Spadek na godzinę: sytość 4, energia 3, higiena 2, zabawa 3, bliskość 1. Współczynniki zależą od charakteru.
- Sen regeneruje energię, także przy zamkniętej aplikacji.
- Po długiej nieobecności zwierzak przechodzi w stan „odpoczywa”: spadek liczony jest najwyżej za 8 h i nie schodzi poniżej 35.
- Minimum to 5. Zwierzak nie umiera i nikt nie traci postępu. Cofnięcie zegara nic nie zmienia.
- Adopcja:
  - każda osoba składa propozycję (gatunek, imię, charakter, wygląd walidowany na serwerze);
  - druga osoba przyjmuje propozycję albo „losuje między nami” (`secrets.choice`);
  - konto solo adoptuje od razu.
- Karmienie `/pet/feed`:
  - produkt znika ze spiżarni tylko po udanym zjedzeniu;
  - odmowy: najedzony (`pet_full`) i śpi (`pet_asleep`);
  - zwracany jest smak (love/like/meh/dislike) według preferencji gatunku;
  - idempotentne (`idem`); jednoczesne karmienie przez dwie osoby blokuje wiersz.
- Spiżarnia:
  - 54 produkty; 3 podstawowe (sucha karma, mokra karma, woda) są zawsze darmowe i bez limitu;
  - zakup za wspólne monety z portfela ogródka, idempotentny i bez podwójnego obciążenia;
  - gotowanie z 9 przepisów od poziomu 7.
- Poziomy 1–50 z krzywą XP, 5 etapów i tabela nagród. XP pary dalej rośnie przez `award`.
- Testy: `backend/tests/test_petgame.py` (12). Obejmują adopcję, losowanie, solo, karmienie, duplikaty, jednoczesne karmienie, smak, kąpiel, sen z przesunięciem czasu, próg odpoczynku, symulację balansu, krzywą poziomów, zakupy i gotowanie. Cały backend: **141 testów przechodzi**, ruff czysty.

### Grafika i animacja (`mobile/src/pet/`)
- **Pies (`DogRig.tsx`) i kot (`CatRig.tsx`)** to osobne rigi wektorowe SVG o różnej anatomii:
  - pies: dłuższy pysk, łapy kolumnowe, uszy opadające, stojące lub złamane, 4 typy ogona;
  - kot: tułów gruszkowaty, szeroka głowa z policzkami, pionowe źrenice, wąsy, ogon w kształcie S, pozy „bochenek” i „kłębek”.
- Każda część ma osobny transform: głowa, tułów, oczy, źrenice, powieki, brwi, pyszczek, język, uszy L/P, 4 łapy, ogon, rumieńce i akcesoria (obroża z zawieszką, kokardka).
- 6 postur: siad, stanie, leżenie, brzuchem do góry, tylne łapy, kłębek.
- 5 etapów wzrostu zmienia proporcje (głowa, tułów, łapy, pysk, uszy), a nie tylko skalę.
- Personalizacja:
  - pies: 10 kolorów sierści, 6 umaszczeń, 3 typy uszu, 4 typy ogona, 5 kolorów oczu, 3 kolory noska;
  - kot: 10 kolorów, 6 umaszczeń (pręgowane, trójkolorowe, smoking, białe łapki, łatki, jednolite), 3 typy uszu, 3 typy ogona, 5 kolorów oczu (w tym różnobarwne), 3 kolory noska, 3 warianty wąsów.
- Brud jako siatka plam (18 punktów) z przezroczystością na plamę. To podstawa do mierzenia pokrycia przy kąpieli w E3.
- **Biblioteka zachowań (`behaviors.ts`)**: **46 dla psa** (37 wspólnych + 9 psich) i **49 dla kota** (37 + 12 kocich).
  - Psie: merdanie, dyszenie, szczekanie, podanie łapy, gonienie ogona, proszenie o jedzenie, kopanie, brzuch do góry, przynoszenie zabawki.
  - Kocie: ugniatanie, mycie łapki, lizanie sierści, powolne mruganie, strzyżenie uszami, machanie ogonem, kocie przeciąganie, bochenek, ocieranie, polowanie, zrzucanie przedmiotu, miauczenie.
  - Wspólne obejmują reakcje na dotyk, jedzenie, picie, smaki, odmowę, sen, budzenie, chodzenie, bieg, podskoki, chowanie się, taniec, otrzepywanie, zaskoczenie, reakcję na imię i przyjście drugiej osoby.
- **Mózg (`brain.ts`)**: maszyna stanów.
  - Losuje zachowania z wagami zależnymi od humoru, charakteru i pokoju, bez powtórzenia dwóch ostatnich.
  - Dotyk i przedmioty przejmują sterowanie.
  - Warstwy stałe: oddech, mruganie (czasem podwójne) i wzrok za palcem lub jedzeniem.
  - Pętla około 30 kl./s, przy ograniczeniu ruchu 12 kl./s. Pauza, gdy aplikacja jest w tle.

### Ekran gry (`Game.tsx`, `/us/pet`)
- Pełny ekran bez dolnej nawigacji, z przyciskiem powrotu.
- HUD: imię, poziom i etap, pasek XP, monety, 5 potrzeb z ikonami (rysowane SVG, bez emoji).
- Nawigacja pokoi na dole i przewijanie palcem przy krawędzi. Na razie jest tylko kuchnia, więc przejścia między pokojami jeszcze nie widać.
- Dzień i noc w oknie według godziny.

### Kuchnia (`rooms/Kitchen.tsx`, `KitchenArt.tsx`, `Fridge.tsx`)
- Zwierzak siedzi za stołem. Półka u dołu pokazuje darmowe jedzenie i spiżarnię z licznikami.
- **Karmienie gestem**:
  - jedzenie wyciąga się z półki ruchem w górę i prowadzi palcem;
  - zwierzak śledzi je wzrokiem i obraca głowę, a blisko pyszczka go otwiera;
  - po upuszczeniu przy pyszczku jedzenie przyciąga się do niego i znika w 4 kęsach z okruszkami i haptyką;
  - potem reakcja na smak (zachwyt, merdanie lub powolne mruganie, niesmak).
- Upuszczenie obok pyszczka odsyła jedzenie z powrotem na półkę i niczego nie zużywa.
- Najedzony zwierzak odmawia, a jedzenie wraca.
- **Głaskanie**: strefy głowa, broda, grzbiet i brzuch, z haptyką. Nagroda bliskości najwyżej co 15 s, więc nie liczy się każdy ruch. 3 szybkie stuknięcia to łaskotki, stuknięcie to reakcja na imię, a stuknięcie w śpiącego go budzi.
- **Lodówka** (stuknięcie w lodówkę):
  - spiżarnia ze wszystkimi produktami w 9 kategoriach, z ceną, wymaganym poziomem i stanem;
  - zakup za monety.
- **Gotowanie** (stuknięcie w kuchenkę lub zakładka):
  - wybór przepisu, wrzucanie składników przeciągnięciem do garnka;
  - mieszanie: dwa pełne obroty palcem, liczone z kąta;
  - danie trafia do spiżarni, a składniki znikają dopiero po potwierdzeniu serwera.

### Adopcja i karta (`Adopt.tsx`)
- Pokój adopcyjny: oba zwierzaki żyją (oddychają, mrugają, wykonują zachowania) i reagują na dotyk.
- Wybór gatunku i pełna personalizacja z podglądem na żywo, 6 charakterów z opisem i imię.
- Propozycja drugiej osoby ma podgląd oraz przyciski „Przyjmij” i „Losuj między nami”.
- Animowana karta adopcyjna: zwierzak na żywo, imię, gatunek, charakter, data i opiekunowie. Zapis jako PNG 1080×1920 (9:16) przez `react-native-view-shot` i arkusz udostępniania.
- Oba gatunki są darmowe.

### Usunięte i zastąpione
- Pseudo-3D (`ui/Pet.tsx`, `ui/PetLive.tsx`) zostało usunięte. Zakładka My, ogródek i podgląd widżetu używają teraz `PetAvatar`, czyli tego samego rigu co gra.
- Stare przyciski „Nakarm”, „Pobaw się” i „Pogłaszcz” zniknęły. Czynności wykonuje się gestem.

### Testy E2
- `mobile/e2e/pet.cjs`: dwa konta demo w Playwright. **ALL OK**, bez błędów konsoli. Kroki:
  1. adopcja z wyglądem i charakterem,
  2. druga osoba widzi propozycję i ją przyjmuje,
  3. karta adopcyjna,
  4. chybienie (nic nie znika, jedzenie wraca),
  5. karmienie przeciągnięciem do pyszczka (sytość 70 → 88),
  6. głaskanie,
  7. zakup w lodówce i pojawienie się na półce,
  8. ten sam zwierzak u drugiej osoby.
- `mobile/e2e/features.cjs` (ogródek, Myślę o Tobie, Gdzie jemy?) nadal przechodzi z nowym rigiem.
- Mobile: tsc, eslint (0 ostrzeżeń) i 14 testów przechodzą.
- Zrzuty: `design-audit/pet/` (pies: adopcja, propozycja, karta, kuchnia, jedzenie przy pyszczku, jedzenie, głaskanie, lodówka, gotowanie; kot w kuchni; zakładka My; ogródek).

### Znane braki E2
- Na webie przeciąganie jest testowane myszą. Na telefonie gest powinien działać tak samo (PanResponder), ale nie był sprawdzony fizycznie.
- Dźwięki doszły w E9 (`sfx.ts`).
- 54 produkty mają własne rysunki, ale zbudowane z 31 szablonów. Np. kurczak, indyk i kaczka mają ten sam kształt udka w innych kolorach. Szczegóły w PET_ASSETS.md.
- Na webie nie ma haptyki (to oczekiwane).
