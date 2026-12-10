const REPO = require('path').join(__dirname, '..', '..').replace(/\\/g, '/'), DATA = REPO + '/tests/.data';  // repo-relative paths
const Q = require(process.argv[2] || REPO + '/assets/sandyquant.js'); const R = require("./ref.json");
let fails = 0; const chk = (n, a, b, tol) => { const d = Math.abs(a - b), ok = d <= tol * Math.max(1, Math.abs(b)); if (!ok) fails++; console.log((ok ? "PASS " : "FAIL ") + n, ok ? "" : a + " vs " + b); };
const o = Q.ols(R.ols.y, R.ols.X); R.ols.b.forEach((v, i) => { chk("ols b" + i, o.b[i], v, 1e-9); chk("ols se" + i, o.se[i], R.ols.se[i], 1e-9); chk("ols p" + i, o.p[i], R.ols.p[i], 1e-6); });
chk("ols r2", o.r2, R.ols.r2, 1e-9); chk("ols aic", o.aic, R.ols.aic, 1e-9);
const h = Q.ols(R.ols.y, R.ols.X, { hac: 5 }); R.ols.hse.forEach((v, i) => { chk("hac se" + i, h.se[i], v, 1e-6); chk("hac p" + i, h.p[i], R.ols.hp[i], 1e-5); });
for (const k of ["rw", "ar"]) { const r = R["adf_" + k], a = Q.adf(r.x), n = Q.adf(r.x, { reg: "n" });
  chk("adf " + k + " lag", a.lag, r.lag, 0); chk("adf " + k + " stat", a.stat, r.stat, 1e-8); chk("adf " + k + " p", a.p, r.p, 1e-6); chk("adf " + k + " nobs", a.nobs, r.nobs, 0);
  chk("adf-n " + k + " lag", n.lag, r.lagn, 0); chk("adf-n " + k + " stat", n.stat, r.statn, 1e-8); chk("adf-n " + k + " p", n.p, r.pn, 1e-6); }
const c = Q.coint(R.coint.y, R.coint.x); chk("coint stat", c.stat, R.coint.stat, 1e-8); chk("coint p", c.p, R.coint.p, 1e-6); c.crit.forEach((v, i) => chk("coint crit" + i, v, R.coint.crit[i], 1e-8));
R.t.forEach(([t, df, p]) => chk("tCdf " + t + "," + df, Q.tCdf(t, df), p, 1e-9)); R.n.forEach(([z, p]) => chk("normCdf " + z, Q.normCdf(z), p, 2e-7));
Q.bh(R.bh.p).forEach((q, i) => chk("bh " + i, q, R.bh.q[i], 1e-12));
const w = Q.welch(R.welch.a, R.welch.b); chk("welch t", w.t, R.welch.t, 1e-9); chk("welch p", w.p, R.welch.p, 1e-7);
chk("yang-zhang", Q.yangZhang(R.yz.bars), R.yz.v, 1e-12); chk("half-life", Q.halfLife(R.hl.s).hl, R.hl.hl, 1e-9);
// calendar
const ds = []; for (let d = new Date("2025-01-01T12:00:00Z"); d < new Date("2026-01-01T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1)) { const w = d.getUTCDay(); if (w && w < 6) ds.push(d.toISOString().slice(0, 10)); }
const hol = ["2025-01-01", "2025-01-09", "2025-01-20", "2025-02-17", "2025-04-18", "2025-05-26", "2025-06-19", "2025-07-04", "2025-09-01", "2025-11-27", "2025-12-25"];
const td = ds.filter(d => !hol.includes(d)), op = Q.opexDays(td);
console.log((op.join(",") === "2025-01-17,2025-02-21,2025-03-21,2025-04-17,2025-05-16,2025-06-20,2025-07-18,2025-08-15,2025-09-19,2025-10-17,2025-11-21,2025-12-19" ? "PASS" : (fails++, "FAIL")) + " opex 2025 (April moves to Thursday 17th: Good Friday)", op.join(","));
const ph = Q.preHolidays(td); console.log((ph.join(",") === "2025-01-08,2025-01-17,2025-02-14,2025-04-17,2025-05-23,2025-06-18,2025-07-03,2025-08-29,2025-11-26,2025-12-24" ? "PASS" : (fails++, "FAIL")) + " pre-holidays 2025", ph.join(","));
const mp = Q.monthPos(td); console.log((mp[0].first === 1 && mp[td.indexOf("2025-01-31")].last === 1 && mp[td.indexOf("2025-01-30")].last === 2 ? "PASS" : (fails++, "FAIL")) + " month positions");
console.log(fails ? fails + " FAILED" : "ALL PASS"); process.exit(fails ? 1 : 0);
