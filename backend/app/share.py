"""Karta do relacji 1080×1920 (PNG) w stylu aplikacji: krem, atrament, pomidor, ręcznie rysowane oczy.
Domyślnie wyłącznie liczby z podsumowania — bez prywatnych odpowiedzi i zdjęć."""
import io
import json
import math
import random
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

A = Path(__file__).parent / "assets"
CREAM, INK, TOMATO, POWDER, BUTTER, LAV = "#FAF7ED", "#141414", "#FF402D", "#FFD3D1", "#FCE699", "#DCCDF2"
W, H = 1080, 1920

TXT = {
    "pl": {"played": "{n} z {of} rund", "match": "Zgodnie: {n} z {of}", "guess": "{name}: {hits} z {of} trafnych typów",
           "same": "Ta sama osoba: {n}", "self": "Każde wskazało siebie: {n}", "partner": "Każde wskazało drugą osobę: {n}",
           "sim": "Podobieństwo kolejności: {n}%", "wins": "{name}: {n} wygr.", "foot": "Zagrajcie razem w Bez Ściemy",
           "mutual": "Wspólne „tak”: {n}"},
    "en": {"played": "{n} of {of} rounds", "match": "Matched: {n} of {of}", "guess": "{name}: {hits} of {of} right guesses",
           "same": "Same person: {n}", "self": "Each picked themselves: {n}", "partner": "Each picked the other: {n}",
           "sim": "Order similarity: {n}%", "wins": "{name}: {n} wins", "foot": "Play together in Bez Ściemy",
           "mutual": "Mutual yes: {n}"},
    "de": {"played": "{n} von {of} Runden", "match": "Gleich: {n} von {of}", "guess": "{name}: {hits} von {of} richtig getippt",
           "same": "Dieselbe Person: {n}", "self": "Jede Person wählte sich selbst: {n}", "partner": "Jede Person wählte die andere: {n}",
           "sim": "Ähnlichkeit der Reihenfolge: {n} %", "wins": "{name}: {n} Siege", "foot": "Spielt zusammen Bez Ściemy",
           "mutual": "Gemeinsames Ja: {n}"},
    "es": {"played": "{n} de {of} rondas", "match": "Coincidencias: {n} de {of}", "guess": "{name}: {hits} de {of} aciertos",
           "same": "La misma persona: {n}", "self": "Cada quien se eligió: {n}", "partner": "Cada quien eligió al otro: {n}",
           "sim": "Similitud del orden: {n} %", "wins": "{name}: {n} victorias", "foot": "Jugad juntos en Bez Ściemy",
           "mutual": "Sí mutuo: {n}"},
    "pt": {"played": "{n} de {of} rodadas", "match": "Iguais: {n} de {of}", "guess": "{name}: {hits} de {of} palpites certos",
           "same": "A mesma pessoa: {n}", "self": "Cada um escolheu a si: {n}", "partner": "Cada um escolheu o outro: {n}",
           "sim": "Semelhança da ordem: {n}%", "wins": "{name}: {n} vitórias", "foot": "Joguem juntos no Bez Ściemy",
           "mutual": "Sim mútuo: {n}"},
    "fr": {"played": "{n} manches sur {of}", "match": "Accords : {n} sur {of}", "guess": "{name} : {hits} bons pronostics sur {of}",
           "same": "La même personne : {n}", "self": "Chacun s'est choisi : {n}", "partner": "Chacun a choisi l'autre : {n}",
           "sim": "Similarité de l'ordre : {n} %", "wins": "{name} : {n} victoires", "foot": "Jouez ensemble sur Bez Ściemy",
           "mutual": "Oui mutuel : {n}"},
}


@lru_cache
def _font(name: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(A / "fonts" / name), size)


@lru_cache
def _modes() -> dict:
    return json.loads((A / "mode_names.json").read_text("utf-8"))


def mode_name(mode: str, lang: str) -> str:
    m = _modes().get(mode, {})
    return m.get(lang) or m.get("en") or mode


def _stroke(d: ImageDraw.ImageDraw, pts: list[tuple[float, float]], w: float, rng: random.Random, color=INK) -> None:
    """Lekko nierówna kreska: zmienna grubość jak w komponencie Eyes."""
    for i in range(len(pts) - 1):
        t = i / max(1, len(pts) - 2)
        ww = w * (0.55 + 0.45 * math.sin(math.pi * t)) * (0.92 + 0.16 * rng.random())
        d.line([pts[i], pts[i + 1]], fill=color, width=max(2, int(ww)))
        r = ww / 2
        d.ellipse([pts[i][0] - r, pts[i][1] - r, pts[i][0] + r, pts[i][1] + r], fill=color)


def _eye(d, cx, cy, rx, ry, rng, look=(0.35, 0.25)):
    pts = []
    for k in range(73):
        a = 2 * math.pi * k / 72
        j = 1 + (rng.random() - 0.5) * 0.04
        pts.append((cx + rx * math.cos(a) * j, cy + ry * math.sin(a) * j))
    _stroke(d, pts, 22, rng)
    pr = ry * 0.55
    px, py = cx + look[0] * rx * 0.55, cy + look[1] * ry * 0.4
    d.ellipse([px - pr, py - pr, px + pr, py + pr], fill=INK)
    brow = [(cx - rx * 0.9 + rx * 1.8 * t, cy - ry * 1.5 - math.sin(math.pi * t) * ry * 0.35) for t in [i / 20 for i in range(21)]]
    _stroke(d, brow, 18, rng)


def _heart(d, cx, cy, s, color=TOMATO):
    pts = []
    for k in range(60):
        t = 2 * math.pi * k / 60
        x = 16 * math.sin(t) ** 3
        y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        pts.append((cx + x * s, cy - y * s))
    d.polygon(pts, fill=color)


def _wrap(d, text, font, maxw) -> list[str]:
    words, lines, cur = text.split(), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if d.textlength(t, font=font) <= maxw:
            cur = t
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def summary_lines(summary: dict, names: list[str], ids: list[str], lang: str) -> list[str]:
    L = TXT.get(lang, TXT["en"])
    nm = dict(zip(ids, names, strict=False))
    out = []
    if summary.get("patterns"):
        p = summary["patterns"]
        out += [L["same"].format(n=p.get("same", 0)), L["self"].format(n=p.get("both_self", 0)), L["partner"].format(n=p.get("both_partner", 0))]
    elif summary.get("compared"):
        out.append(L["match"].format(n=summary.get("matches", 0), of=summary["compared"]))
    for uid, g in (summary.get("guess") or {}).items():
        if g.get("resolved"):
            out.append(L["guess"].format(name=nm.get(uid, ""), hits=g["hits"], of=g["resolved"]))
    if summary.get("similarity") is not None:
        out.append(L["sim"].format(n=summary["similarity"]))
    for uid, n in (summary.get("wins") or {}).items():
        out.append(L["wins"].format(name=nm.get(uid, ""), n=n))
    if "mutual" in summary:
        out.append(L["mutual"].format(n=len(summary["mutual"])))
    return out


def render_share(mode: str, summary: dict | None, names: list[str], ids: list[str], lang: str, include_answers: bool = False) -> bytes:
    summary = summary or {}
    L = TXT.get(lang, TXT["en"])
    rng = random.Random(hash(mode) & 0xFFFF)
    im = Image.new("RGB", (W, H), CREAM)
    d = ImageDraw.Draw(im)
    # logo
    logo = _font("BricolageGrotesque_800ExtraBold.ttf", 64)
    d.text((80, 110), "bez ściemy", font=logo, fill=INK)
    lw = d.textlength("bez ściemy", font=logo)
    d.ellipse([80 + lw + 10, 160, 80 + lw + 30, 180], fill=TOMATO)
    # tytuł trybu
    big = _font("BricolageGrotesque_800ExtraBold.ttf", 132)
    y = 300
    for line in _wrap(d, mode_name(mode, lang), big, W - 160):
        d.text((80, y), line, font=big, fill=INK)
        y += 140
    # podkreślenie pędzlem
    under = [(80 + t * 760, y + 18 - math.sin(math.pi * t) * 10) for t in [i / 30 for i in range(31)]]
    _stroke(d, under, 26, rng, TOMATO)
    # oczy na pudrowej karcie
    card_top = y + 110
    d.rounded_rectangle([80, card_top, W - 80, card_top + 620], radius=64, fill=POWDER)
    _eye(d, W / 2 - 190, card_top + 330, 150, 96, rng)
    _eye(d, W / 2 + 190, card_top + 330, 150, 96, rng)
    _heart(d, W / 2, card_top + 120, 4.2)
    # imiona
    nm = _font("BricolageGrotesque_800ExtraBold.ttf", 76)
    pair = " & ".join(n for n in names if n)
    d.text((W / 2, card_top + 540), pair, font=nm, fill=INK, anchor="mm")
    # liczby (bez treści odpowiedzi)
    body = _font("Inter_600SemiBold.ttf", 52)
    yy = card_top + 700
    lines = [L["played"].format(n=summary.get("played", 0), of=summary.get("total", 0))] + summary_lines(summary, names, ids, lang)
    for ln in lines[:6]:
        for part in _wrap(d, ln, body, W - 160):
            d.text((80, yy), part, font=body, fill=INK)
            yy += 70
        yy += 8
    # stopka
    foot = _font("Inter_500Medium.ttf", 40)
    d.rounded_rectangle([80, H - 220, W - 80, H - 110], radius=56, fill=INK)
    d.text((W / 2, H - 165), L["foot"], font=foot, fill=CREAM, anchor="mm")
    _ = include_answers  # treści odpowiedzi nigdy nie trafiają na kartę; flaga zarezerwowana na przyszłość z potwierdzeniem obojga
    buf = io.BytesIO()
    im.save(buf, "PNG", optimize=True)
    return buf.getvalue()
