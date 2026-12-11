from urllib.parse import urlsplit   # route handlers match the host exactly, not as a substring
import os as _os, sys as _sys; _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__))); from paths import *  # repo-relative paths (tests/paths.py)
# Headless UI test for tabs, per-tab saved layouts and linked tickers.
import mimetypes, os, json
from playwright.sync_api import sync_playwright
ROOT = ROOT
FAKE = open(TESTS + '/fake-gridstack.js').read()
SYMS = open(DATA + '/symbols.json').read()
def route(r):
    u = r.request.url
    if u.startswith('http://sandy.test/'):
        path = os.path.join(ROOT, u.split('http://sandy.test/', 1)[1].split('?')[0].split('#')[0])
        if os.path.isfile(path): return r.fulfill(path=path, content_type=mimetypes.guess_type(path)[0] or 'text/plain')
        return r.fulfill(status=404, body='')
    if 'gridstack-all.js' in u: return r.fulfill(body=FAKE, content_type='application/javascript')
    if urlsplit(u).hostname == 'raw.githubusercontent.com' and 'symbols.json' in u: return r.fulfill(body=SYMS, content_type='application/json')
    if 'workers.dev/' in u: return r.fulfill(body='{}', content_type='application/json', headers={"Access-Control-Allow-Origin": "*"})
    return r.abort()
errs = []; ok = []; bad = []
def check(name, cond, info=''):
    (ok if cond else bad).append(name); print(('PASS ' if cond else 'FAIL ') + name, info if not cond or info else '')
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS)
    pg = b.new_page(viewport={'width': 1600, 'height': 1000}); pg.route('**/*', route)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    URL = 'http://sandy.test/sandy-terminal/terminal.html'
    pg.goto(URL); pg.wait_for_timeout(800)
    # Old (pre-tab) storage: custom MAIN layout, DEFENSE layout + link, last screen DEFENSE
    main_layout = [{"id": "chart", "x": 0, "y": 0, "w": 8, "h": 20}, {"id": "news", "x": 8, "y": 0, "w": 4, "h": 20}, {"id": "fn|DES|NASDAQ:AMD|AMD US", "x": 0, "y": 20, "w": 6, "h": 16}]
    def_layout = [{"id": "chart", "x": 0, "y": 0, "w": 6, "h": 14}, {"id": "tech", "x": 6, "y": 0, "w": 3, "h": 9}]
    pg.evaluate('''([a,b]) => { localStorage.clear(); localStorage.setItem("mt-layout-v4", JSON.stringify(a)); localStorage.setItem("mt-layout-v4:DEFENSE", JSON.stringify(b));
       localStorage.setItem("mt-link:DEFENSE", JSON.stringify({s:"NYSE:LMT",tk:"LMT",lb:"LMT US"})); localStorage.setItem("mt-preset", JSON.stringify("DEFENSE")); }''', [main_layout, def_layout])
    pg.reload(); pg.wait_for_timeout(2500)
    ids = lambda: pg.evaluate('grid.engine.nodes.map(n=>n.id)')
    tabs = lambda: pg.evaluate('TABS.map(t=>t.name)')
    def run(c, wait=900):
        pg.fill('#cmd', ''); pg.type('#cmd', c); pg.wait_for_timeout(350); pg.press('#cmd', 'Enter'); pg.wait_for_timeout(wait)
    # Migration
    check('migrated tabs MAIN + DEFENSE', tabs() == ['MAIN', 'DEFENSE'], tabs())
    check('opens on last screen DEFENSE', pg.evaluate('cur') == 'DEFENSE')
    check('DEFENSE layout kept', ids() == ['chart', 'tech'], ids())
    check('DEFENSE link chip', 'LMT US' in pg.inner_text('#link'))
    pg.click('.tab[data-id="MAIN"]'); pg.wait_for_timeout(500)
    check('MAIN layout kept', ids() == [n['id'] for n in main_layout], ids())
    check('old keys untouched', pg.evaluate('localStorage.getItem("mt-layout-v4")') == json.dumps(main_layout, separators=(',', ':')))
    # Linked ticker: typing NVDA re-points chart and the DES panel
    run('NVDA US EQUITY')
    check('ticker repoints DES', 'fn|DES|NASDAQ:NVDA|NVDA US' in ids(), ids())
    check('chart title follows', 'NVDA US' in pg.inner_text('.grid-stack-item:first-child .h b'))
    print('   msg:', pg.inner_text('#msg'))
    # function with a security: repoints the tab and the other panels
    run('MSFT US EQUITY GP')
    i = ids(); check('GP <MSFT> opened', 'fn|GP|NASDAQ:MSFT|MSFT US' in i, i)
    check('DES followed MSFT', 'fn|DES|NASDAQ:MSFT|MSFT US' in i, i)
    run('AAPL US EQUITY')
    i = ids(); check('GP and DES follow AAPL', 'fn|GP|NASDAQ:AAPL|AAPL US' in i and 'fn|DES|NASDAQ:AAPL|AAPL US' in i and not any('MSFT' in x for x in i), i)
    pos = pg.evaluate('grid.engine.nodes.find(n=>n.id==="fn|DES|NASDAQ:AAPL|AAPL US")')
    check('DES kept its place', pos and pos['x'] == 0 and pos['y'] == 20 and pos['w'] == 6, pos)
    # GV keeps comparison
    run('NVDA AMD GV')
    i = ids(); gv = [x for x in i if x.startswith('fn|GV')]; print('   GV:', gv)
    run('INTC US EQUITY')
    i = ids(); gv2 = [x for x in i if x.startswith('fn|GV')]
    check('GV first name follows, keeps peers', gv2 and gv2[0].startswith('fn|GV|NASDAQ:INTC,NASDAQ:AMD|INTC US vs AMD US'), gv2)
    # Saved layouts
    run('LAYOUT SAVE INTEL WORK')
    check('layout saved', 'INTEL WORK' in pg.evaluate('Object.keys(savedLayouts())'))
    saved_ids = ids()
    pg.click('#reset'); pg.wait_for_timeout(500)
    check('reset to MAIN default', 'summary' in ids() and not pg.is_visible('#link.on'), ids())
    run('LAYOUT INTEL WORK')
    check('layout loaded with link', ids() == saved_ids and 'INTC US' in pg.inner_text('#link'), ids())
    opts = pg.evaluate('[...document.querySelectorAll("#layouts option")].map(o=>o.textContent)'); print('   layouts menu:', opts)
    # New tab
    run('TAB NEW EARNINGS')
    check('new tab created and active', tabs() == ['MAIN', 'EARNINGS', 'DEFENSE'] and pg.evaluate('tab().name') == 'EARNINGS', tabs())
    i = ids(); check('new tab starter on INTC', i[:4] == ['chart', 'info', 'tech', 'news'] and 'fn|DES|NASDAQ:INTC|INTC US' in i, i)
    run('TSLA US EQUITY')
    i = ids(); check('new tab follows TSLA', 'fn|DES|NASDAQ:TSLA|TSLA US' in i, i)
    check('new tab saved layouts empty', pg.evaluate('Object.keys(savedLayouts())') == [])
    run('TAB 1')
    check('TAB 1 goes to MAIN, still INTC', pg.evaluate('cur') == 'MAIN' and 'INTC US' in pg.inner_text('#link'))
    # Screen selector opens a tab
    pg.select_option('#preset', 'ENERGY'); pg.wait_for_timeout(500)
    check('screen opens as tab', tabs()[-1] == 'ENERGY' and pg.evaluate('cur') == 'ENERGY', tabs())
    pg.select_option('#preset', 'DEFENSE'); pg.wait_for_timeout(500)
    check('existing screen tab reused', pg.evaluate('cur') == 'DEFENSE' and len(tabs()) == 4)
    run('QUANTUM BI')
    check('BI opens a tab', pg.evaluate('tab().base') == 'QUANTUM', tabs())
    # Rename by double-click
    pg.dblclick('.tab.on .tn'); pg.wait_for_timeout(200); pg.fill('.tab.on input', 'qbits'); pg.press('.tab.on input', 'Enter'); pg.wait_for_timeout(200)
    check('rename', pg.evaluate('tab().name') == 'QBITS', tabs())
    # Close (two clicks)
    pg.click('.tab.on .tx'); pg.wait_for_timeout(200); pg.click('.tab.on .tx'); pg.wait_for_timeout(400)
    check('close tab', 'QBITS' not in tabs(), tabs())
    # Suggestions
    pg.fill('#cmd', ''); pg.type('#cmd', 'TAB'); pg.wait_for_timeout(500)
    print('   TAB dropdown:', pg.evaluate('[...document.querySelectorAll(".ss-dd.on .ss-it")].map(e=>e.innerText.replace(/\\n/g," "))')[:6])
    pg.press('#cmd', 'Escape')
    # Reload keeps everything
    before = (tabs(), pg.evaluate('cur'), ids())
    pg.reload(); pg.wait_for_timeout(2500)
    check('reload keeps tabs/current/layout', (tabs(), pg.evaluate('cur'), ids()) == before, (tabs(), ids()))
    pg.click('.tab[data-id="MAIN"]'); pg.wait_for_timeout(500)
    check('MAIN still INTC after reload', 'INTC US' in pg.inner_text('#link'))
    # Regression: plain function without security uses tab link; WM; refused
    run('DES'); check('DES uses tab security', 'fn|DES|NASDAQ:INTC|INTC US' in ids())
    run('WM'); check('WM opens world', 'world' in ids())
    run('BP/ LN EQUITY DES'); check('refused msg', 'REFUSED' in pg.inner_text('#msg'))
    pg.screenshot(path=OUT + '/tabs_main.png')
    print('errors:', errs)
    print(len(ok), 'passed,', len(bad), 'failed', bad)
    b.close()
