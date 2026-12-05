# Temporary: DoD article hosts and Wikidata coverage of Sandy's universe.
import urllib.request, urllib.parse, urllib.error, json, gzip, re
UA = "SandyTerminal/1.0 (https://github.com/Villalobos8/sandy-terminal; personal research)"


def get(u, data=None, headers=None, ua=UA):
    h = {"User-Agent": ua, "Accept-Encoding": "gzip"}; h.update(headers or {})
    try:
        with urllib.request.urlopen(urllib.request.Request(u, data=data, headers=h), timeout=60) as f:
            b = f.read()
            if f.headers.get("Content-Encoding") == "gzip": b = gzip.decompress(b)
            return f.status, b
    except urllib.error.HTTPError as e:
        return e.code, e.read()[:300]
    except Exception as e: return 0, str(e).encode()


for u in ["https://www.defense.gov/News/Contracts/Contract/Article/4669283/contracts-for-dec-4-2026/",
          "https://www.war.gov/News/Contracts/Contract/Article/4669283/",
          "https://www.defense.gov/News/Contracts/",
          "https://www.war.gov/News/Contracts/"]:
    for ua in (UA, "Mozilla/5.0 (compatible; SandyTerminal/1.0; +https://github.com/Villalobos8/sandy-terminal)"):
        s, b = get(u, ua=ua); print("##", s, len(b), u, ua[:20])
        if s == 200 and "Article/4669283" in u:
            h = b.decode("utf-8", "replace")
            i = h.find("is awarded") if "is awarded" in h else h.find("awarded")
            print(h[max(0, i - 3000): i + 6000])
            break

R = "https://raw.githubusercontent.com/Villalobos8/sandy-terminal/data/"
idx = json.loads(get(R + "edgar/index.json")[1])["companies"]
q = 'SELECT ?item ?cik ?art ?ex WHERE { ?item wdt:P5531 ?cik . ?art schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> . OPTIONAL { ?item wdt:P414 ?ex } }'
s, b = get("https://query.wikidata.org/sparql?format=json&query=" + urllib.parse.quote(q), headers={"Accept": "application/sparql-results+json"})
rows = json.loads(b)["results"]["bindings"]
by = {}
for r in rows:
    try: c = int(r["cik"]["value"])
    except Exception: continue
    by.setdefault(c, {}).setdefault(r["item"]["value"].rsplit("/", 1)[1], [urllib.parse.unquote(r["art"]["value"].rsplit("/wiki/", 1)[1]), False])
    if "ex" in r: by[c][r["item"]["value"].rsplit("/", 1)[1]][1] = True
miss, amb, ok = [], [], 0
for t, v in idx.items():
    m = by.get(int(v["cik"]))
    if not m: miss.append(t)
    elif len(m) > 1: amb.append((t, m))
    else: ok += 1
print("universe", len(idx), "mapped", ok, "missing", len(miss), "ambiguous", len(amb))
print("missing", miss[:120]); print("ambiguous", amb[:30])
