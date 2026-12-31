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
| E4 | Garderoba, dekorowanie, sklep i ekonomia (minimalne liczby przedmiotów ze specyfikacji) | brak, patrz uwaga 1 |
| E5 | Synchronizacja wspólnej opieki | częściowo |
| E6 | Etapy rozwoju | częściowo |
| E7 | 10 minigier | brak |
| E8 | Ogródek, widżety, Premium | częściowo |
| E9 | Testy, balans, optymalizacja | częściowo |

Szczegóły statusów częściowych:
- **E5**: ten sam stan na obu telefonach, zdarzenia WS i komunikaty „Ola karmi…” są gotowe. Brak: obecności w pokoju, blokad przedmiotów i rzucania piłki między telefonami.
- **E6**: 5 etapów zmienia proporcje rigu i odblokowania (gotowanie od poziomu 7). Brak: osobnych animacji i umiejętności dla każdego etapu.
- **E8**: w ogródku, zakładce My i podglądzie widżetu jest już nowy rig. Brak: zachowań w ogródku, nowych widżetów i kosmetyków Premium.
- **E9**: jest test balansu potrzeb na serwerze. Brak: pomiaru FPS na telefonie.

**Uwaga 1.** Stary sklepik ubranek (PATCH `/pet` z `outfit`/`home`) nadal działa na serwerze. Nowy ekran gry nie ma jeszcze garderoby, więc w aplikacji czasowo nie da się zmienić ubranka. Wraca to w E4 jako przeciąganie ubrań na zwierzaka.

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
- Brak dźwięków (expo-audio jest w projekcie, plików dźwięków jeszcze nie ma). Dźwięki z przełącznikiem wyciszenia dochodzą w E9.
- 54 produkty mają własne rysunki, ale zbudowane z 31 szablonów. Np. kurczak, indyk i kaczka mają ten sam kształt udka w innych kolorach. Szczegóły w PET_ASSETS.md.
- Na webie nie ma haptyki (to oczekiwane).
