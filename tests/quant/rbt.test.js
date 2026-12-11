const REPO = require('path').join(__dirname, '..', '..').replace(/\\/g, '/'), DATA = REPO + '/tests/.data';  // repo-relative paths
const fs = require("fs"), Q = require(process.argv[2] || REPO + '/assets/sandyquant.js');
const html = fs.readFileSync(process.argv[3] || REPO + "/assets/sandyregime.js", "utf8");
// argv[3]: assets/sandyregime.js (REGIME's shared rules)
const SIGNALS = (new Function("globalThis", html + "; return globalThis.SandyRegime.SIGNALS;"))({});
let fails = 0;
// 1. rules identical to regime.html on a grid of values and 1-month changes
for (const S of SIGNALS) {
  const R = Q.REGIME_RULES[S.id]; if (!R) { fails++; console.log("FAIL missing rule", S.id); continue; }
  if (R.kind !== S.kind) { fails++; console.log("FAIL kind", S.id); }
  let bad = 0; for (let v = -5; v <= 120; v += 0.05) for (const d of [null, -30, -20.5, -2.5, -1.2, -0.6, -0.3, 0, 0.3, 0.6, 1, 2.5, 16, 30]) if (S.rule(v, d)[0] !== R.rule(v, d)) bad++;
  console.log((bad ? (fails++, "FAIL ") : "PASS ") + "rule " + S.id + (bad ? " " + bad + " mismatches" : ""));
}
// 2. point in time: a value is not used before its known date; NOT_REVISED late vintages fall back to date + lag
const rh = { series: {
  NFCI: { lag: 5, obs: [["2020-01-03", 0.5, "2020-01-08"], ["2020-01-10", -0.5, "2020-01-15"]] },
  T10Y3M: { lag: 1, obs: [["2020-01-02", -0.2, "2020-06-01"], ["2020-01-03", 0.8, "2020-06-01"]] } } };
const days = ["2020-01-07", "2020-01-08", "2020-01-14", "2020-01-15", "2020-01-06"].sort();
const { rows, assumed } = Q.regimeHistory(rh, {}, days, SIGNALS);
const at = d => rows.find(r => r.d === d).s;
const ck = (n, c, info) => { console.log((c ? "PASS " : (fails++, "FAIL ")) + n, c ? "" : JSON.stringify(info)); };
ck("NFCI unknown before release", at("2020-01-07").NFCI === undefined, at("2020-01-07"));
ck("NFCI 0.5 from its release day", at("2020-01-08").NFCI === -1, at("2020-01-08"));
ck("NFCI next value only from 2020-01-15", at("2020-01-14").NFCI === -1 && at("2020-01-15").NFCI === 1, rows);
ck("T10Y3M late vintage → date + 1 business day", at("2020-01-06").T10Y3M === 1 && assumed.T10Y3M === 2, [rows, assumed]);
// 3. backtest timing: read at close i traded at close i+1, earns day i+2
const bars = []; let c = 100; for (let i = 0; i < 300; i++) { const d = new Date(Date.UTC(2021, 0, 4) + i * 864e5).toISOString().slice(0, 10); c *= 1 + (i % 2 ? 0.01 : -0.005); bars.push({ d, c }); }
const reg = bars.map((b, i) => ({ d: b.d, n: 9, lab: i % 2 ? "OFF" : "ON" }));
const bt = Q.regimeBacktest(bars, reg, { bps: 0 });
// label ON at even i → earns day i+2 (even) → return −0.5%
ck("lag: ON read earns the day after next", Math.abs(bt.by.ON.ann / 252 + 0.005) < 1e-12 && Math.abs(bt.by.OFF.ann / 252 - 0.01) < 1e-12, bt.by);
console.log(fails ? fails + " FAILED" : "ALL PASS"); process.exit(fails ? 1 : 0);
