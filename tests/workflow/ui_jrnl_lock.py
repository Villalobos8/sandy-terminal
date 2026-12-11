# JRNL password protection end to end: set, share between panels, LOCK, unlock, encrypted export and import.
# Served over https://sandy.test (WebCrypto needs a secure page); same files and mocks as the harness.
import os as _os, sys as _sys; _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)) + '/..'); from paths import *  # repo-relative paths (tests/paths.py)
import sys, json; sys.path.insert(0, TESTS + '/workflow')
from harness import *
from playwright.sync_api import sync_playwright
import os, mimetypes
def sroute(r):   # https://sandy.test: the same files as the harness's http address (WebCrypto needs a secure page)
    u = r.request.url
    if u.startswith('https://sandy.test/'):
        rel = u.split('https://sandy.test/', 1)[1].split('?')[0].split('#')[0]
        if rel.endswith('assets/sandyvol.js'): return r.fulfill(body=FAKE_VOL, content_type='application/javascript')
        path = os.path.join(ROOT, rel)
        if os.path.isfile(path): return r.fulfill(path=path, content_type=mimetypes.guess_type(path)[0] or 'text/plain')
        return r.fulfill(status=404, body='')
    return route(r)

bad = []
def check(n, c, info=''):
    print(('PASS ' if c else 'FAIL ') + n, '' if c else info)
    if not c: bad.append(n)
T = {"id": "a1", "t": "NVDA", "side": "L", "inst": "S", "qty": 10, "entry": 100, "date": "2026-11-02", "stop": 95, "target": 120, "review": "2027-01-30", "setup": "BREAKOUT", "conv": 4, "thesis": "secret thesis"}
state = {"v": 1, "acct": 100000, "trades": [T]}
PW = "correct horse battery staple"
errs = []
J = 'https://sandy.test/sandy-terminal/panels/jrnl.html'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS)
    ctx = b.new_context(viewport={'width': 1400, 'height': 900}, accept_downloads=True)
    ctx.route('**/*', sroute)
    ctx.on('page', lambda pg: pg.on('pageerror', lambda e: errs.append(str(e))))
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('https://sandy.test/sandy-terminal/panels/hours.html')
    pg.evaluate('s => { localStorage.clear(); localStorage.setItem("mt-journal-v1", JSON.stringify(s)); }', state)
    pg.goto(J); pg.wait_for_timeout(1200)
    check('plain journal shows the trade', 'NVDA' in pg.inner_text('#view'))
    pg.click('#pwb'); pg.wait_for_timeout(200)
    ins = pg.locator('form.pw input[type=password]')
    check('set-password form has two password fields', ins.count() == 2)
    ins.nth(0).fill(PW); ins.nth(1).fill(PW + 'x'); pg.click('form.pw button[type=submit]'); pg.wait_for_timeout(200)
    check('mismatch refused', 'differ' in pg.inner_text('form.pw .err'))
    ins.nth(0).fill('short'); ins.nth(1).fill('short'); pg.click('form.pw button[type=submit]'); pg.wait_for_timeout(500)
    check('short password refused', '10 characters' in pg.inner_text('form.pw .err'), pg.inner_text('form.pw .err'))
    ins.nth(0).fill(PW); ins.nth(1).fill(PW); pg.click('form.pw button[type=submit]'); pg.wait_for_timeout(2500)
    ls = pg.evaluate('({ p: localStorage.getItem("mt-journal-v1"), e: localStorage.getItem("mt-journal-enc-v1") })')
    check('encrypted copy stored, plain removed', ls['e'] and not ls['p'], ls)
    check('stored text has no trade data', 'NVDA' not in (ls['e'] or '') and 'secret' not in (ls['e'] or ''))
    check('trades still shown after setting', 'NVDA' in pg.inner_text('#view'))
    check('LOCK button visible', pg.is_visible('#lockb'))
    # second panel in the same tab context gets the key from the open one
    p2 = ctx.new_page(); p2.goto(J); p2.wait_for_timeout(1500)
    check('second panel opens without the password', 'NVDA' in p2.inner_text('#view') and not p2.locator('form.pw').count(), p2.inner_text('#view')[:200])
    pg.click('#lockb'); pg.wait_for_timeout(500)
    check('LOCK locks this panel', 'JOURNAL LOCKED' in pg.inner_text('#view') and 'NVDA' not in pg.inner_text('#view'))
    check('LOCK locks the other panel too', 'JOURNAL LOCKED' in p2.inner_text('#view') and 'NVDA' not in p2.inner_text('#view'))
    p2.close()
    pg.reload(); pg.wait_for_timeout(1200)
    check('after reload: locked', 'JOURNAL LOCKED' in pg.inner_text('#view'))
    pg.fill('form.pw input', 'wrong password here'); pg.click('form.pw button[type=submit]'); pg.wait_for_timeout(2500)
    check('wrong password refused', 'Wrong password' in pg.inner_text('form.pw .err'))
    pg.fill('form.pw input', PW); pg.click('form.pw button[type=submit]'); pg.wait_for_timeout(2500)
    check('right password opens it', 'NVDA' in pg.inner_text('#view'))
    # a new trade saved while unlocked stays encrypted
    pg.evaluate('() => { const s = SandyJournal.load(); s.trades.push(Object.assign({}, s.trades[0], { id: "a2", t: "AMD" })); SandyJournal.save(s); }'); pg.wait_for_timeout(500)
    e2 = pg.evaluate('localStorage.getItem("mt-journal-enc-v1")')
    check('save re-encrypts (new iv)', json.loads(e2)['iv'] != json.loads(ls['e'])['iv'] and 'AMD' not in e2)
    # export
    with pg.expect_download() as dl: pg.click('#exp')
    path = dl.value.path(); txt = open(path, encoding='utf-8').read()
    check('export is encrypted', 'kdf' in txt and 'NVDA' not in txt, txt[:100])
    check('export file name says encrypted', 'encrypted' in dl.value.suggested_filename, dl.value.suggested_filename)
    # import in another browser profile (plain journal there)
    c2 = b.new_context(); c2.route('**/*', sroute); q = c2.new_page(); q.on('pageerror', lambda e: errs.append(str(e)))
    q.goto(J); q.wait_for_timeout(1000)
    q.set_input_files('#impf', path); q.wait_for_timeout(800)
    check('import asks for the file password', 'PASSWORD PROTECTED' in q.inner_text('#view'))
    q.fill('form.pw input', 'nope nope nope'); q.click('form.pw button[type=submit]'); q.wait_for_timeout(2500)
    check('wrong file password: import fails', 'WRONG PASSWORD' in q.inner_text('#status'), q.inner_text('#status'))
    q.set_input_files('#impf', []); q.set_input_files('#impf', path); q.wait_for_timeout(800)
    q.fill('form.pw input', PW); q.click('form.pw button[type=submit]'); q.wait_for_timeout(2500)
    n_imp = q.evaluate('SandyJournal.load().trades.map(t => t.id).join()'); check('import with the password', n_imp == 'a1,a2', n_imp)
    # brief / ask see the journal locked
    pg.click('#lockb'); pg.wait_for_timeout(300)
    r = pg.evaluate('async () => { await SandyJournal.open(); return SandyJournal.load(); }')
    check('locked journal reads as empty + locked', r.get('locked') is True and r['trades'] == [])
    check('no page errors', not errs, errs)
    b.close()
print('FAILED', bad)
