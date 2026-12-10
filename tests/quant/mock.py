import math, json, datetime as dt, random, hashlib
from urllib.parse import urlparse, parse_qs
HOL={'2016-12-26','2017-12-25','2018-12-25','2019-12-25','2020-12-25','2021-12-24','2022-12-26','2023-12-25','2024-12-25','2025-12-25','2026-11-26','2025-01-09','2024-03-29','2025-04-18','2026-04-03'}
D=[]; d=dt.date(2016,1,4)
while d<=dt.date(2026,12,4):
    if d.weekday()<5 and d.isoformat() not in HOL: D.append(d.isoformat())
    d+=dt.timedelta(1)
VOL={'SPY':.17,'KO':.18,'PEP':.18,'NVDA':.45}
_cache={}
def series(t):
    if t in _cache: return _cache[t]
    rng=random.Random(int(hashlib.md5(t.encode()).hexdigest()[:8],16)); v=VOL.get(t,.22)
    common=random.Random(7)  # market factor shared
    c=100.0; out=[]; s=0.0
    for i,d in enumerate(D):
        m=common.gauss(0,.01); e=rng.gauss(0,v/math.sqrt(252))
        if t in('KO','PEP'):
            # cointegrated pair: KO = common driver + OU
            pass
        r=0.0003+(0.8 if t!='SPY' else 1)*m+e*(0.6 if t!='SPY' else 0.3)
        o=c*math.exp(rng.gauss(0,.003)); c2=c*math.exp(r); h=max(o,c2)*math.exp(abs(rng.gauss(0,.004))); l=min(o,c2)*math.exp(-abs(rng.gauss(0,.004)))
        out.append([d,o,h,l,c2]); c=c2
    if t=='PEP':  # make PEP cointegrated with KO
        ko=series('KO'); u=0; out=[]
        for i,d in enumerate(D):
            u=0.85*u+rng.gauss(0,.006); c=ko[i][4]*1.3*math.exp(u); out.append([d,c,c*1.003,c*.997,c])
    _cache[t]=out; return out
def factor(t,d):  # raw/adjusted: dividends 2%/yr for KO, 10:1 split for NVDA before 2024-06-10
    f=1.0
    yrs=(dt.date(2026,12,4)-dt.date.fromisoformat(d)).days/365
    if t=='KO': f*=math.exp(0.02*yrs)
    if t=='NVDA' and d<'2024-06-10': f*=10
    return f
def bars(t,qs):
    s=qs.get('start',['2016-01-01'])[0][:10]; e=qs.get('end',['2099'])[0][:10]; adj=qs.get('adjustment',['all'])[0]; feed=qs.get('feed',['iex'])[0]
    rows=[x for x in series(t) if s<=x[0]<=e]
    if feed=='iex': rows=[x for x in rows if x[0]>='2020-07-27']
    k=lambda d: factor(t,d) if adj=='raw' else (factor(t,d)/ (10 if t=='NVDA' and d<'2024-06-10' else 1) if adj=='split' else 1)
    return {"bars":[{"t":x[0]+"T05:00:00Z","o":x[1]*k(x[0]),"h":x[2]*k(x[0]),"l":x[3]*k(x[0]),"c":x[4]*k(x[0]),"v":1e6} for x in rows],"next_page_token":None,"symbol":t}
N=lambda x:0.5*(1+math.erf(x/math.sqrt(2)))
def bs(cp,S,K,T,v,r=.04):
    if T<=0: return max(S-K,0) if cp=='C' else max(K-S,0)
    d1=(math.log(S/K)+(r+v*v/2)*T)/(v*math.sqrt(T)); d2=d1-v*math.sqrt(T)
    return S*N(d1)-K*math.exp(-r*T)*N(d2) if cp=='C' else K*math.exp(-r*T)*N(-d2)-S*N(-d1)
IVK=1.2  # implied = 1.2 x true vol
def tv(t): v=VOL.get(t,.22); return math.sqrt(252*1e-4*(0.64 if t!='SPY' else 1)+(0.36 if t!='SPY' else 0.09)*v*v)
def occ(t,e,cp,k): return t+e[2:4]+e[5:7]+e[8:10]+cp+"%08d"%int(round(k*1000))
def third(y,m):
    d=dt.date(y,m,1); d+=dt.timedelta((4-d.weekday())%7+14); return d.isoformat()
def contracts(t,qs):
    gte=qs['expiration_date_gte'][0]; lte=qs['expiration_date_lte'][0]; lo=float(qs.get('strike_price_gte',['0'])[0]); hi=float(qs.get('strike_price_lte',['1e9'])[0])
    out=[]
    for y in range(2024,2028):
        for m in range(1,13):
            e=third(y,m)
            if not(gte<=e<=lte): continue
            for k in range(5,1500,5) if t!='NVDA' else range(5,2000,5):
                k=float(k)
                if lo<=k<=hi:
                    for cp,ty in (('C','call'),('P','put')): out.append({"symbol":occ(t,e,cp,k),"expiration_date":e,"strike_price":str(k),"type":ty,"open_interest":"500"})
    return {"option_contracts":out[:10000]}
def optbars(qs):
    syms=qs['symbols'][0].split(','); s=qs['start'][0]; e=qs['end'][0]; out={}
    for sy in syms:
        import re
        m=re.match(r'^([A-Z.]+?)(\d{6})([CP])(\d{8})$',sy); t,ymd,cp,kk=m.groups(); ex="20"+ymd[:2]+"-"+ymd[2:4]+"-"+ymd[4:]; k=int(kk)/1000
        raw={x[0]:x[4]*factor(t,x[0]) for x in series(t)}
        rows=[]
        for d,S in raw.items():
            if s<=d<=e and d<=ex:
                T=max(1,(dt.date.fromisoformat(ex)-dt.date.fromisoformat(d)).days)/365
                rows.append({"t":d+"T05:00:00Z","c":round(bs(cp,S,k,T,tv(t)*IVK),2),"v":10})
        out[sy]=rows
    return {"bars":out,"next_page_token":None}
def snapshots(t,qs):
    e=qs['expiration_date'][0]; S=series(t)[-1][4]; T=(dt.date.fromisoformat(e)-dt.date(2026,12,5)).days/365; snap={}
    for k in range(5,1500,5):
        if abs(k/S-1)>.3: continue
        for cp in 'CP':
            p=bs(cp,S,k,T,tv(t)*IVK); snap[occ(t,e,cp,float(k))]={"latestQuote":{"bp":max(0,p*.98),"ap":p*1.02,"t":"2026-12-04T20:59:00Z"},"latestTrade":{"p":p}}
    return {"snapshots":snap}
def route_alpaca(path):
    pu=urlparse('http://x/'+path); qs=parse_qs(pu.query); p=pu.path.lstrip('/')
    if p.startswith('alpaca/data/v2/stocks/') and p.endswith('/bars'): return bars(p.split('/')[4],qs)
    if p.startswith('alpaca/data/v2/stocks/') and p.endswith('/snapshot'):
        t=p.split('/')[4]; c=series(t)[-1][4]; return {"latestTrade":{"p":c,"t":"2026-12-04T20:59:00Z"},"prevDailyBar":{"c":series(t)[-2][4]},"dailyBar":{"c":c}}
    if 'options/contracts' in p: return contracts(qs['underlying_symbols'][0],qs)
    if 'options/snapshots' in p: return snapshots(p.split('/')[-1],qs)
    if 'options/bars' in p: return optbars(qs)
    return None
