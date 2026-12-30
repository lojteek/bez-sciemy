# Bez Ściemy

Aplikacja dla par: szybkie gry („Kto z nas?”, „Znasz mnie?” i inne), bliskość na co dzień (nastroje, reakcje,
Love Touch, pytanie dnia), widżety i wspólna przestrzeń „My”. Specyfikacja: `docs/SPEC.md`, wzory: `docs/design/`.
Stan prac: `PLAN.md` (wymagania z ID i testami) i `PROGRESS.md` (wyniki, blokery, następny krok).

| Katalog | Zawartość |
|---|---|
| `backend/` | FastAPI, SQLAlchemy 2 (async), Alembic, Redis (szyna zdarzeń), WebSocket, kolejka zadań w Postgresie, prywatny S3 |
| `mobile/` | Expo (React Native, TypeScript strict, Expo Router), Reanimated, SVG; widżety natywne w `mobile/native/` |
| `content/` | Treść kart (`src/*.txt`), walidator i import (`tools/build.py`), raport pokrycia `COVERAGE.md` |
| `docs/` | Specyfikacja, wzory, `WIDGETS.md`, `STORE.md` |

## Wymagania

- Python 3.13 i [uv](https://docs.astral.sh/uv/), PostgreSQL 16, Redis 7 (opcjonalnie: bez Redisa szyna działa w pamięci procesu)
- Node.js 22+ i npm
- Do buildów natywnych: Xcode 16+ (iOS), Android Studio / Android SDK 35 (Android)
- Albo Docker z Compose (backend + baza + Redis + MinIO jednym poleceniem)

## Szybki start: Docker

```bash
docker compose up --build
```

API: http://localhost:8000 (dokumentacja: http://localhost:8000/docs), konsola MinIO: http://localhost:9001.
Compose używa wyłącznie danych demo i `backend/.env.example`.

## Szybki start: bez Dockera

Backend:

```bash
cd backend
cp .env.example .env
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:app --reload --port 8000
```

Worker (przypomnienia, kapsuły czasu, sprzątanie wg retencji) w drugim terminalu:

```bash
cd backend && uv run python -m app.worker
```

Treść kart (po każdej zmianie w `content/src`):

```bash
python3 content/tools/build.py
```

Aplikacja w przeglądarce (najszybszy podgląd, bez urządzenia):

```bash
cd mobile
npm install
EXPO_PUBLIC_API_URL=http://localhost:8000 npx expo start --web
```

Na telefonie potrzebny jest development build (moduły natywne: widżety, haptyka, audio):

```bash
cd mobile && npx expo run:ios
```

```bash
cd mobile && npx expo run:android
```

## Konta demo

Dane demo są oddzielone od produkcji: konta mają `is_demo=true`, adresy w domenie `.invalid`, a `BZ_ENV=prod`
wyłącza demo i sandbox zakupów (bez `BZ_ENV` serwer działa jako produkcja i nie wystartuje z sekretami deweloperskimi). Logowanie demo (Wojtek i Ola to sparowana para, Tester jest sam):

```bash
curl -s -X POST localhost:8000/auth/demo -H 'content-type: application/json' -d '{"who":"wojtek"}'
```

W aplikacji (build deweloperski): ekran logowania › sekcja kont demo › Wojtek, Ola albo Tester.

## Klucze i adaptery deweloperskie

Bez kluczy wszystko działa na lokalnych adapterach. Nic nie jest wysyłane na zewnątrz.

| Usługa | Bez klucza (dev) | Z kluczem (produkcja) |
|---|---|---|
| Logowanie e-mail | kod OTP w odpowiedzi API (`dev_code`) | SMTP (`BZ_EMAIL_BACKEND=smtp`, `BZ_SMTP_*`); bez niego przycisk e-mail jest ukryty |
| Apple / Google | token `dev:<sub>:<email>` | `BZ_APPLE_CLIENT_ID`, `BZ_GOOGLE_CLIENT_IDS` |
| Push | log bez treści (`BZ_PUSH_BACKEND=log`) | Expo Push (`BZ_PUSH_BACKEND=expo`), APNs/FCM w EAS |
| Zakupy | paragony `sandbox:<produkt>:<tx>[:expired]` | `BZ_PURCHASES_BACKEND=stores`: JWS StoreKit 2 + Google Play Developer API, powiadomienia sklepów (`docs/STORE.md`) |
| Pliki | lokalny katalog i podpisane URL-e HMAC | prywatny bucket S3 (`BZ_STORAGE_BACKEND=s3`) |

## Testy

```bash
cd backend && uv run pytest -q && uv run ruff check .
```

```bash
cd backend && BZ_SIM=1000 uv run pytest tests/test_simulation.py -q -s
```

```bash
cd mobile && npx tsc --noEmit && npx expo lint && npm test
```

```bash
python3 content/tools/build.py --check
```

E2E w przeglądarce, dwa konteksty (Wojtek i Ola). Wymaga działającego API na :8000 i wyeksportowanej aplikacji:

```bash
cd mobile && EXPO_PUBLIC_API_URL=http://localhost:8000 npx expo export --platform web --output-dir dist
```

```bash
cd mobile && node e2e/serve.cjs
```

```bash
cd mobile && node e2e/duo.cjs who /tmp/shots && node e2e/touch.cjs /tmp/shots
```

Przegląd ekranów ze zrzutami: `node e2e/tour.cjs <katalog> / /games /widgets /us`.

Widżety natywne (warstwa danych Androida na JVM; szczegóły w `docs/WIDGETS.md`):

```bash
cd mobile/native/android-widget/jvm-test && gradle test
```

## Bezpieczeństwo i prywatność (skrót)

- Odpowiedź drugiej osoby nie trafia do klienta przed odkryciem rundy: ani w API, ani w zdarzeniach WS, pushach czy logach.
- Treść push jest ogólna („Masz nową wiadomość”), bez cudzych odpowiedzi; na blokadzie można ukryć prywatne treści widżetów.
- Match pragnień ujawnia tylko wzajemne „tak”. Odległość wymaga osobnej, odwoływalnej zgody obu osób, bez historii i dokładnej pozycji.
- Eksport danych domyślnie bez prywatnych odpowiedzi i zdjęć. Usunięcie konta kończy parę i usuwa pliki.
- Love Touch przesyła tylko znormalizowaną pozycję palca, bez biometrii. Mikrofon działa tylko podczas nagrywania.

## Czego nie robimy w repozytorium

Nie publikujemy w sklepach, nie wysyłamy prawdziwych zaproszeń ani pushy i nie wdrażamy na produkcję.
Kroki publikacji opisuje `docs/STORE.md`.
