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
| `cosmetic:<id>` | zakup jednorazowy kosmetyku (np. `cosmetic:wall_stars`) | wg sklepu |

Cenę w aplikacji zawsze pokazujemy ze sklepu (StoreKit / Play Billing), a nie z tej tabeli.
App Store Connect: obie subskrypcje w jednej grupie, żeby zmiana planu działała jako upgrade/downgrade.

Zasada „jedna osoba płaci, korzystacie oboje”: uprawnienie należy do kupującego (`entitlements.user_id`).
Partner ma Premium, dopóki jest w parze z kupującym. Po rozłączeniu kupujący zachowuje Premium.
Paragon przypisany do jednej osoby nie zadziała na innym koncie (`409 receipt_owned_by_other`).

## Weryfikacja zakupów po stronie serwera

Stan obecny: działa adapter `sandbox` (paragony `sandbox:<produkt>:<tx>[:expired]`), z testami zakupu, anulowania,
zwrotu, wygaśnięcia, przywrócenia i rozłączenia (`backend/tests/test_premium.py`). Adapter `stores` zwraca
`503 store_not_configured`, dopóki nie zostanie dopisany i nie dostanie kluczy:

1. **App Store Server API**: klucz In-App Purchase (`.p8`), Key ID, Issuer ID (`BZ_APPSTORE_ISSUER_ID`).
   Weryfikacja `signedTransactionInfo` (JWS z łańcuchem certyfikatów Apple) i App Store Server Notifications V2
   na `POST /premium/webhook` (zdarzenia: DID_RENEW, DID_CHANGE_RENEWAL_STATUS, REFUND, EXPIRED, REVOKE).
2. **Google Play Developer API**: konto usługi z uprawnieniem do finansów (`BZ_PLAY_SERVICE_ACCOUNT_JSON`),
   `purchases.subscriptionsv2.get` i `purchases.products.get`, Real-time Developer Notifications (Pub/Sub) przekazywane na webhook.
3. W aplikacji: zamienić paragon sandbox w `mobile/src/app/premium.tsx` na StoreKit 2 / Play Billing
   (np. `react-native-iap`) i ustawić `extra.purchases = "store"` w `app.json`, żeby ukryć oznaczenie sandbox.

Testy w sandboxach sklepów: konto testowe App Store (Sandbox Apple ID) i licencjonowani testerzy w Play Console.
Bez nich nie da się potwierdzić zakupów na urządzeniu.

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
