# Assety zwierzaka: stan

Wszystkie assety to autorski kod wektorowy (react-native-svg). Nie ma bitmap, zewnętrznych paczek ani emoji.
Status **gotowe** znaczy, że element jest narysowany i widoczny na zrzucie. **Szablon** znaczy, że element korzysta ze wspólnego kształtu z własnymi kolorami lub detalami. **Brak** znaczy, że elementu jeszcze nie ma.

## Postacie

| Asset | Warianty | Status |
|---|---|---|
| Pies — rig (`DogRig.tsx`) | 6 postur, 5 etapów, 10 sierści, 6 umaszczeń, 3 uszy, 4 ogony, 5 oczu, 3 noski | gotowe |
| Kot — rig (`CatRig.tsx`) | 6 postur, 5 etapów, 10 sierści, 6 umaszczeń, 3 uszy, 3 ogony, 5 oczu, 3 noski, 3 wąsy | gotowe |
| Oczy, brwi, powieki, rumieńce (`parts.tsx`) | kropka/pionowa źrenica, radosne łuki, zamknięte, odblask | gotowe |
| Brud (plamy) | 18 punktów na zwierzaka, krycie na plamę | gotowe (rysunek); pomiar pokrycia: E3 |
| Krople (mokra sierść), Zz (sen) | — | gotowe |
| Obroża + zawieszka, kokardka | 3 kolory obroży | gotowe |
| Ubrania: czapki, okulary, koszulki, bluzy, buty, plecaki, kostiumy | specyfikacja: 40 ubrań, 20 czapek, 15 okularów | brak (E4) |

## Zachowania (`behaviors.ts`)

| Gatunek | Liczba | Status |
|---|---|---|
| Pies | 46 (37 wspólnych + 9 psich) | gotowe, w maszynie stanów |
| Kot | 49 (37 wspólnych + 12 kocich) | gotowe, w maszynie stanów |

Zachowania wymagające pokoi i przedmiotów jeszcze nie mają sceny:
- aport z prawdziwą piłką (E3, salon z fizyką);
- laser i kłębek (E3);
- karton i wskakiwanie na meble (E3);
- kopanie w ogródku z nagrodą (E8);
- otrzepywanie po prawdziwej kąpieli (E3; animacja istnieje).

Sztuczki z poziomem opanowania 0–100% (pies 8, kot 8) są zaplanowane na E4. Backend ma już pole `tricks`.

## Pokoje

| Pokój | Status |
|---|---|
| Kuchnia: tapeta, kafelki, okno dzień/noc, półka ze słoikami, lodówka (zamknięta/otwarta), kuchenka z garnkiem, stół, podłoga | gotowe |
| Garnek do gotowania (wypełnienie, mieszanie, para) | gotowe |
| Łazienka, sypialnia, salon, garderoba, pokój zabaw | brak (E3–E7) |
| Pokój adopcyjny (prosty: tło + podłoga) | gotowe, uproszczony |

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

## Ikony HUD (`icons.tsx`)

Ikony potrzeb (sytość, energia, higiena, zabawa, bliskość) i moneta są gotowe, rysowane tą samą kreską.

## Dźwięki

Brak: chrupanie, picie, mruczenie, szczekanie, miauczenie, piszczałka, plusk i UI (E9).
