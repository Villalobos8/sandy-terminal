# Temporary: shows the House report lines the parser misses
import json, sys, re, io, urllib.request
sys.argv = [sys.argv[0], "out"]; sys.path.insert(0, ".github/scripts")
import altdata as A
from pypdf import PdfReader
d = json.load(open("out/alt/congress-docs.json"))
part = [(k, v) for k, v in d["house"].items() if v["s"] == "partial"][:8]
for k, v in part:
    t = "\n".join(p.extract_text() or "" for p in PdfReader(io.BytesIO(A.get(v["url"]))).pages).replace("\x00", " ")
    t = A.HDR.sub("\n", t)
    ok = [m.start() for m in A.HOUSE_REC.finditer(t)]
    for m in re.finditer(r"\[[A-Z]{2}\]", t):
        if m.start() not in ok:
            print("=== MISSED", k, repr(t[max(0, m.start() - 150): m.start() + 150]))
