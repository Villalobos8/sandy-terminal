const REPO = require('path').join(__dirname, '..').replace(/\\/g, '/'), DATA = REPO + '/tests/.data';  // repo-relative paths
// Unit test: parity forward and own IV in assets/sandymkt.js, with a stale spot and wrong feed IVs
global.window = global; global.SANDY_RELAY = "https://x/";
const M = require(REPO + "/assets/sandymkt.js");
let fail = 0; const ck = (n, c, i) => { console.log((c ? "PASS " : "FAIL ") + n, c ? "" : i); if (!c) fail++; };
const r = 0.045, q = 0.004, T = 0.25, Strue = 138.8, F = Strue * Math.exp((r - q) * T), disc = F * Math.exp(-r * T);
const sig = k => 0.6 - 0.3 * Math.log(k / F) + 0.4 * Math.log(k / F) ** 2;
const rows = [];
for (let k = 100; k <= 180; k += 5) for (const cp of ["C", "P"]) {
  const p = M.bsPrice(cp, disc, k, T, r, 0, sig(k)), sp = Math.max(.02, p * .02);
  rows.push({ k, cp, bid: p - sp / 2, ask: p + sp / 2, iv: cp === "P" ? sig(k) - .2 : sig(k) + .2, oi: 100 });
}
// Mimic chain(): parity pairs
const by = {}; rows.forEach(o => (by[o.k] = by[o.k] || {})[o.cp] = (o.bid + o.ask) / 2);
const par = Object.entries(by).map(([k, x]) => [+k, x.C - x.P]).sort((a, b) => Math.abs(a[1]) - Math.abs(b[1])).slice(0, 3);
rows.forEach(o => o.par = par);
const stale = 136.5;
ck("forward from parity despite stale spot", Math.abs(M.forward(rows, stale, T, r, q) / F - 1) < 1e-9, M.forward(rows, stale, T, r, q));
ck("forward falls back without pairs", Math.abs(M.forward([{ par: [] }], stale, T, r, q) - stale * Math.exp((r - q) * T)) < 1e-9);
ck("forward rejects implausible parity", Math.abs(M.forward([{ par: [[100, 90]] }], stale, T, r, q) - stale * Math.exp((r - q) * T)) < 1e-9);
const errs = rows.map(o => Math.abs(M.ivOf(o, stale, T, r, q) - sig(o.k)));
ck("ivOf ignores feed IV, recovers true IV on both sides (max err < 1e-6)", Math.max(...errs) < 1e-6, Math.max(...errs));
const a = M.atmIV(rows, stale, T, r, q);
ck("atmIV at the forward", Math.abs(a - sig(F)) < .005, [a, sig(F)]);
// What the old code would have given: feed IV first
const old = rows.filter(o => o.k === 140).map(o => o.iv), now = rows.filter(o => o.k === 140).map(o => M.ivOf(o, stale, T, r, q));
console.log("   140 strike call/put IV  feed:", old.map(x => x.toFixed(3)), " now:", now.map(x => x.toFixed(3)));
ck("call and put agree at the same strike", Math.abs(now[0] - now[1]) < 1e-6);
process.exit(fail ? 1 : 0);
