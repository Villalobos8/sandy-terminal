from urllib.parse import urlsplit   # route handlers match the host exactly, not as a substring
import os as _os, sys as _sys; _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__))); from paths import *  # repo-relative paths (tests/paths.py)
# Headless UI test for Sandy Terminal (handover §9c). Serves the repo from disk via
# Playwright routing; third-party requests are not loaded (TradingView frames stay blank).
import mimetypes, os
from playwright.sync_api import sync_playwright

ROOT = ROOT
FAKE = open(TESTS + '/fake-gridstack.js').read()
SYMS = open(DATA + '/symbols.json').read()
errs = []

def route(r):
    u = r.request.url
    if u.startswith('http://sandy.test/'):
        path = os.path.join(ROOT, u.split('http://sandy.test/', 1)[1].split('?')[0].split('#')[0])
        if os.path.isfile(path):
            return r.fulfill(path=path, content_type=mimetypes.guess_type(path)[0] or 'text/plain')
        return r.fulfill(status=404, body='')
    if 'gridstack-all.js' in u:
        return r.fulfill(body=FAKE, content_type='application/javascript')
    if urlsplit(u).hostname == 'raw.githubusercontent.com' and 'symbols.json' in u:
        return r.fulfill(body=SYMS, content_type='application/json')
    return r.abort()

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS)
    pg = b.new_page(viewport={'width': 1600, 'height': 1000})
    pg.route('**/*', route)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://sandy.test/sandy-terminal/terminal.html')
    pg.wait_for_timeout(2500)
    ids = lambda: pg.evaluate('grid.engine.nodes.map(n=>n.id)')
    seen = {'v': ids()}

    def run(c):
        pg.fill('#cmd', '')
        pg.type('#cmd', c)
        pg.wait_for_timeout(400)
        pg.press('#cmd', 'Enter')
        pg.wait_for_timeout(500)
        new = [i for i in ids() if i not in seen['v']]
        seen['v'] = ids()
        print(f"{c:22} msg={pg.inner_text('#msg')!r:50} new={new}")

    for c in ["NVDA US EQUITY GP", "WM", "WM US", "GP", "NVDA DES", "PEBD", "BP/ LN EQUITY DES",
              "USGG10YR INDEX GIP", "EURUSD CURNCY TECH", "SIE GY BQ", "ZZZZZZ US GP", "HELP"]:
        run(c)
    after = ids()
    pg.reload()
    pg.wait_for_timeout(2500)
    print('layout rebuilds identically after reload:', sorted(ids()) == sorted(after))
    seen['v'] = ids()
    run("DEFENSE BI")
    print('current screen:', pg.evaluate("localStorage.getItem('mt-preset')"))
    print('help frame present:', any('help.html' in f.url for f in pg.frames))
    print('page errors:', errs or 'none')
    b.close()
