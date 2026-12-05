import json, sys, os, collections
o = sys.argv[1] + "/alt/"
for n in sorted(os.listdir(o)):
    p = o + n
    print(n, os.path.getsize(p) if os.path.isfile(p) else len(os.listdir(p)))
a = json.load(open(o + "attention.json")); print("ATTENTION", a["asof"], a["coverage"] | {"unmatched": a["coverage"]["unmatched"][:80]})
for r in a["rows"][:25]: print("  ", r)
print("  flags", collections.Counter(f for r in a["rows"] for f in r[10]))
c = json.load(open(o + "congress.json")); print("CONGRESS", c["status"], len(c["trades"]))
for r in c["trades"][:25]: print("  ", r[:13])
print("  unlisted tickers", collections.Counter(r[14] for r in c["trades"] if r[14]).most_common(40))
print("  types", collections.Counter((r[0], r[6], r[7]) for r in c["trades"]).most_common(30))
print("  lag days median", sorted((__import__("datetime").date.fromisoformat(r[9]) - __import__("datetime").date.fromisoformat(r[8])).days for r in c["trades"] if r[9])[len(c["trades"]) // 2])
d = json.load(open(o + "congress-docs.json"))
for ch in ("house", "senate"):
    bad = [(k, v["s"], v.get("m"), len(v["r"])) for k, v in d[ch].items() if v["s"] not in ("ok", "paper")]
    print(ch, "not ok:", bad[:40])
s = [r for r in c["trades"] if r[0] == "S"][:15]
for r in s: print("  SEN", r[:13])
t = json.load(open(o + "tsa.json")); print("TSA", len(t["d"]), t["d"][:2], t["d"][-3:])
print(json.load(open(o + "status.json")))
