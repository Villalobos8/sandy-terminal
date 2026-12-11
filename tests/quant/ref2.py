import os, numpy as np, json, datetime as dt, statsmodels.api as sm
from statsmodels.tsa.stattools import coint
from scipy import stats
from statsmodels.stats.multitest import multipletests
rng=np.random.default_rng(11); out={}
# trading dates 2016-2026 weekdays minus a few holidays
hol={'2016-01-01','2016-12-26','2017-07-04','2018-12-25','2019-01-01','2020-04-10','2021-11-25','2022-07-04','2023-12-25','2024-03-29','2025-01-09','2025-04-18','2026-11-26'}
d=dt.date(2016,1,4); dates=[]
while d<=dt.date(2026,12,4):
    if d.weekday()<5 and d.isoformat() not in hol: dates.append(d.isoformat())
    d+=dt.timedelta(1)
n=len(dates)
# pair: B random walk, A = exp(.5 + 1.2 lnB + OU)
lb=np.log(50)+np.cumsum(rng.normal(0,.015,n)); s=np.zeros(n)
for i in range(1,n): s[i]=0.93*s[i-1]+rng.normal(0,.01)
la=0.5+1.2*lb+s; A=np.exp(la); B=np.exp(lb)
L,every,entry,ex,stop,bps,lag=252,21,2.0,0.5,4.0,5,1
cost=bps/1e4; pos=0; est=None; z=[None]*n; ret=np.zeros(n); trades=[]; held=0; cur=None; bIn=0; eq=1
gate=0.1
for t in range(L,n):
    if pos:
        rA=A[t]/A[t-1]-1; rB=B[t]/B[t-1]-1; ret[t]=pos*(rA-bIn*rB)/(1+abs(bIn)); cur['r']=(1+cur['r'])*(1+ret[t])-1; held+=1
    if est is None or (t-L)%every==0:
        ya=la[t-L+1:t+1]; xb=lb[t-L+1:t+1]
        f=sm.OLS(ya,sm.add_constant(xb)).fit(); p=coint(ya,xb)[1]
        est=dict(a=f.params[0],b=f.params[1],sd=np.std(f.resid,ddof=1),m=np.mean(f.resid),p=p)
    z[t]=(la[t]-est['a']-est['b']*lb[t]-est['m'])/est['sd']
    zs=z[t-1] if lag else z[t]
    if zs is None: eq*=1+ret[t]; continue
    close=None
    if pos:
        if (pos==-1 and zs<ex) or (pos==1 and zs>-ex): close='target'
        elif abs(zs)>stop: close='stop'
    if close:
        ret[t]-=cost; cur['r']=(1+cur['r'])*(1-cost)-1; cur['out']=dates[t]; trades.append(cur); pos=0; cur=None
    elif not pos and t<n-1 and abs(zs)>entry and abs(zs)<stop and est['p']<gate:
        pos=-1 if zs>0 else 1; bIn=est['b']; held=0; ret[t]-=cost; cur=dict(inn=dates[t],r=-cost)
    eq*=1+ret[t]
live=ret[L:]
out['pair']=dict(dates=dates,A=A.tolist(),B=B.tolist(),eq=eq,ntr=len(trades),first=[trades[0]['inn'],trades[0]['out'],trades[0]['r']] if trades else None,sharpe=live.mean()/live.std(ddof=1)*np.sqrt(252),zlast=z[-1])
# factor fit
m=500; F={k:rng.normal(0,.01,m) for k in ['MKT','SIZE','VAL']}; F['VAL']=F['VAL']+0.5*F['SIZE']
y=0.0002+1.1*F['MKT']+0.3*F['SIZE']-0.4*F['VAL']+rng.normal(0,.012,m)
X=sm.add_constant(np.column_stack([F['MKT'],F['SIZE'],F['VAL']])); h=sm.OLS(y,X).fit(cov_type='HAC',cov_kwds={'maxlags':5})
from statsmodels.stats.outliers_influence import variance_inflation_factor
vif=[variance_inflation_factor(X,i) for i in (1,2,3)]
share=[h.params[i+1]*np.cov(F[k],y,ddof=1)[0,1]/np.var(y,ddof=1) for i,k in enumerate(['MKT','SIZE','VAL'])]
out['fact']=dict(y=y.tolist(),F={k:v.tolist() for k,v in F.items()},b=h.params.tolist(),t=h.tvalues.tolist(),r2=h.rsquared,vif=vif,share=share)
# seasonality: price with Jan effect
c=[100.0]; rr=rng.normal(0.0003,.01,n)
for i in range(1,n):
    if dates[i][5:7]=='01': rr[i]+=0.002
    c.append(c[-1]*np.exp(rr[i]))
bars=[dict(d=dates[i],o=c[i],h=c[i],l=c[i],c=c[i]) for i in range(n)]
lr=np.diff(np.log(c)); di=dates[1:]
# monthly
import collections
ends=[i for i in range(n) if i==n-1 or dates[i+1][:7]!=dates[i][:7]]
mon=[]
for j in range(1,len(ends)):
    i0,i1=ends[j-1],ends[j]
    if i1==n-1: continue  # Dec 2026 incomplete
    mon.append((int(dates[i1][5:7]), c[i1]/c[i0]-1))
ms=[]; pv=[]
for k in range(1,13):
    a=np.array([r for mm,r in mon if mm==k]); tt=stats.ttest_1samp(a,0); ms.append(dict(n=len(a),m=a.mean(),t=tt.statistic,p=tt.pvalue)); pv.append(tt.pvalue)
# effects: turn of month and OPEX day, friday
def thirdfri(y,mo):
    d=dt.date(y,mo,1); d+=dt.timedelta((4-d.weekday())%7+14); return d.isoformat()
ds=set(dates); opex=set()
for y in range(2016,2027):
    for mo in range(1,13):
        d=thirdfri(y,mo); g=0
        while d not in ds and g<4: d=(dt.date.fromisoformat(d)-dt.timedelta(1)).isoformat(); g+=1
        if d in ds and d<=dates[-1]: opex.add(d)
first={};last={}
for i in range(n):
    s_=[j for j in range(n) if dates[j][:7]==dates[i][:7]] if False else None
pos=[None]*n; st=0
for i in range(n+1):
    if i==n or (i>st and dates[i][:7]!=dates[st][:7]):
        for j in range(st,i): pos[j]=(j-st+1,i-j)
        st=i
eff={}
for name,f in [('TOM',lambda i: pos[i][1]==1 or pos[i][0]<=3),('OPEX',lambda i: dates[i] in opex),('FRI',lambda i: dt.date.fromisoformat(dates[i]).weekday()==4)]:
    a=[lr[i-1] for i in range(1,n) if f(i)]; b=[lr[i-1] for i in range(1,n) if not f(i)]
    w=stats.ttest_ind(a,b,equal_var=False); eff[name]=dict(na=len(a),t=w.statistic,p=w.pvalue)
out['seas']=dict(bars=bars,months=ms,eff=eff,opexN=len(opex))
json.dump(out,open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'ref2.json'),'w')); print('pair trades',len(trades),'eq',eq,'opex',len(opex))
