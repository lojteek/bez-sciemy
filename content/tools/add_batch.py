#!/usr/bin/env python3
"""Dopisuje partię nowych kart do src/<deck>.txt z kolejnymi stabilnymi ID.

Format pliku partii (UTF-8):
    = <deck> <kategoria> <poziom> [tagi]   # ustawia talię/kategorię/poziom dla kolejnych wierszy
    pl ¦ en ¦ de ¦ es ¦ pt ¦ fr            # jedna karta w 6 językach (separator: „ ¦ ”)
Linie puste i zaczynające się od „#” są pomijane.

Użycie: add_batch.py <plik_partii> [--dry]
Po dopisaniu uruchom build.py --check (kopie, parafrazy, formy płciowe, braki tłumaczeń).
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LANGS = ["pl", "en", "de", "es", "pt", "fr"]


def next_id(path: Path, deck: str) -> int:
    if not path.exists():
        return 1
    nums = [int(m.group(1)) for m in re.finditer(rf"^@{re.escape(deck)}-(\d{{4}})", path.read_text("utf-8"), re.M)]
    return max(nums, default=0) + 1


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    dry = "--dry" in sys.argv
    skip = "--skip-existing" in sys.argv
    deck = cat = lvl = None
    tags = ""
    existing: dict[str, set] = {}
    out: dict[str, list[str]] = {}
    counters: dict[str, int] = {}
    errs = 0
    for n, raw in enumerate(Path(sys.argv[1]).read_text("utf-8").splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("="):
            head = line[1:].split()
            deck, cat, lvl = head[:3]
            tags = head[3] if len(head) > 3 else ""
            continue
        parts = [p.strip() for p in line.split(" ¦ ")]
        if deck is None or len(parts) != 6 or not all(parts):
            print(f"wiersz {n}: oczekiwano 6 tłumaczeń ({len(parts)})")
            errs += 1
            continue
        shape = {(" :: " in p, len(p.split(" :: ", 1)[1].split(" || ")[0].split(" / ")) if " :: " in p else 0, " || " in p) for p in parts}
        if len(shape) != 1:
            print(f"wiersz {n}: różna liczba opcji/wskazówek między językami: {parts[0][:50]}")
            errs += 1
            continue
        path = ROOT / "src" / f"{deck}.txt"
        key = (deck, parts[0].split(" || ")[0].strip().lower())
        if deck not in existing:
            existing[deck] = {
                (deck, m.group(1).split(" || ")[0].strip().lower())
                for m in re.finditer(r"^pl: (.*)$", path.read_text("utf-8") if path.exists() else "", re.M)
            }
        if key in existing[deck]:
            print(f"wiersz {n}: już istnieje w talii {deck}: {parts[0][:50]}" + (" — pomijam" if skip else ""))
            errs += 0 if skip else 1
            continue
        existing[deck].add(key)
        if deck not in counters:
            counters[deck] = next_id(path, deck)
        cid = f"{deck}-{counters[deck]:04d}"
        counters[deck] += 1
        block = [f"@{cid} {cat} {lvl}" + (f" {tags}" if tags else "")] + [f"{lang}: {t}" for lang, t in zip(LANGS, parts)]
        out.setdefault(deck, []).append("\n".join(block))
    if errs:
        print(f"{errs} błędów — nic nie zapisano")
        return 1
    for d, blocks in out.items():
        print(f"{d}: +{len(blocks)}")
        if not dry:
            path = ROOT / "src" / f"{d}.txt"
            text = path.read_text("utf-8").rstrip("\n") if path.exists() else ""
            path.write_text((text + "\n\n" if text else "") + "\n\n".join(blocks) + "\n", "utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
