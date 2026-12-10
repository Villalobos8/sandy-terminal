const REPO = require('path').join(__dirname, '..', '..').replace(/\\/g, '/'), DATA = REPO + '/tests/.data';  // repo-relative paths
const Q = require(process.argv[2] || REPO + '/assets/sandyquant.js'); const R = require("./ref2.json");
let fails = 0; const chk = (n, a, b, tol) => { const d = Math.abs(a - b), ok = d <= tol * Math.max(1, Math.abs(b)); if (!ok) fails++; console.log((ok ? "PASS " : "FAIL ") + n, ok ? "" : a + " vs " + b); };
const P = R.pair, w = Q.pairWF(P.dates, P.A, P.B, { L: 252, entry: 2, exit: 0.5, stop: 4, bps: 5, gate: 0.1 });
chk("pair final equity", w.equity[w.equity.length - 1][1], P.eq, 1e-9); chk("pair trades", w.stats.trades + w.trades.filter(t => t.open).length, P.ntr + (w.trades.some(t => t.open) ? 1 : 0), 0);
chk("pair first trade return", w.trades[0].r, P.first[2], 1e-9); console.log((w.trades[0].in === P.first[0] && w.trades[0].out === P.first[1] ? "PASS" : (fails++, "FAIL")) + " pair first trade dates", w.trades[0].in, w.trades[0].out);
chk("pair sharpe", w.stats.sharpe, P.sharpe, 1e-9); chk("pair last z", w.z[w.z.length - 1], P.zlast, 1e-9);
const F = R.fact, f = Q.factorFit(F.y, F.F, ["MKT", "SIZE", "VAL"], 5);
chk("fact alpha", f.alpha, F.b[0], 1e-9); f.rows.forEach((r, i) => { chk("fact b " + r.k, r.b, F.b[i + 1], 1e-9); chk("fact t " + r.k, r.t, F.t[i + 1], 1e-6); chk("fact vif " + r.k, r.vif, F.vif[i], 1e-9); chk("fact share " + r.k, r.share, F.share[i], 1e-9); });
chk("fact r2", f.r2, F.r2, 1e-9); chk("fact shares sum = R2", f.rows.reduce((s, r) => s + r.share, 0), f.r2, 1e-9);
const S = R.seas, s = Q.seasonality(S.bars);
S.months.forEach((m, i) => { chk("month " + (i + 1) + " n", s.months[i].n, m.n, 0); chk("month " + (i + 1) + " mean", s.months[i].m, m.m, 1e-9); chk("month " + (i + 1) + " p", s.months[i].p, m.p, 1e-7); });
const E = Object.fromEntries(s.effects.map(e => [e.n, e]));
[["TOM", "TURN OF MONTH"], ["OPEX", "OPEX DAY"], ["FRI", "FRIDAY"]].forEach(([a, b]) => { chk(b + " n", E[b].na, S.eff[a].na, 0); chk(b + " t", E[b].t, S.eff[a].t, 1e-8); chk(b + " p", E[b].p, S.eff[a].p, 1e-7); });
console.log("seasonality tests counted:", s.tests, "years", s.years, "Jan q", s.months[0].q.toFixed(4));
console.log(fails ? fails + " FAILED" : "ALL PASS"); process.exit(fails ? 1 : 0);
