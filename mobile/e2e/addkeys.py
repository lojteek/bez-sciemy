"""Dopisuje klucze do wszystkich słowników po kotwicy. Użycie: python3 e2e/addkeys.py keys.json [kotwica]
Wartość: {pl,en,...} albo lista [pl, en, de, es, pt, fr]."""
import json, sys, re
keys = json.load(open(sys.argv[1]))
anchor = sys.argv[2] if len(sys.argv) > 2 else "'play.partner_turn'"
for lang in ["pl", "en", "de", "es", "pt", "fr"]:
    p = f"src/i18n/dict/{lang}.ts"
    s = open(p).read()
    lines = []
    for k, tr in keys.items():
        if f"'{k}':" in s:
            continue
        v = tr[["pl", "en", "de", "es", "pt", "fr"].index(lang)] if isinstance(tr, list) else tr[lang]
        lines.append(f"  '{k}': {json.dumps(v, ensure_ascii=False)},")
    if not lines:
        continue
    i = s.index(anchor)
    j = s.index("\n", i) + 1
    s = s[:j] + "\n".join(lines) + "\n" + s[j:]
    open(p, "w").write(s)
print("ok")
