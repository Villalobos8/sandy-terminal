from urllib.parse import urlsplit   # route handlers match the host exactly, not as a substring
import os as _os, sys as _sys; _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__))); from paths import *  # repo-relative paths (tests/paths.py)
import mimetypes, os, json, math, datetime, re, random
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright
ROOT=ROOT; FAKE=open(TESTS + '/fake-gridstack.js').read(); SYMS=open(DATA + '/symbols.json').read(); RATES=open(DATA + '/rates.json').read()
random.seed(1); S0=140.0; today=datetime.date.today()
EXPS=[(today+datetime.timedelta(days=d)).isoformat() for d in [7,14,21,28,45,63,91,126,182,273,365,456,547,730]]
def occ(e,cp,k): return "NVDA"+e[2:4]+e[5:7]+e[8:10]+cp+"%08d"%int(k*1000)
CONS=[]; SNAP={}
for e in EXPS:
    T=(datetime.date.fromisoformat(e)-today).days/365; SNAP[e]={}
    for k in range(70,215,5):
        m=math.log(k/S0); iv=0.42+0.9*m*m/(1+3*T)-0.25*m+0.06*math.sqrt(T)
        F=S0*math.exp(0.04*T); sd=iv*math.sqrt(T); d1=(math.log(F/k)+sd*sd/2)/sd; d2=d1-sd
        Nf=lambda x: 0.5*(1+math.erf(x/math.sqrt(2)))
        px={"C":math.exp(-0.04*T)*(F*Nf(d1)-k*Nf(d2)),"P":math.exp(-0.04*T)*(k*Nf(-d2)-F*Nf(-d1))}
        for cp in "CP":
            s=occ(e,cp,k); oi=0 if random.random()<.12 else random.randint(1,5000)
            CONS.append({"symbol":s,"expiration_date":e,"open_interest":str(oi)})
            mid=px[cp]; sp=max(0.02,mid*0.04)
            SNAP[e][s]={"latestQuote":{"bp":round(max(0,mid-sp/2),4),"ap":round(mid+sp/2,4),"t":"2026-12-04T20:59:00Z"},"latestTrade":{"p":mid},"impliedVolatility":iv}
calls=[]
def route(r):
    u=r.request.url
    if 'workers.dev/' in u:
        path=u.split('workers.dev/',1)[1]; calls.append(path); pu=urlparse('http://x/'+path); qs=parse_qs(pu.query)
        if 'options/contracts' in path:
            gte=qs.get('expiration_date_gte',[''])[0]; lte=qs.get('expiration_date_lte',[''])[0]
            body={"option_contracts":[c for c in CONS if gte<=c["expiration_date"]<=lte]}
        elif 'options/snapshots' in path: body={"snapshots":SNAP.get(qs['expiration_date'][0],{})}
        elif 'stocks/' in path and 'snapshot' in path: body={"latestTrade":{"p":S0,"t":today.isoformat()},"prevDailyBar":{"c":138}}
        else: body={}
        return r.fulfill(body=json.dumps(body),content_type='application/json',headers={"Access-Control-Allow-Origin":"*"})
    if u.startswith('http://sandy.test/'):
        path=os.path.join(ROOT,u.split('http://sandy.test/',1)[1].split('?')[0].split('#')[0])
        if os.path.isfile(path): return r.fulfill(path=path,content_type=mimetypes.guess_type(path)[0] or 'text/plain')
        return r.fulfill(status=404,body='')
    if 'gridstack-all.js' in u: return r.fulfill(body=FAKE,content_type='application/javascript')
    if urlsplit(u).hostname == 'raw.githubusercontent.com' and 'symbols.json' in u: return r.fulfill(body=SYMS,content_type='application/json')
    if urlsplit(u).hostname == 'raw.githubusercontent.com' and 'rates.json' in u: return r.fulfill(body=RATES,content_type='application/json')
    return r.abort()
errs=[]; res=[]
def check(n,c,i=''): res.append(c); print(('PASS ' if c else 'FAIL ')+n, '' if c else i)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=CHROME_ARGS)
    pg=b.new_page(viewport={'width':900,'height':700}); pg.route('**/*',route); pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('http://sandy.test/sandy-terminal/panels/opt.html#f=IVS&s=NASDAQ:NVDA&lb=NVDA%20US'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(3000)
    txt=pg.inner_text('#view'); print('  ', txt[:420].replace('\n',' | '))
    m=re.search(r'FEED IV GAP \(MEDIAN\)\s*([\d.]+) pts',txt); check('own IV close to feed IV on mock (rate differs: < 1 pt)', m and float(m.group(1))<1, m and m.group(0))
    check('default open interest 100', pg.evaluate('document.getElementById("oi").value')=='100')
    # Unit checks on ivsSurface with exact synthetic chains
    U=pg.evaluate('''() => {
      const out = {}, S = 100, now = Date.now(), exps = ["2027-01-15", "2027-03-19", "2027-06-18", "2027-12-17"];
      const sig = (m, T) => 0.30 + 0.20 * (m - 1) ** 2 - 0.15 * (m - 1) + 0.02 * Math.sqrt(T);
      const mk = (tweak) => exps.map((e, i) => { const T = M.yearFrac(e), r = rAt(T), F = S * Math.exp((r - 0.01) * T), rows = [];
        for (let k = 60; k <= 140; k += 2.5) for (const cp of ["C", "P"]) { let v = sig(k / F, T); if (tweak) v = tweak(e, k, cp, v, F, T);
          const p = M.bsPrice(cp, F * Math.exp(-r * T), k, T, r, 0, v), sp = Math.max(.02, p * .02);
          rows.push({ k, cp, exp: e, bid: Math.max(0, p - sp / 2), ask: p + sp / 2, oi: 1000, qt: now, iv: v, sym: e + cp + k }); }
        return rows; });
      let G = ivsSurface(mk(), exps, S * 1.003, { minOI: 100, span: 0.3 });
      out.fwdErr = Math.max(...G.rows.map((r, i) => { const T = M.yearFrac(exps[i]); return Math.abs(r.F / (S * Math.exp((rAt(T) - 0.01) * T)) - 1); }));
      out.how = G.rows.map(r => r.how).join(",");
      out.ivErr = G.feedGap; out.cal = G.cal; out.fly = G.fly; out.spike = G.drop.spike;
      // Injected problems: a spike, a stale quote, a wide spread, low OI, and a calendar inversion on the last expiry
      const bad = mk((e, k, cp, v) => (e === exps[1] && k === 110 ? v + 0.25 : e === exps[3] ? v * 0.6 : v));
      bad[0].forEach(o => { if (o.k === 120) o.qt = now - 3600e3; if (o.k === 125) { o.bid = o.bid * .2; } if (o.k === 130) o.oi = 5; });
      G = ivsSurface(bad, exps, S, { minOI: 100, span: 0.3 });
      out.spikeRows = G.rows.map(r => r.exp + ':' + r.n);
      out.bad = { spike: G.drop.spike, stale: G.drop.stale, quote: G.drop.quote, oi: G.drop.oi, cal: G.cal };
      // Butterfly kink: a dip at one strike makes call prices non-convex
      G = ivsSurface(mk((e, k, cp, v) => e === exps[2] && Math.abs(k - 100) < 3 ? v - 0.04 : v), exps, S, { minOI: 100, span: 0.3 });
      out.flyKink = G.fly + G.drop.spike;
      return out; }''')
    print('   unit:', U)
    check('parity forward within 0.05%', U['fwdErr'] < 5e-4 and U['how'] == 'PARITY,PARITY,PARITY,PARITY', U)
    check('IV recovered within 0.05 pts', U['ivErr'] < 5e-4, U)
    check('clean surface: no flags, no spikes', U['cal'] == 0 and U['fly'] == 0 and U['spike'] == 0, U)
    check('spike removed', U['bad']['spike'] >= 1, U)
    check('stale, wide-spread and low-OI quotes dropped', U['bad']['stale'] >= 1 and U['bad']['quote'] >= 1 and U['bad']['oi'] >= 1, U)
    check('calendar inversion flagged', U['bad']['cal'] >= 3, U)
    check('butterfly kink caught (flag or spike)', U['flyKink'] >= 1, U)
    check('3D canvas drawn', pg.evaluate('!!document.getElementById("cv") && document.getElementById("cv")._pts.length>50'))
    check('14 expiries loaded', len([c for c in calls if 'snapshots' in c])==14, len([c for c in calls if 'snapshots' in c]))
    pg.screenshot(path=OUT + '/ivs3d.png')
    box=pg.query_selector('#cv').bounding_box(); pg.mouse.move(box['x']+200,box['y']+150); pg.mouse.down(); pg.mouse.move(box['x']+320,box['y']+120,steps=5); pg.mouse.up(); pg.wait_for_timeout(300)
    pg.screenshot(path=OUT + '/ivs3d_rot.png')
    pg.click('[data-v="MAP"]'); pg.wait_for_timeout(500)
    rows=pg.evaluate('document.querySelectorAll("#view table tr").length'); check('heatmap rows', rows>=13, rows)
    pg.screenshot(path=OUT + '/ivsmap.png')
    pg.select_option('#oi','500'); pg.wait_for_timeout(400); t2=pg.inner_text('#view'); m=re.search(r'QUOTES USED · DROPPED\s*(\d+) · (\d+)',t2); print('   oi>=500:',m.groups() if m else t2[:200])
    pg.click('[data-a="K"]'); pg.wait_for_timeout(300); check('strike axis labels', '14' in pg.inner_text('#view table tr'))
    # OMON on the parity forward; OVME/OSA chain IV from the OTM contract
    pg.goto('http://sandy.test/sandy-terminal/panels/opt.html#f=OMON&s=NASDAQ:NVDA&lb=NVDA%20US'); pg.reload(); pg.wait_for_timeout(2500)
    om=pg.inner_text('#view'); mm=re.search(r'FORWARD · IMPLIED SPOT\s*([\d.,]+) · ([\d.,]+)', om); print('   OMON:', mm and mm.group(0))
    check('OMON implied spot ~ 140 from parity', mm and abs(float(mm.group(2).replace(',',''))-140) < 0.3, om[:300])
    ivs_atm=pg.evaluate("""() => [...document.querySelectorAll('tr.atm td')].map(td => td.textContent)""")
    print('   OMON ATM row:', ivs_atm)
    pg.goto('http://sandy.test/sandy-terminal/panels/calc.html#f=OVME&s=NASDAQ:NVDA&lb=NVDA%20US'); pg.reload(); pg.wait_for_timeout(2500)
    civ=pg.evaluate("""async () => { const e = (await SandyMkt.expirations('NVDA'))[4], T = SandyMkt.yearFrac(e);
       const a = await chainIV('NVDA', 'C', 120, new Date(e + 'T12:00:00Z'), 139, 0), b = await chainIV('NVDA', 'P', 120, new Date(e + 'T12:00:00Z'), 139, 0);
       const m = Math.log(120 / 140), want = 0.42 + 0.9 * m * m / (1 + 3 * T) - 0.25 * m + 0.06 * Math.sqrt(T); return { a, b, want }; }""")
    print('   chainIV:', civ)
    check('OVME chain IV uses the OTM put for a low strike, either side asked', civ['a'] and civ['a']['cp']=='P' and civ['b']['cp']=='P' and abs(civ['a']['v']-civ['b']['v'])<1e-9)
    check('OVME chain IV near the generating vol (< 1.5 pts; mock rate differs)', abs(civ['a']['v']-civ['want'])<0.015, civ)
    pg.goto('http://sandy.test/sandy-terminal/panels/opt.html#f=IVS&s=XETR:SIE&lb=SIE%20GY'); pg.reload(); pg.wait_for_timeout(800)
    check('non-US message', 'US listings' in pg.inner_text('#view'))
    # In the terminal
    pg2=b.new_page(viewport={'width':1600,'height':1000}); pg2.route('**/*',route); pg2.on('pageerror',lambda e: errs.append(str(e)))
    pg2.goto('http://sandy.test/sandy-terminal/terminal.html'); pg2.evaluate('localStorage.clear()'); pg2.reload(); pg2.wait_for_timeout(2000)
    pg2.fill('#cmd',''); pg2.type('#cmd','AMD US EQUITY IVS'); pg2.wait_for_timeout(300); pg2.press('#cmd','Enter'); pg2.wait_for_timeout(800)
    check('IVS command opens panel', 'fn|IVS|NASDAQ:AMD|AMD US' in pg2.evaluate('grid.engine.nodes.map(n=>n.id)'), pg2.inner_text('#msg'))
    pg2.select_option('#preset','OPTIONS'); pg2.wait_for_timeout(600)
    ids=pg2.evaluate('grid.engine.nodes.map(n=>n.id)'); check('IVS on OPTIONS screen', 'fn|IVS|NASDAQ:NVDA|NVDA US' in ids, ids)
    pg2.fill('#cmd',''); pg2.type('#cmd','TSLA US EQUITY'); pg2.wait_for_timeout(300); pg2.press('#cmd','Enter'); pg2.wait_for_timeout(800)
    check('IVS follows TSLA', 'fn|IVS|NASDAQ:TSLA|TSLA US' in pg2.evaluate('grid.engine.nodes.map(n=>n.id)'))
    print('errors:',errs); print(sum(res),'of',len(res),'passed'); b.close()
