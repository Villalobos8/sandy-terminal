const REPO = require('path').join(__dirname, '..', '..').replace(/\\/g, '/'), DATA = REPO + '/tests/.data';  // repo-relative paths
// Unit and end-to-end tests for assets/sandyevt.js with synthetic data (node)
globalThis.SANDY_RELAY = "https://relay.test/";
const M = require(REPO + "/assets/sandymkt.js");
const E = require(REPO + "/assets/sandyevt.js");
let pass = 0, failN = 0;
const check = (n, c, info) => { if (c) pass++; else { failN++; console.log("FAIL " + n, info === undefined ? "" : JSON.stringify(info)); } };
const near = (a, b, t) => Math.abs(a - b) <= t;

// binomial
check("binomP(9,11)", near(E.binomP(9, 11), 0.03271, 1e-4), E.binomP(9, 11));
check("binomP(0,5)=1", near(E.binomP(0, 5), 1, 1e-12));
check("binomP(5,5)", near(E.binomP(5, 5), 1 / 32, 1e-12));
// straddle IV round trip
const S = 100, K = 100, T = 7 / 365, v = 0.6;
const st = M.bsPrice("C", S, K, T, 0.04, 0, v) + M.bsPrice("P", S, K, T, 0.04, 0, v);
check("straddleIV round trip", near(E.straddleIV(st, S, K, T), v, 1e-4), E.straddleIV(st, S, K, T));
check("straddleIV below intrinsic null", E.straddleIV(3, 110, 100, T) === null);
// stale-print checks
check("checkStraddle good", E.checkStraddle(3.1, 2.9, 100, 100, T).ok);
check("checkStraddle call below intrinsic", !E.checkStraddle(5, 1, 110, 100, T).ok);
check("checkStraddle parity off", !E.checkStraddle(6, 0.5, 100, 100, T).ok);
check("checkStraddle missing leg", !E.checkStraddle(null, 2, 100, 100, T).ok);
// reactDate
check("amc Friday reacts Monday", E.reactDate("2026-11-20", "amc") === "2026-11-23");
check("bmo same day", E.reactDate("2026-11-18", "bmo") === "2026-11-18");
// reports: dedupe, finnhub agreement
const fil = { er: [["2026-11-17", "amc"], ["2026-10-20", "bmo"], ["2026-08-26", "amc"], ["2026-05-20", "amc"]] };
const cal = [{ date: "2026-11-17", hour: "amc", epsActual: 2.68, epsEstimate: 2.52, year: 2027, quarter: 3 }, { date: "2027-02-23", hour: "amc", epsActual: null }];
const reps = E.reports(fil, cal, "2026-12-05");
check("reports keep 4", reps.length === 4, reps.length);
check("preliminary 8-K excluded", !!reps[1].excluded && !reps[0].excluded, reps.map(r => r.excluded));
check("finnhub agrees", reps[0].fhAgree === true);
const reps2 = E.reports({ er: [["2026-11-18", "bmo"]] }, [{ date: "2026-11-17", hour: "amc", epsActual: 1 }], "2026-12-05");
check("amc vs next-day bmo agree", reps2[0].fhAgree === true, reps2[0]);
const reps3 = E.reports({ er: [["2026-11-18", "amc"]] }, [{ date: "2026-11-18", hour: "bmo", epsActual: 1 }], "2026-12-05");
check("amc vs bmo same day disagree", reps3[0].fhAgree === false, reps3[0]);

// synthetic price path: business days from 2026-01-02
const days = []; for (let d = new Date("2026-01-02T12:00:00Z"); days.length < 240; d.setUTCDate(d.getUTCDate() + 1)) { const w = d.getUTCDay(); if (w > 0 && w < 6) days.push(d.toISOString().slice(0, 10)); }
const px = days.map((d, i) => ({ d, o: 100, c: 100, v: 1e6 })), spy = days.map(d => ({ d, c: 500 }));
const iR = days.indexOf("2026-05-21");   // reaction day of a 2026-05-20 amc report
px[iR] = { d: days[iR], o: 108, c: 110, v: 5e6 };
for (let k = iR + 1; k < px.length; k++) px[k] = { d: days[k], o: 110, c: k >= iR + 4 ? 112 : 110, v: 1e6 };
const rx = E.reaction(px, spy, { date: "2026-05-20", hour: "amc" });
check("reaction day", rx.day === "2026-05-21" && rx.pre === "2026-05-20", rx);
check("day-1 move +10%", near(rx.d1, 10, 1e-9) && near(rx.gap, 8, 1e-9) && near(rx.ab1, 10, 1e-9), rx);
check("drift 2-5 +1.82%", near(rx.dr5, (112 / 110 - 1) * 100, 1e-9), rx.dr5);
check("volume ratio 5x", near(rx.vr, 5, 1e-9), rx.vr);
check("no vol flag", rx.volFlag === false);
const rxb = E.reaction(px, spy, { date: "2026-05-21", hour: "bmo" });
check("bmo reaction same day", rxb.day === "2026-05-21");
// earlier volume spike flags
const px2 = px.map(x => Object.assign({}, x)); px2[iR - 1].v = 9e6; px2[iR].v = 2e6;
check("vol flag when the session before spiked", E.reaction(px2, spy, { date: "2026-05-20", hour: "amc" }).volFlag === true);

// EPS YoY
const filE = { f: { EPSDiluted: { q: [["2025-07-27", 1.0], ["2026-07-26", 1.5]] } } };
const e = E.epsFor(filE, "2026-08-26");
check("eps yoy +50%", e && near(e.yoy, 50, 1e-9), e);
// consensus mapping (NVDA-like: Finnhub period labels run ahead of the report date)
const repsC = [{ date: "2026-11-17" }, { date: "2026-08-26" }, { date: "2026-05-20" }, { date: "2026-02-25" }];
E.consensus(repsC, [{ actual: 2.68, estimate: 2.5252, period: "2026-12-31", year: 2027, quarter: 3 }, { actual: 2.22, estimate: 2.1384, period: "2026-09-30", year: 2027, quarter: 2 },
  { actual: 1.87, estimate: 1.7922, period: "2026-06-30", year: 2027, quarter: 1 }, { actual: 1.62, estimate: 1.5634, period: "2026-03-31", year: 2026, quarter: 4 }],
  [{ date: "2026-11-17", epsActual: 2.68, year: 2027, quarter: 3 }]);
check("consensus anchored on the calendar", repsC[0].act === 2.68 && repsC[1].act === 2.22 && repsC[3].act === 1.62, repsC.map(r => r.act));

// summary / verdict
const mk = (ret, d1, imp) => ({ rx: { d1, ab1: d1, dr5: null, dr20: null, gap: d1 }, opt: { ret, imp, crush: -40 } });
const sReps = [mk(-60, 3, 6), mk(-50, -2, 6), mk(-70, 1, 6), mk(-40, 4, 6), mk(-55, -3, 6), mk(30, 9, 6), mk(-65, 2, 6), mk(-45, -1, 6)];
const s = E.summarize(sReps);
check("summary wins 7/8", s.thruN === 8 && s.shortWins === 7, s);
const vd = E.verdict(s, { v: 5, lo: 4, hi: 6, how: "event" });
check("verdict SELL", vd[0].k === "SELL", vd);
check("verdict RICH/INLINE line", vd.some(x => ["RICH", "INLINE", "CHEAP"].includes(x.k)), vd);
check("verdict WAIT with few", E.verdict(E.summarize(sReps.slice(0, 3)), null)[0].k === "WAIT");
check("far expiry gives WAIT", E.verdict(s, { how: "far", why: "x" }).some(x => x.k === "WAIT"));
// gap fade: gap +4, close +1 → faded; gap +3, close +6 → not
const gs = E.summarize([{ hour: "amc", rx: { d1: 1, gap: 4, ab1: 1 } }, { hour: "amc", rx: { d1: 6, gap: 3, ab1: 6 } }, { hour: "dmh", rx: { d1: -5, gap: 3, ab1: -5 } }]);
check("gap fade 1 of 2 (session releases skipped)", gs.gapN === 2 && gs.gapFade === 1, gs);
// erhist merge: acceptance time decides the hour; 09:52 is a pre-open release
const rh = E.reports({ er: [["2026-10-13", "dmh"]] }, [], "2026-12-05", [["2026-10-13", "09:52"], ["2025-10-15", "06:58"], ["2024-10-11", "16:05"]]);
check("erhist merged", rh.length === 3 && rh[0].hour === "bmo" && rh[0].hm === "09:52" && rh[2].hour === "amc", rh);
// coming report time
const habit = [{ date: "2026-10-13", hour: "bmo" }, { date: "2026-07-14", hour: "dmh" }, { date: "2026-04-14", hour: "bmo" }, { date: "2026-01-13", hour: "bmo" }];
const sn = E.settleNext({ date: "2027-01-14", hour: "amc" }, habit);
check("Finnhub amc vs bmo habit → habit, flagged", sn.hour === "bmo" && sn.conflict && sn.fhHour === "amc", sn);
check("missing time → habit", E.settleNext({ date: "2027-01-14", hour: "" }, habit).hour === "bmo");
check("agreeing time kept", E.settleNext({ date: "2027-01-14", hour: "bmo" }, habit).hourNote === undefined);
// eventImplied with mocked market data
(async () => {
  const fx = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
  M.quote = async () => ({ px: 100 }); M.expirations = async () => [fx(3), fx(40)];
  const far = await E.eventImplied("X", { date: fx(10), hour: "bmo" });
  check("far expiry not measured", far && far.how === "far" && far.v === undefined, far);
  // expiries 2 days before and 2 days after: IVs 40% and 80%, synthetic chains priced with BSM
  M.expirations = async () => [fx(8), fx(12)];
  const chainAt = (exp, iv) => { const T = M.yearFrac(exp); const rows = [];
    for (const k of [95, 100, 105]) for (const cp of ["C", "P"]) { const p = M.bsPrice(cp, 100, k, T, 0.04, 0, iv); rows.push({ k, cp, bid: p * 0.99, ask: p * 1.01, exp }); }
    const by = {}; rows.forEach(o => (by[o.k] = by[o.k] || {})[o.cp] = (o.bid + o.ask) / 2);
    const par = Object.entries(by).map(([k, x]) => [+k, x.C - x.P]).sort((a, b) => Math.abs(a[1]) - Math.abs(b[1])).slice(0, 3); rows.forEach(o => o.par = par); return rows; };
  M.chain = async (t, e) => e === fx(8) ? chainAt(e, 0.4) : chainAt(e, 0.8);
  const ev = await E.eventImplied("X", { date: fx(10), hour: "bmo" });
  const Ta = M.yearFrac(fx(12)), want = Math.sqrt(2 / Math.PI) * Math.sqrt((0.64 - 0.16) * Ta) * 100;
  check("event move from the term structure", ev && ev.how === "event" && near(ev.v, want, 0.05) && ev.lo < ev.v && ev.hi > ev.v, { ev: ev && [ev.v, ev.lo, ev.hi, ev.how], want });
  // no expiry just before: ordinary vol from the forward variance between the expiry after and the next one
  M.expirations = async () => [fx(12), fx(19)];
  M.chain = async (t, e) => e === fx(12) ? chainAt(e, 0.8) : chainAt(e, Math.sqrt((0.64 * M.yearFrac(fx(12)) + 0.16 * (M.yearFrac(fx(19)) - M.yearFrac(fx(12)))) / M.yearFrac(fx(19))));
  const ev2 = await E.eventImplied("X", { date: fx(10), hour: "bmo" });
  check("event move from the forward vol after", ev2 && ev2.how === "event" && ev2.base === "after" && near(ev2.v, want, 0.15), { ev2: ev2 && [ev2.v, ev2.how, ev2.base, ev2.ivB], want });
  console.log(pass + " passed, " + failN + " failed"); process.exit(failN ? 1 : 0); })();
