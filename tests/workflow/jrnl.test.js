const REPO = require('path').join(__dirname, '..', '..').replace(/\\/g, '/'), DATA = REPO + '/tests/.data';  // repo-relative paths
const J = require(REPO + '/assets/sandyjournal.js');
const a = require('assert');
const L = { t:"NVDA", side:"L", inst:"S", qty:100, entry:100, stop:95, target:115, date:"2026-11-02" };
a.equal(J.risk(L), 500); a.equal(J.pnl(L,110), 1000); a.equal(J.rOf(L,110), 2);
const S = { ...L, side:"S", stop:105, target:85 }; a.equal(J.rOf(S,90), 2); a.equal(J.rOf(S,105), -1);
const O = { t:"NVDA", side:"L", inst:"O", qty:2, entry:3.5, opt:{exp:"2027-01-15",k:150,cp:"C"}, undEntry:140, stop:130, date:"2026-11-02" };
a.equal(J.risk(O), 700); a.equal(J.pnl(O,7), 700); a.equal(J.rOf(O,7), 1);
// track: path excludes entry day, touch detection, gap
const bars = [{d:"2026-11-02",o:100,h:120,l:80,c:100},{d:"2026-11-03",o:101,h:108,l:97,c:104},{d:"2026-11-04",o:104,h:116,l:103,c:115}];
let t = J.track(L, bars, bars); a.equal(t.mfe,116); a.equal(t.mae,97); a.equal(t.touch.what,"TARGET"); a.equal(t.touch.d,"2026-11-04"); a.equal(t.mfeR, 16/5); a.equal(t.maeR,-3/5);
t = J.track(L, [{d:"2026-11-02",o:100,h:100,l:100,c:100},{d:"2026-11-03",o:94,h:96,l:90,c:91}], null); a.equal(t.touch.what,"STOP"); a.equal(t.touch.gap,true);
t = J.track(L, [{d:"2026-11-02",o:100,h:100,l:100,c:100},{d:"2026-11-03",o:100,h:116,l:94,c:100}], null); a.equal(t.touch.what,"BOTH");
// split 2:1 after entry: adjusted bars are half the raw ones
const raw=[{d:"2026-11-02",o:100,h:101,l:99,c:100}], adj=[{d:"2026-11-02",o:50,h:50.5,l:49.5,c:50},{d:"2026-11-03",o:50,h:58,l:49,c:57}];
t = J.track(L, adj, raw); a.equal(t.f,0.5); a.equal(t.touch.what,"TARGET"); a.equal(t.mfeR, (58-50)/2.5);
// wilson: 5/10 → about [0.237, 0.763]
const w = J.wilson(5,10); a(Math.abs(w[0]-0.2366)<1e-3 && Math.abs(w[1]-0.7634)<1e-3, w);
// stats
const mk=(px,d,setup,m)=>({...L, id:d, setup, exit:{date:d, px, plan:true, mistakes:m||[]}});
const st = J.stats([mk(110,"2026-11-10","BO"), mk(95,"2026-11-11","BO",["MOVED STOP"]), mk(105,"2026-11-12","PB"), L]);
a.equal(st.all.n,3); a.equal(st.all.wins,2); a(Math.abs(st.all.exp-(2-1+1)/3)<1e-9); a.equal(st.all.pf,1500/500); a.equal(st.maxDD,-1);
a.equal(st.bySetup[0].k,"BO"); a.equal(st.byMistake.find(x=>x.k==="MOVED STOP").sumR,-1);
a.deepEqual(J.validate({...L, stop:101}), ["Stop is on the wrong side of the entry for a long"]);
a.deepEqual(J.validate(L), []);
console.log("journal tests OK");
