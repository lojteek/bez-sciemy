from app.config import get_settings


async def hook(http, body, expect=200):
    r = await http.post("/premium/webhook", json=body, headers={"X-Store-Secret": get_settings().jwt_secret})
    assert r.status_code == expect, r.text


async def test_one_pays_both_use_and_entitlement_stays_with_buyer(pair, http):
    from tests.conftest import signup

    a, b, c = pair
    assert (await b.get("/premium/status"))["premium"] is False
    await a.post("/premium/verify", {"platform": "ios", "receipt": "sandbox:premium_month:tx1"})
    sa, sb = await a.get("/premium/status"), await b.get("/premium/status")
    assert sa["owner"] and sa["premium"] and sb["premium"] and sb["via_partner"] and not sb["owner"]
    assert sa["products"][0]["suggested_price"]  # cena tylko proponowana — klient pokazuje cenę sklepu
    # cudzy paragon nie przenosi uprawnienia
    await b.post("/premium/verify", {"platform": "ios", "receipt": "sandbox:premium_month:tx1"}, expect=409)
    # rozłączenie: partner traci, kupujący zachowuje i przenosi do nowej pary
    await b.post("/couple/disconnect")
    assert (await b.get("/premium/status"))["premium"] is False
    assert (await a.get("/premium/status"))["owner"]
    d = await signup(http, name="Nowa")
    inv = await a.post("/couple/invite")
    await d.post("/couple/join", {"code": inv["code"]})
    assert (await d.get("/premium/status"))["via_partner"]


async def test_cancel_refund_expire_and_restore(pair, http):
    a, b, _ = pair
    await a.post("/premium/verify", {"platform": "android", "receipt": "sandbox:premium_year:y1"})
    await a.post("/premium/webhook", {"original_tx": "android:y1", "type": "cancelled"}, expect=401)
    await hook(http, {"original_tx": "android:y1", "type": "cancelled"})
    st = await a.get("/premium/status")
    assert st["premium"] and st["status"] == "cancelled"  # do końca opłaconego okresu
    await hook(http, {"original_tx": "android:y1", "type": "refunded"})
    assert (await b.get("/premium/status"))["premium"] is False
    await a.post("/premium/verify", {"platform": "ios", "receipt": "sandbox:premium_month:m9:expired"})
    assert (await a.get("/premium/status"))["premium"] is False
    r = await a.post("/premium/restore", {"platform": "ios", "receipts": ["sandbox:premium_life:life1", "garbage"]})
    assert r["restored"][0]["product"] == "premium_life" and "error" in r["restored"][1]
    st = await a.get("/premium/status")
    assert st["premium"] and st["expires_at"] is None
    await a.post("/premium/verify", {"platform": "ios", "receipt": "sandbox:unknown:z"}, expect=400)


async def test_adult_requires_both_consents_and_premium(pair):
    a, b, _ = pair
    cat = {m["id"]: m for m in (await a.get("/games/catalog"))["modes"]}
    assert cat["afterdark"]["locked"]
    await a.post("/me/adult-consent", {"confirm": True}, expect=400)  # bez potwierdzenia wieku
    await a.post("/me/adult-consent", {"confirm": True, "age_confirmed": True})
    await a.post("/premium/verify", {"platform": "ios", "receipt": "sandbox:premium_year:ad1"})
    cat = {m["id"]: m for m in (await a.get("/games/catalog"))["modes"]}
    assert cat["afterdark"]["locked"] and cat["afterdark"]["lock_reason"] == "adult"  # druga osoba jeszcze nie
    await b.post("/me/adult-consent", {"confirm": True, "age_confirmed": True})
    cat = {m["id"]: m for m in (await a.get("/games/catalog"))["modes"]}
    assert not cat["afterdark"]["locked"]
    await b.post("/me/adult-consent", {"withdraw": True})
    cat = {m["id"]: m for m in (await a.get("/games/catalog"))["modes"]}
    assert cat["afterdark"]["locked"]


async def test_flags_hide_unfinished_modules_and_block_verify(pair, http, monkeypatch):
    from app.flags import compute

    a, _, _ = pair
    f = (await http.get("/flags")).json()["flags"]
    assert f["purchases"] and f["purchases_sandbox"] and f["demo"]  # dev/test: adaptery deweloperskie
    # produkcja: sandbox nigdy; 'stores' — iOS nie potrzebuje sekretu (JWS z łańcuchem Apple), Android — konta usługi
    s = get_settings().model_copy(update={"env": "prod", "purchases_backend": "stores", "demo_enabled": False})
    p = compute(s)
    assert p["purchases_ios"] and not p["purchases_android"] and not p["purchases_sandbox"]
    assert not p["sign_in_apple"] and not p["sign_in_google"] and not p["demo"]
    assert not compute(s.model_copy(update={"purchases_backend": "sandbox"}))["purchases"]
    assert compute(s.model_copy(update={"play_service_account_json": "{}"}))["purchases_android"]
    assert compute(s.model_copy(update={"google_client_ids": "x.apps.googleusercontent.com"}))["sign_in_google"]
    # ręczne wyłączenie działa także po stronie serwera: zakup nie przechodzi
    monkeypatch.setattr(get_settings(), "flags_off", "purchases")
    off = (await http.get("/flags")).json()["flags"]
    assert off["purchases"] is False and off["purchases_sandbox"] is False
    await a.post("/premium/verify", {"platform": "ios", "receipt": "sandbox:premium_month:txf"}, expect=503)
    assert (await a.get("/premium/status"))["premium"] is False
