#!/usr/bin/env python3
"""Vérification Biscaye : extraction du module, node --check, module pur + tests."""
import re, subprocess, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent
html = (ROOT / "index.html").read_text(encoding="utf-8")

m = re.search(r'<script type="module">(.*?)</script>', html, re.S)
assert m, "script module introuvable"
app = m.group(1)
(ROOT / "app.mjs").write_text(app, encoding="utf-8")

# --- module pur : constantes + fonctions pures (avant la section « État + données »)
start = app.index("const VERDICTS")
end = app.index("État + données", start)
end = app.rindex("/*", start, end)
pure = app[start:end]

def grab(src, name):
    mm = re.search(rf"function\s+{name}\s*\(", src)
    assert mm, f"fonction {name} introuvable"
    i = mm.start(); j = src.index("{", i); depth = 0
    for k in range(j, len(src)):
        depth += (src[k] == "{") - (src[k] == "}")
        if depth == 0:
            return src[i:k + 1]

helpers = "\n".join(grab(app, n) for n in ("hm", "mToStr", "n1", "tideModel"))
pure += "\n" + helpers + """
export { VERDICTS, LEVELS, SPOTS, clamp, r1, angDiff, windowScore, sizeScore, periodScore, windScore,
  tideScore, verdictFromScore, capVerdict, evalConditions, forYou, bestWindow, card, wmo, hOf,
  tideModel, hm, mToStr, n1 };
"""
(ROOT / "pure.mjs").write_text(pure, encoding="utf-8")

ok = True
for cmd in (["node", "--check", "app.mjs"], ["node", "--check", "pure.mjs"], ["node", "--test", "tests/pure.test.mjs"]):
    r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True)
    print("$", " ".join(cmd), "->", r.returncode)
    out = (r.stdout or "") + (r.stderr or "")
    if r.returncode != 0:
        ok = False
        print(out[-4000:])
    else:
        for line in out.splitlines():
            if line.startswith(("# pass", "# fail", "# tests", "ok ", "not ok")):
                print(" ", line)
sys.exit(0 if ok else 1)
