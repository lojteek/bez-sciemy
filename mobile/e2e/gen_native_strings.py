"""Generuje tłumaczenia dla widżetów natywnych ze słowników aplikacji (src/i18n/dict/*.ts):
iOS: native/ios-widget/<lang>.lproj/Localizable.strings, Android: native/android-widget/res/values[-xx]/bz_strings.xml.
Użycie (z katalogu mobile): python3 e2e/gen_native_strings.py"""
import json, re, os
from xml.sax.saxutils import escape

PREFIXES = ("widget.", "plant.", "garden.stage.", "tree.stage.", "widgets.premium_kind", "mood.", "today.question_kicker", "cal.none", "stats.streak", "distance.close", "memory.on_this_day")
LANGS = ["pl", "en", "de", "es", "pt", "fr"]


def load(lang):
    src = open(f"src/i18n/dict/{lang}.ts", encoding="utf-8").read()
    out = {}
    for m in re.finditer(r"""^  '([^']+)':\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'),?$""", src, re.M):
        k, v = m.group(1), m.group(2)
        if not k.startswith(PREFIXES):
            continue
        out[k] = json.loads(v) if v[0] == '"' else v[1:-1].replace("\\'", "'")
    return out


def main():
    base = load("pl")
    for lang in LANGS:
        d = {**base, **load(lang)}
        ios = f"native/ios-widget/{lang}.lproj"
        os.makedirs(ios, exist_ok=True)
        with open(f"{ios}/Localizable.strings", "w", encoding="utf-8") as f:
            f.write("/* Wygenerowane przez e2e/gen_native_strings.py — nie edytuj ręcznie. */\n")
            for k in sorted(d):
                f.write(f"{json.dumps(k)} = {json.dumps(d[k], ensure_ascii=False)};\n")
        res = "native/android-widget/res/values" + ("" if lang == "pl" else f"-{lang}")
        os.makedirs(res, exist_ok=True)
        with open(f"{res}/bz_strings.xml", "w", encoding="utf-8") as f:
            f.write('<?xml version="1.0" encoding="utf-8"?>\n<!-- Wygenerowane przez e2e/gen_native_strings.py -->\n<resources>\n')
            for k in sorted(d):
                v = escape(d[k]).replace("'", "\\'").replace('"', '\\"').replace("%", "%%")
                f.write(f'    <string name="bz_{k.replace(".", "_")}" formatted="false">{v}</string>\n')
            f.write("</resources>\n")
    print(f"{len(base)} keys × {len(LANGS)} languages")


main()
