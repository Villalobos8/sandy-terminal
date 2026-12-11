from urllib.parse import urlsplit   # route handlers match the host exactly, not as a substring
import os as _os, sys as _sys; _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__))); from paths import *  # repo-relative paths (tests/paths.py)
# Headless UI test for step 4 calculators (panels/calc.html) inside the terminal. Finnhub relay and rates.json are mocked.
import mimetypes, os, json, sys
from playwright.sync_api import sync_playwright
ROOT = ROOT
FAKE = open(TESTS + '/fake-gridstack.js').read()
SYMS = open(DATA + '/symbols.json').read()
RATES = open(DATA + '/rates.json').read()
def rep(year, rev, ni, ebt, op, tax, intx, assets, eq, ca, cl, cash, ar, inv, ap, ppe, debtc, debtn, cogs):
    ic = [["Revenues", rev], ["CostOfRevenue", cogs], ["OperatingIncomeLoss", op], ["InterestExpenseNonoperating", intx],
          ["IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest", ebt], ["IncomeTaxExpenseBenefit", tax], ["NetIncomeLoss", ni]]
    bs = [["CashAndCashEquivalentsAtCarryingValue", cash], ["AccountsReceivableNetCurrent", ar], ["InventoryNet", inv], ["AssetsCurrent", ca], ["PropertyPlantAndEquipmentNet", ppe],
          ["Assets", assets], ["AccountsPayableCurrent", ap], ["LiabilitiesCurrent", cl], ["DebtCurrent", debtc], ["LongTermDebtNoncurrent", debtn], ["StockholdersEquity", eq]]
    cf = [["NetCashProvidedByUsedInOperatingActivities", ni * 1.1], ["PaymentsToAcquirePropertyPlantAndEquipment", 3e9], ["PaymentsOfDividends", 8e8]]
    mk = lambda a: [{"concept": "us-gaap_" + k, "value": v, "unit": "usd", "label": k} for k, v in a]
    return {"year": year, "form": "10-K", "cik": "1045810", "accessNumber": "0001045810-%d-000023" % (year - 2000), "endDate": "%d-01-25 00:00:00" % year,
            "filedDate": "%d-02-25 00:00:00" % year, "report": {"ic": mk(ic), "bs": mk(bs), "cf": mk(cf)}}
FIN = {"data": [rep(2026, 215.9e9, 120.1e9, 141.5e9, 130.4e9, 21.4e9, .259e9, 206.8e9, 157.3e9, 125e9, 32e9, 11e9, 33e9, 19e9, 9e9, 8e9, 0, 8.5e9, 62.5e9),
                rep(2025, 130.5e9, 72.9e9, 84.0e9, 81.5e9, 11.1e9, .247e9, 111.6e9, 79.3e9, 80e9, 18e9, 8.6e9, 23e9, 10e9, 6.3e9, 3.2e9, 0, 8.5e9, 32.6e9),
                rep(2024, 60.9e9, 29.8e9, 33.8e9, 33.0e9, 4.1e9, .257e9, 65.7e9, 43.0e9, 44e9, 10.6e9, 7.3e9, 10e9, 5.3e9, 2.7e9, 3.9e9, 1.25e9, 8.5e9, 16.6e9)]}
MET = {"metric": {"beta": 2.37, "marketCapitalization": 3656452, "totalDebt/totalEquityQuarterly": 0.054, "bookValuePerShareQuarterly": 6.5, "dividendPerShareAnnual": 0.04,
       "dividendPerShareTTM": 0.04, "dividendIndicatedAnnual": 0.04, "dividendGrowthRate5Y": 5, "epsAnnual": 4.9, "roeRfy": 76.3, "3MonthADReturnStd": 48.2,
       "currentDividendYieldTTM": 0.03, "peTTM": 35.1, "pbQuarterly": 30.2, "psTTM": 18.4, "currentRatioQuarterly": 4.4, "roeTTM": 90.1}}
FX = {"stock/metric": MET, "stock/profile2": {"name": "NVIDIA Corp", "marketCapitalization": 3656452, "shareOutstanding": 24100},
      "quote": {"c": 139.05, "pc": 150.57}, "stock/financials-reported": FIN}
calls = []
def route(r):
    u = r.request.url
    if 'workers.dev/' in u:
        path = u.split("workers.dev/", 1)[1].split("?")[0]; calls.append(u.split("workers.dev/", 1)[1])
        return r.fulfill(body=json.dumps(FX.get(path, {})), content_type="application/json", headers={"Access-Control-Allow-Origin": "*"})
    if u.startswith('http://sandy.test/'):
        path = os.path.join(ROOT, u.split('http://sandy.test/', 1)[1].split('?')[0].split('#')[0])
        if os.path.isfile(path): return r.fulfill(path=path, content_type=mimetypes.guess_type(path)[0] or 'text/plain')
        return r.fulfill(status=404, body='')
    if 'gridstack-all.js' in u: return r.fulfill(body=FAKE, content_type='application/javascript')
    if urlsplit(u).hostname == 'raw.githubusercontent.com' and 'symbols.json' in u: return r.fulfill(body=SYMS, content_type='application/json')
    if urlsplit(u).hostname == 'raw.githubusercontent.com' and 'rates.json' in u: return r.fulfill(body=RATES, content_type='application/json')
    return r.abort()
errs, cons = [], []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS)
    ctx = b.new_context(viewport={'width': 1600, 'height': 1000})
    pg = ctx.new_page(); pg.route('**/*', route)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    ctx.on('page', lambda x: None)
    pg.on('console', lambda m: cons.append(m.text) if m.type == 'error' and 'net::' not in m.text and 'Failed to load' not in m.text else None)
    pg.goto('http://sandy.test/sandy-terminal/terminal.html'); pg.wait_for_timeout(2500)
    ids = lambda: pg.evaluate('grid.engine.nodes.map(n=>n.id)')
    def run(c, wait=1800):
        pg.fill('#cmd', ''); pg.type('#cmd', c); pg.wait_for_timeout(300); pg.press('#cmd', 'Enter'); pg.wait_for_timeout(wait)
    def frame(code):
        fr = [f for f in pg.frames if 'calc.html' in f.url and 'f=' + code in f.url]
        return fr[-1] if fr else None
    def show(c, code, n=260):
        run(c); f = frame(code)
        print("\n##", c, "|", pg.inner_text('#msg')[:60], "| panels:", [i for i in ids() if i.startswith('fn|')][-1:])
        if f:
            f.evaluate('1'); errs_f = []
            print("  ", f.inner_text('#view')[:n].replace('\n', ' | '))
            print("   src:", f.inner_text('#src')[:200].replace('\n', ' '))
        else: print("   NO FRAME")
        return f
    show("NVDA US EQUITY WACC", "WACC", 500)
    show("NVDA DDM", "DDM", 400)
    f = show("NVDA OVME", "OVME", 600)
    # OVME: enter market call price → IV; send to OSA
    f.fill('#mC', '12'); f.dispatch_event('#mC', 'input'); pg.wait_for_timeout(200)
    print("   IV row:", [l for l in f.inner_text('#out').split('\n') if 'Implied' in l])
    f.click('#toOSA'); pg.wait_for_timeout(2000)
    o = frame("OSA"); print("   OSA after ADD:", o.inner_text('#view')[:400].replace('\n', ' | ') if o else "NO OSA FRAME")
    if o:
        o.click('#hz button[data-v="7"]'); pg.wait_for_timeout(200); print("   OSA +1W grid row:", [l for l in o.inner_text('#res').split('\n') if l.startswith('0 PTS')])
    show("NVDA DUPONT", "DUPONT", 900)
    show("NVDA RATIO", "RATIO", 700)
    f = show("YAS", "YAS", 500)
    f.click('#ust button[data-v="10"]'); pg.wait_for_timeout(300)
    print("   YAS 10Y template:", f.inner_text('#out')[:200].replace('\n', ' | '))
    f = show("TVM", "TVM", 300)
    f.fill('#fv', ''); f.click('button[data-cpt="fv"]'); pg.wait_for_timeout(200); print("   TVM FV =", f.input_value('#fv'))
    f.click('#mode button[data-v="CF"]'); pg.wait_for_timeout(200); print("   CF:", f.inner_text('#out')[:120].replace('\n', ' | '))
    f = show("PORT", "PORT", 300)
    f.fill('#addh', 'NVDA'); pg.wait_for_timeout(500); f.press('#addh', 'Enter'); pg.wait_for_timeout(1500)
    f.fill('#addh', 'AAPL'); pg.wait_for_timeout(500); f.press('#addh', 'Enter'); pg.wait_for_timeout(1500)
    print("   PORT:", f.inner_text('#out')[:500].replace('\n', ' | '))
    show("SIE GY WACC", "WACC", 200)
    # Re-point: in the NVDA WACC panel, pick AMD from CHANGE SECURITY
    f = [x for x in pg.frames if 'f=WACC' in x.url and 'NVDA' in x.url][0]
    before = ids()
    f.fill('#secq', 'AMD'); pg.wait_for_timeout(600); f.press('#secq', 'Enter'); pg.wait_for_timeout(1500)
    after = ids(); print("\n## REPOINT", [i for i in before if i not in after], "->", [i for i in after if i not in before], "|", pg.inner_text('#msg'))
    # Reload: function panels rebuild
    n1 = sorted(ids()); pg.reload(); pg.wait_for_timeout(2500); n2 = sorted(ids()); print("## reload same layout:", n1 == n2)
    print("finnhub calls:", sorted(set(c.split('?')[0] for c in calls)))
    print('page errors:', errs or 'none'); print('console errors:', cons or 'none')
    b.close()
