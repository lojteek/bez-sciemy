# Assety zwierzaka: stan

Wszystkie assety to autorski kod wektorowy (react-native-svg). Nie ma bitmap, zewnętrznych paczek ani emoji.
Status **gotowe** znaczy, że element jest narysowany i widoczny na zrzucie. **Szablon** znaczy, że element korzysta ze wspólnego kształtu z własnymi kolorami lub detalami. **Brak** znaczy, że elementu jeszcze nie ma.

## Postacie

| Asset | Warianty | Status |
|---|---|---|
| Pies — rig (`DogRig.tsx`) | 6 postur, 5 etapów (własna budowa i detale: loki, błysk w oku, duże łapy, smukły nastolatek, siwe brwi i pyszczek, kryza), 10 sierści, 6 umaszczeń, 3 uszy, 4 ogony, 5 oczu, 3 noski | gotowe |
| Kot — rig (`CatRig.tsx`) | 6 postur, 5 etapów (jak pies, z kocimi proporcjami), 10 sierści, 6 umaszczeń, 3 uszy, 3 ogony, 5 oczu, 3 noski, 3 wąsy | gotowe |
| Oczy, brwi, powieki, rumieńce (`parts.tsx`) | kropka/pionowa źrenica, radosne łuki, zamknięte, odblask | gotowe |
| Brud (plamy) | 18 punktów na zwierzaka, krycie na plamę | gotowe (rysunek); pomiar pokrycia: E3 |
| Krople (mokra sierść), Zz (sen) | — | gotowe |
| Obroża + zawieszka, kokardka | 3 kolory obroży | gotowe |
| Ubrania (`wear.tsx`): 20 czapek, 15 okularów, 43 ubrania (koszulki, bluzy, swetry, płaszcz, tutu, sukienka, 5 strojów, szaliki, obroże, muszka, naszyjniki, 3 kokardki, 5 par butów, 4 plecaki) | przód psa i kota, profil, wszystkie etapy | gotowe |
| Miniatury przedmiotów (`ShopIcon.tsx`) | wszystkie 178 przedmiotów sklepu | gotowe (stroje z kapturem: tylko tułów) |

## Zachowania (`behaviors.ts`)

| Gatunek | Liczba | Status |
|---|---|---|
| Pies | 49 (40 wspólnych + 9 psich) | gotowe, w maszynie stanów |
| Kot | 52 (40 wspólnych + 12 kocich) | gotowe, w maszynie stanów |

Doszły 3 zachowania zabawy: `swat` (trącenie łapą), `catch_jump` (skok i łapanie), `carry` (niesienie w pysku). Pies ma ich teraz 49, kot 52. Do tego nakładka ruchu (krok, podskok) przy przemieszczaniu się.

Mają już scenę (E3): aport z piłką, frisbee i pluszakiem, laser, kłębek, piórko, bańki, balon, karton, otrząsanie po kąpieli, zasypianie w łóżku.

Wciąż bez sceny:
- wskakiwanie na meble;
- kopanie w ogródku z nagrodą (E8).

Chód i bieg z profilu: gotowe (`SideRig.tsx`, osobna anatomia psa i kota, stęp i galop). Brakuje klatki obrotu między profilem a widokiem z przodu.

Sztuczki (E4): 12 nowych animacji (`trick_*`: siad, leżeć, obrót, zostań, skok, piątka, na dwóch łapach, wskocz wyżej, tunel, dotknij celu, porażka, duma). Do tego `give_paw` (daj łapę) i `bring_toy` (aport). Pies ma ich 59, kot 62.

## Pokoje

| Pokój | Status |
|---|---|
| Kuchnia: tapeta, kafelki, okno dzień/noc, półka ze słoikami, lodówka (zamknięta/otwarta), kuchenka z garnkiem, stół, podłoga | gotowe |
| Garnek do gotowania (wypełnienie, mieszanie, para) | gotowe |
| Łazienka: kafelki, pas ozdobny, lustro, półka z kosmetykami, wieszak z ręcznikiem, bateria, okno, wanna na nóżkach (przód nad zwierzakiem), kaczka, dywanik, piana, krople | gotowe |
| Przybory: mydło, prysznic (z kroplami), ręcznik, szczotka | gotowe |
| Sypialnia: tapeta w kropki, okno z zasłonkami, obrazek, półka, łóżko z zagłówkiem i poduszką, kołdra (przeciągana), lampka (włącz/wyłącz, przyciemnienie), dywan, 3 pluszaki | gotowe |
| Salon: tapeta w pasy, okno, półka z książkami, kanapa z poduszką, roślina, parkiet, dywan | gotowe |
| Zabawki: piłka, frisbee, pluszak, laser (kropka), piórko, kłębek (z nitką), bańki, balon, karton | gotowe |
| Garderoba: drążek z wieszakami, lustro w ramie z odbiciem zwierzaka, dywanik | gotowe |
| Pokój zabaw: okno, tablica z łapką i gwiazdkami, płotek do skoków, podest | gotowe |
| Tapety (`DecorArt.tsx`): paski, kropki, serca, gwiazdy, liście, kratka, fale, cegła, chmurki, galaktyka | gotowe |
| Podłogi: dąb, orzech, szachownica, miętowe kafle, 2 wykładziny, jodełka, kamień, trawa, marmur | gotowe |
| Meble (30) i dekoracje (20): fotele, regały, lampy, rośliny, drapaki, buda, akwarium, pianino, kominek, globus, obrazy, zegar, lampki, girlandy, dywaniki… | gotowe, każdy osobny rysunek |
| Łóżka (10): chmurka, kosz, poducha, baldachim, piętrowe, hamak, karton, serce, namiot, zamek | gotowe |
| Zabawki ze sklepu (20): własne rysunki, fizyka rodzaju (piłka/pluszak/frisbee/kłębek/balon/karton) | gotowe |
| Pokój adopcyjny (prosty: tło + podłoga) | gotowe, uproszczony |
| Ogródek (`rooms/Garden.tsx`): niebo dzień/noc, słońce/księżyc, chmura, płotek, łąka, ścieżka, rabata z doniczkami (rośliny pary z `PlantArt`), drzewo związku (`TreeArt`), domek, kopczyk i dołek, 2 motyle / świetliki, konewka z kroplami | gotowe |
| Prezent niespodzianka (`rooms/Surprise.tsx`): pudełko, wstążka, wieczko podnoszone palcem | gotowe |

## Jedzenie (`FoodArt.tsx`) — 54 produkty

Każdy produkt ma własny rysunek, ale wiele z nich zbudowano z tego samego szablonu w innych kolorach. Liczba w nawiasie mówi, ile produktów używa danego szablonu.

- Szablony wspólne:
  - gulasz w misce (5): kurczak z ryżem, gulasz rybny, miska warzyw, indyk z dynią, gulasz wołowy;
  - podłużne warzywo (4): marchewka, ogórek, batat, cukinia;
  - mięso/stek (3): wołowina, jagnięcina, wątróbka;
  - owoc okrągły (3): jabłko, truskawka, mango;
  - słoik (3): masło orzechowe, jogurt, twarożek;
  - ryba (3): sardynka, dorsz, rybny przysmak;
  - udko (3): kurczak, indyk, kaczka;
  - patyczek (2): suszone mięso, patyczek do zębów;
  - plaster (2): arbuz, melon;
  - strąk (2): fasolka, groszek;
  - filet (2): łosoś, tuńczyk;
  - puszka (2): mokra karma, pasztet z tuńczyka;
  - kość (2): ciastko-kość, kość do gryzienia.
- Własny kształt (jeden produkt na szablon): woda, krewetka, rolki z łososiem, ryż, dynia, gruszka, omlet, klopsiki, owsianka, sucha karma, płatki rybne, jajko, kostka sera, ciastko z kocimiętką, torcik, brokuł, borówki, banan.

Do poprawy w E9: osobne kształty dla produktów z tego samego szablonu (indyk ≠ kurczak, jagnięcina ≠ wołowina). Kolorystycznie już się różnią, ale sylwetka jest ta sama.

## Efekty Premium (`Aura.tsx`) — 8

Serduszka, bańki, iskierki, płatki śniegu, gwiazdki, płatki róż, konfetti, tęcza. Każdy rodzaj ma własny kształt cząstki, a ikona w sklepie jest z tych samych kształtów. Animacje: spokojne unoszenie i wybuch. Status: gotowe.

## Widżety zwierzaka (`WidgetArt.tsx`)

Sceny: sam zwierzak, pokój (tapeta salonu z gry, okno dzień/noc, podłoga), ogródek (niebo dzień/noc, łąka, kwitnące rośliny pary). Poza zwierzaka wynika ze stanu (sen, zmęczenie, radość). Status: gotowe w aplikacji, PNG do widżetów natywnych zapisywane przez most. Nie sprawdzone na telefonie.

## Ikony HUD (`icons.tsx`)

Ikony potrzeb (sytość, energia, higiena, zabawa, bliskość) i moneta są gotowe, rysowane tą samą kreską.

## Dźwięki

Gotowe (E9, `mobile/assets/sfx/`, syntezowane skryptem `mobile/scripts/make-sfx.py`, autorskie, odtwarzalne bit w bit): pyk (`tap`), dzwonek (`ok`), chrupanie (`eat`), chlup z bąbelkami (`splash`), piszczałka (`squeak`), moneta (`coin`), szuranie w ziemi (`dig`), radosne „ćwir” (`happy`), odbicie (`bounce`) i fanfara (`surprise`).

Brak: szczekanie, miauczenie, mruczenie i picie. Syntezowane brzmiały sztucznie. Do zrobienia przez sound designera albo z licencjonowanej biblioteki.

| Etapy rozwoju: ekran „Rozwój” i animacja nowego etapu (`Growth.tsx`), 12 zachowań zależnych od etapu | pies i kot | gotowe |
| Minigry: zwierzak z gotowymi minami (`games/GamePet.tsx`), serca, moneta, gwiazdka, kamyk, kasztan, chmura, deski 4 rodzajów, karton, kałuża, płotek, koszyki, miska, karty memory, klocki, ikony 10 gier (`games/art.tsx`, `games/Arcade.tsx`) | pies i kot | gotowe |
