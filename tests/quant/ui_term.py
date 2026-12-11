from urllib.parse import urlsplit   # route handlers match the host exactly, not as a substring
import os as _os, sys as _sys; _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)) + '/..'); from paths import *  # repo-relative paths (tests/paths.py)
import mimetypes, os
from playwright.sync_api import sync_playwright
ROOT=ROOT; FAKE=open(TESTS + '/fake-gridstack.js').read(); SYMS=open(DATA + '/symbols.json').read(); errs=[]
def route(r):
    u=r.request.url
    if u.startswith('http://sandy.test/'):
        p=os.path.join(ROOT,u.split('http://sandy.test/',1)[1].split('?')[0].split('#')[0])
        if os.path.isfile(p): return r.fulfill(path=p,content_type=mimetypes.guess_type(p)[0] or 'text/plain')
        return r.fulfill(status=404,body='')
    if 'gridstack-all.js' in u: return r.fulfill(body=FAKE,content_type='application/javascript')
    if urlsplit(u).hostname == 'raw.githubusercontent.com' and 'symbols.json' in u: return r.fulfill(body=SYMS,content_type='application/json')
    return r.abort()
res=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=CHROME_ARGS); pg=b.new_page(viewport={'width':1600,'height':1000}); pg.route('**/*',route); pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('http://sandy.test/sandy-terminal/terminal.html'); pg.wait_for_timeout(2500)
    ids=lambda: pg.evaluate('grid.engine.nodes.map(n=>n.id)')
    def run(c):
        before=set(ids()); pg.fill('#cmd',''); pg.type('#cmd',c); pg.wait_for_timeout(400); pg.press('#cmd','Enter'); pg.wait_for_timeout(600); return [i for i in ids() if i not in before]
    for c,want in [('KO PEP PAIR','fn|PAIR|NYSE:KO,NASDAQ:PEP|KO US vs PEP US'),('NVDA US EQUITY VRP','fn|VRP|NASDAQ:NVDA|NVDA US'),('FACT','fn|FACT|NASDAQ:NVDA|NVDA US'),('AAPL SEAS','fn|SEAS|NASDAQ:AAPL|AAPL US'),('RBT','fn|RBT|NASDAQ:AAPL|AAPL US')]:
        n=run(c); ok=want in n; res.append(ok); print(('PASS ' if ok else 'FAIL ')+c, n)
    src=pg.evaluate('[...document.querySelectorAll("iframe")].map(f=>f.src).filter(s=>s.includes("quant.html"))')
    print(src[:2]); res.append(any('f=PAIR&s=NYSE%3AKO%2CNASDAQ%3APEP' in s for s in src))
    pg.reload(); pg.wait_for_timeout(2000); ok='fn|PAIR|NYSE:KO,NASDAQ:PEP|KO US vs PEP US' in ids(); res.append(ok); print(('PASS' if ok else 'FAIL')+' survives reload')
    pg.goto('http://sandy.test/sandy-terminal/panels/help.html'); pg.wait_for_timeout(1500); t=pg.inner_text('body'); ok='QUANT' in t and 'VRP' in t; res.append(ok); print(('PASS' if ok else 'FAIL')+' HELP lists QUANT')
    print('errors',errs); b.close()
print('ALL PASS' if all(res) and not errs else 'FAILED')
