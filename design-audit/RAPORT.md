# Bez Ściemy — audyt i poprawki UI/UX (przed / po)

Data: 30 grudnia 2026. Gałąź `claude/sharp-ptolemy-9iantn`.

## Jak powstały zrzuty

- Zrzuty pochodzą z działającej aplikacji, nie z makiet. To wersja web (Expo + react-native-web) połączona z prawdziwym API na lokalnej bazie i kontach demo Wojtek i Ola.
- Wszystkie ujęcia robi ten sam skrypt `design-audit/capture.cjs`:
  - telefon 390×844 i mały telefon 320×568,
  - język polski,
  - ograniczony ruch, żeby oczy nie były zrzucone w połowie mrugnięcia.
- Komplet ujęć:
  - `before/` — 51 ekranów przed zmianami,
  - `after/` — te same 51 ekranów po zmianach,
  - `compare/` — zestawienia „przed / po” dla ekranów, które się zmieniły.
- Zrzuty różnią się też danymi, które zmieniają się z dnia na dzień: kod parowania, liczba monet zwierzaka, poziom najedzenia. To nie są zmiany designu.
- Nie testowałem iOS ani Androida na urządzeniu ani w symulatorze. Wszystko poniżej sprawdziłem wyłącznie w przeglądarce.

Ponowne wykonanie zrzutów (API na :8000 z `.env.example`, eksport web w `mobile/dist` serwowany przez `node mobile/e2e/serve.cjs`):

```bash
node design-audit/capture.cjs design-audit/after
```

## Ocena ogólna przed zmianami

Tożsamość aplikacji jest mocna i warto ją zostawić:
- krem, pomidor, puder, masło i lawenda,
- Bricolage w nagłówkach,
- rysowane oczy jako postać aplikacji,
- płaskie powierzchnie bez gradientów i cieni.

Aplikacja nie wygląda jak szablon. „AI slop” widać w szczegółach:
- kolor nadany przypadkowo,
- napisy, które się nie mieszczą,
- informacje powtórzone dwa razy,
- etykiety, które nic nie mówią.

Poprawiłem te szczegóły. Kierunku wizualnego nie ruszałem.

## Główne problemy wykryte przed zmianami

| # | Ekran | Problem | Dlaczego to problem |
|---|---|---|---|
| 1 | Cała aplikacja (chipy) | Filtry i opcje miały przypadkowe kolory: masło, lawenda albo puder, zależnie od ekranu. Na Gry były dwa rzędy w dwóch kolorach, na Mapie trzy kolory obok siebie. | Kolor nic nie znaczył, a ekran wyglądał jak paleta. Pastele są przeznaczone na karty treści (nastroje, tryby gier) i tam mają sens. |
| 2 | Ustawienia gry | Pod nazwą trybu stało „DZIŚ • 30 GRUDNIA”. | Ta informacja nic nie mówi, a jest napisana stylem „kicker”, typowym dla szablonów. Zabrakło za to czasu gry. |
| 3 | Ustawienia gry | Lista „Inne tryby” chowała się pod przyklejonym przyciskiem bez żadnej granicy. „10 min” było ucięte w połowie. | Wyglądało to na błąd układu. |
| 4 | Nastrój | 20 kafli z etykietami w jednej linii. Były dwa identyczne „Potrzeba pr…” (przestrzeni i przytulenia) i jedno „Potrzeba bli…”. | **Błąd użyteczności:** nie dało się odróżnić dwóch nastrojów. |
| 5 | Pytanie dnia | Pod polem tekstowym stało „Ola nie widzi Twojego wyboru”, choć nie ma tu żadnego wyboru. Nagłówek „Pytanie dnia” powtarzał się w karcie jako „PYTANIE DNIA”. | Tekst nie pasował do sytuacji, a ta sama etykieta była dwa razy na jednym ekranie. |
| 6 | Wyzwanie dnia | Ten sam tekst o „wyborze” stał przy notatce. Nie było napisane, że notatka jest opcjonalna. | Nie było jasne, czy trzeba coś wpisać, żeby kliknąć „Zrobione”. |
| 7 | Podsumowanie gry | Trzy wyniki złożone nagłówkami h3 jeden pod drugim, bez kontenera. | Wyglądało jak niedokończony ekran, bez hierarchii. |
| 8 | Wspólne płótno | Przycisk „Cofnij swoją kreskę” łamał się na 3 linie, a siódmy kolor spadał do drugiego rzędu. | Widoczny błąd wizualny. |
| 9 | Skarbonka | „Nie macie jeszcze celu.” pojawiało się dwa razy: w pustym stanie i w formularzu. | Powtórzenie bez akcji. Użytkownik nie wiedział, jak założyć cel. |
| 10 | Zwierzak | Trzy równorzędne akcje (Nakarm, Pobaw się, Pogłaszcz) miały trzy różne style: czarny, pomidorowy i obrys. | Sugerowało hierarchię, której nie ma. Wyglądało przypadkowo. |
| 11 | My | „Mapa i podróże” miała ikonę pinezki, a każdy wiersz kończył się pinezką „przypnij”. | Ta sama ikona oznaczała dwie różne rzeczy w jednym wierszu. |
| 12 | Parowanie | Druga zakładka „Mam kod drugiej o…” była ucięta. | Etykieta była nieczytelna. |
| 13 | Kod z e-maila | Przy wejściu bez adresu było napisane „Kod z 6 cyfr jest już na .”. | Zdanie urywało się na pustym miejscu po adresie. |
| 14 | Dziś (mały ekran) | Na 320 px nazwa nastroju była ucięta do „Bez nast…”. | Ucięty tekst w głównej karcie ekranu startowego. |
| 15 | Wszystkie przyciski | Długa etykieta łamała się bez wyśrodkowania i bez pionowego marginesu. | To przyczyna problemu nr 8 i źle wyglądającego przycisku zgody 18+. |
| 16 | Typografia | Kicker (małe wersaliki) miał rozstrzelenie 2,4 i był używany wszędzie. | Mocno rozstrzelone wersaliki to typowy znak szablonu. |
| 17 | Kod | `Screen` przyjmował nieużywany parametr `refresh` i miał linię `{refresh ? null : null}`. | Martwy kod. |

## Wykonane poprawki

### Zmiany systemowe (`mobile/src/ui/kit.tsx`, `mobile/src/ui/theme.ts`)

- **Chip:**
  - Niezaznaczony jest zawsze biały, zaznaczony czarny. Usunąłem parametr `tint` z komponentu i ze wszystkich 12 wywołań.
  - Doszła reakcja na dotyk (przyciemnienie).
  - Teraz kolor znaczy jedno: zaznaczone albo nie.
- **Btn:**
  - Etykieta jest wyśrodkowana, ma najwyżej 2 linie i może się zwężać.
  - Doszedł pionowy margines, więc długa etykieta nie dotyka krawędzi.
- **Kicker:** rozstrzelenie zmniejszone z 2,4 do 1,2. Wersaliki zostały, ale nie krzyczą.
- **Tint `white`:**
  - Nowy wariant `Card` dla list na kremowym tle. Zastępuje ręczne `backgroundColor`.
  - Używa go podsumowanie gry.
- Usunięty martwy parametr `refresh` z `Screen`.

### Zmiany na ekranach

| Ekran | Zmiana | Efekt |
|---|---|---|
| Ustawienia gry (`games/setup/[mode].tsx`) | Data zastąpiona czasem gry („5 min”) i trybem „Na żywo”, jeśli jest jedyny. Nad przyklejonym przyciskiem doszła cienka linia. | Pod tytułem jest użyteczna informacja, a przewijana treść ma widoczną krawędź. |
| Gry (`(tabs)/games.tsx`) | Neutralne chipy. Rzędy filtrów sięgają krawędzi ekranu, więc ucięcie po prawej mówi: przewiń dalej. | Mniej kolorów, a przewijanie jest czytelne. |
| Nastrój (`mood.tsx`) | Etykiety mają 2 linie, są wyśrodkowane i mają większy kafel. Promień zaokrąglenia pochodzi z tokenu `R.input`, nie z wartości 18. | Każdy z 20 nastrojów jest czytelny i odróżnialny. |
| Pytanie i wyzwanie dnia (`daily/[kind].tsx`) | Usunięty powtórzony napis w karcie. Nowe teksty w 6 językach: „Ola zobaczy Twoją odpowiedź dopiero po swojej.” oraz „Notatka jest opcjonalna. Ola zobaczy ją po swojej.” | Komunikat pasuje do akcji i mówi, kiedy druga osoba coś zobaczy. |
| Podsumowanie gry (`game/Summary.tsx`) | Wyniki są w jednej białej karcie z liniami między wierszami. Licznik rund jest wyśrodkowany. | Ekran ma hierarchię i wygląda na skończony. |
| Wspólne płótno (`us/canvas.tsx`) | Paleta w jednym rzędzie: 40 px plus `hitSlop`, więc pole dotyku nadal ma 48 px. Mniejsze przyciski, a „Wyczyść” bierze tylko tyle miejsca, ile potrzebuje. | Bez łamania tekstu i bez osieroconego koloru. |
| Skarbonka (`us/piggy.tsx`) | Drugi napis „Nie macie jeszcze celu” zastąpiony przyciskiem „+ Nowy cel”, który przełącza formularz. | Puste miejsce prowadzi do akcji zamiast powtarzać komunikat. |
| Zwierzak (`us/pet.tsx`) | Trzy akcje w jednym stylu. Akcje sklepu („Odblokuj”, „Załóż”) to przyciski z obrysem, bo biały chip na białej karcie byłby niewidoczny. | Równorzędne akcje wyglądają równorzędnie, a przyciski w sklepie są widoczne. |
| My (`(tabs)/us.tsx`) | „Mapa i podróże” dostała ikonę mapy. Chipy przypiętych funkcji są neutralne. | Pinezka oznacza już tylko „przypnij”. |
| Parowanie (`onboarding/pair.tsx`, słowniki) | Krótsza etykieta „Wpisz kod” w 6 językach. | Mieści się na każdym telefonie. |
| Kod z e-maila (`onboarding/code.tsx`) | Bez adresu pokazuje się zdanie „Wpisz 6 cyfr z wiadomości, którą dostajesz na e-mail.” | Koniec z urwanym zdaniem. |
| Dziś (`(tabs)/today.tsx`) | Nazwa nastroju może mieć 2 linie. | Na małym ekranie widać „Bez nastroju” w całości. |
| Oczy, daty, listy, oś czasu, logowanie demo | Neutralne chipy (zmiana systemowa). | Jeden spójny wzór wyboru w całej aplikacji. |

Nie zmieniałem logiki biznesowej, API, backendu ani zależności. Zgoda na 18+ zostaje osobnym przyciskiem z potwierdzeniem. To świadoma decyzja ze względu na sens zgody: nie zamieniałem go na przełącznik.

## Porównanie przed / po

Pliki są w `design-audit/compare/`, po lewej „przed”, po prawej „po”:

| Plik | Ekrany | Co widać |
|---|---|---|
| `01-gry-ustawienia.png` | Gry, ustawienia „Kto z nas?” | Neutralne chipy sięgające krawędzi; „5 min” zamiast daty; linia nad przyciskiem |
| `02-nastroj-pytanie.png` | Nastrój, pytanie dnia | Pełne etykiety nastrojów; jeden nagłówek; poprawny komunikat o tajności |
| `03-podsumowanie-plotno.png` | Podsumowanie gry, płótno | Wyniki w karcie; paleta w jednym rzędzie; przycisk w jednej linii |
| `04-my-zwierzak.png` | My, zwierzak | Ikona mapy; neutralne przypięte funkcje; trzy równe akcje |
| `05-skarbonka-parowanie.png` | Skarbonka, parowanie | „+ Nowy cel” zamiast powtórzenia; pełna etykieta „Wpisz kod” |
| `06-maly-ekran-kod.png` | Dziś na 320 px, kod z e-maila | Pełna nazwa nastroju; zdanie bez urwanego adresu |

Pozostałe ekrany porównasz, otwierając plik o tej samej nazwie w `before/` i `after/`.

## Testy

| Test | Wynik |
|---|---|
| `npx tsc --noEmit` | ✅ bez błędów |
| `npx expo lint` | ✅ bez uwag |
| `npm test` | ✅ 13/13 |
| Eksport web `npx expo export --platform web` | ✅ |
| Zrzuty `after/`: 51 ekranów, błędy konsoli i ekrany „Unmatched Route” | ✅ 51/51 bez błędów |
| Gra we dwoje w przeglądarce (`e2e/duo.cjs`): who, knowme, food — od lobby do podsumowania | ✅ 0 błędów konsoli u obu osób |
| Klikanie przycisków w zrzutach: start gry, dołączenie, wybór, następne pytanie, rewanż | ✅ w ramach scenariusza gry |
| Mały ekran 320×568 (Dziś, Gry, Premium) | ✅ zrzuty sprawdzone |

### Czego nie sprawdziłem

- iOS i Androida natywnie: brak urządzeń i Xcode.
- Tabletu: aplikacja nie ma osobnego układu, a zrzutów tabletu nie robiłem.
- Motywów „Noc” i „Lawenda” (ciemnego i jasnego wariantu z ustawień): zmiany używają tych samych tokenów, ale nie oglądałem ich na zrzutach.
- Czytników ekranu (VoiceOver, TalkBack).
- Animacji na urządzeniu: zrzuty były z ograniczonym ruchem.

## Problemy, których nie rozwiązałem

1. **Brak układu na tablet:** treść jest rozciągnięta na całą szerokość. Trzeba dodać maksymalną szerokość kolumny. To zmiana w `Screen` i w zakładkach, którą warto przetestować osobno.
2. **Kicker nadal występuje często** (Przypięte, Gdzie, Budżet, Kształt). Rozstrzelenie jest mniejsze, ale część tych etykiet mogłaby stać się zwykłym nagłówkiem sekcji. To decyzja redakcyjna dla wielu ekranów.
3. **Opisy pod nagłówkami** („To pomysły, nie rezerwacje…”, „To tylko notatki…”) są na wielu ekranach. Zostawiłem je, bo pełnią funkcję prawną i informacyjną: wyjaśniają prywatność, koszty i to, że aplikacja nie przelewa pieniędzy.
4. **Karty z obramowaniem i polami w środku** (Ustawienia → Profil, Prywatność, formularze) tworzą „kartę w karcie”. Ujednolicenie formularzy to większy refaktor.
5. **Data związku jest w formacie ISO** (2025-12-05) w ustawieniach pary. Tego nie zmieniałem.
6. Z audytu treści zostały: biały ekran w wersji web po utracie internetu oraz nachodzenie tekstu na serce w Love Touch na małym ekranie. Tych nie ruszałem.
7. **Wyłączony przycisk** (szary, przezroczysty czarny) jest poprawny, ale mało wyrazisty. Zostawiłem go, bo to czytelny i spójny wzór.

## Ocena

| | Przed | Po |
|---|---|---|
| UI | 6,5 / 10 | 7,5 / 10 |
| UX | 6,5 / 10 | 7,5 / 10 |

- **Po zmianach** spójność wyboru (chipy), czytelność (nastroje, przyciski, mały ekran) i komunikaty (tajność odpowiedzi, puste stany) są na poziomie produktu.
- **Do oceny 9:** brakuje układu na tablet, porządku w formularzach („karta w karcie”) i przejrzenia ekranów na prawdziwych telefonach.
