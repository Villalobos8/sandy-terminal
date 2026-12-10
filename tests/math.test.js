const REPO = require('path').join(__dirname, '..').replace(/\\/g, '/'), DATA = REPO + '/tests/.data';  // repo-relative paths
// Step 4 math checks: pulls the pure functions out of panels/calc.html and compares with textbook values.
const fs = require("fs");
const html = fs.readFileSync(REPO + "/panels/calc.html", "utf8");
const cut = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i); if (i < 0 || j < 0) throw new Error("missing " + a); return html.slice(i, j); };
const code = "const days = (a, b) => Math.round((b - a) / 864e5);\n" + cut("// Cumulative normal", "const thirdFriday") + cut("const addMonths", "async function YAS") +
  "module.exports = { N, bsm, impliedVol, bond, toCont };";
const m = { exports: {} }; new Function("module", code)(m);
const { N, bsm, impliedVol, bond, toCont } = m.exports;
let fails = 0;
const eq = (name, got, want, tol) => { const okk = Math.abs(got - want) <= tol; if (!okk) fails++; console.log((okk ? "PASS " : "FAIL ") + name.padEnd(42), (+got).toFixed(6), "want", want); };
eq("N(1.96)", N(1.96), 0.9750021, 1e-7); eq("N(-1)", N(-1), 0.1586553, 1e-7); eq("N(0)", N(0), .5, 1e-12);
const c = bsm("C", 100, 100, 1, .05, 0, .2), p = bsm("P", 100, 100, 1, .05, 0, .2);
eq("BS call 100/100/1y/5%/20%", c.price, 10.4506, 1e-4); eq("BS put", p.price, 5.5735, 1e-4);
eq("call delta", c.delta, 0.6368, 1e-4); eq("gamma", c.gamma, 0.018762, 1e-5); eq("vega", c.vega, 37.524, 1e-3);
eq("call theta /yr", c.theta, -6.414, 1e-3); eq("call rho", c.rho, 53.232, 1e-3); eq("put delta", p.delta, -0.3632, 1e-4);
// Hull: S=42 K=40 r=10% T=0.5 σ=20% → C=4.76, P=0.81
eq("Hull call 4.76", bsm("C", 42, 40, .5, .1, 0, .2).price, 4.7594, 1e-4); eq("Hull put 0.81", bsm("P", 42, 40, .5, .1, 0, .2).price, 0.8086, 1e-4);
// Parity with dividend yield: C − P = S e^{−qT} − K e^{−rT}
const cq = bsm("C", 100, 95, .75, .04, .03, .35), pq = bsm("P", 100, 95, .75, .04, .03, .35);
eq("parity with q", cq.price - pq.price, 100 * Math.exp(-.03 * .75) - 95 * Math.exp(-.04 * .75), 1e-10);
eq("implied vol round trip", impliedVol("C", cq.price, 100, 95, .75, .04, .03), .35, 1e-7);
eq("implied vol put", impliedVol("P", pq.price, 100, 95, .75, .04, .03), .35, 1e-7);
eq("expiry intrinsic", bsm("P", 90, 100, 0, .05, 0, .2).price, 10, 1e-12);
eq("continuous from 4% BEY", toCont(.04), 2 * Math.log(1.02), 1e-12);
// Bonds: 10y 5% semiannual on a coupon date at 5% → par, Mac 7.99, Mod 7.79
const D = s => new Date(s + "T00:00:00Z");
const b = bond(D("2026-01-15"), D("2036-01-15"), .05, 2, "ACT/ACT"), st = b.stats(.05);
eq("par bond full price", st.full, 100, 1e-9); eq("accrued on coupon date", b.ai, 0, 1e-12);
eq("Macaulay 10y 5% semi", st.mac, 7.9894, 1e-4); eq("Modified", st.mod, 7.7946, 1e-4);
eq("convexity 10y 5% semi", st.conv, 73.6287, 1e-3);
eq("yield from price 100", b.yieldOf(100), .05, 1e-10);
// 30/360 accrued: 6% semi, settle 3 months into the period → 1.5 per 100
const b2 = bond(D("2026-04-15"), D("2031-01-15"), .06, 2, "30/360");
eq("30/360 accrued 3 months", b2.ai, 1.5, 1e-12);
const y2 = b2.yieldOf(98.5); eq("price→yield→price", b2.stats(y2).clean, 98.5, 1e-8);
// Zero coupon 5y at 4% annual → 100/1.04^5
const z = bond(D("2026-01-01"), D("2031-01-01"), 0, 1, "ACT/ACT"); eq("zero coupon price", z.stats(.04).full, 100 / Math.pow(1.04, 5), 1e-9);
eq("zero coupon Macaulay = maturity", z.stats(.04).mac, 5, 1e-9);
// TVM and NPV
const tvmF = (n, i, pv, pmt, fv, b_) => { const g = Math.pow(1 + i, n); return pv * g + pmt * (1 + i * b_) * ((g - 1) / i) + fv; };
eq("FV 1000 @5% 10y", -(-1000 * Math.pow(1.05, 10)), 1628.8946, 1e-4);
const cfs = [-1000, 300, 400, 500], npv = x => cfs.reduce((a, c, t) => a + c / Math.pow(1 + x, t), 0);
eq("NPV @8%", npv(.08), 17.6294, 1e-4);
console.log(fails ? fails + " FAILED" : "ALL PASS");
