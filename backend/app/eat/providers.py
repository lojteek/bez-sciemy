"""Warstwa RestaurantProvider — zmiana dostawcy bez przebudowy aplikacji.

GooglePlacesProvider: Places API (New), klucz tylko na serwerze, maski pól (płacimy za najniższe potrzebne SKU),
liczniki wywołań (api_usage) i globalny bezpiecznik dzienny. Bez scrapowania.
FixtureProvider: lokale DEMONSTRACYJNE (wyraźnie oznaczone `demo`), tylko poza produkcją, bez zdjęć.
"""
import hashlib
import math
import uuid
from dataclasses import asdict, dataclass, field
from datetime import date

import httpx
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import get_settings
from ..models import ApiUsage

CUISINES = ("polish", "italian", "american", "asian", "japanese", "thai", "mexican", "indian", "turkish", "georgian", "greek",
            "chinese", "sushi", "pizza", "burger", "kebab", "steak", "seafood", "vegetarian", "vegan", "dessert", "cafe",
            "fast_food")
# kuchnia → (zapytanie tekstowe, typ Places API (New) lub None)
G_QUERY = {
    "polish": ("polish restaurant", None), "italian": ("italian restaurant", "italian_restaurant"),
    "american": ("american restaurant", "american_restaurant"), "asian": ("asian restaurant", "asian_restaurant"),
    "japanese": ("japanese restaurant", "japanese_restaurant"), "thai": ("thai restaurant", "thai_restaurant"),
    "mexican": ("mexican restaurant", "mexican_restaurant"), "indian": ("indian restaurant", "indian_restaurant"),
    "turkish": ("turkish restaurant", "turkish_restaurant"), "georgian": ("georgian restaurant", None),
    "greek": ("greek restaurant", "greek_restaurant"), "chinese": ("chinese restaurant", "chinese_restaurant"),
    "sushi": ("sushi", "sushi_restaurant"), "pizza": ("pizza", "pizza_restaurant"), "burger": ("burger", "hamburger_restaurant"),
    "kebab": ("kebab", None), "steak": ("steak house", "steak_house"), "seafood": ("seafood restaurant", "seafood_restaurant"),
    "vegetarian": ("vegetarian restaurant", "vegetarian_restaurant"), "vegan": ("vegan restaurant", "vegan_restaurant"),
    "dessert": ("desserts", "dessert_shop"), "cafe": ("cafe", "cafe"), "fast_food": ("fast food", "fast_food_restaurant"),
}
TYPE_TO_CUISINE = {t: k for k, (_, t) in G_QUERY.items() if t}
TYPE_TO_CUISINE.update({"coffee_shop": "cafe", "ramen_restaurant": "japanese", "korean_restaurant": "asian",
                        "vietnamese_restaurant": "asian", "indonesian_restaurant": "asian", "ice_cream_shop": "dessert",
                        "bakery": "dessert", "mediterranean_restaurant": "greek", "middle_eastern_restaurant": "turkish",
                        "lebanese_restaurant": "turkish", "barbecue_restaurant": "steak", "sandwich_shop": "fast_food"})
PRICE = {"PRICE_LEVEL_FREE": 0, "PRICE_LEVEL_INEXPENSIVE": 1, "PRICE_LEVEL_MODERATE": 2, "PRICE_LEVEL_EXPENSIVE": 3,
         "PRICE_LEVEL_VERY_EXPENSIVE": 4}


@dataclass
class Place:
    id: str
    name: str
    lat: float
    lng: float
    cuisine: str = ""
    address: str = ""
    rating: float | None = None
    reviews: int = 0
    price_level: int | None = None  # 1–4 (orientacyjny poziom cenowy dostawcy)
    price_range: dict | None = None  # {"from": 40, "to": 60, "currency": "PLN"} — tylko gdy dostawca podaje
    open_now: bool | None = None
    hours: list[str] = field(default_factory=list)
    periods: list[dict] = field(default_factory=list)
    website: str | None = None
    phone: str | None = None
    maps_url: str | None = None
    reservation_url: str | None = None  # wyłącznie prawdziwy link od dostawcy (Google go nie udostępnia)
    photos: list[dict] = field(default_factory=list)  # [{"ref", "authors": [{"name", "uri"}]}]
    reservable: bool | None = None
    outdoor: bool | None = None
    delivery: bool | None = None
    takeout: bool | None = None
    vegetarian: bool | None = None
    wheelchair: bool | None = None
    demo: bool = False
    source: str = ""

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass
class Area:
    lat: float
    lng: float
    label: str
    radius_m: int = 5000
    viewport: dict | None = None  # {"low": {lat,lng}, "high": {lat,lng}}


class ProviderError(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


def haversine_m(a: tuple[float, float], b: tuple[float, float]) -> float:
    la1, lo1, la2, lo2 = map(math.radians, (*a, *b))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(h))


async def count_call(db: AsyncSession, provider: str, sku: str) -> None:
    """Monitoring kosztów (api_usage: dzień × SKU) + globalny bezpiecznik dzienny → ProviderError('quota')."""
    from sqlalchemy import func, select

    total = (await db.execute(select(func.coalesce(func.sum(ApiUsage.calls), 0)).where(
        ApiUsage.day == date.today(), ApiUsage.provider == provider))).scalar_one()
    if total >= get_settings().places_daily_call_cap:
        raise ProviderError("quota")
    stmt = insert(ApiUsage).values(id=uuid.uuid4(), day=date.today(), provider=provider, sku=sku, calls=1)
    await db.execute(stmt.on_conflict_do_update(index_elements=["day", "provider", "sku"], set_={"calls": ApiUsage.calls + 1}))


class RestaurantProvider:
    name = "base"
    persist_geo = False  # czy wolno trwale zapisać współrzędne lokalu (Google: max 30 dni)
    attribution = ""

    async def search(self, db: AsyncSession, area: Area, query: str, cuisine: str | None, opts: dict,
                     page_token: str | None) -> tuple[list[Place], str | None]:
        raise NotImplementedError

    async def details(self, db: AsyncSession, place_id: str, lang: str) -> Place | None:
        raise NotImplementedError

    async def photo_url(self, db: AsyncSession, ref: str, max_w: int) -> str | None:
        return None

    async def geocode(self, db: AsyncSession, query: str, lang: str) -> Area | None:
        raise NotImplementedError


# ---------------- Google Places API (New) ----------------
G = "https://places.googleapis.com/v1"
SEARCH_FIELDS = ("places.id,places.displayName,places.primaryType,places.types,places.location,places.shortFormattedAddress,"
                 "places.rating,places.userRatingCount,places.priceLevel,places.priceRange,places.currentOpeningHours.openNow,"
                 "places.photos,places.googleMapsUri,places.businessStatus,nextPageToken")
ATMOSPHERE_FIELDS = ",places.reservable,places.outdoorSeating,places.delivery,places.takeout,places.servesVegetarianFood"
HOURS_FIELDS = ",places.regularOpeningHours"
ACCESS_FIELDS = ",places.accessibilityOptions"
DETAIL_FIELDS = ("id,displayName,primaryType,types,location,formattedAddress,rating,userRatingCount,priceLevel,priceRange,"
                 "currentOpeningHours,regularOpeningHours,websiteUri,nationalPhoneNumber,internationalPhoneNumber,googleMapsUri,"
                 "photos,reservable,outdoorSeating,delivery,takeout,servesVegetarianFood,accessibilityOptions")


def _g_place(p: dict) -> Place:
    types = p.get("types") or []
    cuisine = TYPE_TO_CUISINE.get(p.get("primaryType") or "") or next((TYPE_TO_CUISINE[t] for t in types if t in TYPE_TO_CUISINE), "")
    pr = p.get("priceRange") or {}
    price_range = None
    if pr.get("startPrice"):
        price_range = {"from": int(pr["startPrice"].get("units", 0)), "to": int((pr.get("endPrice") or {}).get("units", 0)) or None,
                       "currency": pr["startPrice"].get("currencyCode", "")}
    hours = (p.get("regularOpeningHours") or {})
    acc = p.get("accessibilityOptions") or {}
    return Place(
        id=p["id"], name=(p.get("displayName") or {}).get("text", ""), lat=p["location"]["latitude"], lng=p["location"]["longitude"],
        cuisine=cuisine, address=p.get("shortFormattedAddress") or p.get("formattedAddress") or "", rating=p.get("rating"),
        reviews=int(p.get("userRatingCount") or 0), price_level=PRICE.get(p.get("priceLevel") or ""), price_range=price_range,
        open_now=(p.get("currentOpeningHours") or {}).get("openNow"), hours=hours.get("weekdayDescriptions") or [],
        periods=hours.get("periods") or [], website=p.get("websiteUri"),
        phone=p.get("internationalPhoneNumber") or p.get("nationalPhoneNumber"), maps_url=p.get("googleMapsUri"),
        photos=[{"ref": ph["name"], "authors": [{"name": a.get("displayName", ""), "uri": a.get("uri")}
                                                for a in ph.get("authorAttributions", [])]} for ph in (p.get("photos") or [])[:6]],
        reservable=p.get("reservable"), outdoor=p.get("outdoorSeating"), delivery=p.get("delivery"), takeout=p.get("takeout"),
        vegetarian=p.get("servesVegetarianFood"), wheelchair=acc.get("wheelchairAccessibleEntrance"), source="google")


class GooglePlacesProvider(RestaurantProvider):
    name = "google"
    attribution = "Google Maps"

    def __init__(self, key: str, client: httpx.AsyncClient | None = None):
        self.key = key
        self.client = client or httpx.AsyncClient(timeout=8)

    async def _call(self, db, sku: str, method: str, url: str, fields: str, **kw) -> dict:
        await count_call(db, self.name, sku)
        try:
            r = await self.client.request(method, url, headers={"X-Goog-Api-Key": self.key, "X-Goog-FieldMask": fields}, **kw)
        except httpx.HTTPError as e:
            raise ProviderError("unavailable") from e
        if r.status_code == 429:
            raise ProviderError("rate_limited")
        if r.status_code >= 500:
            raise ProviderError("unavailable")
        if r.status_code >= 400:
            raise ProviderError("bad_request")
        return r.json()

    async def search(self, db, area, query, cuisine, opts, page_token):
        body: dict = {"textQuery": query, "pageSize": 20, "languageCode": opts.get("lang", "en")}
        if area.viewport:
            body["locationRestriction"] = {"rectangle": area.viewport}
        else:
            body["locationBias"] = {"circle": {"center": {"latitude": area.lat, "longitude": area.lng},
                                               "radius": float(min(50000, area.radius_m))}}
        t = G_QUERY.get(cuisine or "", (None, None))[1]
        if t:
            body["includedType"] = t
        if opts.get("min_rating"):
            body["minRating"] = math.floor(opts["min_rating"] * 2) / 2  # API przyjmuje kroki 0.5; resztę filtrujemy sami
        if opts.get("open_now"):
            body["openNow"] = True
        if opts.get("price_levels"):
            body["priceLevels"] = [k for k, v in PRICE.items() if v in opts["price_levels"]]
        if page_token:
            body["pageToken"] = page_token
        fields = SEARCH_FIELDS
        sku = "search_enterprise"
        if opts.get("atmosphere"):
            fields += ATMOSPHERE_FIELDS
            sku = "search_enterprise_atmosphere"
        if opts.get("hours"):
            fields += HOURS_FIELDS
        if opts.get("wheelchair"):
            fields += ACCESS_FIELDS
        data = await self._call(db, sku, "POST", f"{G}/places:searchText", fields, json=body)
        out = [_g_place(p) for p in data.get("places", []) if p.get("businessStatus", "OPERATIONAL") == "OPERATIONAL" and p.get("location")]
        return out, data.get("nextPageToken")

    async def details(self, db, place_id, lang):
        data = await self._call(db, "details_enterprise_atmosphere", "GET", f"{G}/places/{place_id}", DETAIL_FIELDS,
                                params={"languageCode": lang})
        return _g_place(data) if data.get("id") else None

    async def photo_url(self, db, ref, max_w):
        if not ref.startswith("places/") or "/photos/" not in ref:
            return None
        data = await self._call(db, "photo", "GET", f"{G}/{ref}/media", "", params={"maxWidthPx": max_w, "skipHttpRedirect": "true"})
        return data.get("photoUri")

    async def geocode(self, db, query, lang):
        data = await self._call(db, "geocode_text_pro", "POST", f"{G}/places:searchText",
                                "places.id,places.displayName,places.formattedAddress,places.location,places.viewport",
                                json={"textQuery": query, "pageSize": 1, "languageCode": lang})
        ps = data.get("places") or []
        if not ps:
            return None
        p = ps[0]
        vp = p.get("viewport")
        radius = 5000
        if vp:
            radius = int(haversine_m((vp["low"]["latitude"], vp["low"]["longitude"]), (vp["high"]["latitude"], vp["high"]["longitude"])) / 2)
        return Area(p["location"]["latitude"], p["location"]["longitude"], p.get("formattedAddress") or (p.get("displayName") or {}).get("text", query),
                    radius_m=max(1000, radius), viewport=vp)


# ---------------- dane demonstracyjne (dev/test) ----------------
CITIES = {
    "warszawa": (52.2297, 21.0122, 9000), "warsaw": (52.2297, 21.0122, 9000), "kraków": (50.0647, 19.945, 7000),
    "krakow": (50.0647, 19.945, 7000), "gdańsk": (54.352, 18.6466, 7000), "gdansk": (54.352, 18.6466, 7000),
    "wrocław": (51.1079, 17.0385, 7000), "wroclaw": (51.1079, 17.0385, 7000), "poznań": (52.4064, 16.9252, 6000),
    "poznan": (52.4064, 16.9252, 6000), "łódź": (51.7592, 19.456, 6000), "lodz": (51.7592, 19.456, 6000),
    "berlin": (52.52, 13.405, 12000), "madrid": (40.4168, -3.7038, 10000), "lisboa": (38.7223, -9.1393, 7000),
    "lisbon": (38.7223, -9.1393, 7000), "paris": (48.8566, 2.3522, 9000), "london": (51.5072, -0.1276, 14000),
    "new york": (40.7128, -74.006, 14000),
}
DEMO_STYLE = ("Bistro", "Kuchnia", "Lokal", "Stół", "Bar", "Przystań", "Dom", "Ogród")


class FixtureProvider(RestaurantProvider):
    """Deterministyczne lokale demo wokół wskazanego punktu. Każdy ma `demo=True` i nazwę „Demo · …”."""

    name = "fixture"
    persist_geo = True
    attribution = "demo"

    def __init__(self, per_query: int = 45):
        self.per_query = per_query
        self.calls = 0
        self.fail: str | None = None  # testy: symulacja awarii dostawcy

    async def search(self, db, area, query, cuisine, opts, page_token):
        self.calls += 1
        if self.fail:
            raise ProviderError(self.fail)
        start = int(page_token or 0)
        seed = f"{round(area.lat, 2)}:{round(area.lng, 2)}:{cuisine or query}"
        out = []
        for i in range(start, min(start + 20, self.per_query)):
            h = hashlib.sha256(f"{seed}:{i}".encode()).digest()
            ang, dist = h[0] / 255 * 2 * math.pi, (h[1] / 255) ** 0.7 * min(area.radius_m, 20000)
            lat = area.lat + dist * math.cos(ang) / 111_320
            lng = area.lng + dist * math.sin(ang) / (111_320 * max(0.2, math.cos(math.radians(area.lat))))
            cu = cuisine or CUISINES[h[2] % len(CUISINES)]
            reviews = [2, 3, 12, 25, 60, 140, 380, 900, 2200][h[3] % 9]
            rating = round(3.2 + (h[4] / 255) * 1.8, 1)
            chain = h[9] % 9 == 0
            name = f"Demo · {'Sieć Demo' if chain else DEMO_STYLE[h[5] % len(DEMO_STYLE)]} {cu.replace('_', ' ')} {'' if chain else i + 1}".strip()
            out.append(Place(
                id=f"demo:{hashlib.sha1(f'{seed}:{i}'.encode()).hexdigest()[:16]}", name=name, lat=lat, lng=lng, cuisine=cu,
                address=f"Demo, {area.label}", rating=rating, reviews=reviews, price_level=1 + h[6] % 4, open_now=h[7] % 5 != 0,
                hours=["Pn–Nd: 12:00–22:00"], periods=[{"open": {"day": d, "hour": 12, "minute": 0}, "close": {"day": d, "hour": 22, "minute": 0}}
                                                       for d in range(7)],
                reservable=h[8] % 2 == 0, outdoor=h[8] % 3 == 0, delivery=h[10] % 2 == 0, takeout=h[10] % 3 != 0,
                vegetarian=cu in ("vegetarian", "vegan") or h[11] % 2 == 0, wheelchair=h[11] % 3 != 0, demo=True, source="fixture"))
        nxt = start + 20
        return out, (str(nxt) if nxt < self.per_query else None)

    async def details(self, db, place_id, lang):
        return None  # dane kart demo są kompletne w puli

    async def geocode(self, db, query, lang):
        q = query.strip().lower()
        try:
            lat_s, lng_s = q.split(",")
            return Area(float(lat_s), float(lng_s), query.strip(), 5000)
        except ValueError:
            pass
        for name, (lat, lng, r) in CITIES.items():
            if name in q:
                return Area(lat, lng, query.strip().title(), r)
        return None


_override: RestaurantProvider | None = None


def set_provider(p: RestaurantProvider | None) -> None:
    global _override
    _override = p


def provider() -> RestaurantProvider | None:
    if _override:
        return _override
    s = get_settings()
    if s.places_backend == "google" and s.google_places_key:
        return _google(s.google_places_key)
    if not s.is_prod:
        return _fixture()
    return None


_cache: dict[str, RestaurantProvider] = {}


def _google(key: str) -> RestaurantProvider:
    if "g" not in _cache:
        _cache["g"] = GooglePlacesProvider(key)
    return _cache["g"]


def _fixture() -> RestaurantProvider:
    if "f" not in _cache:
        _cache["f"] = FixtureProvider()
    return _cache["f"]
