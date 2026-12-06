import json, sys, os, collections
o = json.load(open(os.path.join(sys.argv[1], "fed", "fed.json")))
print("engine", o["engine"], "backlog", o["backlog"], "warnings", o["warnings"])
print("kinds", collections.Counter(d["kind"] for d in o["docs"]), "off", sum(1 for d in o["docs"] if d.get("off")), "missing", sum(1 for d in o["docs"] if d.get("missing")))
for d in o["docs"][:40]: print(d["date"], d["kind"][:5], (d.get("speaker") or "")[:10].ljust(10), "score", d.get("score"), "rule", d.get("rule"), "n", d.get("n"), "/", d.get("sents"), "chg", d.get("chg"), "off" if d.get("off") else "", (d.get("title") or "")[:50])
st = o["latest"].get("statement")
if st: print("STATEMENT added", st.get("added")[:3], "removed", st.get("removed")[:3], "dissent", st.get("dissent"))
print("fedspeak", o["fedspeak"]); print("speakers", [(p["name"], p["avg3"], p["n"]) for p in o["speakers"]])
for k in ("statement", "minutes", "presconf"):
    x = o["latest"].get(k)
    if x:
        d = json.load(open(os.path.join(sys.argv[1], "fed", "d", x["id"] + ".json")))
        print("==", k, x["id"], x["score"], "\nHAWK", [s[:140] for s, _ in d["hawk"][:3]], "\nDOVE", [s[:140] for s, _ in d["dove"][:3]])
