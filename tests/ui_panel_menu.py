import os as _os, sys as _sys; _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__))); from paths import *  # repo-relative paths (tests/paths.py)
import mimetypes, os, sys
from playwright.sync_api import sync_playwright
ROOT=ROOT
FAKE=open(TESTS + '/fake-gridstack.js').read()
def route(r):
    u=r.request.url
    if u.startswith('http://sandy.test/'):
        path=os.path.join(ROOT,u.split('http://sandy.test/',1)[1].split('?')[0].split('#')[0])
        if os.path.isfile(path): return r.fulfill(path=path,content_type=mimetypes.guess_type(path)[0] or 'text/plain')
        return r.fulfill(status=404,body='')
    if 'gridstack-all.js' in u: return r.fulfill(body=FAKE,content_type='application/javascript')
    if 'fonts.g' in u: return r.continue_()
    return r.abort()
errs=[]; bad=[]
def check(n,c,i=''):
    print(('PASS ' if c else 'FAIL ')+n, i if not c else '');  c or bad.append(n)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=CHROME_ARGS)
    pg=b.new_page(viewport={'width':1400,'height':900}); pg.route('**/*',route)
    pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('http://sandy.test/sandy-terminal/terminal.html'); pg.wait_for_timeout(1500)
    ids=lambda: pg.evaluate('grid.engine.nodes.map(n=>n.id)')
    check('closed at start', pg.is_hidden('#pm'))
    pg.click('#add'); pg.wait_for_timeout(300)
    check('opens', pg.is_visible('#pm'))
    check('filter focused', pg.evaluate('document.activeElement.id')=='pmq')
    grps=pg.eval_on_selector_all('#pmlist .grp','e=>e.map(x=>x.textContent)'); print('groups',grps)
    print('count', pg.inner_text('#pmcount'))
    pg.screenshot(path=OUT + '/pm1.png')
    # add a closed panel via click
    n0=len(ids())
    row=pg.locator('#pmlist .row', has_text='TV WALL').first if pg.locator('#pmlist .row', has_text='TV WALL').count() else None
    pg.fill('#pmq','XAST'); pg.wait_for_timeout(150)
    print('xast rows', pg.eval_on_selector_all('#pmlist .row','e=>e.map(x=>x.innerText.replace(/\\s+/g," "))'))
    pg.press('#pmq','Enter'); pg.wait_for_timeout(300)
    check('XAST added & menu closed', 'xasset' in ids() and pg.is_hidden('#pm'), ids())
    pg.click('#add'); pg.fill('#pmq','gex'); pg.wait_for_timeout(150)
    pg.press('#pmq','Enter'); pg.wait_for_timeout(500)
    check('GEX function panel added', any(i.startswith('fn|GEX') for i in ids()), ids())
    pg.click('#add'); pg.fill('#pmq','xast'); pg.wait_for_timeout(150)
    check('XAST marked on screen', 'ON SCREEN' in pg.inner_text('#pmlist .row'))
    pg.fill('#pmq',''); pg.press('#pmq','ArrowDown'); pg.press('#pmq','ArrowDown')
    check('arrow keys move', pg.evaluate('pmHi')==2)
    pg.click('#pmhide'); pg.wait_for_timeout(100)
    check('hide open hides on-screen rows', 'ON SCREEN' not in pg.inner_text('#pmlist'))
    pg.click('#pmhide')
    pg.press('#pmq','Escape'); check('esc closes', pg.is_hidden('#pm'))
    pg.click('#add'); pg.mouse.click(700,600); pg.wait_for_timeout(100); check('outside click closes', pg.is_hidden('#pm'))
    # screens
    for scr in ['OPTIONS','MACRO']:
        pg.evaluate(f'goScreen("{scr}")'); pg.wait_for_timeout(600)
        pg.click('#add'); pg.wait_for_timeout(200)
        print(scr, pg.eval_on_selector_all('#pmlist .grp','e=>e.map(x=>x.textContent)')[:3], pg.inner_text('#pmcount'))
        pg.screenshot(path=fOUT + '/pm-{scr}.png'); pg.press('#pmq','Escape')
    pg.set_viewport_size({'width':700,'height':500}); pg.click('#add'); pg.wait_for_timeout(200)
    bb=pg.evaluate('(r=>[r.left,r.right,r.bottom])(pm.getBoundingClientRect())'); check('fits small window', bb[0]>=0 and bb[1]<=700 and bb[2]<=500, bb)
    pg.screenshot(path=OUT + '/pm-small.png')
    check('no page errors', not errs, errs)
    print('FAILED', bad)
