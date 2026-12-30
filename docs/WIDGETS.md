# Widżety natywne

Aplikacja ma 13 rodzajów widżetów. Ta sama lista rodzajów i rozmiarów jest w trzech miejscach, które muszą być zgodne:
`backend/app/routers/widgets.py` (`KINDS`), `mobile/native/ios-widget/Widgets.swift` (`Kind`) i
`mobile/native/android-widget/kotlin/WidgetData.kt` (`Kind`). Zgodność Androida sprawdza test JVM (`thirteenKindsWithDeepLinks`).

## Macierz dostępności

| Widżet | Free | iOS: ekran główny | iOS: blokada | Android | Głęboki link |
|---|---|---|---|---|---|
| Licznik dni | tak | S, M | okrągły, prostokątny | 2×1, skalowalny | `bezsciemy:///today` |
| Nastrój partnera | tak | S, M | okrągły, prostokątny | 2×1 | `/mood` |
| Pytanie dnia | tak | M, L | — | 4×2 | `/daily/question` |
| Serduszko (stuknij = reakcja) | Premium | S | okrągły, prostokątny | 1×1 | `/react` |
| Odliczanie | Premium | S, M | okrągły, prostokątny | 2×1 | `/us/calendar` |
| Seria | Premium | S | okrągły, prostokątny | 1×1 | `/us/stats` |
| Zdjęcie | Premium | S, M, L | — | 2×2 | `/us/timeline` |
| Liścik | Premium | S, M | — | 2×2 | `/us/letters?tab=note` |
| Bateria bliskości | Premium | S | okrągły, prostokątny | 1×1 | `/today` |
| Oczy | Premium | S, M | — | 2×1 | `/us/eyes` |
| Odległość (za zgodą obu) | Premium | S | okrągły, prostokątny | 2×1 | `/us/distance` |
| Wspomnienia „tego dnia” | Premium | M, L | — | 4×2 | `/us/timeline` |
| Wspólny rysunek | Premium | S, M, L | — | 2×2 | `/us/canvas` |

Free = 3 podstawowe widżety (limit z planu darmowego). Bez Premium widżet Premium pokazuje kłódkę i link do `/premium`;
serwer też odrzuca zapis takiego projektu (`402 premium_required`).

## Przepływ danych

1. Aplikacja pobiera `GET /widgets/snapshot`: jedna odpowiedź z danymi wszystkich widżetów. Odpowiedź partnera na pytanie dnia
   nigdy się w niej nie pojawia, tylko stan (`partner_answered`).
2. `src/lib/widgetBridge.ts` zapisuje dwa warianty: `home` (pełny) i `lock`. Gdy w ustawieniach włączono
   „Ukryj treści na blokadzie” (domyślnie włączone), wariant `lock` nie ma pytania, liściku, zdjęcia ani rysunku.
3. iOS: `UserDefaults(suiteName: "group.app.bezsciemy.shared")`, klucz `bz.widgets`, potem `WidgetCenter.reloadAllTimelines()`.
   Android: `SharedPreferences("bezsciemy.widgets")`, potem `GlanceAppWidget.updateAll()` dla każdego rodzaju.
4. Oś czasu iOS prosi o kolejną aktualizację po 30 min; Android `updatePeriodMillis = 30 min`. Kiedy widżet naprawdę się odświeży,
   decyduje system. Aplikacja pokazuje to w zakładce Widżety („Jak dodać?”).

## Budowanie

Plugin `mobile/plugins/withWidgets.js` robi przy `npx expo prebuild`:

- iOS: App Group w entitlements, kopiuje `native/ios-widget` (rozszerzenie) i `native/ios-app` (moduł mostu `BezSciemyWidgets`).
  Cel rozszerzenia WidgetKit trzeba dodać przez `@bacons/apple-targets` albo ręcznie w Xcode (Widget Extension „BezSciemyWidget”,
  ta sama App Group, czcionki Bricolage Grotesque i Inter w Copy Bundle Resources). Wymaga Maca z Xcode.
- Android: 13 receiverów w manifeście, `res/xml/widget_*_info.xml`, źródła Kotlin, Glance i Compose w Gradle,
  rejestracja `BezSciemyWidgetsPackage` w `MainApplication`.

Tłumaczenia widżetów generuje skrypt ze słowników aplikacji:

```bash
cd mobile && python3 e2e/gen_native_strings.py
```

## Testy

| Co | Polecenie | Stan |
|---|---|---|
| Warstwa danych Androida (13 rodzajów, Premium, wariant blokady, brak migawki) | `cd mobile/native/android-widget/jvm-test && gradle test` | 6/6 zaliczonych (JVM) |
| Kompilacja widżetów Glance i modułu mostu | `cd mobile/native/android-widget/compile-check && ANDROID_HOME=… gradle compileDebugKotlin` | kompiluje się |
| Prebuild Androida z pluginem | `cd mobile && npx expo prebuild --platform android --no-install --clean` | manifest, gradle, MainApplication sprawdzone |
| Podgląd w aplikacji (ten sam układ) | `node e2e/tour.cjs <dir> /widgets` | działa w przeglądarce |
| Swift / WidgetKit | wymaga Xcode | nie skompilowano: brak Maca w tym środowisku |
| Widżet na fizycznym telefonie | wymaga urządzenia | nie testowano |
