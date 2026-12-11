import os as _os, sys as _sys; _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)) + '/..'); from paths import *  # repo-relative paths (tests/paths.py)
import sys, json; sys.path.insert(0, TESTS)
from harness import *
from playwright.sync_api import sync_playwright
nv = bars("NVDA"); i0 = [x["d"] for x in nv].index("2026-11-02"); after = nv[i0+1:]
st = {"v": 1, "trades": [{"id": "a1", "t": "NVDA", "side": "L", "inst": "S", "qty": 100, "entry": nv[i0]["c"], "date": "2026-11-02", "stop": round(min(x["l"] for x in after) + .05, 2), "target": 999, "review": "2026-11-30", "exit": None}]}
watch = {"watch": ["NASDAQ:AAPL", "NYSE:XOM", "LSE:BP."], "port": [{"s": "NASDAQ:AMD", "q": 100, "c": 120}, {"s": "NASDAQ:MSFT", "q": 10, "c": 400}]}
prev = {"2026-12-04": {"at": "2026-12-04T08:00:00Z", "reg": "RISK-ON", "score": 3, "sig": {"T10Y3M": 1, "NFCI": 1, "SPY200": 1}, "seen": {"UNRATE": "2026-10-01", "PAYEMS": "2026-10-01", "ICSA": "2026-11-21", "CPIAUCSL": "2026-09-01"}}}
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS)
    ctx = b.new_context(viewport={'width': 1300, 'height': 1000}); pg = ctx.new_page(); pg.route('**/*', route)
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'ERR_FAILED' not in m.text else None)
    pg.goto('http://sandy.test/sandy-terminal/panels/hours.html')
    pg.evaluate('([s, w, pv]) => { localStorage.clear(); localStorage.setItem("mt-journal-v1", JSON.stringify(s)); localStorage.setItem("mt-watch-v1", JSON.stringify(w)); localStorage.setItem("mt-brief-v1", JSON.stringify(pv));'
                ' localStorage.setItem("mt-alerts-v1", JSON.stringify({list: [], log: [{at: Date.now() - 3600e3, msg: "NVDA at $150.00 (below $151.00)"}]})); }', [st, watch, prev])
    pg.goto('http://sandy.test/sandy-terminal/panels/brief.html')
    for i in range(30):
        pg.wait_for_timeout(1000)
        if pg.inner_text('#status').startswith('BUILT') or 'ERROR' in pg.inner_text('#status'): break
    print(pg.inner_text('#status')); print(pg.inner_text('#view'))
    pg.screenshot(path=OUT + '/brief.png', full_page=True)
    print("snap:", pg.evaluate('Object.keys(JSON.parse(localStorage.getItem("mt-brief-v1")))'))
    print("errors:", errs or "none"); b.close()
