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
| E3 | Łazienka (maska brudu), sypialnia, salon z fizyką | brak (backend `/pet/care` bath/sleep/wake/play już jest) |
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
