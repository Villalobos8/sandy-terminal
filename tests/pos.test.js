const REPO = require('path').join(__dirname, '..').replace(/\\/g, '/'), DATA = REPO + '/tests/.data';  // repo-relative paths
// Unit test: assets/sandypos.js (gamma, GEX, flip, walls, flow session filter, IV interpolation)
global.window = global; global.SANDY_RELAY = "https://x/";
// Storage stub that keeps nothing: the test needs no cache, and a stub holding values makes CodeQL link every panel's storage through it
global.sessionStorage = global.localStorage = { getItem: () => null, setItem: () => {} };
const M = require(REPO + "/assets/sandymkt.js"); global.SandyMkt = M;
const P = require(REPO + "/assets/sandypos.js");
let fail = 0; const ck = (n, c, i) => { console.log((c ? "PASS " : "FAIL ") + n, c ? "" : JSON.stringify(i)); if (!c) fail++; };
const r = 0.04, S = 100, now = Date.parse("2026-12-07T15:00:00Z");
const exps = ["2026-12-11", "2026-12-18", "2027-01-15", "2027-02-19"];
const sig = (k, F) => 0.30 - 0.2 * Math.log(k / F) + 0.5 * Math.log(k / F) ** 2;
function chain(oiOf, dropQuotes) {
  const rows = [];
  exps.forEach(e => { const T = P.tYears(e, now), F = S * Math.exp(r * T);
    for (let k = 70; k <= 130; k += 1) for (const cp of ["C", "P"]) {
      const v = sig(k, F), p = M.bsPrice(cp, F * Math.exp(-r * T), k, T, r, 0, v), sp = Math.max(.01, p * .02);
      const q = dropQuotes && dropQuotes(e, k) ? { bid: 0, ask: 0 } : { bid: Math.max(0, p - sp / 2), ask: p + sp / 2 };
      rows.push(Object.assign({ sym: e + cp + k, k, cp, exp: e, last: p, vol: 0, vw: null, n: 0, bar: "2026-12-07", oi: oiOf(e, k, cp), oiDate: "2026-12-04", qt: now }, q));
    } });
  return { t: "TEST", px: S * 0.99, pxT: "2026-12-07", rows, allOI: null, fetched: now, days: 90, span: .3 };
}
// 1. gamma matches finite difference of BSM delta
{ const b = P.finish(chain(() => 1), r, now), ex = b.exps[1], o = ex.rows.find(x => x.k === 103 && x.cp === "C");
  const T = ex.T, h = 0.01, F0 = ex.F, del = X => { const F = F0 * X / b.spot, sd = o.iv * Math.sqrt(T), d1 = (Math.log(F / o.k) + sd * sd / 2) / sd; return Math.exp(-r * T) * (F / X) * M.bsPrice("C", 1, 1, 1e-12, 0, 0, 1) * 0 + Math.exp(-r * T) * (F / X) * P.cdf(d1); };
  const fd = (del(b.spot + h) - del(b.spot - h)) / (2 * h), g = P.gammaAt(o, b.spot, ex, b.spot, r);
  ck("gamma = d(delta)/dS (finite difference, rel err < 1e-4)", Math.abs(g / fd - 1) < 1e-4, [g, fd]);
  ck("spot from parity forward, not the stale 99 print (err < 1c)", Math.abs(b.spot - S) < 0.01, b.spot);
  const errs = b.rows.filter(x => x.ivSrc === "own").map(x => Math.abs(x.iv - sig(x.k, b.exps.find(e => e.exp === x.exp).F)));
  ck("own IV per strike recovers the smile (max err < 2e-4)", Math.max(...errs) < 2e-4, Math.max(...errs)); }
// 2. calls only above spot → net positive, call wall at the biggest OI strike above spot
{ const b = P.finish(chain((e, k, cp) => cp === "C" && k === 110 ? 50000 : cp === "C" && k > 100 ? 1000 : 0), r, now), g = P.gex(b);
  ck("calls only: net GEX > 0", g.net > 0); ck("call wall at 110", g.callWall && g.callWall.k === 110, g.callWall && g.callWall.k);
  ck("no flip when every contract is a call", g.flip == null, g.flip); }
// 3. puts below, calls above, symmetric → flip close to spot; heavier puts push the flip above spot
{ const b = P.finish(chain((e, k, cp) => (cp === "C" && k >= 101 && k <= 110) || (cp === "P" && k >= 90 && k <= 99) ? 1000 : 0), r, now), g = P.gex(b);
  ck("symmetric book: flip within 1% of spot", g.flip && Math.abs(g.flip / b.spot - 1) < 0.01, g.flip);
  const b2 = P.finish(chain((e, k, cp) => (cp === "C" && k >= 101 && k <= 110) ? 1000 : (cp === "P" && k >= 90 && k <= 99) ? 3000 : 0), r, now), g2 = P.gex(b2);
  ck("put-heavy book: net < 0 and flip above spot", g2.net < 0 && g2.flip > b2.spot, [g2.net, g2.flip]);
  ck("put wall below spot at a put strike", g2.putWall && g2.putWall.k <= 99 && g2.putWall.k >= 90, g2.putWall);
  ck("unsigned mode: no negative strikes", P.gex(b2, { sign: "unsigned" }).byStrike.every(s => s.net >= 0));
  // GEX $ per 1%: one contract by hand
  const ex = b.exps[0], o = ex.rows.find(x => x.k === 105 && x.cp === "C"), hand = P.gammaAt(o, b.spot, ex, b.spot, r) * 1000 * 100 * b.spot * b.spot * .01;
  const s105 = g.byStrike.find(s => s.k === 105), sum = b.exps.reduce((a, ex) => a + P.gammaAt(ex.rows.find(x => x.k === 105 && x.cp === "C"), b.spot, ex, b.spot, r) * 1000 * 100 * b.spot ** 2 * .01, 0);
  ck("strike GEX = Σ Γ·OI·100·S²·1%", Math.abs(s105.call / sum - 1) < 1e-9, [s105.call, sum, hand]); }
// 4. missing quotes → interpolated IV, counted in coverage
{ const b = P.finish(chain(() => 100, (e, k) => k % 5 === 2), r, now), g = P.gex(b), g0 = P.gex(P.finish(chain(() => 100), r, now));
  const o = b.rows.find(x => x.k === 102 && x.cp === "C" && x.exp === exps[2]);
  ck("strike without quotes takes neighbours' IV", o.ivSrc === "interp" && Math.abs(o.iv - sig(102, b.exps[2].F)) < 0.01, [o.ivSrc, o.iv]);
  ck("coverage counts own-IV share (one strike in five dropped)", Math.abs(g.coverage.ownShare / g0.coverage.ownShare - 0.8) < 0.03, [g.coverage.ownShare, g0.coverage.ownShare]); }
// 5. flow: volume from an older bar is not today's
{ const c = chain(() => 50); c.rows.forEach(o => { if (o.k === 105 && o.exp === exps[0]) { o.vol = 900; o.vw = 1.2; o.n = 30; } if (o.k === 95 && o.exp === exps[0] && o.cp === "P") { o.vol = 5000; o.bar = "2026-12-03"; } });
  const b = P.finish(c, r, now), f = P.flow(b, { minVol: 100 });
  ck("flow ignores a bar from an earlier session", !f.list.some(x => x.k === 95) && f.staleBars === 1, f.staleBars);
  const x = f.list.find(x => x.k === 105 && x.cp === "C");
  ck("premium = vol × VWAP × 100", x && Math.abs(x.prem - 900 * 1.2 * 100) < 1e-6, x && x.prem);
  ck("vol > OI flagged as new money with excess", x.newMoney && x.excess === 850);
  ck("call delta in (0,1), put delta in (-1,0)", x.delta > 0 && x.delta < 1 && f.list.find(y => y.cp === "P").delta < 0); }
process.exit(fail ? 1 : 0);
