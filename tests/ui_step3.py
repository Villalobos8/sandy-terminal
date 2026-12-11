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
import sys
CMDS = sys.argv[1:]


import json as _j
FX = {
 "stock/recommendation": [{"period":"2026-12-01","strongBuy":21,"buy":37,"hold":11,"sell":1,"strongSell":1,"symbol":"NVDA"},{"period":"2026-11-01","strongBuy":20,"buy":36,"hold":12,"sell":1,"strongSell":0,"symbol":"NVDA"}],
 "stock/earnings": [{"actual":2.68,"estimate":2.5252,"period":"2026-12-31","quarter":3,"surprise":0.1548,"surprisePercent":6.13,"year":2027},{"actual":1.0,"estimate":1.1,"period":"2026-09-30","quarter":2,"surprise":-0.1,"surprisePercent":-9.1,"year":2027}],
 "calendar/earnings": {"earningsCalendar":[{"date":"2027-02-23","epsActual":None,"epsEstimate":2.94,"hour":"amc","quarter":4,"revenueActual":None,"revenueEstimate":133377095853,"year":2027}]},
 "stock/insider-transactions": {"data":[{"change":-1410,"filingDate":"2026-11-23","isDerivative":False,"name":"Teter Timothy S.","share":2657660,"transactionCode":"S","transactionDate":"2026-11-19","transactionPrice":157.49},{"change":500,"filingDate":"2026-11-20","isDerivative":False,"name":"Doe J.","share":1000,"transactionCode":"P","transactionDate":"2026-11-18","transactionPrice":150}]},
 "company-news": [{"datetime":1764800000,"headline":"Test headline","source":"Reuters","url":"https://example.com"}],
 "stock/metric": {"metric":{"beta":2.37,"marketCapitalization":3656452,"enterpriseValue":3659734,"peTTM":16.16,"forwardPE":14.5,"psTTM":10.1,"pbQuarterly":19.5,"currentEv/freeCashFlowTTM":24.6,"revenueGrowthTTMYoy":93.3,"netProfitMarginTTM":62.5,"roeTTM":106.7,"currentDividendYieldTTM":0.34,"bookValuePerShareQuarterly":11.065,"totalDebt/totalEquityQuarterly":0.1214,"cashPerSharePerShareQuarterly":4.0552,"52WeekPriceReturnDaily":30.1,"13WeekPriceReturnDaily":-8.2,"52WeekHigh":243.37,"52WeekLow":124.5}},
 "stock/profile2": {"name":"NVIDIA Corp","shareOutstanding":24100,"finnhubIndustry":"Semiconductors","country":"US"},
 "stock/peers": ["NVDA","AVGO","AMD","MRVL","MRVL"],
 "calendar/ipo": {"ipoCalendar":[{"date":"2099-12-04","exchange":"NASDAQ Global","name":"Test SPAC","numberOfShares":10000000,"price":"10.00","status":"expected","symbol":"TSPC","totalSharesValue":115000000},{"date":"2026-11-25","exchange":"NYSE","name":"Priced Co","numberOfShares":5000000,"price":"20.00","status":"priced","symbol":"PRCO","totalSharesValue":100000000}]}
}
def relay(r):
    path = r.request.url.split("workers.dev/",1)[1].split("?")[0]
    return r.fulfill(body=_j.dumps(FX.get(path, {})), content_type="application/json", headers={"Access-Control-Allow-Origin":"*"})
def route(r):
    u = r.request.url
    if 'workers.dev/' in u: return relay(r)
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

    perr=[]
    pg.on('console', lambda m: perr.append(m.text) if m.type=='error' and 'net::' not in m.text and 'Failed to load' not in m.text else None)
    for c in ["NVDA ANR","NVDA EM","NVDA SURP","NVDA INS","NVDA EVT","NVDA BETA","NVDA EV","NVDA RV","NVDA RVC","NVDA SPLC","IPOTRA","IPO","SIE GY ANR"]:
        pg.fill('#cmd',''); pg.type('#cmd', c); pg.wait_for_timeout(300); pg.press('#cmd','Enter'); pg.wait_for_timeout(1500)
        fr=[f for f in pg.frames if 'company.html' in f.url]
        f=fr[-1] if fr else None
        txt = f.inner_text('#view')[:110].replace('\n',' | ') if f else 'NO FRAME'
        print(f"{c:12} {pg.inner_text('#msg')[:45]:45} :: {txt}")
        if f: print('   src:', f.inner_text('#src')[:100])
        for n in [n for n in pg.evaluate('grid.engine.nodes.map(n=>n.id)') if n.startswith('fn|')]:
            pg.evaluate('id => { const n = grid.engine.nodes.find(x => x.id === id); grid.removeWidget(n.el); }', n)
    print('page errors:', errs or 'none'); print('console errors:', perr or 'none')
    b.close()
