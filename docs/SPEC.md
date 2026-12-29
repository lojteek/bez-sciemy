# Bez Ściemy — zbuduj aplikację dla par

Jesteś głównym inżynierem mobilnym, projektantem produktu i testerem. Wykonaj ten projekt w kodzie. Zacznij od przeczytania całego pliku i obejrzenia 01-Menu.png, 02-Rozgrywka.png oraz 03-Razem.png. Zrób krótki audyt repozytorium i od razu implementuj. Nie kończ na planie, makiecie ani pierwszym etapie. Wszystkie funkcje poniżej należą do zakresu, także zwierzak i minigry. Kolejność to priorytety realizacji. Cel premiery to 14 lutego 2027. Raportuj realny stan i ryzyko terminu.

## Zasady pracy

- Pracuj w osobnym projekcie BezSciemy. Zachowaj istniejące zmiany użytkownika. Jeśli masz dostęp do lojteek/bez-hamulcow, sprawdź możliwość ponownego użycia autoryzacji, pokojów, lokalizacji, powiadomień i zakupów. Nie modyfikuj tamtej aplikacji, nie współdziel danych produkcyjnych, identyfikatorów ani sekretów. Brak dostępu nie blokuje budowy.
- Pierwszeństwo ma iOS, utrzymuj też Androida. Zachowaj sprawdzony stos istniejącego projektu. Dla pustego repo wybierz React Native + Expo development build, TypeScript strict, Expo Router, Reanimated, SVG, natywne rozszerzenia SwiftUI/WidgetKit i Kotlin/Glance. API FastAPI, PostgreSQL, Alembic, Redis, WebSocket, kolejka zadań, prywatny storage zgodny z S3, lokalnie Docker Compose. Sprawdź zgodność wersji i wymagania platform w aktualnej dokumentacji. Uzasadnij zmiany stosu.
- Utwórz PLAN.md z identyfikatorami wszystkich wymagań, stanem, ścieżką implementacji i testem odbiorczym. Aktualizuj po każdym etapie. W PROGRESS.md zapisuj ostatnie wyniki, blokady i dokładny kolejny krok, aby wznowić po utracie kontekstu. Kontynuuj samodzielnie, dopóki masz wykonalne zadania. Brak kluczy obsłuż lokalnym adapterem deweloperskim i kontynuuj pozostałe prace. Oddziel dane demo od produkcji. Nie publikuj, nie wydawaj pieniędzy, nie wysyłaj prawdziwych zaproszeń ani nie wdrażaj na produkcję.
- Każda widoczna akcja ma działać. Uwzględnij ładowanie, brak danych, offline, błąd z ponowieniem, cofnięcie, odrzucone uprawnienie, oczekiwanie na drugą osobę. Ukryj niedokończone moduły za flagami i oznacz jako otwarte.

## Projekt i nawigacja

01 jest wzorcem nawigacji i wyglądu. 02 dotyczy tylko rozgrywki i odkrycia odpowiedzi. 03 rozszerza styl. Odtwórz jako żywe komponenty. Nie wstawiaj zrzutów jako UI. Autorskie wektorowe oczy o lekko nierównych kreskach, krem #FAF7ED, atrament #141414, pomidor #FF402D, akcenty pudrowy róż, maślany żółty i lawenda. Grotesk z polskimi znakami, mocne nagłówki, spokojniejsze etykiety, siatka 8 pt, margines 20 pt. Bez gradientów, emoji w nawigacji i zbędnych kart. Czytelny kontrast, Dynamic Type, VoiceOver, TalkBack, strefy dotyku min. 44 pt i 48 dp, redukcja ruchu. Sprawdź małe i duże telefony, długie tłumaczenia i klawiaturę.

Dokładnie cztery zakładki z ikoną i podpisem. Zachowaj stan po przełączeniu. Rozgrywka pełnoekranowa z wyjściem i wznowieniem.

1. Dziś — logo, ustawienia, imiona, czas razem liczony od wybranej daty w dniach lub latach/miesiącach/dniach. Obok siebie nastroje z czasem aktualizacji. Jedna główna karta pytania dnia. Poniżej kompaktowe skróty do reakcji, wyzwania dnia, szybkiej gry, losowania randki, najbliższego wydarzenia i serii. Po odpowiedzi zmień kartę na oczekiwanie lub odkrycie. Nie przeładowuj pierwszego ekranu.
2. Gry — szybkie 5 pytań, wznowienie, siatka okładek z oczami, czasem i liczbą rund, wszystkie tryby, wyszukiwanie i filtry tematu, czasu, na żywo/asynchronicznie, ulubione. Przed startem pokaż zasady i wybór długości.
3. Widżety — galeria, moje projekty, edytor z podglądem, zapis i instrukcja dodawania dla platformy.
4. My — profil pary i zwierzak, ostatnie wspomnienie, pogrupowane sekcje Bliskość, Plany, Wspomnienia, Statystyki. Daj osobne podstrony, przypinane skróty i wyszukiwanie funkcji. Ustawienia prywatności dostępne też z Dziś.

## Etap 1 — działająca para i pierwsza pełna gra

Krótki onboarding z podglądem wartości aplikacji, wyborem języka, kontem Apple/Google lub e-mail, imieniem, opcjonalnym zdjęciem, datą związku, kodem, QR albo linkiem jednorazowym z wygaśnięciem i potwierdzeniem parowania. Dwie osoby na parę, obsługa oczekiwania, wygasłego kodu i ponownej instalacji. Pozwól obejrzeć aplikację solo. Przygotuj lokalne konta demonstracyjne i trzecią osobę do testów izolacji.

Zbuduj pionowo Kto z nas? od zaproszenia przez sekretne wybory na dwóch telefonach po wynik, rewanż i kartę do relacji 1080 × 1920. Serwer ustala stan i kolejność rund. Stany lobby, odpowiedź, oczekiwanie, odkrycie, wynik, zakończenie. Nigdy nie przesyłaj cudzej odpowiedzi do klienta przed zatwierdzeniem obu, także w logach, zdarzeniach i pushach. Porównuj stałe ID osoby zamiast etykiet „ja/ty”. Transakcje, idempotencja, wersje zdarzeń, reconnect ze snapshotem, timeout, wznowienie, pominięcie bez kary i anulowanie. Po odkryciu krótka animacja oczu, dwie podpisane odpowiedzi i trafne pytanie do rozmowy. Dla Znasz mnie? obie osoby zapisują własną odpowiedź i typ partnera. Licz procent trafnych typów z rozstrzygniętych prób, osobno procent zgodności. Pokaż licznik i mianownik, obsłuż zero prób. Bez diagnozowania związku. Eksport domyślnie bez prywatnych odpowiedzi i zdjęć.

## Etap 2 — codzienna bliskość

- Nastrój ustawiany świadomie, z opcjonalną wiadomością i potrzebą. Około 20 ekspresji, m.in. radość, zakochanie, zmęczenie, smutek, złość, zazdrość, ekscytacja, tęsknota, stres, spokój, potrzeba bliskości, przestrzeni lub przytulenia. Aktualizuj oba otwarte telefony na żywo. Dodaj wyczyszczenie, wygasanie i czas wpisu. Nie przedstawiaj starego stanu jako aktualnego.
- Edytor oczu z brwiami, rzęsami, okularami i akcesoriami. Mruganie, śledzenie dotyku, spojrzenie na siebie przy wspólnej obecności za zgodą, senność wieczorem, serduszka po buziaku, reakcje na wynik, urodziny i rocznicę.
- Buziak, przytulenie, serce, przytrzymanie „Tęsknię”, animacja i haptyka w granicach systemu. Love Touch jako wspólna sesja ze zgodą, znormalizowane pozycje dotyku, wibracja przy zbliżeniu, obsługa różnych proporcji ekranów. Bez zbierania biometrii. Limit reakcji, cisza nocna, wyciszenie kategorii, bezpieczne treści push i link do właściwego widoku.
- Jedno wspólne pytanie i wyzwanie dziennie według strefy pary, historia, odpowiedzi asynchroniczne, wspólne odkrycie. Wyzwanie 30 dni z możliwością przerwy. Seria dni, wspólne XP, poziomy, odznaki, wydarzenia sezonowe, animacje, motywy, widżety i kosmetyki. Zachowaj nagrody po przerwie. Wirtualny zwierzak z imieniem, karmieniem, zabawą, rozwojem, ubraniami i dekorowaniem domu przez obie osoby, bez kar za nieobecność. Synchronizuj ekwipunek i zabezpiecz przed podwójnym naliczaniem. Opcjonalne zakupy kosmetyczne oddziel od nagród za aktywność.

## Etap 3 — pełen katalog gier

Każdy tryb ma własne reguły, zakończenie, wariant pominięcia i testy. Współdziel silniki tam, gdzie zasady są podobne. Poza Kto z nas? i Znasz mnie? zaimplementuj:

- Bez ściemy — szczere otwarte odpowiedzi. Red flag / Green flag — niezależna ocena zachowań. Test lojalności — hipotetyczne sytuacje do rozmowy, bez oceny wierności. Kto ma rację? — perspektywy w fikcyjnym sporze. Co wolisz? — dylematy A/B. Test zgodności — odsetek identycznych wyborów. Co byś zrobił? — scenariusze. Dokończ zdanie — tekst. Ranking — przeciąganie pozycji i porównanie kolejności. Szybkie strzały — wspólny zegar.
- Po zmroku 18+ — intymne pytania i dobrowolne wyzwania. Prawda czy wyzwanie — wybór i zmiana karty. Tajne fantazje / Match pragnień — ujawnij wyłącznie wzajemne „tak”, nigdy odrzucenia ani jednostronne preferencje. Oddzielna zgoda obu dorosłych, możliwość wyłączenia, wycofania wyborów i pominięcia bez tłumaczenia. Dopasowanie nie oznacza zgody na działanie.
- Tajna misja — prywatne zadanie na cały dzień i wieczorne odgadnięcie. Nasza historia — quiz z udostępnionych wspomnień. Randka w ciemno — generator poniżej.
- Minigry: Narysuj i zgadnij (płótno i tajne hasło), Telepatia / Czy myślimy tak samo? (5 sekund na skojarzenie), Dwie prawdy i kłamstwo, Zgadnij zdjęcie (stopniowe odkrywanie), Bitwa na refleks (losowy sygnał, falstart, tolerancja opóźnień), Zgadnij datę, Licytacja (deklaracje i potwierdzenie wykonania), Ruletka zadań i nagród, Test pamięci o partnerze, Zakazane słowo na dzień rozliczane ręcznie, bez nasłuchiwania mikrofonu.
- Wspólny wybór jedzenia, filmów, restauracji i randek przez niezależne przesunięcia kart lub przyciski. Pokaż wspólne wybory, zaproponuj dogrywkę przy braku dopasowań. Własne propozycje, preferencje, wykluczenia i zapis do kalendarza.
- Generator randek uwzględnia czas, preferencje, dom/wyjście, miejsce, pogodę i budżet 0–50, 50–150, 150–300 zł, bez limitu lub własny. Zwróć plan z godzinami, kosztami szacunkowymi, zamianą elementu i planem na deszcz. Lokalny katalog działa bez zewnętrznych usług. Nie wymyślaj realnych lokali, prognoz ani dostępności.

### Treść

Pierwszy próg 8 grywalnych trybów i 2000 unikalnych kart, pełny zakres 5000–10 000. Licz bazowe pomysły raz, bez tłumaczeń i podmian pojedynczych słów. Twórz partiami, testuj jakość i pokaż rzeczywiste liczby. PL, EN, DE, ES, PT, FR od początku, naturalny język młodych dorosłych, neutralne formy i lokalne formaty. Kategorie początki, przyszłość, zaufanie, zazdrość, finanse, rodzina, wspomnienia, intymność, humor, konflikty, marzenia, codzienność, granice i głębokie rozmowy. Stabilne ID, tagi, poziom, język, typ odpowiedzi, wskazówki do rozmowy. Historia dla pary między sesjami, wyrównane losowanie, wykrywanie kopii i parafraz, kontrolowane wyczerpanie puli. Walidator braków tłumaczeń, import i raport pokrycia.

## Etap 4 — widżety natywne

Licznik związku, nastrój, zdjęcie przesłane przez partnera, interaktywne serce „Kocham Cię”, odliczanie, liścik, odręczny rysunek ze wspólnego płótna, rotujące wspomnienia, pytanie dnia, przybliżona odległość, seria, ręcznie ustawiana bateria bliskości oraz wspólne oczy. Każdy projekt zapisuj niezależnie. Kolory, czcionki, zdjęcia w tle, przezroczystość elementów, rozmiary, naklejki, oczy, imiona, podgląd jasny/ciemny. Ekran główny i blokady w wariantach wspieranych przez system. Udokumentuj macierz dostępności. Obsłuż App Groups, odświeżanie z pamięci podręcznej, intencje i linki do aplikacji. System decyduje o czasie aktualizacji. Nie obiecuj ciągłego odświeżania. Ukryj prywatne treści domyślnie na blokadzie. Odległość wyłącznie po niezależnej, odwoływalnej zgodzie obu osób, z widoczną aktualnością i automatycznym wygaśnięciem. Bez historii lokalizacji ani pokazywania dokładnej pozycji.

## Etap 5 — My

- Prywatna oś czasu, albumy, daty, zdjęcia, opisy, własne kamienie milowe, mapa odwiedzonych miejsc z ręcznymi pinezkami. Codzienny duet zdjęć — losowy wspólny moment w ustalonych godzinach, oba zdjęcia widoczne dopiero po wysłaniu obu, zapis kolażu za zgodą. Sekretne zdjęcie — bezpieczny rozmyty podgląd, oryginał dostępny po dobrowolnym zadaniu, możliwość odrzucenia i usunięcia.
- Kalendarz rocznic, urodzin, wyjazdów, randek i planów z przypomnieniami, odliczaniem i powtarzaniem. Lista marzeń z postępem. Lista prezentów z prywatnym oznaczeniem kupionych pozycji przez partnera. Kupony na wspólne aktywności z tworzeniem, przekazaniem i realizacją.
- Skarbonka — cele, ręczne wpłaty, postęp, wspólne wydatki, waluty i podział kosztów. Bez transferów pieniędzy. Moja instrukcja obsługi — jak pocieszyć, granice podczas kłótni, ulubione kwiaty, rozmiary, zamówienia, okazywanie miłości.
- Prywatne radio — głosówki na teraz lub później. Otwórz, kiedy… — listy ze zdjęciem lub nagraniem na wybraną okazję. Kapsuła czasu otwierana w ustalonym terminie według serwera. Wspólne płótno live, kolory, gumka, cofanie własnych ruchów, zapis i widżet.
- Pogódźmy się — obie osoby dobrowolnie odpowiadają, co je zabolało, czego potrzebują i co mogą zrobić lepiej. Odkrycie po potwierdzeniu obojga, możliwość przerwania.
- Statystyki gier, odpowiedzi, zgodności, reakcji, misji, wspomnień i serii. Miesięczne i roczne animowane podsumowanie z podglądem oraz eksportem wybranych slajdów. Bez automatycznej publikacji.

## Etap 6 — Premium i odbiór

Jedna osoba płaci, oboje korzystają w aktywnej parze. Proponowane ceny do konfiguracji 19,99 zł/mies., 89,99 zł/rok, 179,99 zł dożywotnio. Pokazuj cenę ze sklepu. Bezpłatne licznik, nastroje, pytanie dnia, reakcje, 3 podstawowe widżety, podstawowa personalizacja, 5 rund dziennie, 3 losowania randki miesięcznie i 1 aktywna kapsuła. Premium znosi te limity, daje pełną personalizację, wszystkie widżety, 18+, Match pragnień i rozszerzone statystyki. Nie przerywaj rundy paywallem. Weryfikuj zakupy serwerowo, obsłuż przywracanie, anulowanie, zwroty, wygaśnięcie i rozłączenie pary. Uprawnienie zostaje przy kupującym. Testuj w sandboxie.

Prywatność wdrażaj od pierwszego etapu. Kontrola dostępu do każdego zasobu i kanału, bezpieczne przechowywanie tokenów, prywatne media z czasowymi URL, usuwanie metadanych zdjęć, minimalne logi, bez treści intymnych w analityce. Rozłączenie bez zgody partnera, blokowanie i zgłaszanie, usunięcie konta, eksport własnych danych, reguły retencji. Unieważnij kanały, linki, zadania i odśwież cache widżetów po rozłączeniu. Nowa para nigdy nie dziedziczy starych danych.

Uruchamiaj lint, typecheck, testy jednostkowe, integracyjne API i E2E na dwóch klientach. Sprawdź równoczesne odpowiedzi, offline, powtórne wiadomości, zmianę stref i dnia, izolację trzeciej osoby, brak wycieku tajnych wyborów, rozłączenie w trakcie gry, push, płatności, widgety, limity i wszystkie języki. Symuluj 1000 sesji pod kątem powtórek i punktacji. Zrób zrzuty uruchomionej aplikacji i popraw różnice względem wzorców. Nie deklaruj testu na fizycznym urządzeniu bez wykonania.

Dostarcz kod, migracje, seed, .env.example bez sekretów, README z dokładnymi komendami uruchomienia obu klientów i backendu, dokumentację konfiguracji sklepów, powiadomień i podpisywania, wyniki testów i listę niewykonanych rzeczy. Na końcu rozdziel działające, przetestowane, wymagające urządzenia lub kluczy i pozostałe do wykonania. Zacznij teraz.
