from urllib.parse import urlsplit   # route handlers match the host exactly, not as a substring
import os as _os, sys as _sys; _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)) + '/..'); from paths import *  # repo-relative paths (tests/paths.py)
# Headless UI test for the CROWD card (panels/crowd.html) and its place in the terminal (ALT DATA screen, CROWD command).
import mimetypes, os, json, sys
from playwright.sync_api import sync_playwright
ROOT = ROOT; SENT = sys.argv[1] if len(sys.argv) > 1 else DATA + '/sent'   # or the output of crowd/mock_run.py
FAKE = open(TESTS + '/fake-gridstack.js').read()
SYMS = open(DATA + '/symbols.json').read()
seen = []; gd = []
def route(r):
    u = r.request.url
    if u.startswith('http://sandy.test/'):
        path = os.path.join(ROOT, u.split('http://sandy.test/', 1)[1].split('?')[0].split('#')[0])
        if os.path.isfile(path): return r.fulfill(path=path, content_type=mimetypes.guess_type(path)[0] or 'text/plain')
        return r.fulfill(status=404, body='')
    if 'gridstack-all.js' in u: return r.fulfill(body=FAKE, content_type='application/javascript')
    if urlsplit(u).hostname == 'raw.githubusercontent.com' and '/sent/' in u:
        seen.append(u); f = os.path.join(SENT, u.split('/sent/', 1)[1].split('?')[0])
        if os.path.isfile(f): return r.fulfill(path=f, content_type='application/json', headers={"Access-Control-Allow-Origin": "*"})
        return r.fulfill(status=404, body='')
    if urlsplit(u).hostname == 'raw.githubusercontent.com' and '/data/alt/' in u:
        f = os.path.join(os.path.dirname(SENT) + '/alt', u.split('/data/alt/', 1)[1].split('?')[0])
        if os.path.isfile(f): return r.fulfill(path=f, content_type='application/json', headers={"Access-Control-Allow-Origin": "*"})
        return r.fulfill(status=404, body='', headers={"Access-Control-Allow-Origin": "*"})
    if urlsplit(u).hostname == 'api.gdeltproject.org':
        gd.append(u); import datetime as dt, urllib.parse as up
        m = dict(up.parse_qsl(up.urlparse(u).query))['mode']; now = dt.datetime.utcnow()
        if m.startswith('timeline'):
            body = {"timeline": [{"data": [{"date": (now - dt.timedelta(days=k)).strftime('%Y%m%dT000000Z'), "value": (30 if k == 0 else 10 + k % 3) if m == 'timelinevolraw' else -1 + (k % 5) * 0.3, "norm": 100000} for k in range(95)][::-1]}]}
        else:
            body = {"articles": [{"url": "https://ex.com/%d" % i, "title": "Coca-Cola headline %d" % (i % 4), "domain": "ex.com", "seendate": now.strftime('%Y%m%dT%H%M%SZ')} for i in range(12)]}
        return r.fulfill(body=json.dumps(body), content_type='application/json', headers={"Access-Control-Allow-Origin": "*"})
    if urlsplit(u).hostname == 'raw.githubusercontent.com' and 'symbols.json' in u: return r.fulfill(body=SYMS, content_type='application/json')
    if urlsplit(u).hostname == 'raw.githubusercontent.com': return r.fulfill(status=404, body='')
    if 'workers.dev/' in u: return r.fulfill(body='{}', content_type='application/json', headers={"Access-Control-Allow-Origin": "*"})
    return r.abort()
errs = []; res = []
def check(n, c, i=''): res.append(c); print(('PASS ' if c else 'FAIL ') + n, '' if c else i)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS)
    pg = b.new_page(viewport={'width': 900, 'height': 1100}); pg.route('**/*', route)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    pg.goto('http://sandy.test/sandy-terminal/panels/crowd.html#f=CROWD&s=NASDAQ:NVDA&lb=NVDA%20US'); pg.wait_for_timeout(1500)
    t = pg.inner_text('body')
    check('card for NVDA', 'NVDA · Nvidia' in pg.inner_text('#name'), pg.inner_text('#name'))
    for k in ['CYCLE', 'ATTENTION z', 'BULL / BEAR', 'DISAGREEMENT', 'POSITIVE · NEGATIVE', 'DOMINANT EMOTION', 'SAMPLE', 'NARRATIVES', 'EXAMPLE POSTS', 'EXAMPLE HEADLINES', 'COVERED NAMES', 'Wikipedia', 'Bluesky posts, 72 h', 'News headlines, 48 h']:
        check('shows ' + k, k in t)
    check('sample-size note', 'scored' in t and 'near duplicates removed' in t)
    pg.screenshot(path=OUT + '/crowd-nvda.png', full_page=False)
    pg.click('tr[data-id="_MARKET"]'); pg.wait_for_timeout(700)
    check('click switches to market', pg.inner_text('#name') == 'US STOCK MARKET', pg.inner_text('#name'))
    pg.goto('http://sandy.test/sandy-terminal/panels/crowd.html#f=CROWD&s=NYSE:KO&lb=KO%20US'); pg.reload(); pg.wait_for_timeout(14000)
    t = pg.inner_text('body')
    check('uncovered ticker: live news read', pg.inner_text('#name') == 'KO · LIVE NEWS READ' and 'NEWS z' in t and 'LATEST HEADLINES' in t, t[:400])
    check('live read queried GDELT 3 times with the company name', len(gd) == 3 and all('Coca-Cola' in __import__('urllib.parse').parse.unquote(x) for x in gd), gd)
    check('live headlines deduped', t.count('Coca-Cola headline') == 4, t.count('Coca-Cola headline'))
    pg.screenshot(path=OUT + '/crowd-live.png')
    pg.click('a[data-pick="_MARKET"]'); pg.wait_for_timeout(700)
    check('live view links to covered names', pg.inner_text('#name') == 'US STOCK MARKET')
    # Terminal
    pg.set_viewport_size({'width': 1600, 'height': 1000})
    pg.goto('http://sandy.test/sandy-terminal/terminal.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(2500)
    ids = lambda: pg.evaluate('grid.engine.nodes.map(n=>n.id)')
    def run(c, wait=1000):
        pg.fill('#cmd', ''); pg.type('#cmd', c); pg.wait_for_timeout(400); pg.press('#cmd', 'Enter'); pg.wait_for_timeout(wait)
    pg.select_option('#preset', 'ALTDATA') if 'ALTDATA' in pg.evaluate('[...document.querySelectorAll("#preset option")].map(o=>o.value)') else run('ALT DATA')
    pg.wait_for_timeout(1000)
    check('ALT DATA screen has CROWD on NVDA', 'fn|CROWD|NASDAQ:NVDA|NVDA US' in ids(), ids())
    run('TSLA US EQUITY')
    check('CROWD follows the tab security', 'fn|CROWD|NASDAQ:TSLA|TSLA US' in ids(), ids())
    run('AMD US EQUITY CROWD')
    check('AMD US EQUITY CROWD opens the card', any('CROWD|NASDAQ:AMD' in x for x in ids()), ids())
    srcs = pg.evaluate('[...document.querySelectorAll("iframe")].map(f=>f.getAttribute("src"))')
    check('iframe src', any('panels/crowd.html#f=CROWD&s=NASDAQ%3AAMD' in (s or '') for s in srcs), [s for s in srcs if 'crowd' in (s or '')])
    run('HELP'); pg.wait_for_timeout(800)
    pg.screenshot(path=OUT + '/crowd-term.png')
    b.close()
print('errors:', errs[:5]); print('%d/%d passed' % (sum(res), len(res)))
