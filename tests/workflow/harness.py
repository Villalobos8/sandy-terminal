from urllib.parse import urlsplit   # route handlers match the host exactly, not as a substring
import os as _os, sys as _sys; _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)) + '/..'); from paths import *  # repo-relative paths (tests/paths.py)
# Shared headless harness: serves the branch at http://sandy.test/sandy-terminal/, the data branch from /tmp/data,
# and mocks Sandy's relay (Finnhub + Alpaca) with deterministic data. sandyvol.js is replaced by a stub.
import json, os, mimetypes, hashlib, math, datetime as dt
from urllib.parse import urlparse, parse_qs
ROOT = ROOT
FAKE_GS = open(TESTS + '/fake-gridstack.js').read()
def seed(t): return int(hashlib.md5(t.encode()).hexdigest()[:8], 16)
DAYS = []
d = dt.date(2025, 9, 1)
while d <= dt.date(2026, 12, 4):
    if d.weekday() < 5 and d not in (dt.date(2025,11,27), dt.date(2025,12,25), dt.date(2026,1,1), dt.date(2026,11,26)): DAYS.append(d.isoformat())
    d += dt.timedelta(days=1)
SPECIAL = {}
def bars(t):
    if t in SPECIAL: return SPECIAL[t]
    s = seed(t); p = 50 + s % 200; out = []
    import random; r = random.Random(s)
    for day in DAYS:
        o = p; c = p * math.exp(r.gauss(0.0004, 0.018)); h = max(o, c) * (1 + abs(r.gauss(0, .006))); l = min(o, c) * (1 - abs(r.gauss(0, .006)))
        out.append({"d": day, "o": round(o, 2), "h": round(h, 2), "l": round(l, 2), "c": round(c, 2), "v": 1e6}); p = c
    SPECIAL[t] = out; return out
# SPLT: 2-for-1 split effective 2026-11-16 (raw prices before are double the adjusted ones)
def raw_bars(t):
    b = bars(t)
    if t != "SPLT": return b
    return [dict(x, o=x["o"]*2, h=x["h"]*2, l=x["l"]*2, c=x["c"]*2) if x["d"] < "2026-11-16" else x for x in b]
ERN = [("AMD", "2026-12-09", "amc"), ("AVGO", "2026-12-10", "amc"), ("ORCL", "2026-12-10", "amc"), ("ADBE", "2026-12-10", "amc"), ("NVDA", "2027-02-25", "amc"),
       ("COST", "2026-12-11", "amc"), ("LULU", "2026-12-08", "amc"), ("MU", "2026-12-17", "amc"), ("ACN", "2026-12-18", "bmo"), ("XOM", "2027-01-30", "bmo")]
def finnhub(path, q):
    if path == "quote":
        t = q["symbol"][0]; b = bars(t)
        return {"c": b[-1]["c"], "pc": b[-2]["c"], "t": 1796418000}
    if path == "calendar/earnings":
        fr, to = q.get("from", ["0"])[0], q.get("to", ["9"])[0]; sym = q.get("symbol", [None])[0]
        return {"earningsCalendar": [{"symbol": s, "date": d, "hour": h, "epsEstimate": 1.0} for s, d, h in ERN if fr <= d <= to and (not sym or sym == s)]}
    if path == "stock/metric":
        t = q["symbol"][0]; s = seed(t)
        return {"metric": {"peTTM": 5 + s % 60, "forwardPE": 4 + s % 40, "currentDividendYieldTTM": (s % 50) / 10, "beta": .5 + (s % 150) / 100, "marketCapitalization": 2000 + s % 900000,
                           "revenueGrowthTTMYoy": (s % 80) - 20, "grossMarginTTM": 20 + s % 60, "operatingMarginTTM": s % 40, "roeTTM": s % 50, "psTTM": 1 + s % 20, "pbQuarterly": 1 + s % 15}}
    return {}
def alpaca(path, q):
    import re
    m = re.match(r"data/v2/stocks/([A-Z.]+)/bars", path)
    if m:
        t = m.group(1); st = q.get("start", ["0"])[0][:10]; en = q.get("end", ["9999"])[0][:10]
        src = raw_bars(t) if q.get("adjustment", ["raw"])[0] == "raw" else bars(t)
        return {"bars": [{"t": x["d"] + "T05:00:00Z", "o": x["o"], "h": x["h"], "l": x["l"], "c": x["c"], "v": x["v"]} for x in src if st <= x["d"] <= en], "next_page_token": None}
    m = re.match(r"data/v2/stocks/([A-Z.]+)/snapshot", path)
    if m:
        b = bars(m.group(1)); return {"latestTrade": {"p": b[-1]["c"], "t": "2026-12-04T20:59:00Z"}, "dailyBar": {"c": b[-1]["c"]}, "prevDailyBar": {"c": b[-2]["c"]}}
    if path == "paper/v2/options/contracts":
        t = q["underlying_symbols"][0]
        if t != "AMD": return {"option_contracts": []}
        gte, lte = q.get("expiration_date_gte", [""])[0], q.get("expiration_date_lte", ["9"])[0]
        return {"option_contracts": [{"symbol": "AMD%sC00%06d" % (e[2:].replace("-", ""), k * 1000), "expiration_date": e, "open_interest": 100} for e in ("2026-12-11", "2026-12-18") for k in (140, 145, 150) if gte <= e <= lte]}
    m = re.match(r"data/v1beta1/options/snapshots/([A-Z.]+)", path)
    if m and m.group(1) == "AMD":
        S = bars("AMD")[-1]["c"]; e = q["expiration_date"][0]; out = {}
        for k in [round(S / 5) * 5 - 5, round(S / 5) * 5, round(S / 5) * 5 + 5]:
            for cp in "CP":
                intr = max(S - k, 0) if cp == "C" else max(k - S, 0); tv = S * .045
                mid = intr + tv; out["AMD%s%s%08d" % (e[2:].replace("-", ""), cp, k * 1000)] = {"latestQuote": {"bp": round(mid * .98, 2), "ap": round(mid * 1.02, 2), "t": "2026-12-04T20:59:00Z"}, "latestTrade": {"p": mid}}
        return {"snapshots": out}
    return {}
FAKE_VOL = """window.SandyVol = { now: async t => ({ iv: .40, exp: "2027-01-15", dte: 41 }),
  rank: async t => { let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) % 1000; return { rank: h % 100, pct: h % 100, iv: .2 + (h % 50) / 100 }; }, history: async () => [] };"""
CALLS = []
def route(r):
    u = r.request.url
    if 'workers.dev/' in u:
        p = urlparse(u); path = p.path.lstrip('/'); q = parse_qs(p.query); CALLS.append(path)
        body = alpaca(path[len("alpaca/"):], q) if path.startswith("alpaca/") else finnhub(path, q)
        return r.fulfill(body=json.dumps(body), content_type="application/json", headers={"Access-Control-Allow-Origin": "*"})
    if urlsplit(u).hostname == 'raw.githubusercontent.com' and '/data/' in u:
        f = DATA + '/' + u.split('/data/', 1)[1].split('?')[0]
        return r.fulfill(path=f, content_type='application/json') if os.path.isfile(f) else r.fulfill(status=404, body='')
    if u.startswith('http://sandy.test/'):
        rel = u.split('http://sandy.test/', 1)[1].split('?')[0].split('#')[0]
        if rel.endswith('assets/sandyvol.js'): return r.fulfill(body=FAKE_VOL, content_type='application/javascript')
        path = os.path.join(ROOT, rel)
        if os.path.isfile(path): return r.fulfill(path=path, content_type=mimetypes.guess_type(path)[0] or 'text/plain')
        return r.fulfill(status=404, body='')
    if 'gridstack-all.js' in u: return r.fulfill(body=FAKE_GS, content_type='application/javascript')
    return r.abort()
