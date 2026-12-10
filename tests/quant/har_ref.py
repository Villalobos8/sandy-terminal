import os, numpy as np, json, statsmodels.api as sm
rng=np.random.default_rng(3); N=1400; s2=1e-4; c=[100.0]; bars=[dict(d=0,o=100,h=100,l=100,c=100)]
for i in range(N):
    z=rng.normal(); r=np.sqrt(s2)*z; s2=1e-6+0.08*r*r+0.9*s2
    pc=c[-1]; o=pc*np.exp(0.3*np.sqrt(s2)*rng.normal()); cl=pc*np.exp(r); h=max(o,cl)*np.exp(abs(rng.normal())*np.sqrt(s2)*.5); l=min(o,cl)*np.exp(-abs(rng.normal())*np.sqrt(s2)*.5)
    c.append(cl); bars.append(dict(d=i+1,o=o,h=h,l=l,c=cl))
o=np.array([b['o'] for b in bars]); h=np.array([b['h'] for b in bars]); l=np.array([b['l'] for b in bars]); cl=np.array([b['c'] for b in bars])
v=np.full(len(bars),np.nan); v[1:]=np.log(o[1:]/cl[:-1])**2+np.log(h[1:]/cl[1:])*np.log(h[1:]/o[1:])+np.log(l[1:]/cl[1:])*np.log(l[1:]/o[1:])
r2=np.full(len(bars),np.nan); r2[1:]=np.log(cl[1:]/cl[:-1])**2
H=21; W=756; last=len(bars)-1
def fc(end):
    rows=[];y=[]
    for t in range(max(22,end-H-W), end-H+1):
        rows.append([1,v[t],v[t-4:t+1].mean(),v[t-21:t+1].mean()]); y.append(r2[t+1:t+H+1].mean())
    f=sm.OLS(np.array(y),np.array(rows)).fit(); x=[1,v[end],v[end-4:end+1].mean(),v[end-21:end+1].mean()]
    p=f.params@x; return np.sqrt(252*p), f.params, len(y)
vol,b,n=fc(last)
json.dump(dict(bars=bars,vol=vol,b=b.tolist(),n=n),open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'har.json'),'w')); print(vol,b,n)
