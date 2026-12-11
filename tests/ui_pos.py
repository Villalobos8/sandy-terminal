from urllib.parse import urlsplit   # route handlers match the host exactly, not as a substring
import os as _os, sys as _sys; _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__))); from paths import *  # repo-relative paths (tests/paths.py)
# Headless UI test: panels/pos.html (GEX, FLOW, SI, HDS) with a mocked relay and data-pos files, plus the terminal wiring.
import mimetypes, os, json, math, datetime, re, random
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright
ROOT=ROOT; FAKE=open(TESTS + '/fake-gridstack.js').read(); SYMS=open(DATA + '/symbols.json').read(); RATES=open(DATA + '/rates.json').read()
random.seed(2); S0=100.0; now=datetime.datetime.utcnow(); today=now.date()
SESSION=(today-datetime.timedelta(days=1)).isoformat(); OID=(today-datetime.timedelta(days=2)).isoformat()
EXPS=[(today+datetime.timedelta(days=d)).isoformat() for d in [3,10,17,45,90,200]]
def occ(e,cp,k): return "TEST"+e[2:4]+e[5:7]+e[8:10]+cp+"%08d"%int(k*1000)
Nf=lambda x: 0.5*(1+math.erf(x/math.sqrt(2)))
CONS=[]; SNAP={}
for e in EXPS:
    T=((datetime.datetime.fromisoformat(e+"T21:00:00")-now).total_seconds())/86400/365
    for k in range(60,141,1):
        iv=0.35-0.2*math.log(k/S0)+0.4*math.log(k/S0)**2; F=S0*math.exp(0.04*T); sd=iv*math.sqrt(T); d1=(math.log(F/k)+sd*sd/2)/sd; d2=d1-sd
        px={"C":math.exp(-0.04*T)*(F*Nf(d1)-k*Nf(d2)),"P":math.exp(-0.04*T)*(k*Nf(-d2)-F*Nf(-d1))}
        for cp in "CP":
            s=occ(e,cp,k)
            # heavy puts at 95, heavy calls at 105 → put wall 95, call wall 105
            oi=(40000 if (cp=="P" and k==95) else 30000 if (cp=="C" and k==105) else random.randint(0,800))
            CONS.append({"symbol":s,"expiration_date":e,"strike_price":str(k),"open_interest":str(oi),"open_interest_date":OID})
            mid=px[cp]; sp=max(0.02,mid*0.03)
            o={"latestQuote":{"bp":round(max(0,mid-sp/2),4),"ap":round(mid+sp/2,4),"t":now.isoformat()+"Z"},"latestTrade":{"p":round(mid,2)}}
            vol=0
            if e==EXPS[1] and cp=="C" and k==110: vol=9000      # unusual: far above OI and normal
            elif random.random()<.3: vol=random.randint(1,300)
            if vol: o["dailyBar"]={"t":SESSION+"T05:00:00Z","v":vol,"vw":round(mid,3),"n":max(1,vol//20),"c":mid}
            if e==EXPS[2] and cp=="P" and k==90: o["dailyBar"]={"t":"2020-01-02T05:00:00Z","v":7777,"vw":1,"n":3}   # old bar: must be ignored
            SNAP[s]=o
calls=[]
def route(r):
    u=r.request.url
    if 'workers.dev/' in u:
        path=u.split('workers.dev/',1)[1]; calls.append(path); qs=parse_qs(urlparse('http://x/'+path).query)
        g=lambda n,d='': qs.get(n,[d])[0]
        def inwin(e,k):
            return (g('expiration_date_gte','0')<=e<=g('expiration_date_lte','9')) and float(g('strike_price_gte','0'))<=k<=float(g('strike_price_lte','1e9'))
        if 'options/contracts' in path: body={"option_contracts":[c for c in CONS if inwin(c["expiration_date"],float(c["strike_price"]))]}
        elif 'options/snapshots' in path: body={"snapshots":{s:o for s,o in SNAP.items() if inwin("20"+s[4:6]+"-"+s[6:8]+"-"+s[8:10],int(s[-8:])/1000)}}
        elif 'options/bars' in path:
            syms=g('symbols').split(','); body={"bars":{s:[{"t":(today-datetime.timedelta(days=i+2)).isoformat()+"T05:00:00Z","c":1,"v":50} for i in range(25)] for s in syms}}
        elif 'stocks/' in path and 'snapshot' in path: body={"latestTrade":{"p":99.2,"t":SESSION+"T20:00:00Z"},"prevDailyBar":{"c":98}}
        else: body={}
        return r.fulfill(body=json.dumps(body),content_type='application/json',headers={"Access-Control-Allow-Origin":"*"})
    if u.startswith('http://sandy.test/'):
        path=os.path.join(ROOT,u.split('http://sandy.test/',1)[1].split('?')[0].split('#')[0])
        if os.path.isfile(path): return r.fulfill(path=path,content_type=mimetypes.guess_type(path)[0] or 'text/plain')
        return r.fulfill(status=404,body='')
    if 'gridstack-all.js' in u: return r.fulfill(body=FAKE,content_type='application/javascript')
    if urlsplit(u).hostname == 'raw.githubusercontent.com' and '/data-pos/short.json' in u: return r.fulfill(body=json.dumps(SHORT),content_type='application/json')
    if urlsplit(u).hostname == 'raw.githubusercontent.com' and '/data-pos/own13f.json' in u: return r.fulfill(body=json.dumps(OWN),content_type='application/json')
    if urlsplit(u).hostname == 'raw.githubusercontent.com' and 'symbols.json' in u: return r.fulfill(body=SYMS,content_type='application/json')
    if urlsplit(u).hostname == 'raw.githubusercontent.com' and 'rates.json' in u: return r.fulfill(body=RATES,content_type='application/json')
    return r.abort()
SO=1_000_000_000
SHORT={"fetched_at":now.strftime("%Y-%m-%dT%H:%M:%SZ"),"meta":{"si_files":["2026-11-13"],"sv_days":[SESSION],"ftd_files":["202611a"]},"t":{
  "TEST":{"si":[["2026-10-15",100e6,20e6,5,None,None],["2026-10-31",120e6,20e6,6,None,None],["2026-11-13",180e6,20e6,9,None,None]],
          "sv":[[(today-datetime.timedelta(days=i)).isoformat(),500+i,1000] for i in range(30,0,-1)],
          "ftd":[[(today-datetime.timedelta(days=30-i)).isoformat(),20e6 if i>=20 else 1000,50] for i in range(30)],"so":SO,"so_d":"2026-10-20"},
  "LOW":{"si":[["2026-11-13",1e6,5e6,0.2,None,None]],"sv":[],"ftd":[],"so":SO,"so_d":"2026-10-20"},
  "FOXA":{"si":[["2026-11-13",9e6,2e6,4.5,None,None]],"sv":[],"ftd":[],"so":None,"so_d":"2019-03-18","so_why":"multi-class"}}}
OWN={"fetched_at":now.strftime("%Y-%m-%dT%H:%M:%SZ"),"meta":{"period":"2026-09-30","prev":"2026-06-30","filers":7000,"filers_prev":9000,"same_filers":6900,"complete":False,"complete_prev":True,"left":2000,"left_prev":0},
  "t":{"TEST":{"q":[3000,600e6,60e9],"p":[2800,580e6,50e9],"same":[2950,2700,590e6,560e6,300,50],"so":SO,"so_d":"2026-10-20",
     "top":[["VANGUARD GROUP INC","102909",90e6,1e6],["BLACKROCK, INC.","2012383",80e6,-2e6]],"buy":[["SOME FUND LP","1",5e6,5e6]],"sell":[["OTHER FUND","2",0,-4e6]]},
     "XOM":{"q":[4339,2.6e9,4e11],"p":[241,1.4e7,1.7e9],"same":[2664,237,2.9e8,1.3e7,2428,1],"so":SO,"suspect":True,"top":[],"buy":[],"sell":[]}}}
errs=[]; res=[]
def check(n,c,i=''): c=bool(c); res.append(c); print(('PASS ' if c else 'FAIL ')+n, '' if c else i)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=CHROME_ARGS)
    pg=b.new_page(viewport={'width':1000,'height':900}); pg.route('**/*',route); pg.on('pageerror',lambda e: errs.append(str(e)))
    base='http://sandy.test/sandy-terminal/panels/pos.html#'
    pg.goto(base+'f=GEX&s=NASDAQ:TEST&lb=TEST%20US'); pg.evaluate('localStorage.clear();sessionStorage.clear()'); pg.reload(); pg.wait_for_timeout(3500)
    t=pg.inner_text('#view'); print('  GEX:', t[:600].replace('\n',' | '))
    check('GEX tiles render', 'NET GEX / 1% MOVE' in t and 'GAMMA FLIP' in t, t[:200])
    check('put wall 95, call wall 105', re.search(r'PUT WALL\s*\$95', t) and re.search(r'CALL WALL\s*\$105', t), t[:400])
    check('spot from parity ≈ 100 (IEX print 99.2 ignored)', re.search(r'SPOT\s*\$100\.0', t) or re.search(r'SPOT\s*\$99\.9', t), t[:120])
    check('two SVG charts', pg.evaluate('document.querySelectorAll("#view svg").length')==2)
    check('source line names Alpaca and OI date', 'Alpaca' in pg.inner_text('#src') and 'open interest' in pg.inner_text('#src').lower())
    pg.click('button[data-sign=unsigned]'); pg.wait_for_timeout(300); t2=pg.inner_text('#view')
    check('UNSIGNED view drops flip and dealer read', 'GAMMA FLIP' not in t2 and 'TOTAL GAMMA' in t2)
    pg.click('button[data-win=w]'); pg.wait_for_timeout(300); t3=pg.inner_text('#view')
    check('≤7 days window keeps only near expiries', EXPS[3] not in t3 and EXPS[0] in t3, t3[-600:])
    pg.click('button[data-sign=classic]'); pg.click('button[data-win=all]')
    # FLOW
    pg.goto('about:blank'); pg.goto(base+'f=FLOW&s=NASDAQ:TEST&lb=TEST%20US'); pg.wait_for_timeout(3500)
    t=pg.inner_text('#view'); print('  FLOW:', t[:700].replace('\n',' | '))
    check('unusual 110 call flagged', re.search(EXPS[1]+r' 110 CALL\s*UNUSUAL', t) is not None, t[:900])
    check('old daily bar (7,777) ignored', '7,777' not in t)
    check('× normal computed (9000 / 50 avg ≈ 180)', re.search(r'9,000\s+\d[\d,]*\s+[\d.]+\s+(17\d|18\d)\.\d', t) is not None, re.findall(EXPS[1]+r' 110 CALL[^\n]*', t))
    pg.click('button[data-all]'); pg.wait_for_timeout(300)
    check('ALL shows more rows', pg.evaluate('document.querySelectorAll("#view table tr").length')>3)
    # SI
    pg.goto('about:blank'); pg.goto(base+'f=SI&s=NASDAQ:TEST&lb=TEST%20US'); pg.wait_for_timeout(2000)
    t=pg.inner_text('#view'); print('  SI:', t[:500].replace('\n',' | '))
    check('SI % of shares out 18.00%', '18.00%' in t, t[:300])
    check('days to cover 9.0 and change +50.0%', '9.0' in t and '+50.0%' in t)
    check('squeeze read and threshold run', 'Crowded short' in t and 'threshold size test' in t)
    check('universe ranks TEST above LOW', t.find('TEST', t.find('COVERED UNIVERSE')) < t.find('LOW', t.find('COVERED UNIVERSE')))
    check('FINRA named as owner and source', 'FINRA is the owner and source' in pg.inner_text('#src'))
    check('multi-class stock not in % ranking', 'FOXA' not in t[t.find('COVERED UNIVERSE'):])
    pg.goto('about:blank'); pg.goto(base+'f=SI&s=NASDAQ:FOXA&lb=FOXA%20US'); pg.wait_for_timeout(1500); t=pg.inner_text('#view')
    check('multi-class stock: % of shares out blank, shares short shown', re.search(r'% OF SHARES OUT\s*—', t) and '9.0M shares' in t, t[:300])
    # HDS
    pg.goto('about:blank'); pg.goto(base+'f=HDS&s=NASDAQ:TEST&lb=TEST%20US'); pg.wait_for_timeout(2000)
    t=pg.inner_text('#view'); print('  HDS:', t[:500].replace('\n',' | '))
    check('in-progress warning', 'still in progress' in t)
    check('holders 3,000, like-for-like +9.3%', '3,000' in t and '+9.3%' in t, t[:400])
    check('top holder listed', 'VANGUARD GROUP INC' in t)
    check('CUSIP-change stock left out of the crowding ranking', 'XOM' not in t[t.find('COVERED UNIVERSE'):], t[t.find('COVERED UNIVERSE'):][:300])
    pg.goto('about:blank'); pg.goto(base+'f=HDS&s=NYSE:XOM&lb=XOM%20US'); pg.wait_for_timeout(1500)
    check('CUSIP-change warning on the stock', 'changed CUSIP' in pg.inner_text('#view'))
    # Terminal wiring
    pg.goto('http://sandy.test/sandy-terminal/terminal.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(2500)
    opts=pg.evaluate('[...document.querySelectorAll("#preset option")].map(o=>o.textContent)')
    check('POSITIONING in + SCREEN', 'POSITIONING' in opts, opts)
    pg.select_option('#preset','POSITIONING'); pg.wait_for_timeout(800)
    ids=pg.evaluate('grid.engine.nodes.map(n=>n.id)'); print('  ', ids)
    check('screen panels on SPY', ids==['fn|GEX|AMEX:SPY|SPY US','chart','fn|FLOW|AMEX:SPY|SPY US','fn|SI|AMEX:SPY|SPY US','fn|HDS|AMEX:SPY|SPY US','fn|OMON|AMEX:SPY|SPY US'], ids)
    def run(c, wait=900):
        pg.fill('#cmd',''); pg.type('#cmd',c); pg.wait_for_timeout(350); pg.press('#cmd','Enter'); pg.wait_for_timeout(wait)
    run('NVDA US EQUITY')
    ids=pg.evaluate('grid.engine.nodes.map(n=>n.id)'); check('screen follows NVDA', 'fn|GEX|NASDAQ:NVDA|NVDA US' in ids and 'fn|HDS|NASDAQ:NVDA|NVDA US' in ids, ids)
    srcs=pg.evaluate('[...document.querySelectorAll("iframe")].map(f=>f.getAttribute("src"))')
    check('GEX iframe src', any('pos.html#f=GEX&s=NASDAQ%3ANVDA' in (s or '') for s in srcs), srcs)
    run('HELP'); check('HELP lists GEX and HDS', pg.evaluate('document.body.innerHTML.includes("panels/help.html")'))
    print('errors:', errs); check('no page errors', not errs, errs)
    print(sum(res),'of',len(res),'passed')
    b.close()
