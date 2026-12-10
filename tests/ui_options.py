import os as _os, sys as _sys; _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__))); from paths import *  # repo-relative paths (tests/paths.py)
import mimetypes, os, json
from playwright.sync_api import sync_playwright
exec(open(TESTS + '/ui_tabs.py').read().split("errs = []")[0])
errs=[]; res=[]
def check(n,c,i=''): res.append(c); print(('PASS ' if c else 'FAIL ')+n, '' if c else i)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS)
    pg = b.new_page(viewport={'width': 1600, 'height': 1000}); pg.route('**/*', route)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://sandy.test/sandy-terminal/terminal.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(2500)
    ids = lambda: pg.evaluate('grid.engine.nodes.map(n=>n.id)')
    def run(c, wait=900):
        pg.fill('#cmd', ''); pg.type('#cmd', c); pg.wait_for_timeout(350); pg.press('#cmd', 'Enter'); pg.wait_for_timeout(wait)
    opts = pg.evaluate('[...document.querySelectorAll("#preset option")].map(o=>o.textContent)')
    check('OPTIONS in + SCREEN', 'OPTIONS' in opts, opts)
    pg.select_option('#preset', 'OPTIONS'); pg.wait_for_timeout(800)
    i = ids(); print('  ', i)
    want = ['chart','info','fn|OMON|NASDAQ:NVDA|NVDA US','fn|HVG|NASDAQ:NVDA|NVDA US','fn|OVME|NASDAQ:NVDA|NVDA US','fn|OMST|NASDAQ:NVDA|NVDA US','fn|IVS|NASDAQ:NVDA|NVDA US','fn|EVT|NASDAQ:NVDA|NVDA US','fn|SURP|NASDAQ:NVDA|NVDA US','fn|OSA','calendar','vix','news','tech']
    check('default panels on NVDA, no top block', i == want, i)
    srcs = pg.evaluate('[...document.querySelectorAll("iframe")].map(f=>f.getAttribute("src"))')
    check('OMON src', any('opt.html#f=OMON&s=NASDAQ%3ANVDA' in s for s in srcs))
    run('TSLA US EQUITY')
    i = ids(); check('all follow TSLA', all(('TSLA' in x) for x in i if x.startswith('fn|') and x != 'fn|OSA') and 'fn|OMON|NASDAQ:TSLA|TSLA US' in i and 'TSLA' in pg.inner_text('#link'), i)
    check('chart title TSLA', any('CHART <TSLA US>' in t for t in pg.evaluate('[...document.querySelectorAll(".h b")].map(b=>b.textContent)')))
    run('OVME'); check('OVME alone uses TSLA', 'OVME <TSLA US>' in pg.inner_text('#msg'), pg.inner_text('#msg'))
    pg.click('#reset'); pg.wait_for_timeout(600)
    check('reset back to NVDA', 'fn|OMON|NASDAQ:NVDA|NVDA US' in ids(), ids())
    run('AMD US EQUITY'); pg.reload(); pg.wait_for_timeout(2500)
    check('reload keeps OPTIONS tab on AMD', pg.evaluate('tab().base')=='OPTIONS' and 'fn|OMON|NASDAQ:AMD|AMD US' in ids(), ids())
    run('OPTIONS BI'); check('OPTIONS BI reuses tab', pg.evaluate('TABS.length')==2)
    print('errors:', errs); print(sum(res),'of',len(res),'passed')
    b.close()
