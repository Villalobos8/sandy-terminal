import json, collections
o = "out/alt/"
a = json.load(open(o + "attention.json")); print("ATTENTION", a["asof"], a["coverage"])
c = json.load(open(o + "congress.json")); print("CONGRESS", c["status"], len(c["trades"]), "unread", len(c["unread"]))
d = json.load(open(o + "congress-docs.json"))
print("partial", [(k, v.get("m"), len(v["r"])) for k, v in d["house"].items() if v["s"] == "partial"])
print("over rows", [r[:12] for r in c["trades"] if r[11] is None][:5])
print(json.load(open(o + "status.json")))
