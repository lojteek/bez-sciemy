# Sklepy, push i podpisywanie

Ten dokument opisuje kroki, które wymagają kont deweloperskich, kluczy albo urządzeń. W repozytorium żaden z nich
nie został wykonany: nic nie zostało opublikowane, nie kupiono subskrypcji i nie wysłano prawdziwych powiadomień.

## Identyfikatory

| Co | Wartość |
|---|---|
| iOS bundle ID | `app.bezsciemy.ios` |
| Rozszerzenie widżetów iOS | `app.bezsciemy.ios.widgets` |
| App Group | `group.app.bezsciemy.shared` |
| Android package | `app.bezsciemy.android` |
| Schemat linków | `bezsciemy://`, uniwersalne linki `https://bezsciemy.app/p/…` |

Identyfikatory są nowe i nie mają związku z innymi aplikacjami. Nie współdzielimy kluczy ani danych z innymi projektami.

## Produkty (subskrypcje i zakup jednorazowy)

| ID produktu | Typ | Cena proponowana (PL) |
|---|---|---|
| `premium_month` | subskrypcja automatycznie odnawiana, 1 miesiąc | 19,99 zł |
| `premium_year` | subskrypcja automatycznie odnawiana, 1 rok | 89,99 zł |
| `premium_life` | zakup jednorazowy (non-consumable) | 179,99 zł |
| `cosmetic_<id>` | zakup jednorazowy kosmetyku (np. `cosmetic_wall_stars`; w bazie `cosmetic:wall_stars`) | wg sklepu |

Cenę w aplikacji zawsze pokazujemy ze sklepu (StoreKit / Play Billing), a nie z tej tabeli.
App Store Connect: obie subskrypcje w jednej grupie, żeby zmiana planu działała jako upgrade/downgrade.

Zasada „jedna osoba płaci, korzystacie oboje”: uprawnienie należy do kupującego (`entitlements.user_id`).
Partner ma Premium, dopóki jest w parze z kupującym. Po rozłączeniu kupujący zachowuje Premium.
Paragon przypisany do jednej osoby nie zadziała na innym koncie (`409 receipt_owned_by_other`).

## Weryfikacja zakupów po stronie serwera

Uprawnienie przyznaje wyłącznie serwer. Adapter wybiera `BZ_PURCHASES_BACKEND`:

- `sandbox` — tylko dev/test (paragony `sandbox:<produkt>:<tx>[:expired]`); w produkcji serwer nie wystartuje z tym ustawieniem.
- `stores` — produkcja (`backend/app/adapters/purchases.py`, `appstore.py`, `play.py`).

**iOS (StoreKit 2).** Aplikacja (`mobile/src/api/store.ts`, expo-iap) wysyła `Purchase.purchaseToken`, czyli podpisany JWS
transakcji. Serwer sprawdza łańcuch `x5c`: liść → pośredni → zaszyty **Apple Root CA - G3**
(`backend/app/adapters/certs/AppleRootCA-G3.cer`, SHA-256 `63:34:3A:BF:…:3E:91:79`, sprawdzany przy wczytaniu),
ważność certyfikatów, znaczniki OID Apple (`1.2.840.113635.100.6.11.1` i `…6.2.1`) i podpis ES256, potem `bundleId`
(`BZ_APPSTORE_BUNDLE_ID`), środowisko (`BZ_APPSTORE_ENVIRONMENTS`, domyślnie `Production,Sandbox` — recenzja Apple i
TestFlight kupują w Sandbox) oraz `appAccountToken` = id konta, które kupiło. Nie jest potrzebny klucz `.p8`.
Powiadomienia: **App Store Server Notifications V2** → `POST /premium/notifications/apple` (URL w App Store Connect,
produkcja i sandbox). Stan liczony z podpisanej transakcji i informacji o odnowieniu: `revocationDate` → zwrot,
`autoRenewStatus=0` → anulowane do końca okresu, `expiresDate` (z okresem łaski) → wygaśnięcie.

**Android (Play Billing).** Aplikacja wysyła `purchaseToken` i `product_id`, a przy zakupie przekazuje
`obfuscatedAccountId` = id konta. Serwer pyta Google Play Developer API (`purchases.subscriptionsv2.get`,
`purchases.products.get`) kontem usługi (`BZ_PLAY_SERVICE_ACCOUNT_JSON`: treść JSON lub ścieżka; w Play Console
uprawnienia „Wyświetlanie danych finansowych” i „Zarządzanie zamówieniami”), potwierdza zakup (`:acknowledge`, inaczej
Google zwraca pieniądze po 3 dniach), obsługuje zmianę planu (`linkedPurchaseToken`) i płatności oczekujące (odrzucone do czasu
zapłaty). Powiadomienia: **Real-time Developer Notifications** → temat Pub/Sub → subskrypcja **push** na
`POST /premium/notifications/google` z uwierzytelnianiem OIDC; serwer sprawdza podpis Google, `aud`
(`BZ_PLAY_PUBSUB_AUDIENCE`) i konto usługi (`BZ_PLAY_PUBSUB_EMAIL`). Treść powiadomienia to tylko sygnał — stan zawsze
pobieramy z API.

Przywracanie: `getAvailablePurchases()` w aplikacji → `POST /premium/restore` (do 50 zakupów, każdy weryfikowany osobno).
Transakcję kończymy (`finishTransaction`) dopiero po odpowiedzi serwera, więc zakup przerwany zamknięciem aplikacji lub brakiem
internetu sklep dostarczy ponownie przy następnym starcie (nasłuch startuje po zalogowaniu w `_layout.tsx`).
`POST /premium/webhook` (symulacja zdarzeń) działa tylko z adapterem sandbox poza produkcją.

Testy: `backend/tests/test_stores.py` — lokalnie wygenerowany łańcuch z tymi samymi rozszerzeniami co Apple (root podmieniony
w teście; z prawdziwym rootem ten łańcuch jest odrzucany), podrobione i zmienione JWS, atrapa HTTP Google Play (konto usługi,
potwierdzanie, oczekujące płatności, zmiana planu, zwrot), token OIDC Pub/Sub.
**Nie sprawdzono z prawdziwym sklepem** — wymaga kont testowych (Sandbox Apple ID, licencjonowani testerzy Play), produktów
utworzonych w App Store Connect / Play Console i buildu natywnego na urządzeniu.

## Push

Backend wysyła tylko ogólną treść z kategorią (`app/adapters/push.py`, `SAFE_TEXT`). Nie wysyła cudzych odpowiedzi,
nazw kart ani treści listów. Ustawienia osoby (cisza nocna, wyciszone kategorie) są sprawdzane przed wysłaniem.

1. EAS: `npx eas credentials` › klucz APNs (Apple Developer › Keys › Apple Push Notifications service) i FCM v1
   (Firebase › Project settings › Service accounts).
2. Backend: `BZ_PUSH_BACKEND=expo`. Tokeny Expo Push trafiają do `PATCH /me {push_token}` po zgodzie osoby.
3. Test na urządzeniu: włączyć powiadomienia, wysłać reakcję z drugiego konta, sprawdzić treść na blokadzie.

## Podpisywanie i buildy

iOS (wymaga Maca z Xcode i konta Apple Developer):

```bash
cd mobile && npx eas build --platform ios --profile preview
```

- Certyfikat dystrybucyjny i profile dla aplikacji oraz rozszerzenia widżetów zarządza EAS (`eas credentials`).
- Capability: App Groups (`group.app.bezsciemy.shared`) w aplikacji i w rozszerzeniu, Push Notifications, Sign in with Apple.
- Cel rozszerzenia WidgetKit: patrz `docs/WIDGETS.md`.

Android:

```bash
cd mobile && npx eas build --platform android --profile preview
```

- Klucz uploadu generuje i przechowuje EAS. Play App Signing włączony w Play Console.
- Lokalny build debug: `npx expo prebuild --platform android && cd android && ./gradlew assembleDebug`
  (wymaga Android SDK 35 i dostępu do Maven Central).

## Lista przed publikacją (nie wykonano)

- [ ] Polityka prywatności i regulamin pod stałym adresem, link w aplikacji i w sklepach
- [ ] Ankieta prywatności App Store (dane: e-mail, zdjęcia, przybliżona lokalizacja tylko za zgodą) i Data safety w Play
- [ ] Oznaczenie wiekowe: treści 18+ ukryte za osobną zgodą dorosłych osób — kwestionariusz w obu sklepach
- [ ] Zrzuty ekranu i opisy w 6 językach (PL, EN, DE, ES, PT, FR)
- [ ] Testy na fizycznych urządzeniach: widżety, push, zakupy, Love Touch (haptyka), nagrywanie głosu
- [ ] Review: konto demo dla recenzentów (osobne od kont deweloperskich), opis funkcji wymagających drugiej osoby
- [ ] Termin: start 14 lutego 2027 — recenzja Apple zwykle trwa 1–3 dni, wysyłka najpóźniej na początku lutego
