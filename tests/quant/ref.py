import os, numpy as np, json, statsmodels.api as sm
from statsmodels.tsa.stattools import adfuller, coint
from scipy import stats
rng=np.random.default_rng(7); out={}
# OLS + HAC
n=500; X=np.column_stack([np.ones(n), rng.normal(size=n), rng.normal(size=n)]); e=np.convolve(rng.normal(size=n+3),[1,.6,.3,.1],'valid')[:n]
y=X@[0.1,1.5,-0.7]+e
r=sm.OLS(y,X).fit(); h=sm.OLS(y,X).fit(cov_type='HAC',cov_kwds={'maxlags':5})
out['ols']=dict(y=y.tolist(),X=X.tolist(),b=r.params.tolist(),se=r.bse.tolist(),p=r.pvalues.tolist(),r2=r.rsquared,aic=r.aic,hse=h.bse.tolist(),hp=h.pvalues.tolist())
# ADF random walk and AR
for name,ser in [('rw',np.cumsum(rng.normal(size=400))),('ar',None)]:
    if ser is None:
        ser=np.zeros(400)
        for i in range(1,400): ser[i]=0.9*ser[i-1]+rng.normal()
    a=adfuller(ser,autolag='AIC'); an=adfuller(ser,autolag='AIC',regression='n')
    out['adf_'+name]=dict(x=ser.tolist(),stat=a[0],p=a[1],lag=a[2],nobs=a[3],statn=an[0],pn=an[1],lagn=an[2])
# coint
xb=np.cumsum(rng.normal(size=600)); s=np.zeros(600)
for i in range(1,600): s[i]=0.95*s[i-1]+rng.normal()*.5
ya=2+1.3*xb+s
c=coint(ya,xb); out['coint']=dict(y=ya.tolist(),x=xb.tolist(),stat=c[0],p=c[1],crit=c[2].tolist())
c2=coint(np.cumsum(rng.normal(size=600)),xb); out['coint_no']=dict(stat=c2[0],p=c2[1])
# dists
out['t']=[[t,df,stats.t.cdf(t,df)] for t,df in [(-2.1,5),(0.3,30),(3.5,12),(-1.0,250),(2.0,2.5),(-6,40)]]
out['n']=[[z,stats.norm.cdf(z)] for z in [-3,-1.2,0,0.5,2.4]]
from statsmodels.stats.multitest import multipletests
pv=[0.01,0.04,0.03,0.2,0.5,0.001,0.04]; out['bh']=dict(p=pv,q=multipletests(pv,method='fdr_bh')[1].tolist())
# Welch
a=rng.normal(0.1,1,40); b=rng.normal(0,2,90); w=stats.ttest_ind(a,b,equal_var=False); out['welch']=dict(a=a.tolist(),b=b.tolist(),t=w.statistic,p=w.pvalue)
# Yang-Zhang ref impl (independent, from the paper's formula)
N=60; c0=100*np.exp(np.cumsum(rng.normal(0,.015,N+1))); o=c0[:-1]*np.exp(rng.normal(0,.005,N)); cc=c0[1:]
h=np.maximum(o,cc)*np.exp(np.abs(rng.normal(0,.006,N))); l=np.minimum(o,cc)*np.exp(-np.abs(rng.normal(0,.006,N)))
bars=[dict(o=float(c0[0]),h=float(c0[0]),l=float(c0[0]),c=float(c0[0]))]+[dict(o=float(o[i]),h=float(h[i]),l=float(l[i]),c=float(cc[i])) for i in range(N)]
lo=np.log(o/c0[:-1]); lc=np.log(cc/o); rs=np.log(h/cc)*np.log(h/o)+np.log(l/cc)*np.log(l/o); k=.34/(1.34+(N+1)/(N-1))
out['yz']=dict(bars=bars,v=float(np.sqrt(252*(lo.var(ddof=1)+k*lc.var(ddof=1)+(1-k)*rs.mean()))))
# half-life ref
ds=np.diff(s); hr=sm.OLS(ds,sm.add_constant(s[:-1])).fit(); out['hl']=dict(s=s.tolist(),hl=float(-np.log(2)/np.log(1+hr.params[1])))
json.dump(out,open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'ref.json'),'w'))
print('ok', c, out['adf_ar']['lag'], out['adf_rw']['lag'])
