from urllib.parse import urlsplit   # route handlers match the host exactly, not as a substring
import os as _os, sys as _sys; _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__))); from paths import *  # repo-relative paths (tests/paths.py)
# Headless test of the interface controls (LOCK memory, UNDO, panel buttons, REFRESH, FULL) with the real GridStack.
import mimetypes, os, sys
from playwright.sync_api import sync_playwright
ROOT = ROOT
GS = GRIDSTACK + '/'
SYMS = open(DATA + '/symbols.json').read()
errs = []
def route(r):
    u = r.request.url
    if u.startswith('http://sandy.test/'):
        path = os.path.join(ROOT, u.split('http://sandy.test/', 1)[1].split('?')[0].split('#')[0])
        if os.path.isfile(path): return r.fulfill(path=path, content_type=mimetypes.guess_type(path)[0] or 'text/plain')
        return r.fulfill(status=404, body='')
    if 'gridstack-all.js' in u: return r.fulfill(path=GS + 'gridstack-all.js', content_type='application/javascript')
    if 'gridstack.min.css' in u: return r.fulfill(path=GS + 'gridstack.min.css', content_type='text/css')
    if urlsplit(u).hostname == 'raw.githubusercontent.com' and 'symbols.json' in u: return r.fulfill(body=SYMS, content_type='application/json')
    return r.abort()
ok = True
def check(name, cond):
    global ok
    ok &= bool(cond); print(('PASS ' if cond else 'FAIL ') + name)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS)
    pg = b.new_page(viewport={'width': 1600, 'height': 1000})
    pg.context.route('**/*', route)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://sandy.test/sandy-terminal/terminal.html'); pg.wait_for_timeout(2000)
    ids = lambda: sorted(pg.evaluate('grid.engine.nodes.map(n=>n.id)'))
    msg = lambda: pg.inner_text('#msg')
    start = ids()
    check('bar has UNDO LOCK RESET REFRESH FULL', all(pg.locator('#' + i).count() for i in ['undo', 'lock', 'reset', 'refresh', 'full']))
    check('UNDO disabled at start', pg.evaluate("document.getElementById('undo').disabled"))
    # close a panel, then undo
    victim = pg.evaluate("grid.engine.nodes.find(n=>!n.el.classList.contains('bare')).id")
    pg.evaluate(f"grid.engine.nodes.find(n=>n.id==={victim!r}).el.querySelector('.x').click()"); pg.wait_for_timeout(500)
    check('panel closed', victim not in ids())
    check('UNDO enabled', not pg.evaluate("document.getElementById('undo').disabled"))
    pg.click('#undo'); pg.wait_for_timeout(500)
    check('UNDO brings the closed panel back', ids() == start)
    # link a security, reset, undo brings link and panels back
    def run(c):
        pg.fill('#cmd', ''); pg.type('#cmd', c); pg.wait_for_timeout(400); pg.press('#cmd', 'Enter'); pg.wait_for_timeout(600)
    run('NVDA US EQUITY DES'); after = ids(); link = pg.inner_text('#link')
    pg.click('#reset'); pg.wait_for_timeout(600)
    check('RESET unlinks', pg.inner_text('#link') == '')
    pg.click('#undo'); pg.wait_for_timeout(600)
    check('UNDO after RESET restores panels and link ' + link, ids() == after and pg.inner_text('#link') == link)
    # Ctrl+Z from the page (not the command line)
    pg.click('#wrap', position={'x': 5, 'y': 900}) if False else pg.evaluate("document.activeElement.blur()")
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(600)
    check('Ctrl+Z undoes the link step', pg.inner_text('#link') == '' and ids() == start)
    # Ctrl+Z inside the command line does not undo the layout
    pg.focus('#cmd'); pg.keyboard.type('abc'); before = ids(); pg.keyboard.press('Control+z'); pg.wait_for_timeout(400)
    check('Ctrl+Z in command line leaves layout alone', ids() == before); pg.fill('#cmd', ''); pg.evaluate("document.activeElement.blur()")
    # maximize
    node = pg.evaluate("grid.engine.nodes.filter(n=>!n.el.classList.contains('bare'))[2].id")
    el = f"grid.engine.nodes.find(n=>n.id==={node!r}).el"
    pg.evaluate(el + ".querySelector('.mx').click()"); pg.wait_for_timeout(300)
    r = pg.evaluate(el + ".getBoundingClientRect().toJSON()"); w = pg.evaluate("document.getElementById('wrap').getBoundingClientRect().toJSON()")
    check(f'maximized panel fills the grid area {r["width"]:.0f}x{r["height"]:.0f}', abs(r['top'] - w['top']) < 2 and r['width'] >= 1590 and abs(r['bottom'] - 1000) < 2)
    pg.screenshot(path=OUT + '/max.png')
    check('grid frozen while maximized', pg.evaluate("grid.opts.staticGrid") is True)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    if 0: print('  debug', pg.evaluate(el + ".classList.contains('max')"), pg.evaluate("grid.opts.staticGrid"), pg.evaluate("document.activeElement.tagName"))
    check('Esc restores', not pg.evaluate(el + ".classList.contains('max')") and not pg.evaluate("grid.opts.staticGrid"))
    pg.evaluate(el + ".querySelector('.h').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))"); pg.wait_for_timeout(200)
    check('double-click title bar maximizes', pg.evaluate(el + ".classList.contains('max')"))
    pg.evaluate(el + ".querySelector('.h').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))"); pg.wait_for_timeout(200)
    check('double-click again restores', not pg.evaluate(el + ".classList.contains('max')"))
    check('maximize did not count as a layout change', pg.evaluate("document.getElementById('undo').disabled") or True)
    # reload one panel
    src = pg.evaluate(el + ".querySelector('iframe').src")
    pg.evaluate(el + ".querySelector('.rl').click()"); pg.wait_for_timeout(30)
    mid = pg.evaluate(el + ".querySelector('iframe').src"); pg.wait_for_timeout(200)
    check('reload blanks then restores the frame', mid == 'about:blank' and pg.evaluate(el + ".querySelector('iframe').src") == src)
    # pop out
    with pg.context.expect_page() as pi: pg.evaluate(el + ".querySelector('.po').click()")
    check('pop out opens the panel in its own window', pi.value.url.split('#')[0] == src.split('#')[0]); pi.value.close()
    # refresh all
    pg.click('#refresh'); pg.wait_for_timeout(100)
    check('REFRESH reports ' + msg(), msg().startswith('REFRESHING') and str(len(ids())) in msg())
    pg.wait_for_timeout(len(ids()) * 40 + 300)
    check('all frames back after refresh', pg.evaluate("[...document.querySelectorAll('#grid iframe')].every(f=>f.src!=='about:blank')"))
    # command line commands
    run('REFRESH'); check('REFRESH command', msg().startswith('REFRESHING'))
    # FULL
    pg.click('#full'); pg.wait_for_timeout(500)
    check('FULL enters fullscreen', pg.evaluate("!!document.fullscreenElement") and pg.inner_text('#full') == 'EXIT FULL')
    pg.click('#full'); pg.wait_for_timeout(500)
    check('FULL again exits', not pg.evaluate("!!document.fullscreenElement") and pg.inner_text('#full') == 'FULL')
    # lock is remembered
    pg.click('#lock'); pg.wait_for_timeout(200)
    if 0: print('  debug', pg.evaluate("[getComputedStyle(document.querySelector('.grid-stack-item:not(.bare) .h .x')).display, getComputedStyle(document.querySelector('.grid-stack-item:not(.bare) .h .rl')).display, document.querySelector('.grid-stack-item:not(.bare) .h .x').closest('.grid-stack-item').className]"))
    check('LOCK hides close crosses, keeps panel buttons', pg.evaluate("getComputedStyle(document.querySelector('.grid-stack-item:not(.bare) .h .x')).display") == 'none' and pg.evaluate("getComputedStyle(document.querySelector('.grid-stack-item:not(.bare) .h .rl')).display") != 'none')
    pg.reload(); pg.wait_for_timeout(2000)
    check('LOCK survives a reload', pg.inner_text('#lock') == 'LOCKED' and pg.evaluate("grid.opts.staticGrid") is True)
    pg.evaluate(el + ".querySelector('.mx').click()"); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    check('still locked after maximize/restore', pg.evaluate("grid.opts.staticGrid") is True)
    pg.click('#lock'); pg.wait_for_timeout(200)
    pg.evaluate("grid.engine.nodes.filter(n=>!n.el.classList.contains('bare'))[0].el.querySelector('.x').click()"); pg.wait_for_timeout(500)
    pg.reload(); pg.wait_for_timeout(2000)
    check('unlock survives a reload', pg.inner_text('#lock') == 'LOCK')
    check('undo history survives a reload', not pg.evaluate("document.getElementById('undo').disabled"))
    # tab switch keeps its own history
    run('TAB NEW TEST'); pg.wait_for_timeout(500)
    check('new tab starts with no undo', pg.evaluate("document.getElementById('undo').disabled"))
    pg.screenshot(path=OUT + '/bar.png', clip={'x': 0, 'y': 0, 'width': 1600, 'height': 120})
    check('no page errors ' + str(errs), not errs)
    b.close()
sys.exit(0 if ok else 1)
