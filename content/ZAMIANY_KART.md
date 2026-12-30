# Wymiana najsłabszych kart (30.12.2026)

Źródło listy: `AUDYT_BEZ_SCIEMY.md`, załącznik A — wszystkie karty z oceną ≤ 4 (152).

## Zasady wymiany

- Karta zachowuje swój numer, talię, kategorię i poziom intensywności. Zmienia się tylko treść we wszystkich 6 językach (pl, en, de, es, pt, fr).
- Duplikaty nie zostały usunięte, tylko zastąpione nową, inną treścią. Talie mają tyle kart co wcześniej, a zapisane sesje gry i historia odpowiedzi nadal wskazują na istniejące karty.
- Karty 18+ (afterdark, truth18, dare18, desire) są teraz wyraźnie intymne, a nie zwykłą czułością. Pozostają dobrowolne: działa zgoda obu osób, pomijanie bez tłumaczenia się i słowo „stop”. Wyzwanie z rozbieraniem wymaga wprost odpowiedzi „tak”.
- Polskie teksty używają form neutralnych: bez „-łeś/-łaś”, bez „partner” i „oboje”. W es, pt i fr nie ma przymiotników o osobie z rodzajem.
- **food-0028** (Tajskie zielone curry) zostaje bez zmian. Duplikat rozwiązuje wymiana food-0045, którą audyt wskazał do usunięcia.

## Sprawdzenie

- `python3 content/tools/build.py --check` nie zgłasza błędów. Sprawdza 2007 kart w 6 językach: format, liczbę opcji, formy rodzajowe, kopie i parafrazy (Jaccard ≥ 0,75 w talii).
- Dodatkowy test podobieństwa z niższym progiem (≥ 0,45) wykrył kilkanaście nowych kart zbyt podobnych do istniejących (np. drugie „drapanie po plecach”, druga „kołdra”). Wszystkie poprawiłem w trakcie. Zostały 3 pary, które mają wspólne pojedyncze słowa, ale inny sens: daily-0104 i daily-0119, rapid-0030 i rapid-0013, twotruths-0014 i twotruths-0002.
- Backend: 92 testy przechodzą. Gra we dwoje w przeglądarce (who, knowme) kończy się bez błędów konsoli. Serwer zwraca nową treść (sprawdzone wywołaniem `card_view`).
- Ocen 1–10 dla nowych kart nie wystawiłem ponownie. Ponowny audyt treści byłby osobnym zadaniem.

## Zestawienie (151 zmienionych kart)

| ID | Było | Ocena | Problem | Jest teraz (pl) |
|---|---|---:|---|---|
| afterdark-0007 | Co sprawia, że wieczór we dwoje jest dla ciebie wyjątkowy? | 4 | nie jest 18+, pytanie o zwykły wieczór | Co sprawia, że wieczór we dwoje kończy się w sypialni? |
| afterdark-0017 | Jaka muzyka najlepiej buduje nastrój? | 4 | duplikat afterdark-0027 (muzyka); nie 18+ | Która część mojego ciała najbardziej cię kusi? |
| afterdark-0023 | Kiedy ostatnio coś cię między nami zaskoczyło pozytywnie? | 4 | nie jest 18+; ogólne | Co ostatnio zaskoczyło cię w łóżku — pozytywnie? |
| afterdark-0024 | Jak wyglądałby nasz leniwy poranek idealny? | 4 | nie 18+ — leniwy poranek | Jak wyglądałby nasz idealny poranek, w którym nie wychodzimy z łóżka? |
| auction-0017 | Ile minut masażu stóp oferujesz dziś wieczorem? | 3 | duplikat auction-0001 | Ile minut przytulania na kanapie oferujesz dziś wieczorem? |
| auction-0019 | Ile razy w tym tygodniu wyniesiesz śmieci bez przypominania? | 4 | duplikat auction-0006 | Ile razy w tym tygodniu oddasz mi ostatni kęs deseru? |
| challenge-0015 | Posprzątajcie razem jedną szufladę. | 4 | nudne — obowiązek domowy | Wyrzućcie razem pięć niepotrzebnych rzeczy i opowiedzcie, skąd je macie. |
| challenge-0020 | Wyślijcie sobie piosenkę, która opisuje wasz dzień. | 4 | duplikat challenge-0008 | Nagrajcie sobie nawzajem 30-sekundową wiadomość głosową z raportem z dnia. |
| challenge-0032 | Ugotujcie coś tylko z tego, co jest w szafce. | 4 | duplikat challenge-0009 | Zdobądźcie jedną przekąskę, której jeszcze nie znacie, i oceńcie ją w skali 1–10. |
| challenge-0033 | Zróbcie razem 5 minut rozciągania. | 4 | duplikat challenge-0007 | Zagrajcie jedną rundę zgadywania piosenek — tylko nucąc, bez słów. |
| challenge-0037 | Powiedzcie sobie po jednej rzeczy, którą w sobie nawzajem podziwiacie. | 4 | duplikat challenge-0003 | Opowiedzcie sobie o chwili, w której było już jasne, że to coś poważnego. |
| challenge30-0020 | Dzień 20: wspólny spacer o zachodzie słońca. | 4 | duplikat challenge30-0002 (spacer) i dates-0002 | Dzień 20: zróbcie razem coś, czego żadne z was jeszcze nie robiło. |
| compat-0028 | Dzieci w przyszłości :: Tak / Może / Raczej nie / Jeszcze nie wiem | 4 | opcje „Może” i „Jeszcze nie wiem” znaczą praktycznie to samo — zgodność zależy od przypadku | Dzieci w przyszłości :: Tak / Nie / Jeszcze nie wiem |
| compat-0046 | Emerytura marzeń :: Nad morzem / W górach / W mieście / W podróży | 4 | emerytura — mało angażujące dla grupy docelowej | Jak świętować ważną rocznicę :: Wyjazd / Kolacja na mieście / W domu we dwoje / Ze znajomymi |
| daily-0022 | Co dziś zrobiło ci się miło? | 4 | niegramatyczne („co dziś zrobiło ci się miło”) | Co miłego cię dziś spotkało? |
| daily-0071 | Kiedy ostatnio było ci dane poczucie, że ktoś cię rozumie? | 3 | nienaturalna polszczyzna („było ci dane poczucie”) — skutek przeróbki na formę neutralną | Kiedy ostatnio ktoś naprawdę cię zrozumiał? |
| daily-0104 | Kogo dziś najbardziej masz ochotę przytulić? | 4 | pytanie o to, kogo przytulić — w aplikacji dla par odpowiedź jest oczywista albo kłopotliwa | Czego twoje ciało dziś najbardziej potrzebuje? |
| daily-0107 | Jaką aplikację otwierasz najczęściej? | 3 | nudne, nic nie wnosi do relacji | Na co dziś czekasz najbardziej? |
| daily-0121 | Co chcesz zrobić razem w ten weekend? | 4 | duplikat daily-0004 (prawie dosłowny) | Co dziś odpuszczasz bez wyrzutów sumienia? |
| daily-0128 | Jakie wspomnienie dziś wróciło do ciebie? | 4 | duplikat daily-0047 | Jaki zapach przypomniał ci dziś coś miłego? |
| daily-0129 | Jak wyglądał nasz dzień rok temu o tej porze? | 4 | trudno pamiętać; użytkownik nie wie, jak odpowiedzieć | Co u nas zmieniło się od zeszłego roku? |
| daily-0138 | Ile szklanek wody już dziś za tobą? | 2 | nudne, pytanie z aplikacji zdrowotnej | Co dziś zrobiło ci dobrze? |
| dare-0023 | Mów przez dwie minuty wyłącznie pytaniami. | 4 | duplikat dare-0008 | Przez minutę mów z akcentem, który wybierze druga połówka. |
| dare-0026 | Daj drugiej połówce minutowy masaż dłoni. | 4 | duplikat dare-0002 | Pozwól drugiej połówce ułożyć ci fryzurę i zrób z nią selfie. |
| dare18-0003 | Daj mi dwuminutowy masaż karku. | 3 | masaż karku — poziom zwykłej talii (dare-0018 „masaż ramion”) | Rozmasuj mi plecy olejkiem — powoli, przez dwie minuty. |
| dare18-0007 | Napisz mi teraz wiadomość, którą przeczytam jutro rano. | 2 | zwykła wiadomość — zero 18+ | Napisz mi wiadomość o tym, co chcesz ze mną zrobić — przeczytam ją jutro rano. |
| dare18-0008 | Wybierz playlistę na nasz wieczór. | 2 | wybór playlisty to nie wyzwanie 18+ | Zdejmij ze mnie jedną rzecz — jeśli powiem „tak”. |
| dates-0036 | Wspólne układanie puzzli przy muzyce | 4 | duplikat dates-0025 | Nocne zakupy w całodobowym sklepie i kolacja z małym budżetem |
| dates-0037 | Wieczór bez telefonów z planszówką | 4 | duplikat dates-0008 | Wieczór nauki kilku zdań w nowym języku |
| dates-0038 | Gotowanie dania z kraju, którego nie znacie | 4 | duplikat dates-0005 | Ogród botaniczny albo palmiarnia |
| dates-0039 | Domowe spa: maseczki, herbata i spokojna muzyka | 4 | duplikat dates-0028 | Zajęcia jogi na próbę |
| dates-0043 | Wieczór tańca w kuchni | 4 | duplikat dates-0022 | Wieczór gotowania z rodzinnego przepisu |
| dates-0046 | Wycieczka rowerowa bez celu | 4 | duplikat dates-0013 | Zwiedzanie własnego miasta jak turyści, z przewodnikiem z internetu |
| dates-0054 | Wieczór karaoke | 4 | duplikat dates-0003 | Wieczór budowania czegoś z klocków |
| dates-0057 | Warsztaty ceramiki dla dwojga | 4 | duplikat dates-0014 | Lepienie pierogów od zera |
| dates-0063 | Domowe karaoke z YouTube | 4 | trzecie karaoke (0003, 0054) | Park trampolin |
| dates-0080 | Kino plenerowe | 4 | duplikat dates-0007 | Wieczór w planetarium |
| desire-0003 | Wieczór bez telefonów, tylko my | 3 | to nie pragnienie, tylko zwykła randka; dopasowanie nic nie mówi | Seks przy lustrze |
| desire-0006 | Taniec przytulany w kuchni | 4 | duplikat desire-0013; nie jest pragnieniem 18+ | Kochanie się przy zapalonym świetle |
| desire-0013 | Taniec przy świecach | 4 | nie jest pragnieniem 18+ | Wiązanie rąk szalikiem |
| desire-0023 | Wolne, długie całowanie bez niczego więcej | 4 | duplikat desire-0008 | Mówienie sobie na głos, czego się chce, w trakcie |
| desire-0029 | Spontaniczny wypad za miasto na noc | 4 | zwykły wypad, nie pragnienie 18+ | Noc w miejscu, gdzie ktoś mógłby nas usłyszeć |
| desire-0030 | Wspólne oglądanie romantycznego filmu pod kocem | 2 | romantyczny film pod kocem — nie należy do „Match pragnień” 18+ | Seks rano, zanim zadzwoni budzik |
| desire-0034 | Wspólna drzemka w środku dnia | 3 | drzemka — nie 18+ | Szybki numerek w środku dnia |
| desire-0035 | Liścik z zaproszeniem na wspólny wieczór | 3 | liścik — nie 18+ | Jedna osoba decyduje o wszystkim przez cały wieczór |
| desire-0044 | Weekend w domku w lesie | 3 | domek w lesie — pomysł na wyjazd, nie pragnienie 18+ | Kochanie się w samochodzie, w bezpiecznym miejscu |
| draw-0099 | Kierownica | 4 | kierownica bez kontekstu jest trudna do odgadnięcia | Bolid wyścigowy |
| draw-0120 | Gitara | 4 | duplikat draw-0015 (Gitara elektryczna) | Perkusja |
| draw-0127 | Ognisty smok | 4 | duplikat draw-0024 | Pies na desce surfingowej |
| finish-0030 | Nasz duet superbohaterów nazywa się… | 4 | duplikat finish-0015 | Mój ulubiony dźwięk w naszym domu to… |
| finish-0031 | Gdyby nasz związek był filmem, tytuł brzmiałby… | 4 | duplikat finish-0002 | Gdyby ktoś napisał o nas piosenkę, refren brzmiałby… |
| finish-0037 | Kiedyś marzy mi się z tobą… | 4 | duplikat finish-0007 | Coś, co robisz, myśląc, że tego nie zauważam, to… |
| flags-0036 | Ktoś zabrania ci spotykać się z przyjaciółmi. | 4 | oczywista odpowiedź (przemoc kontrolująca) — w lekkiej grze brzmi niestosownie, bez tematu do dyskusji | Ktoś odstawia pusty karton po mleku z powrotem do lodówki. |
| flags-0043 | Ktoś w złości obraża twoją rodzinę. | 4 | oczywista odpowiedź | Ktoś po kłótni przynosi twoją ulubioną przekąskę zamiast przeprosić. |
| flags-0061 | Ktoś zawsze zostawia ci ostatni kawałek ciasta. | 4 | duplikat flags-0046 | Ktoś planuje urlop co do godziny i wysyła wam arkusz. |
| food-0028 | Tajskie zielone curry | 4 | duplikat food-0045 (tajskie zielone curry / curry tajskie) | — bez zmian (duplikat rozwiązany przez food-0045) |
| food-0042 | Pierś z kurczaka z ryżem | 4 | nudne, „dietetyczne” — nie budzi chęci wyjścia | Kurczak teriyaki z ryżem |
| food-0045 | Curry tajskie | 3 | duplikat food-0028 | Musaka |
| forbidden-0018 | tak | 3 | „tak” przez cały dzień — praktycznie niemożliwe; licznik traci sens | konkretnie |
| forbidden-0019 | nie | 3 | „nie” przez cały dzień — praktycznie niemożliwe | totalnie |
| forbidden-0026 | mama | 4 | może być bolesne dla osób, które straciły mamę albo nie mają z nią kontaktu | w ogóle |
| honest-0022 | Kiedy ostatnio pojawiło się w tobie poczucie pominięcia przeze mnie? ¦¦ Bez tłumaczenia się — najpierw zrozumienie. | 3 | nienaturalne („pojawiło się w tobie poczucie pominięcia przeze mnie”) | Kiedy ostatnio zabrakło ci mojej uwagi? ¦¦ Bez tłumaczenia się — najpierw zrozumienie. |
| knowme-0019 | Pierwsze, co zwróciło twoją uwagę we mnie, to… :: Uśmiech / Oczy / Głos / Poczucie humoru ¦¦ Przyznajcie się, co było naprawdę. | 3 | odwrócona perspektywa: w trybie „moja odpowiedź + zgadnij drugą osobę” pytanie dotyczy drugiej osoby („twoją uwagę we mnie”) — gracze nie wiedzą, czyją odpowiedź podają | Pierwsze, co zwróciło moją uwagę w tobie, to… :: Uśmiech / Oczy / Głos / Poczucie humoru ¦¦ Przyznajcie się, co było naprawdę. |
| knowme-0027 | Mój ulubiony deser :: Czekoladowy / Owocowy / Lody / Sernik | 3 | duplikat knowme-0061; opcje się nakładają (sernik może być owocowy, lody czekoladowe) | W złym humorze najbardziej pomaga mi… :: Cisza / Przytulenie / Rozmowa / Jedzenie |
| knowme-0048 | Moja przekąskowa wersja to… :: Chipsy / Czekolada / Orzechy / Owoc | 3 | niezrozumiałe („przekąskowa wersja”); duplikat knowme-0030 | Najbardziej boję się… :: Pająków / Wysokości / Ciemności / Wystąpień publicznych |
| knowme-0057 | Mój ulubiony przedmiot w szkole to… :: Matematykę / Język / Wf / Plastykę / Przerwy | 3 | błąd gramatyczny: opcje w bierniku („Matematykę”, „Plastykę”) po „to…” | Mój ulubiony przedmiot w szkole to… :: Matematyka / Języki / WF / Plastyka / Przerwy |
| loyalty-0009 | Ktoś z twojej przeszłości pisze „tęsknię” w środku nocy. :: Mówię od razu / Odpisuję grzecznie i mówię rano / Blokuję bez słowa ¦¦ Czego się po sobie spodziewacie? | 4 | duplikat loyalty-0001 (była osoba pisze „tęsknię”) | Na imprezie ktoś z twoich przyjaciół źle mówi o drugiej połówce, gdy jej nie ma. :: Reaguję od razu / Mówię o tym później na osobności / Nie reaguję ¦¦ Czego oczekujecie od siebie w takiej chwili? |
| loyalty-0017 | Ktoś z przeszłości pisze „tęsknię za naszymi rozmowami”. :: Odpisuję neutralnie / Pokazuję drugiej połówce / Nie odpisuję ¦¦ Co byłoby dla was w porządku? | 4 | trzecia wersja „ktoś z przeszłości pisze, że tęskni” (0001, 0009) | Ktoś z twojej przeszłości uczuciowej prosi o pomoc w przeprowadzce. :: Pomagam / Pomagam, jeśli druga połówka jedzie ze mną / Odmawiam ¦¦ Co byłoby dla was w porządku? |
| loyalty-0019 | Ktoś na imprezie wyraźnie z tobą flirtuje. :: Ucinam od razu / Mówię, że mam drugą połówkę / Rozmawiam dalej, bez flirtu ¦¦ Gdzie jest wasza granica? | 4 | duplikat loyalty-0010 | Ktoś z pracy co tydzień zaprasza cię na lunch tylko we dwoje. :: Chodzę, to nic takiego / Chodzę, ale mówię o tym w domu / Proponuję, żeby dołączyli inni ¦¦ Co jest dla was w porządku? |
| makeup-0012 | Które moje zdanie zabolało najbardziej? | 4 | niejasna perspektywa: „moje zdanie” — czyje? karty mieszają 1. i 2. osobę (0001–0007 „mnie”, 0009/0013/0015 „ty”) | Które moje słowa najbardziej cię zabolały? |
| memorytest-0002 | Jak miał na imię pierwszy zwierzak drugiej połówki (albo wymarzony)? | 3 | duplikat memorytest-0023; „(albo wymarzony)” miesza fakt z marzeniem; pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) | Jaką supermoc wybrałaby druga połówka? |
| memorytest-0014 | Jak ma na imię osoba, z którą druga połówka przyjaźni się najbliżej? | 4 | duplikat znaczeniowy memorytest-0025; pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) | Dokąd druga połówka najbardziej chce kiedyś pojechać? |
| memorytest-0019 | Dokąd prowadził nasz pierwszy wspólny wyjazd? | 4 | wspólny fakt — obie osoby znają tę samą odpowiedź; typowanie cudzej odpowiedzi nic nie sprawdza | Czego druga połówka nie znosi w porannej rutynie? |
| memorytest-0020 | Jakie jedzenie było na naszej pierwszej randce? | 4 | j.w. — wspólny fakt | Jaką piosenkę druga połówka śpiewa pod prysznicem? |
| memorytest-0021 | Jaki był nasz pierwszy wspólny film? | 4 | j.w. — wspólny fakt | Na co druga połówka wydałaby najpierw wygraną na loterii? |
| memorytest-0022 | Jakiego koloru była rzecz, którą druga połówka miała na sobie przy pierwszym spotkaniu? | 4 | zawiłe („kolor rzeczy, którą miała na sobie”); pytanie dotyczy drugiej połówki, a tryb own_guess każe też wypełnić pole „Twoja odpowiedź” — nie wiadomo, co tam wpisać (błąd L-03) | W jakim kolorze druga połówka była na pierwszym spotkaniu? |
| memorytest-0027 | Jakiej pizzy druga połówka zawsze zamawia? | 3 | błąd gramatyczny („Jakiej pizzy … zamawia”) | Jaką pizzę druga połówka zawsze zamawia? |
| memorytest-0028 | Jakie było nasze pierwsze wspólne zdjęcie? | 4 | wspólny fakt | Co ostatnio doprowadziło drugą połówkę do łez ze śmiechu? |
| movies-0004 | Animacja dla dorosłych dzieci | 4 | niejasne („Animacja dla dorosłych dzieci”) | Animacja, na której płaczą dorośli |
| movies-0024 | Film o miłości na odległość | 4 | duplikat movies-0034 (miłość na odległość) | Komedia kryminalna |
| movies-0045 | Animacja studia ze łzami w oczach | 3 | niezrozumiałe („Animacja studia ze łzami w oczach”) — prawdopodobnie aluzja do konkretnego studia | Film o dorastaniu |
| movies-0048 | Dokument o jedzeniu | 4 | duplikat movies-0012 | Film szpiegowski |
| ranking-0009 | Uszereguj pory roku :: Wiosna / Lato / Jesień / Zima | 4 | nudne; duplikat knowme-0025 | Uszereguj idealne wakacje :: Plaża / Góry / Miasto / Kemping |
| ranking-0020 | Uszereguj języki miłości :: Słowa / Czas / Dotyk / Pomoc / Prezenty | 3 | duplikat ranking-0004 (identyczne opcje) | Uszereguj, co najbardziej poprawia ci humor :: Jedzenie / Sen / Ruch / Rozmowa / Muzyka |
| rapid-0015 | Szybko! :: Miód / Dżem | 4 | nudne | Szybko! :: Ostatni kawałek pizzy na pół / Kto pierwszy, ten lepszy |
| rapid-0024 | Szybko! :: Woda gazowana / Woda niegazowana | 4 | nudne | Szybko! :: Kolacja na mieście / Kolacja z dostawą |
| rapid-0025 | Szybko! :: Zielona herbata / Czarna herbata | 4 | nudne | Szybko! :: Prezent-niespodzianka / Prezent z listy życzeń |
| rapid-0030 | Szybko! :: Kubek / Filiżanka | 3 | nudne, bez znaczenia | Szybko! :: Pobudka z pocałunkiem / Pobudka z kawą |
| rapid-0046 | Szybko! :: Jedno dziecko / Gromadka | 2 | zakłada posiadanie dzieci, brak opcji „bez dzieci” — wyklucza część par | Szybko! :: Weekend w łóżku / Weekend w drodze |
| rapid-0048 | Szybko! :: Wąsy / Broda | 3 | niejasne, czyje wąsy; opcje związane z płcią | Szybko! :: Wyjaśniać od razu / Wyjaśniać na spokojnie |
| rapid-0050 | Szybko! :: Krawat / Mucha | 4 | element stroju związany z płcią, niejasne, dla kogo | Szybko! :: Budzik jeden / Drzemka pięć razy |
| rapid-0057 | Szybko! :: Trzymanie za rękę / Ramię w ramię | 4 | „Ramię w ramię” — niejasne jako alternatywa | Szybko! :: Trzymanie za rękę / Pod rękę |
| rapid-0072 | Szybko! :: Duża rodzina / Mała rodzina | 4 | niejasne: rodzina pochodzenia czy własna? | Szybko! :: Święta w dużym gronie / Święta we dwoje |
| rapid-0088 | Szybko! :: Pierwszy krok ja / Pierwszy krok ty | 1 | BŁĄD LOGICZNY: „ja/ty” znaczy co innego dla każdej osoby, a zgodność liczona jest po indeksie opcji — gdy obie osoby zgadzają się, kto zrobił pierwszy krok, gra pokazuje niezgodność | Szybko! :: Poznać się przez znajomych / Poznać się przypadkiem |
| rapid-0124 | Szybko! :: Wesele latem / Wesele zimą | 4 | zakłada ślub; kolejna wersja wesela | Szybko! :: Rocznica w domu / Rocznica na wyjeździe |
| rapid-0146 | Szybko! :: Pomarańczowy sok / Jabłkowy sok | 3 | nudne | Szybko! :: Zakupy z listą / Zakupy na czuja |
| rapid-0149 | Szybko! :: Tramwaj / Autobus | 4 | nudne, zależy od miasta | Szybko! :: Bilet w jedną stronę / Bilet powrotny |
| rapid-0150 | Szybko! :: Długie włosy / Krótkie włosy | 3 | niejasne: czyje włosy — swoje czy drugiej osoby? Może dotknąć wyglądu | Szybko! :: Selfie / Zdjęcie zrobione przez przechodnia |
| rapid-0156 | Szybko! :: Ogon / Skrzydła | 4 | duplikat wouldrather-0008/0074 (ogon/skrzydła) | Szybko! :: Spontanicznie / Według planu |
| rapid-0157 | Szybko! :: Taniec / Śpiew | 4 | duplikat rapid-0012 | Szybko! :: Koncert na stadionie / Mały klub |
| rapid-0162 | Szybko! :: Kamper / Żaglówka | 4 | duplikat rapid-0042 | Szybko! :: Hotel z basenem / Domek w górach |
| restaurants-0022 | Bar mleczny z deserami | 4 | „Bar mleczny z deserami” — wariant 0006 | Restauracja etiopska |
| restaurants-0026 | Koreański grill | 3 | duplikat restaurants-0021 | Restauracja libańska |
| restaurants-0028 | Food truck | 3 | duplikat restaurants-0003 | Bar z owocami morza |
| restaurants-0030 | Hala z jedzeniem z wielu kuchni | 4 | duplikat restaurants-0016 | Kolacja w ciemności |
| restaurants-0031 | Restauracja z widokiem na miasto | 4 | duplikat restaurants-0014 | Grecka tawerna |
| restaurants-0034 | Bar z grami planszowymi | 4 | duplikat restaurants-0008 | Pijalnia czekolady |
| telepathy-0040 | Wakacje nad jeziorem | 4 | bliskie telepathy-0005 (Wakacje) i 0103 (Jezioro); dwuczłonowe hasło utrudnia skojarzenie w 5 s | Latawiec |
| telepathy-0045 | Ser | 4 | nijakie hasło | Fondue |
| telepathy-0066 | Mydło | 3 | nudne, brak wspólnego skojarzenia | Bańki mydlane |
| telepathy-0069 | Morze Śródziemne | 4 | zbyt bliskie telepathy-0001 (Morze) | Statek |
| telepathy-0108 | Kubek | 4 | nijakie hasło | Walizka |
| telepathy-0119 | Las sosnowy | 4 | bliskie telepathy-0028 (Las) | Choinka |
| telepathy-0133 | Jesienne liście | 4 | bliskie telepathy-0057 (Jesień) | Kasztany |
| telepathy-0139 | Kwiaciarnia | 4 | bliskie telepathy-0035 (Kwiaty) | Perfumy |
| telepathy-0140 | Toast | 3 | myli się z telepathy-0090 „Tost” (toast/tost) — w 5 s gracze wpiszą różne rzeczy z powodu dwuznaczności | Szampan |
| telepathy-0151 | Kalendarz | 4 | nijakie hasło | Fajerwerki |
| truth-0013 | Kiedy ostatnio słuchanie było tylko na niby i dlaczego? | 3 | nienaturalne zdanie po przeróbce na formę neutralną („słuchanie było tylko na niby”) | Przy jakim temacie tylko udajesz, że słuchasz? |
| truth-0017 | Czego mnie nauczyło bycie z tobą, choć o tym nie wiesz? | 2 | odwrócona perspektywa: „czego MNIE nauczyło bycie z TOBĄ” — odpowiadająca osoba ma mówić o cudzych odczuciach; zdanie nie ma sensu | Czego nauczyło cię bycie ze mną? |
| truth-0018 | Kiedy ostatnio poczucie docenienia było naprawdę mocne? | 3 | nienaturalne („poczucie docenienia było naprawdę mocne”) | Kiedy ostatnio ktoś naprawdę cię docenił? |
| truth-0022 | Czego nowego ostatnio o sobie wiesz? | 4 | nienaturalne („czego nowego o sobie wiesz”) | Co ostatnio odkrywasz w sobie? |
| truth-0023 | Kiedy ostatnio była w tobie prawdziwa duma? | 4 | nienaturalne („była w tobie prawdziwa duma”) | Co ostatnio napawa cię dumą? |
| truth-0039 | A czego zdecydowanie nie chcesz powtarzać? | 3 | zależy od poprzedniej karty („A czego…”) — losowana osobno nie ma kontekstu | Czego z domu rodzinnego nie chcesz powtarzać u nas? |
| truth-0053 | Jaki drobny gest daje ci poczucie, że jest miłość? | 4 | nienaturalne („poczucie, że jest miłość”) | Jaki drobny gest mówi ci najwięcej o miłości? |
| truth-0061 | Jakie marzenie czeka u ciebie na później? | 4 | mętne („czeka u ciebie na później”); bliskie truth-0006 | Co chcesz zacząć, zanim skończy się ten rok? |
| truth18-0001 | Kiedy ostatnio w ciągu dnia pojawiła się u ciebie taka myśl o mnie? | 3 | eufemizm („taka myśl”) — niejasne, o co chodzi; nie jest 18+ | Kiedy ostatnio w ciągu dnia myśl o seksie ze mną wybiła cię z rytmu? |
| truth18-0005 | Jakie miejsce w domu jest twoim zdaniem niedocenione? | 2 | nie wiadomo, o co pytanie („miejsce niedocenione”); poza kontekstem w ogóle nie brzmi jak 18+ | W jakim miejscu w domu chcesz się ze mną kochać, a jeszcze się nie zdarzyło? |
| truth18-0007 | Co mam robić częściej? | 4 | za ogólne („co mam robić częściej?”) | Co mam robić częściej w łóżku? |
| truth18-0008 | Jaki mój dotyk najbardziej cię uspokaja? | 4 | „uspokaja” — nie 18+, tylko czułość | Jaki mój dotyk najszybciej cię rozpala? |
| truth18-0010 | Jaki zapach kojarzy ci się z naszą bliskością? | 3 | duplikat dosłowny afterdark-0030 | Jaką fantazję chcesz mi zdradzić tylko szeptem? |
| twotruths-0014 | Temat: nasza znajomość | 4 | „nasza znajomość” — partner zna odpowiedzi, kłamstwo łatwo wykryć; gra bez sensu | Temat: najdziwniejsze prezenty |
| twotruths-0017 | Temat: pierwsze randki | 4 | duplikat znaczeniowy telepathy-0003 i dates-0006; jeśli o waszych randkach — partner zna prawdę | Temat: randki przed naszym związkiem |
| twotruths-0021 | Temat: moje szkolne lata | 4 | duplikat twotruths-0005 | Temat: moje dziwne nawyki |
| twotruths-0024 | Temat: moje ukryte talenty | 4 | duplikat twotruths-0008 | Temat: najgorsze prace i dorywcze zajęcia |
| whatwould-0021 | Druga połówka zapomina o ważnej dla ciebie dacie. Co robisz? :: Mówię wprost, że mi przykro / Udaję, że nic się nie stało / Przypominam z humorem / Czekam, aż przypomni sobie bez mnie ¦¦ Co by wam pomogło? | 2 | ta sama sytuacja co whatwould-0001 (identyczne pytanie, prawie te same opcje) | Druga połówka dostaje awans, który oznacza mniej wspólnego czasu. Co robisz? :: Cieszę się i szukamy rozwiązań / Mówię, że się boję / Proszę o czas do namysłu ¦¦ Jak dbacie o wspólny czas, gdy jest go mało? |
| whatwould-0024 | Dostajesz ofertę pracy marzeń w innym kraju. Co robisz? :: Rozmawiamy przed decyzją / Jadę na próbę / Odmawiam / Proponuję pracę zdalną ¦¦ Co jest dla was nienegocjowalne? | 4 | duplikat whatwould-0007 | Znajomi zapraszają was na dwa tygodnie wspólnych wakacji. Co robisz? :: Jadę z radością / Proponuję tydzień / Wolę wyjazd we dwoje ¦¦ Ile czasu ze znajomymi to dla was dużo? |
| who-0027 | Kto gorzej znosi przegraną w planszówkach, nawet z dzieckiem? ¦¦ Zagrajcie dziś w coś. | 4 | „nawet z dzieckiem” — dziwne założenie, nie każda para ma kontakt z dziećmi | Kto gorzej znosi przegraną w planszówkach? ¦¦ Zagrajcie dziś w coś. |
| who-0032 | Kto lepiej odnajdzie się na emeryturze? ¦¦ Jak wygląda wasz idealny wtorek za 40 lat? | 4 | emerytura — odległa i nudna dla 20–30-latków | Kto prędzej rzuciłby pracę dla pasji? ¦¦ Jaka to byłaby pasja? |
| who-0038 | Kto będzie bardziej na luzie w roli rodzica? ¦¦ Co chcecie przekazać dalej? | 4 | zakłada, że para chce mieć dzieci — wyklucza pary bez dzieci | Kto prędzej zorganizowałby znajomym imprezę-niespodziankę? ¦¦ Co by na niej było? |
| who-0039 | Kto szybciej wydaje ostatnie pieniądze z portfela na przekąski? ¦¦ Jaka przekąska jest waszą ulubioną? | 4 | zawiłe, nienaturalne sformułowanie | Kto częściej wydaje drobne na przekąski? ¦¦ Jaka przekąska jest waszą ulubioną? |
| who-0083 | Kto prędzej założyłby profil z kotami dla tysięcy obserwujących? ¦¦ Jak nazywałby się profil? | 4 | zawiłe; duplikat who-0181 | Kto prędzej zagada do obcej osoby w kolejce? ¦¦ O czym? |
| who-0092 | Kto pierwszy zaproponował wspólne mieszkanie albo nocowanie? ¦¦ Jak to było? | 4 | łączy dwie różne rzeczy („mieszkanie albo nocowanie”); duplikat who-0212 | Kto pierwszy został na noc? ¦¦ Jak to było? |
| who-0108 | Kto częściej myśli o przyszłości, a kto o teraz? ¦¦ Jak się uzupełniacie? | 2 | pytanie o dwie osoby naraz („a kto o teraz”) — w trybie wybiera się jedną osobę, odpowiedź niejednoznaczna | Kto częściej martwi się na zapas? ¦¦ Co wtedy pomaga? |
| who-0135 | Kto prędzej przegrałby z robotem w kamień-papier-nożyce? ¦¦ Zagrajcie raz. | 4 | wynik losowy — nie mówi nic o osobie | Kto prędzej przegrałby kłótnię z asystentem głosowym? ¦¦ Odegrajcie tę scenę. |
| whoright-0003 | Marta chce święta u swoich rodziców, Tomek chce u swoich. Trzeci rok z rzędu. :: Marta — jej rodzina jest dalej / Tomek — w zeszłym roku było u Marty ¦¦ Jak dzielicie święta? | 4 | niejasne: „trzeci rok z rzędu” — czego? argumenty nie odpowiadają sobie | Marta chce trzeci rok z rzędu spędzić święta u swoich rodziców. Tomek chce w tym roku u swoich. :: Marta — jej rodzice mieszkają sami / Tomek — trzy lata z rzędu to nie jest podział ¦¦ Jak dzielicie święta? |
| whoright-0016 | Ola zostawia naczynia „do namoczenia” na noc, Kasia zmywa od razu. :: Ola — namaczanie to metoda / Kasia — rano nikt nie chce tego widzieć ¦¦ Jak jest u was? | 4 | duplikat whoright-0001 | Kasia co wieczór przegląda telefon w łóżku, Ola chce zasypiać bez ekranów. :: Kasia — to jej sposób na wyciszenie / Ola — światło ekranu nie daje jej spać ¦¦ Jakie macie zasady w sypialni? |
| wouldrather-0007 | Co wolisz rano? :: Kawa / Herbata ¦¦ Kto komu dziś zrobi? | 4 | banalne; duplikat rapid-0001 | Co wolisz? :: Wspólne hobby / Osobne hobby ¦¦ Co robicie razem, a co osobno? |
| wouldrather-0069 | Co wolisz? :: Mieszkanie w centrum / Dom z ogrodem daleko ¦¦ A za dziesięć lat? | 4 | duplikat wouldrather-0044 | Co wolisz? :: Rok podróży z plecakiem / Rok budowania wymarzonego domu ¦¦ Co by wam to dało? |
| wouldrather-0071 | Co wolisz? :: Wcześnie spać i wcześnie wstać / Późno spać i późno wstać ¦¦ Jak się dogadujecie? | 4 | duplikat wouldrather-0023 | Co wolisz? :: Kłócić się rzadko, ale głośno / Często, ale cicho ¦¦ Jak to wygląda u was? |
| wouldrather-0073 | Co wolisz? :: Mówić tylko rymami przez dzień / Śpiewać każde zdanie przez godzinę ¦¦ Spróbujcie przez minutę. | 4 | duplikat wouldrather-0003 | Co wolisz? :: Mieszkać przy plaży / Mieszkać w środku lasu ¦¦ Gdzie byłoby wam lepiej? |
| wouldrather-0074 | Co wolisz? :: Mieć ogon / Mieć skrzydła wielkości dłoni ¦¦ Do czego by się przydały? | 4 | duplikat wouldrather-0008 | Co wolisz? :: Umieć rozmawiać ze zwierzętami / Znać wszystkie języki świata ¦¦ Do czego by się to przydało? |
| wouldrather-0078 | Co wolisz? :: Liścik pod poduszką / Wiadomość w środku dnia ¦¦ Kiedy następny? | 4 | duplikat wouldrather-0020 | Co wolisz? :: Wyjazd-niespodzianka jutro / Wymarzony wyjazd za rok ¦¦ Dokąd? |
