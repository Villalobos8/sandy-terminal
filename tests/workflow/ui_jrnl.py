import os as _os, sys as _sys; _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)) + '/..'); from paths import *  # repo-relative paths (tests/paths.py)
import sys, json; sys.path.insert(0, TESTS)
from harness import *
from playwright.sync_api import sync_playwright
nv = bars("NVDA"); i0 = [x["d"] for x in nv].index("2026-11-02"); after = nv[i0+1:]
nv_entry = nv[i0]["c"]; nv_stop = round(min(x["l"] for x in after) + 0.05, 2); nv_tgt = round(nv_entry * 1.5, 2)
first_stop = next(x["d"] for x in after if x["l"] <= nv_stop)
sp = raw_bars("SPLT"); j0 = [x["d"] for x in sp].index("2026-11-03"); sp_entry = sp[j0]["c"]
trades = [
 {"id": "a1", "t": "NVDA", "side": "L", "inst": "S", "qty": 100, "entry": nv_entry, "date": "2026-11-02", "stop": nv_stop, "target": nv_tgt, "review": "2026-11-30", "setup": "BREAKOUT", "conv": 4, "thesis": "AI capex", "inval": "guide down", "exit": None, "ctx": {"at": "2026-11-02T15:00:00Z", "regime": "RISK-ON", "score": 3}},
 {"id": "a2", "t": "SPLT", "side": "L", "inst": "S", "qty": 10, "entry": sp_entry, "date": "2026-11-03", "stop": round(sp_entry*0.5, 2), "target": round(sp_entry*3, 2), "review": "2027-01-15", "setup": "TREND", "conv": 3, "exit": None},
 {"id": "a3", "t": "AMD", "side": "S", "inst": "S", "qty": 50, "entry": bars("AMD")[-10]["c"], "date": bars("AMD")[-10]["d"], "stop": round(bars("AMD")[-10]["c"]*1.5, 2), "target": round(bars("AMD")[-10]["c"]*.5, 2), "review": "2027-01-15", "setup": "EARNINGS", "conv": 2, "exit": None},
]
def closed(i, t, R, setup, reg, plan, mist, d):
    e = 100.0; return {"id": "c%d" % i, "t": t, "side": "L", "inst": "S", "qty": 10, "entry": e, "date": "2026-%s" % d[0], "stop": 95.0, "target": 110.0, "setup": setup, "conv": 3,
        "ctx": {"regime": reg} if reg else {}, "exit": {"date": "2026-%s" % d[1], "px": e + 5 * R, "why": "TARGET" if R > 0 else "STOP", "plan": plan, "mistakes": mist, "lesson": ""}, "track": {"mfeR": max(R, 0) + 0.5}}
C = [closed(1, "AAPL", 2, "BREAKOUT", "RISK-ON", True, [], ("09-01", "09-10")), closed(2, "MSFT", -1, "BREAKOUT", "RISK-ON", True, [], ("09-02", "09-12")),
     closed(3, "XOM", -1.6, "PULLBACK", "NEUTRAL", False, ["MOVED STOP"], ("09-05", "09-25")), closed(4, "JPM", 1.5, "PULLBACK", "RISK-ON", True, [], ("09-08", "09-15")),
     closed(5, "CVX", 3, "BREAKOUT", None, True, [], ("10-01", "10-10")), closed(6, "AMD", -1, "EARNINGS", "NEUTRAL", False, ["HELD THROUGH EARNINGS", "OVERSIZED"], ("10-02", "10-30"))]
state = {"v": 1, "acct": 100000, "trades": trades + C}
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS)
    ctx = b.new_context(viewport={'width': 1500, 'height': 1000}); pg = ctx.new_page(); pg.route('**/*', route)
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto('http://sandy.test/sandy-terminal/panels/hours.html')
    pg.evaluate('s => { localStorage.clear(); localStorage.setItem("mt-journal-v1", JSON.stringify(s)); }', state)
    pg.goto('http://sandy.test/sandy-terminal/panels/jrnl.html'); pg.wait_for_timeout(1500); print('EARLY:', pg.inner_text('#view')[:300].replace(chr(10),' ')); pg.wait_for_timeout(9000)
    print("== OPEN\n", pg.inner_text('#view')[:1600]); print("expect NVDA stop reached", first_stop, "stop", nv_stop)
    pg.click('tr[data-row="a1"] td.l'); pg.wait_for_timeout(500); print("== DETAIL\n", pg.inner_text('tr.det')[:600])
    pg.click('button[data-tab="REVIEW"]'); pg.wait_for_timeout(500); print('== REVIEW ok')
    # New trade flow
    pg.click('button[data-tab="NEW"]'); pg.wait_for_timeout(300)
    pg.fill('#t', 'AAPL'); pg.dispatch_event('#t', 'change'); pg.wait_for_timeout(5000)
    print("== NEW prefill:", pg.input_value('#entry'), "|", pg.inner_text('#pxsrc'))
    pg.fill('#stop', str(round(float(pg.input_value('#entry')) * 1.02, 2))); pg.dispatch_event('#stop', 'input'); pg.wait_for_timeout(300)
    print("   problems:", pg.inner_text('#prob'))
    pg.fill('#stop', str(round(float(pg.input_value('#entry')) * 0.95, 2))); pg.fill('#target', str(round(float(pg.input_value('#entry')) * 1.15, 2)))
    pg.fill('#qty', '200'); pg.fill('#review', '2027-01-15'); pg.fill('#setup', 'PULLBACK'); pg.fill('#thesis', 'test'); pg.dispatch_event('#qty', 'input'); pg.wait_for_timeout(300)
    print("   preview:", pg.inner_text('#pv'), "| warn:", pg.inner_text('#warn'), "| prob:", pg.inner_text('#prob'))
    # backdated entry outside the day's range
    pg.fill('#date', '2026-11-02'); pg.fill('#entry', '1'); pg.dispatch_event('#date', 'change'); pg.wait_for_timeout(1200); print("   range check:", pg.inner_text('#warn'))
    pg.fill('#date', '2026-12-05'); pg.fill('#entry', str(bars("AAPL")[-1]["c"])); pg.dispatch_event('#entry', 'input'); pg.wait_for_timeout(300)
    pg.click('#save'); pg.wait_for_timeout(5000)
    s = pg.evaluate('JSON.parse(localStorage.getItem("mt-journal-v1"))'); new = [t for t in s["trades"] if t["t"] == "AAPL" and not t.get("exit")]
    print("== SAVED new trade ctx:", new[0].get("ctx") if new else "NONE")
    # Close NVDA
    pg.click('button[data-close="a1"]'); pg.wait_for_timeout(500); pg.fill('#xp', str(nv_stop)); pg.fill('#xd', first_stop); pg.select_option('#xw', 'STOP'); pg.select_option('#xplan', '1')
    pg.click('#xm button[data-m="CHASED ENTRY"]'); pg.dispatch_event('#xp', 'input'); pg.wait_for_timeout(1200); print("== CLOSE preview:", pg.inner_text('#xpv'), "| warn:", pg.inner_text('#xwarn'))
    pg.click('#cf button[type=submit]'); pg.wait_for_timeout(1500); print("== CLOSED tab\n", pg.inner_text('#view')[:500])
    pg.click('button[data-alrt]') if pg.query_selector('button[data-alrt]') else None
    pg.click('button[data-tab="OPEN"]'); pg.wait_for_timeout(2500); pg.click('button[data-alrt="a2"]'); pg.wait_for_timeout(300)
    print("== ALRT:", pg.inner_text('#status'), pg.evaluate('localStorage.getItem("mt-alerts-v1")'))
    pg.screenshot(path=OUT + '/jrnl_open.png')
    print("errors:", errs or "none"); b.close()
