from urllib.parse import urlsplit   # route handlers match the host exactly, not as a substring
import os as _os, sys as _sys; _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)) + '/..'); from paths import *  # repo-relative paths (tests/paths.py)
import json, os, sys, mimetypes, re, time
sys.path.insert(0, os.path.dirname(__file__)); import mock
from playwright.sync_api import sync_playwright
ROOT = ROOT; SECT = open(DATA + '/sectors.json').read(); KOE = open(DATA + '/edgar/KO.json').read()
RH = {"fetched_at": "2026-12-05T06:00:00Z", "series": {}}
import math, random
rng = random.Random(3)
for sid, base, lag in [("T10Y3M", 1.0, 1), ("DFII10", 1.0, 1), ("T5YIE", 2.2, 1), ("DTWEXBGS", 110, 2), ("DCOILWTICO", 60, 2), ("NFCI", -0.4, 5), ("NFCICREDIT", -0.3, 5)]:
    obs = []; v = base; weekly = sid.startswith("NFCI")
    for d in mock.D:
        if weekly and mock.dt.date.fromisoformat(d).weekday() != 4: continue
        v += rng.gauss(0, 0.02 * (abs(base) if base > 5 else 1))
        known = (mock.dt.date.fromisoformat(d) + mock.dt.timedelta(days=lag + (2 if lag > 1 else 0))).isoformat()
        if sid == "T10Y3M" and d < "2018-01-01": known = "2018-03-01"   # late archive → assumed dates
        obs.append([d, round(v, 4), known])
    RH["series"][sid] = {"n": sid, "pit": sid != "NFCICREDIT", "lag": lag, "obs": obs}
calls = []; errs = []
def route(r):
    u = r.request.url
    if 'workers.dev/' in u:
        path = u.split('workers.dev/', 1)[1]; calls.append(path)
        if path.startswith('alpaca/'):
            body = mock.route_alpaca(path)
            if body is None: return r.fulfill(status=404, body='', headers={"Access-Control-Allow-Origin": "*"})
        elif path.startswith('calendar/earnings'): body = {"earningsCalendar": [{"date": "2026-12-10", "hour": "bmo", "symbol": "KO"}]}
        else: body = {}
        return r.fulfill(body=json.dumps(body), content_type='application/json', headers={"Access-Control-Allow-Origin": "*"})
    if u.startswith('http://sandy.test/'):
        p = os.path.join(ROOT, u.split('http://sandy.test/', 1)[1].split('?')[0].split('#')[0])
        if os.path.isfile(p): return r.fulfill(path=p, content_type=mimetypes.guess_type(p)[0] or 'text/plain')
        return r.fulfill(status=404, body='')
    if urlsplit(u).hostname == 'raw.githubusercontent.com':
        if 'sectors.json' in u: return r.fulfill(body=SECT, content_type='application/json')
        if 'regime-hist.json' in u: return r.fulfill(body=json.dumps(RH), content_type='application/json')
        if 'edgar/KO.json' in u: return r.fulfill(body=KOE, content_type='application/json')
        return r.fulfill(status=404, body='')
    return r.abort()
res = []
def check(n, c, i=''): res.append(c); print(('PASS ' if c else 'FAIL ') + n, '' if c else str(i)[:600])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS)
    pg = b.new_page(viewport={'width': 1100, 'height': 900}); pg.route('**/*', route); pg.on('pageerror', lambda e: errs.append(str(e)))
    def open_(h, wait='#status', t=60000):
        pg.goto('http://sandy.test/sandy-terminal/panels/quant.html#' + h); pg.evaluate('localStorage.clear(); sessionStorage.clear()'); pg.reload()
        pg.wait_for_function('() => /UPDATED|ERROR/.test(document.getElementById("status").textContent) || document.querySelector(".note")', timeout=t)
        pg.wait_for_timeout(300)
        return pg.inner_text('body')
    # VRP on KO
    t0 = time.time(); txt = open_('f=VRP&s=NYSE:KO&lb=KO%20US', t=180000)
    print('  VRP', round(time.time() - t0, 1), 's |', txt[:700].replace('\n', ' | '))
    m = re.search(r'Implied ([\d.]+)% against a forecast of ([\d.]+)%', txt)
    check('VRP verdict with implied and forecast', m, txt[:300])
    if m: check('VRP implied ≈ 20% (mock 1.2 × 16.7%)', abs(float(m.group(1)) - 20.0) < 1.5, m.group(0)); check('VRP forecast ≈ 16.7% true vol (±3)', abs(float(m.group(2)) - 16.7) < 3, m.group(0))
    check('VRP badge RICH', 'RICH' in txt.split('\n')[2:6].__str__() or 'RICH' in txt[:400], txt[:200])
    m = re.search(r'IV ABOVE REALISED \(HISTORY\)\s*(\d+)%', txt); check('IV above realised most of the time (mock premium)', m and int(m.group(1)) > 70, m and m.group(0))
    m = re.search(r'SHORT STRADDLE \(MONTHLY\)\s*(\d+)% won', txt); check('straddle record present', m, txt[txt.find('SHORT STRADDLE'):][:120])
    check('earnings before expiry flagged', 'before expiry' in txt and 'earnings jump' in txt, '')
    check('no data-check flag on clean data', 'DATA CHECK' not in txt, txt[txt.find('DATA CHECK'):][:300])
    check('history uses raw option-strike prices (no split/dividend mismatch: history rows present)', 'since 2024-0' in txt, '')
    # PAIR
    txt = open_('f=PAIR&s=NYSE:KO,NASDAQ:PEP&lb=KO%20US%20vs%20PEP%20US')
    print('  PAIR |', txt[:600].replace('\n', ' | '))
    m = re.search(r'COINTEGRATION p\s*([<\d.]+)', txt); check('PAIR cointegrated on mock (p < 0.05)', m and (m.group(1).startswith('<') or float(m.group(1)) < .05), m and m.group(0))
    m = re.search(r'HEDGE RATIO β\s*([\d.]+)', txt); check('PAIR beta ≈ 1 (log PEP = log KO + const)', m and abs(float(m.group(1)) - 1) < 0.1, m and m.group(0))
    check('PAIR trades listed', 'ENTERED' in txt and re.search(r'TRADES · WON\s*\d+', txt), '')
    pg.select_option('#L', '504'); pg.wait_for_timeout(2500); check('PAIR window change re-runs', 'previous 504 days' in pg.inner_text('body'), '')
    txt = open_('f=PAIR&s=NYSE:KO&lb=KO%20US'); check('PAIR with one security asks for the second', 'needs two' in txt and pg.query_selector('#p2'), txt[:200])
    # FACT
    txt = open_('f=FACT&s=NYSE:KO&lb=KO%20US')
    print('  FACT |', txt[:500].replace('\n', ' | '))
    check('FACT table with all factors + sector', all(k in txt for k in ['MKT', 'SIZE', 'VALUE', 'MOM', 'QUAL', 'LOWVOL', 'SECTOR']), txt[:400])
    m = re.search(r'MARKET BETA\s*([\d.]+)', txt); check('FACT market beta plausible (mock ~0.8)', m and 0.5 < float(m.group(1)) < 1.1, m and m.group(0))
    pg.evaluate('localStorage.setItem("mt-watch-v1", JSON.stringify({port:[{s:"NYSE:KO",q:100,c:50},{s:"NASDAQ:NVDA",q:10,c:100},{s:"XETR:SIE",q:5,c:100}]}))')
    pg.click('#mport'); pg.wait_for_function('() => /UPDATED|ERROR/.test(document.getElementById("status").textContent)', timeout=60000); pg.wait_for_timeout(300); txt = pg.inner_text('body')
    check('FACT portfolio mode: weights + hedge + skipped non-US', 'PORTFOLIO WEIGHTS' in txt and 'of SPY' in txt and 'SIE' in txt, txt[:400])
    # SEAS
    txt = open_('f=SEAS&s=NYSE:KO&lb=KO%20US')
    print('  SEAS |', txt[:400].replace('\n', ' | '))
    check('SEAS monthly table and effects', 'MONTHLY RETURNS' in txt and 'OPEX WEEK' in txt and 'PRE-HOLIDAY' in txt, '')
    check('SEAS no false edge on random mock (or flagged)', 'NO EDGE' in txt or 'SIGNIFICANT' in txt, '')
    pg.click('#rel'); pg.wait_for_function('() => /UPDATED|ERROR/.test(document.getElementById("status").textContent)', timeout=60000); check('SEAS vs SPY', 'MINUS SPY' in pg.inner_text('body'), '')
    # RBT
    txt = open_('f=RBT&s=NYSE:KO&lb=KO%20US')
    print('  RBT |', txt[:600].replace('\n', ' | '))
    check('RBT regime table and rules', 'BY REGIME' in txt and 'LONG UNLESS RISK-OFF' in txt, txt[:300])
    check('RBT flags revised series and assumed dates', 'NFCICREDIT' in txt and 'T10Y3M (' in txt, txt[txt.find('Revised'):][:200])
    # IEX fallback / not US
    txt = open_('f=VRP&s=XETR:SIE&lb=SIE%20GY'); check('non-US refused politely', 'US-listed' in txt, txt[:200])
    check('no page errors', not errs, errs)
    pg.screenshot(path=OUT + '/rbt.png', full_page=False)
    b.close()
print('ALL PASS' if all(res) else '%d FAILED' % res.count(False))
