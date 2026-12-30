#!/usr/bin/env python3
"""Budowanie i walidacja treści.

Format src/<deck>.txt:
    @<id> <kategoria> <poziom 1-3> [tag,tag]
    pl: Treść [:: opcja A / opcja B ...] [|| wskazówka do rozmowy]
    en: ...
Komendy:
    build.py            — waliduje i zapisuje build/cards.json, build/coverage.json, build/COVERAGE.md
    build.py --check    — tylko walidacja (CI); kod 1 przy błędach
    build.py import X.csv <deck> — import CSV (id,cat,lvl,lang,text,options,talk) do src/<deck>.txt
"""
import csv
import json
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LANGS = ["pl", "en", "de", "es", "pt", "fr"]
CATS = ["start", "future", "trust", "jealousy", "money", "family", "memories", "intimacy", "humor", "conflict",
        "dreams", "daily", "boundaries", "deep"]
DECKS = json.loads((ROOT / "decks.json").read_text("utf-8"))
HEAD = re.compile(r"^@([a-z0-9]+-\d{4})\s+(\w+)\s+([123])(?:\s+(\S+))?\s*$")
GENDERED = re.compile(r"\w+(?:łeś|eś|ny|ty|ły|y|a)/\w+(?:łaś|aś|na|ta|ła|a)\b|\w\(a\)|\w+ / \w+łam\b")
# typowe przymiotniki/imiesłowy o osobie z rodzajem w es/pt/fr — wymagamy form neutralnych (np. „tener nervios”)
GENDERED_ROMANCE = {
    # pl: także męskoosobowe formy 1./2. os. l.mn. (byliście, zrobiliśmy, żebyśmy spróbowali) i „oboje/obojga”,
    # które nie pasują do par dwóch kobiet — przeformułuj bezosobowo albo w czasie teraźniejszym.
    "pl": re.compile(
        r"\b(partner(a|owi|em|ze)?|zazdrosn[ya]|zdenerwowan[ya]|zmęczon[ya]|szczęśliw[ya]|oboje|obojga|obojgu)\b"
        r"|\b\w+(liśmy|liście|łyśmy|łyście)\b|\b\w+li(byśmy|byście)\b|\b\w*(byśmy|byście)\s+(\w+\s+)?\w+li\b",
        re.I,
    ),
    "es": re.compile(r"\b(cansad[oa]|enfadad[oa]|celos[oa]|nervios[oa]|estresad[oa]|preocupad[oa]|enamorad[oa]|aburrid[oa]|emocionad[oa])\b", re.I),
    "pt": re.compile(r"\b(cansad[oa]|zangad[oa]|ciument[oa]|nervos[oa]|stressad[oa]|preocupad[oa]|apaixonad[oa]|aborrecid[oa])\b", re.I),
    "fr": re.compile(r"\b(fatiguée?|fâchée?|jaloux|jalouse|stressée?|inquiet|inquiète|amoureux|amoureuse|excusée?)\b", re.I),
}
LINE = re.compile(r"^(pl|en|de|es|pt|fr):\s*(.+)$")


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s.lower())
    s = "".join(c for c in s if not unicodedata.combining(c)).replace("ł", "l")
    return " ".join(re.sub(r"[^a-z0-9 ]", " ", s).split())


STOP = set("a i w z na do sie się ze o od po co kto jak czy to ty ja my nas was jest by że ze the a an of to in is you your do".split())


def tokens(s: str) -> set[str]:
    return {w[:6] for w in norm(s).split() if w not in STOP and len(w) > 2}


def parse(path: Path) -> tuple[list[dict], list[str]]:
    deck = path.stem
    errs, out, cur = [], [], None
    for n, raw in enumerate(path.read_text("utf-8").splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        m = HEAD.match(line)
        if m:
            cid, cat, lvl, tags = m.groups()
            if not cid.startswith(deck + "-") and not (deck in ("truth18", "dare18") and cid.startswith(deck)):
                errs.append(f"{path.name}:{n}: id {cid} nie pasuje do talii {deck}")
            if cat not in CATS:
                errs.append(f"{path.name}:{n}: nieznana kategoria {cat}")
            cur = {"id": cid, "deck": deck, "cat": cat, "lvl": int(lvl), "tags": tags.split(",") if tags else [], "t": {}}
            out.append(cur)
            continue
        m = LINE.match(line)
        if m and cur:
            lang, body = m.groups()
            talk = None
            if "||" in body:
                body, talk = (x.strip() for x in body.split("||", 1))
            opts = None
            if "::" in body:
                body, o = (x.strip() for x in body.split("::", 1))
                opts = [x.strip() for x in o.split(" / ")]
            if lang in cur["t"]:
                errs.append(f"{path.name}:{n}: powtórzony język {lang} w {cur['id']}")
            e = {"q": body}
            if opts:
                e["o"] = opts
            if talk:
                e["talk"] = talk
            cur["t"][lang] = e
            continue
        errs.append(f"{path.name}:{n}: nierozpoznana linia")
    return out, errs


def validate(cards: list[dict]) -> tuple[list[str], list[str]]:
    errs, warns = [], []
    ids = Counter(c["id"] for c in cards)
    errs += [f"zduplikowane id {i}" for i, k in ids.items() if k > 1]
    seen: dict[str, str] = {}
    by_deck_tokens: dict[str, list[tuple[str, set[str]]]] = defaultdict(list)
    for c in cards:
        meta = DECKS.get(c["deck"])
        if not meta:
            errs.append(f"{c['id']}: nieznana talia {c['deck']}")
            continue
        if "pl" not in c["t"]:
            errs.append(f"{c['id']}: brak wersji pl (źródłowej)")
            continue
        pl = c["t"]["pl"]
        n_opts = len(pl.get("o", []))
        spec = meta["opts"]
        if spec == 0 and n_opts:
            errs.append(f"{c['id']}: talia nie przyjmuje opcji")
        elif isinstance(spec, int) and spec and n_opts != spec:
            errs.append(f"{c['id']}: wymagane {spec} opcje, jest {n_opts}")
        elif isinstance(spec, str) and "-" in spec:
            lo, hi = map(int, spec.split("-"))
            if not lo <= n_opts <= hi:
                errs.append(f"{c['id']}: wymagane {spec} opcji, jest {n_opts}")
        for lang, e in c["t"].items():
            if len(e.get("o", [])) != n_opts:
                errs.append(f"{c['id']}/{lang}: liczba opcji różna od pl")
            if len(e["q"]) > 260:
                errs.append(f"{c['id']}/{lang}: za długi tekst")
            rx = GENDERED_ROMANCE.get(lang)
            if rx and rx.search(e["q"] + " " + " ".join(e.get("o", [])) + " " + e.get("talk", "")):
                errs.append(f"{c['id']}/{lang}: forma rodzajowa o osobie — użyj formy neutralnej")
            if lang != "pl" and norm(e["q"]) == norm(pl["q"]) and len(e["q"]) > 12:
                warns.append(f"{c['id']}/{lang}: tłumaczenie identyczne jak pl")
        key = c["deck"] + ":" + norm(pl["q"] + " " + " ".join(pl.get("o", [])))
        if key in seen:
            errs.append(f"{c['id']}: kopia {seen[key]}")
        seen[key] = c["id"]
        if GENDERED.search(pl["q"] + " " + " ".join(pl.get("o", [])) + " " + pl.get("talk", "")):
            errs.append(f"{c['id']}: forma płciowa ze skośnikiem/nawiasem — użyj formy neutralnej")
        tk = tokens(pl["q"] + " " + " ".join(pl.get("o", [])))
        for oid, ot in by_deck_tokens[c["deck"]]:
            if tk and ot and len(tk) >= 3:
                j = len(tk & ot) / len(tk | ot)
                if j >= 0.75:
                    errs.append(f"{c['id']}: parafraza/podmiana słowa względem {oid} (Jaccard {j:.2f})")
        by_deck_tokens[c["deck"]].append((c["id"], tk))
    return errs, warns


def coverage(cards: list[dict]) -> dict:
    per_deck: dict[str, dict] = {}
    for c in cards:
        d = per_deck.setdefault(c["deck"], {"base": 0, **{lang: 0 for lang in LANGS}, "cats": Counter()})
        d["base"] += 1
        d["cats"][c["cat"]] += 1
        for lang in c["t"]:
            d[lang] += 1
    total = {"base": len(cards), **{lang: sum(1 for c in cards if lang in c["t"]) for lang in LANGS}}
    cats = Counter(c["cat"] for c in cards)
    return {"total": total, "decks": {k: {**v, "cats": dict(v["cats"])} for k, v in sorted(per_deck.items())},
            "cats": dict(cats), "missing_cats": [c for c in CATS if c not in cats]}


def write_md(cov: dict) -> str:
    t = cov["total"]
    lines = ["# Pokrycie treści (generowane — nie edytuj)", "",
             f"Unikalne karty bazowe (bez tłumaczeń): **{t['base']}**", "",
             "| Talia | Bazowe | " + " | ".join(LANGS) + " |", "|---|---:|" + "---:|" * len(LANGS)]
    for k, v in cov["decks"].items():
        lines.append(f"| {k} | {v['base']} | " + " | ".join(f"{v[lang]} ({round(100 * v[lang] / v['base'])}%)" for lang in LANGS) + " |")
    lines.append(f"| **razem** | **{t['base']}** | " + " | ".join(f"{t[lang]} ({round(100 * t[lang] / max(1, t['base']))}%)" for lang in LANGS) + " |")
    lines += ["", "Kategorie: " + ", ".join(f"{k} {v}" for k, v in sorted(cov["cats"].items())),
              "", "Brakujące kategorie: " + (", ".join(cov["missing_cats"]) or "brak")]
    return "\n".join(lines) + "\n"


def import_csv(csv_path: str, deck: str) -> None:
    rows = list(csv.DictReader(open(csv_path, encoding="utf-8")))
    by_id: dict[str, list[dict]] = defaultdict(list)
    for r in rows:
        by_id[r["id"]].append(r)
    out = []
    for cid, rs in by_id.items():
        h = rs[0]
        out.append(f"@{cid} {h['cat']} {h['lvl']}")
        for r in sorted(rs, key=lambda x: LANGS.index(x["lang"])):
            s = r["text"]
            if r.get("options"):
                s += " :: " + r["options"]
            if r.get("talk"):
                s += " || " + r["talk"]
            out.append(f"{r['lang']}: {s}")
        out.append("")
    p = ROOT / "src" / f"{deck}.txt"
    with p.open("a", encoding="utf-8") as f:
        f.write("\n" + "\n".join(out))
    print(f"zaimportowano {len(by_id)} kart do {p}")


def main() -> int:
    if len(sys.argv) > 1 and sys.argv[1] == "import":
        import_csv(sys.argv[2], sys.argv[3])
        return 0
    cards, errs = [], []
    for p in sorted((ROOT / "src").glob("*.txt")):
        c, e = parse(p)
        cards += c
        errs += e
    e2, warns = validate(cards)
    errs += e2
    cov = coverage(cards)
    for w in warns[:50]:
        print("UWAGA", w)
    for e in errs:
        print("BŁĄD", e)
    print(f"karty bazowe: {cov['total']['base']} | " + " ".join(f"{k}:{cov['total'][k]}" for k in LANGS))
    if errs:
        return 1
    if "--check" not in sys.argv:
        out = []
        for c in cards:
            c = dict(c)
            c["opts"] = len(c["t"]["pl"].get("o", []))
            c["type"] = DECKS[c["deck"]]["type"]
            c["adult"] = bool(DECKS[c["deck"]].get("adult"))
            out.append(c)
        (ROOT / "build" / "cards.json").write_text(json.dumps({"version": 1, "cards": out}, ensure_ascii=False), "utf-8")
        (ROOT / "build" / "coverage.json").write_text(json.dumps(cov, ensure_ascii=False, indent=1), "utf-8")
        (ROOT / "COVERAGE.md").write_text(write_md(cov), "utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
