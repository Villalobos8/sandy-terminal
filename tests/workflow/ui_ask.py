import os as _os, sys as _sys; _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)) + '/..'); from paths import *  # repo-relative paths (tests/paths.py)
import sys, json; sys.path.insert(0, TESTS)
from harness import *
from playwright.sync_api import sync_playwright
errs = []
QS = ["my holdings reporting this week", "which tech names have IV rank above 30 before earnings?"]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS)
    ctx = b.new_context(viewport={'width': 1300, 'height': 1000}); pg = ctx.new_page(); pg.route('**/*', route)
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'ERR_FAILED' not in m.text else None)
    pg.goto('http://sandy.test/sandy-terminal/panels/hours.html')
    pg.evaluate('() => { localStorage.clear(); localStorage.setItem("mt-watch-v1", JSON.stringify({watch: [], port: [{s: "NASDAQ:AMD", q: 1, c: 1}, {s: "NASDAQ:COST", q: 1, c: 1}, {s: "NYSE:XOM", q: 1, c: 1}]})); }')
    pg.goto('http://sandy.test/sandy-terminal/panels/ask.html'); pg.wait_for_timeout(500)
    for q in QS:
        pg.fill('#q', q); pg.press('#q', 'Enter')
        for i in range(120):
            pg.wait_for_timeout(1000); s = pg.inner_text('#status')
            if 'MATCH' in s or 'NARROW' in s or 'ERROR' in s or 'NO NAMES' in s: break
        print("\n## " + q + "  [" + pg.inner_text('#status') + "]"); print(pg.inner_text('#view')[:900])
    print("errors:", errs or "none"); b.close()
