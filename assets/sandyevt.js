// Sandy events: the earnings playbook (EPB) and the earnings radar (ERAD), event edge.
//
//   SandyEvt.reports(fil, cal, today, hist) → report events: SEC 8-K Item 2.02 times, cross-checked with Finnhub's calendar
//   SandyEvt.playbook(T)              → { reports, opts, sum, next, now, … }: everything EPB draws
//   SandyEvt.eventImplied(T, next)    → the earnings-only move the options price now for the coming report
//   SandyEvt.reactionStats(T, fil)    → past reactions only (no option history): what ERAD needs per name
//
// Data, and why each one:
//   Report dates and times: SEC EDGAR 8-K filings with Item 2.02 (results of operations), from the data job (edgar/<T>.json
//     "er", the latest, and erhist.json, 5 years with the acceptance time). The acceptance time says before the open (bmo), during the session (dmh) or after the close
//     (amc). Finnhub's calendar (free plan: the last and the next report only) is used as a second opinion and for the
//     coming date, which no primary source publishes in a machine-readable form.
//   Stock prices: Alpaca daily bars from the consolidated tape (feed=sip, free for data older than 15 minutes). Checked on
//     5 Dec 2026 against Nasdaq's official closes: 9 of 9 NVDA closes identical, where the IEX feed was off by up to 0.1%.
//     Split-adjusted closes for returns; raw (as traded) closes to pick strikes and value options.
//   Option prices: Alpaca's historical option bars (OPRA trades, from February 2024): the day's last trade. A last trade
//     can be stale, so each straddle price is checked (both legs traded that day, above intrinsic value, put-call parity
//     within tolerance) and dropped when it fails; the count of dropped prices is shown.
// Tier B in docs/DATA-SOURCES.md: computed in the browser through Sandy's relay, never published.
(function (root) {
  const M = root.SandyMkt;
  const RELAY = (root.SANDY_RELAY || "") + "alpaca/";
  const ok = n => n != null && !isNaN(n) && isFinite(n);
  const iso = d => d.toISOString().slice(0, 10);
  const addD = (d, n) => iso(new Date(new Date(d + "T12:00:00Z").getTime() + n * 864e5));
  const dd = (a, b) => Math.round((new Date(b + "T12:00:00Z") - new Date(a + "T12:00:00Z")) / 864e5);
  const median = a => { const s = a.filter(ok).slice().sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
  const mean = a => { const s = a.filter(ok); return s.length ? s.reduce((x, y) => x + y, 0) / s.length : null; };
  const R = 0.04;   // risk-free rate for option maths over days; the result barely moves with it

  // ---------- Fetching: per-tab cache, at most 3 Alpaca calls in flight, one retry after a 429 ----------
  const ss = {
    get(k, ms) { try { const v = JSON.parse(sessionStorage.getItem("sandy-evt:" + k)); return v && Date.now() - v.at < ms ? v.d : null; } catch (e) { return null; } },
    set(k, d) { try { sessionStorage.setItem("sandy-evt:" + k, JSON.stringify({ at: Date.now(), d })); } catch (e) {} }
  };
  let inflight = 0; const waiters = [];
  const slot = () => inflight < 3 ? (inflight++, Promise.resolve()) : new Promise(r => waiters.push(r));
  const free = () => { const w = waiters.shift(); if (w) w(); else inflight--; };
  const mem = {};
  async function get(path, ms) {
    const c = ss.get(path, ms); if (c) return c;
    if (!mem[path]) mem[path] = (async () => {
      await slot();
      try {
        for (let i = 0; i < 2; i++) {
          let r;
          try { r = await fetch(RELAY + path, { headers: { Accept: "application/json" } }); } catch (e) { throw new Error("MARKET DATA RELAY UNREACHABLE"); }
          if (r.status === 429 && i === 0) { await new Promise(res => setTimeout(res, 15000)); continue; }
          if (r.status === 404 || r.status === 401) throw new M.NotSetUp("PRICE AND OPTION DATA ARE NOT SET UP YET (ALPACA KEY IN THE RELAY)");
          if (r.status === 429) throw new Error("MARKET DATA RATE LIMIT: TRY AGAIN IN A MINUTE");
          if (!r.ok) throw new Error("MARKET DATA ERROR " + r.status);
          const d = await r.json(); ss.set(path, d); return d;
        }
      } finally { free(); }
    })().finally(() => setTimeout(() => delete mem[path], 1000));
    return mem[path];
  }
  async function pages(path, key, ms, max = 10) {
    let out = null, tok = null, n = 0;
    do {
      const d = await get(path + (tok ? "&page_token=" + encodeURIComponent(tok) : ""), ms);
      const part = (d && d[key]) || (Array.isArray(out) ? [] : {});
      out = out == null ? part : Array.isArray(out) ? out.concat(part) : Object.assign(out, part);
      tok = d && d.next_page_token;
    } while (tok && ++n < max);
    return out || [];
  }
  const sym = t => encodeURIComponent(String(t).toUpperCase().replace(/[_/]/g, "."));
  // Consolidated-tape daily bars up to yesterday (the free plan refuses SIP data from the last 15 minutes).
  // adj: "split" for returns, "raw" for option strikes.
  async function sip(t, from, adj) {
    const end = addD(iso(new Date()), -1);
    const bars = await pages("data/v2/stocks/" + sym(t) + "/bars?timeframe=1Day&adjustment=" + adj + "&feed=sip&limit=10000&start=" + from + "&end=" + end, "bars", 6 * 3600e3);
    return bars.map(x => ({ d: String(x.t).slice(0, 10), o: +x.o, c: +x.c, v: +x.v })).filter(x => x.c > 0).sort((a, b) => a.d < b.d ? -1 : 1);
  }
  // Option contracts of one underlying in an expiry window and strike range, expired and still listed
  async function contracts(t, gte, lte, kLo, kHi) {
    const q = "&limit=10000&expiration_date_gte=" + gte + "&expiration_date_lte=" + lte + "&strike_price_gte=" + kLo.toFixed(2) + "&strike_price_lte=" + kHi.toFixed(2);
    const [a, b] = await Promise.all(["inactive", "active"].map(s => pages("paper/v2/options/contracts?underlying_symbols=" + sym(t) + "&status=" + s + q, "option_contracts", 24 * 3600e3).catch(() => [])));
    return a.concat(b);
  }
  async function optBars(symbols, start, end) {
    const out = {};
    for (let i = 0; i < symbols.length; i += 100) {
      const d = await pages("data/v1beta1/options/bars?symbols=" + symbols.slice(i, i + 100).map(encodeURIComponent).join(",") + "&timeframe=1Day&limit=10000&start=" + start + "&end=" + end, "bars", 24 * 3600e3);
      for (const s in d) out[s] = d[s].map(b => ({ d: String(b.t).slice(0, 10), c: +b.c, v: +b.v }));
    }
    return out;
  }

  // ---------- Report events ----------
  // fil: edgar/<T>.json (er = [[date, "amc"|"bmo"|"dmh"]…] newest first); cal: Finnhub calendar rows.
  // → [{ date, hour, via: "SEC"|"FINNHUB", fh: agrees?, excluded: reason }…] newest first
  // hist: erhist.json's rows for the company ([[date, "HH:MM"]…], 5 years, SEC acceptance time, Eastern)
  const hourOf = hm => hm >= "16:00" ? "amc" : hm < "10:30" ? "bmo" : "dmh";   // 09:30-10:30: an 8-K filed just after a pre-open release
  function reports(fil, cal, today, hist) {
    today = today || iso(new Date());
    const by = {};
    ((fil && fil.er) || []).forEach(([d, h]) => by[d] = { date: d, hour: h, via: "SEC" });
    (hist || []).forEach(([d, hm]) => by[d] = { date: d, hour: hourOf(hm), hm, via: "SEC" });
    const rows = Object.values(by);
    const fh = (cal || []).filter(r => r.date && r.epsActual != null && r.date <= today);
    rows.forEach(r => { const m = fh.find(x => Math.abs(dd(x.date, r.date)) <= 3); if (m) { r.fh = { date: m.date, hour: m.hour || "" }; r.fhAgree = m.hour ? sameReaction(m, r) : m.date === r.date; } });
    fh.forEach(m => { if (!rows.some(r => Math.abs(dd(m.date, r.date)) <= 3)) rows.push({ date: m.date, hour: m.hour || "", via: "FINNHUB" }); });
    rows.sort((a, b) => a.date < b.date ? 1 : -1);
    // Two Item 2.02 filings within 45 days: one is not the quarterly report (preliminary results, a restatement…).
    // Keep the one Finnhub confirms, else the later one (the full quarterly release follows a preliminary one).
    for (let i = 0; i + 1 < rows.length; i++) {
      const a = rows[i], b = rows[i + 1];
      if (a.excluded || b.excluded || dd(b.date, a.date) > 45) continue;
      const dropB = b.fh && !a.fh ? false : true;
      (dropB ? b : a).excluded = "second results filing within 45 days (" + (dropB ? a : b).date + "): not counted as a quarterly report";
    }
    return rows;
  }
  // Two timings give the same reaction day when e.g. 16:05 Monday (amc) vs 08:00 Tuesday (bmo)
  function sameReaction(a, b) { return reactDate(a.date, a.hour) === reactDate(b.date, b.hour); }
  const isWk = d => { const w = new Date(d + "T12:00:00Z").getUTCDay(); return w > 0 && w < 6; };
  function reactDate(d, h) { let x = h === "amc" ? addD(d, 1) : d; while (!isWk(x)) x = addD(x, 1); return x; }

  // Index of the reaction session in a bar list (oldest first): after the close → next session, otherwise the report day
  function reactionIdx(px, date, hour) {
    const i = px.findIndex(p => hour === "amc" ? p.d > date : p.d >= date);
    return i >= 1 ? i : -1;
  }
  // Volume on the reaction day over the median of 25 sessions ending a week before
  function volRatio(px, i) {
    if (i < 30 || !px[i]) return null;
    const base = median(px.slice(i - 30, i - 5).map(p => p.v));
    return base > 0 ? px[i].v / base : null;
  }
  // Stock reaction to one report: gap, day-1 move, abnormal vs SPY, drift after (from the reaction close)
  function reaction(px, spy, r) {
    const i = reactionIdx(px, r.date, r.hour); if (i < 1) return null;
    const p0 = px[i - 1], p1 = px[i];
    if (dd(r.date, p1.d) > 5 || dd(p0.d, p1.d) > 5) return null;   // a hole in the price history around the report
    const sp = new Map(spy.map(x => [x.d, x.c]));
    const ret = (a, b) => b.c / a.c - 1, sret = (a, b) => sp.has(a.d) && sp.has(b.d) ? sp.get(b.d) / sp.get(a.d) - 1 : null;
    const ab = (a, b) => { const s = sret(a, b); return a && b && ok(s) ? ret(a, b) - s : null; };
    const o = { i, pre: p0.d, day: p1.d, c0: p0.c, gap: p1.o > 0 ? (p1.o / p0.c - 1) * 100 : null, d1: ret(p0, p1) * 100,
      ab1: ok(sret(p0, p1)) ? (ret(p0, p1) - sret(p0, p1)) * 100 : null, vr: volRatio(px, i), vrPrev: volRatio(px, i - 1) };
    o.dr5 = px[i + 4] ? ab(p1, px[i + 4]) * 100 : null;      // sessions 2 to 5
    o.dr20 = px[i + 19] ? ab(p1, px[i + 19]) * 100 : null;   // sessions 2 to 20
    // Volume check: a clearly bigger spike the session before means the news came out earlier than the 8-K time says
    o.volFlag = ok(o.vr) && ok(o.vrPrev) && o.vrPrev >= 2.5 && o.vrPrev > 1.5 * o.vr;
    return o;
  }

  // Reaction with the timing settled: when SEC's 8-K time and Finnhub's calendar point to different sessions, the one
  // with the bigger volume spike wins, and the row says so.
  function timed(px, spy, r) {
    const a = reaction(px, spy, r);
    if (!r.fh || r.fhAgree !== false) return a;
    const b = reaction(px, spy, { date: r.fh.date, hour: r.fh.hour });
    if (b && (!a || (ok(b.vr) && (!ok(a.vr) || b.vr > a.vr)))) { r.timing = "SEC 8-K time and Finnhub disagree; volume points to Finnhub's (" + r.fh.date + " " + r.fh.hour + ")"; r.date = r.fh.date; r.hour = r.fh.hour; return b; }
    r.timing = "SEC 8-K time and Finnhub disagree; volume points to SEC's";
    return a;
  }

  // ---------- Straddle pricing with stale-print checks ----------
  // c, p: last-trade closes of the call and put (strike K) on one day; S: raw close of the stock that day; T in years
  // → { ok, why } (why = the failed check)
  function checkStraddle(c, p, S, K, T) {
    if (!ok(c) || !ok(p) || c <= 0 || p <= 0) return { ok: false, why: "a leg did not trade that day" };
    const tol = 0.01 * S;
    if (c < S - K - tol || p < K - S - tol) return { ok: false, why: "below intrinsic value (stale last trade)" };
    const par = (c - p) - (S - K * Math.exp(-R * T));
    if (Math.abs(par) > Math.max(0.35 * (c + p), 0.01 * S)) return { ok: false, why: "call and put disagree (put-call parity off: stale last trade)" };
    return { ok: true };
  }
  // Implied vol of a straddle (call + put, same strike and expiry), Black-Scholes-Merton without dividends
  function straddleIV(v, S, K, T) {
    if (!(T > 0) || !(v > Math.abs(S - K * Math.exp(-R * T)))) return null;
    let lo = 1e-3, hi = 8;
    const f = s => M.bsPrice("C", S, K, T, R, 0, s) + M.bsPrice("P", S, K, T, R, 0, s);
    if (f(hi) < v) return null;
    for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (f(m) > v) hi = m; else lo = m; }
    return (lo + hi) / 2;
  }
  // Years from one day's close to the expiry's close
  const yf = (exp, d) => Math.max(0, dd(d, exp)) / 365;

  // Exact one-sided binomial p-value: chance of k or more wins out of n with a coin flip
  function binomP(k, n) {
    let p = 0; const lc = (n, k) => { let r = 0; for (let i = 1; i <= k; i++) r += Math.log(n - k + i) - Math.log(i); return r; };
    for (let i = k; i <= n; i++) p += Math.exp(lc(n, i) - n * Math.log(2));
    return Math.min(1, p);
  }

  // ---------- Options around past reports ----------
  // For each report from February 2024: the ATM straddle of the first expiry on or after the reaction day.
  //   Through the report: bought at the last close before, valued at the reaction-day close (at expiry: its intrinsic value
  //   from the official close, which is what the option settles to).
  //   Into the report (IV run-up): bought 5 sessions before that close at the strike nearest the stock then, sold at it.
  async function optionHistory(T, reps, raw) {
    const usable = reps.filter(r => r.rx && !r.excluded && r.rx.day >= "2024-02-12");
    if (!usable.length) return;
    const rawAt = d => { const b = raw.find(x => x.d === d); return b ? b.c : null; };
    const rawIdx = d => raw.findIndex(x => x.d === d);
    const plans = await Promise.all(usable.map(async r => {
      const S0 = rawAt(r.rx.pre); if (!ok(S0)) return null;
      const iPre = rawIdx(r.rx.pre), early = raw[iPre - 5];
      const lo = Math.min(S0, early ? early.c : S0) * .8, hi = Math.max(S0, early ? early.c : S0) * 1.2;
      const cons = await contracts(T, r.rx.day, addD(r.rx.day, 12), lo, hi).catch(() => []);
      const exp = cons.map(c => c.expiration_date).filter(e => e >= r.rx.day).sort()[0];
      if (!exp) return null;
      const ce = cons.filter(c => c.expiration_date === exp);
      const pair = S => { const ks = [...new Set(ce.map(c => +c.strike_price))].sort((a, b) => Math.abs(a - S) - Math.abs(b - S));
        for (const k of ks.slice(0, 2)) { const c = ce.find(x => +x.strike_price === k && x.type === "call"), p = ce.find(x => +x.strike_price === k && x.type === "put"); if (c && p) return { k, c: c.symbol, p: p.symbol }; }
        return null; };
      return { r, exp, S0, thru: pair(S0), run: early ? Object.assign({ d: early.d, S: early.c }, pair(early.c) || {}) : null };
    }));
    const want = new Set(); let start = "9999", end = "0000";
    plans.forEach(p => { if (!p) return; [p.thru, p.run].forEach(x => { if (x && x.c) { want.add(x.c); want.add(x.p); } });
      const s = p.run ? p.run.d : p.r.rx.pre; if (s < start) start = s; if (p.r.rx.day > end) end = p.r.rx.day; });
    if (!want.size) return;
    const bars = await optBars([...want], start, end);
    const at = (s, d) => { const x = (bars[s] || []).find(b => b.d === d); return x ? x.c : null; };
    plans.forEach(p => {
      if (!p) return;
      const r = p.r, o = r.opt = { exp: p.exp };
      if (p.thru) {
        const k = p.thru.k, S1 = rawAt(r.rx.day), T0 = yf(p.exp, r.rx.pre), T1 = yf(p.exp, r.rx.day);
        const c0 = at(p.thru.c, r.rx.pre), p0 = at(p.thru.p, r.rx.pre), chk0 = checkStraddle(c0, p0, p.S0, k, T0);
        o.k = k;
        if (!chk0.ok) o.drop = "entry: " + chk0.why;
        else {
          o.entry = c0 + p0; o.imp = o.entry / p.S0 * 100; o.ivPre = straddleIV(o.entry, p.S0, k, T0);
          if (p.exp === r.rx.day && ok(S1)) { o.exit = Math.abs(S1 - k); o.atExpiry = true; }
          else { const c1 = at(p.thru.c, r.rx.day), p1 = at(p.thru.p, r.rx.day), chk1 = checkStraddle(c1, p1, S1, k, T1);
            if (chk1.ok) { o.exit = c1 + p1; o.ivPost = straddleIV(o.exit, S1, k, T1); } else o.drop = "exit: " + chk1.why; }
          if (ok(o.exit)) o.ret = (o.exit / o.entry - 1) * 100;
          if (ok(o.ivPre) && ok(o.ivPost)) o.crush = (o.ivPost / o.ivPre - 1) * 100;
        }
      }
      if (p.run && p.run.c) {
        const k = p.run.k, c0 = at(p.run.c, p.run.d), q0 = at(p.run.p, p.run.d), chkA = checkStraddle(c0, q0, p.run.S, k, yf(p.exp, p.run.d));
        const c1 = at(p.run.c, r.rx.pre), q1 = at(p.run.p, r.rx.pre), chkB = checkStraddle(c1, q1, p.S0, k, yf(p.exp, r.rx.pre));
        if (chkA.ok && chkB.ok) o.run = { k, from: p.run.d, entry: c0 + q0, exit: c1 + q1, ret: ((c1 + q1) / (c0 + q0) - 1) * 100,
          ivA: straddleIV(c0 + q0, p.run.S, k, yf(p.exp, p.run.d)), ivB: straddleIV(c1 + q1, p.S0, k, yf(p.exp, r.rx.pre)) };
        else o.runDrop = (chkA.ok ? chkB : chkA).why;
      }
    });
  }

  // ---------- Summary and verdict ----------
  function summarize(reps) {
    const live = reps.filter(r => r.rx && !r.excluded && !r.rx.volFlag);
    const thru = live.filter(r => r.opt && ok(r.opt.ret)), run = live.filter(r => r.opt && r.opt.run);
    const shortRets = thru.map(r => -r.opt.ret), runRets = run.map(r => r.opt.run.ret);
    const s = {
      // the benchmark for today's implied move is the last 8 reports (two years: today's regime); 5 years shown beside it
      n: Math.min(8, live.length), absMove: median(live.slice(0, 8).map(r => Math.abs(r.rx.d1))), nAll: live.length, absMove5: median(live.map(r => Math.abs(r.rx.d1))),
      meanAbs: mean(live.map(r => Math.abs(r.rx.d1))),
      up: live.filter(r => r.rx.d1 > 0).length,
      // opening gaps of 1% or more (releases outside the session only): how often the close finished against the gap
      gapN: live.filter(r => r.hour !== "dmh" && ok(r.rx.gap) && Math.abs(r.rx.gap) >= 1).length,
      gapFade: live.filter(r => r.hour !== "dmh" && ok(r.rx.gap) && Math.abs(r.rx.gap) >= 1 && Math.abs(r.rx.d1 - r.rx.gap) > 0 && Math.sign(r.rx.d1 - r.rx.gap) !== Math.sign(r.rx.gap)).length,
      thruN: thru.length, shortWins: shortRets.filter(x => x > 0).length, shortMean: mean(shortRets), shortMed: median(shortRets),
      shortWorst: shortRets.length ? Math.min(...shortRets) : null, shortBest: shortRets.length ? Math.max(...shortRets) : null,
      imp: median(thru.map(r => r.opt.imp)), ratio: mean(thru.map(r => Math.abs(r.rx.d1) / r.opt.imp)),
      over: thru.filter(r => Math.abs(r.rx.d1) > r.opt.imp).length, crush: median(thru.map(r => r.opt.crush)),
      runN: run.length, runWins: runRets.filter(x => x > 0).length, runMean: mean(runRets), runMed: median(runRets),
      dropped: reps.filter(r => r.opt && (r.opt.drop || r.opt.runDrop)).length,
      flagged: reps.filter(r => r.rx && r.rx.volFlag).length, excluded: reps.filter(r => r.excluded).length
    };
    s.shortP = s.thruN ? binomP(s.shortWins, s.thruN) : null;
    s.longP = s.thruN ? binomP(s.thruN - s.shortWins, s.thruN) : null;
    s.runP = s.runN ? binomP(s.runWins, s.runN) : null;
    // Drift after the reaction: does the stock keep going the way it reacted (sessions 2-5 and 2-20, vs SPY)?
    const dr = k => live.filter(r => ok(r.rx[k]) && ok(r.rx.ab1) && Math.abs(r.rx.ab1) >= 1);
    const sgn = x => x > 0 ? 1 : -1;
    s.cont5 = dr("dr5").filter(r => sgn(r.rx.dr5) === sgn(r.rx.ab1)).length; s.cont5N = dr("dr5").length;
    s.cont20 = dr("dr20").filter(r => sgn(r.rx.dr20) === sgn(r.rx.ab1)).length; s.cont20N = dr("dr20").length;
    s.drift20 = mean(dr("dr20").map(r => sgn(r.rx.ab1) * r.rx.dr20));
    return s;
  }
  // Rule-based read of the history, with the reasons. Thresholds are deliberately strict: at most ~11 reports have
  // option history, so a pattern must be both large and consistent to be called.
  function verdict(s, now) {
    const out = [];
    if (s.thruN < 6) out.push({ k: "WAIT", t: "Only " + s.thruN + " reports with clean option prices: too few to call a pattern." });
    else {
      const wr = s.shortWins / s.thruN;
      if (wr >= 0.7 && s.shortMean >= 15 && s.shortP <= 0.1)
        out.push({ k: "SELL", t: "Selling the straddle the day before has paid: won " + s.shortWins + " of " + s.thruN + ", average +" + s.shortMean.toFixed(0) + "% of premium (worst " + s.shortWorst.toFixed(0) + "%)." });
      else if (wr <= 0.4 && -s.shortMean >= 15 && s.longP <= 0.2)
        out.push({ k: "BUY", t: "Buying the straddle the day before has paid: won " + (s.thruN - s.shortWins) + " of " + s.thruN + ", average +" + (-s.shortMean).toFixed(0) + "% of premium." });
      else out.push({ k: "FAIR", t: "Through the report, options have been priced about right: the straddle seller won " + s.shortWins + " of " + s.thruN + ", average " + (s.shortMean >= 0 ? "+" : "") + s.shortMean.toFixed(0) + "% of premium." });
    }
    if (s.runN >= 6) {
      if (s.runWins / s.runN >= 0.7 && s.runMean >= 5 && s.runP <= 0.1) out.push({ k: "RUNUP", t: "Implied vol has built into the report: a straddle bought 5 sessions before and sold the day before gained in " + s.runWins + " of " + s.runN + ", average +" + s.runMean.toFixed(0) + "%." });
      else if (s.runWins / s.runN <= 0.3 && s.runMean <= -5) out.push({ k: "NORUN", t: "No vol run-up: the straddle bought 5 sessions early lost value in " + (s.runN - s.runWins) + " of " + s.runN + " (average " + s.runMean.toFixed(0) + "%)." });
    }
    if (now && now.how === "far") out.push({ k: "WAIT", t: "Implied move for the coming report: " + now.why + "." });
    if (now && now.how === "event" && ok(now.v) && ok(s.absMove) && s.n >= 6) {
      const r = now.v / s.absMove;
      out.push({ k: r >= 1.25 ? "RICH" : r <= 0.8 ? "CHEAP" : "INLINE", t: "Options now price ±" + now.v.toFixed(1) + "% (±0.5 vol pt: " + now.lo.toFixed(1) + "–" + now.hi.toFixed(1) + "%) for the report alone, " + r.toFixed(2) + "× the median move of the last " + s.n + " reports (±" + s.absMove.toFixed(1) + "%; ±" + s.absMove5.toFixed(1) + "% over " + s.nAll + ")" +
        (ok(s.imp) ? " and " + (now.v / s.imp).toFixed(2) + "× the median past pre-report straddle (±" + s.imp.toFixed(1) + "%)." : ".") });
    }
    return out;
  }

  // ---------- The coming report: earnings-only implied move ----------
  // Expiries just before (B) and just after (A) the reaction day. Total variance to A = ordinary variance + the report's:
  //   IV_A² × T_A = σ² × T_A + E, with σ, the ordinary vol, read from B (no report inside it): σ = IV_B.
  //   → event variance E = (IV_A² − IV_B²) × T_A; expected absolute move = √(2/π) × √E.
  // (Subtracting only IV_B² × T_B, as a forward variance, would leave the ordinary variance between B and A inside E and
  // overstate the move when A and B are weeks apart.) Without an expiry before it: the straddle after, over the forward.
  // Reliability: the split only works when both expiries hug the report. With monthly expiries weeks away, the report is a
  // small part of each expiry's variance and one vol point of quote noise swings the answer by several % (NVDA, 5 Dec 2026:
  // expiries 4 and 24 days around the report gave ±1.2% to ±12% depending on the formula). So the split is computed only
  // when the expiry before is at most MAXGAP days before the reaction day and the one after at most MAXGAP days after it;
  // the answer carries a range for ±0.5 vol point on each IV. Otherwise the plain straddle of the near expiry is shown
  // (marked, it includes ordinary volatility), or nothing when even that expiry is far.
  const MAXGAP = 10;
  const evMove = (ivA, ivB, Ta) => { const ev = (ivA * ivA - ivB * ivB) * Ta; return ev > 0 ? Math.sqrt(2 / Math.PI) * Math.sqrt(ev) * 100 : 0; };
  async function eventImplied(T, next) {
    if (!next) return null;
    const q = await M.quote(T);
    // Unknown time: keep the report day out of both sides (the reaction may be that session or the next)
    const react = next.hour ? reactDate(next.date, next.hour) : reactDate(next.date, "amc"), before = next.hour ? react : next.date;
    const exps = await M.expirations(T), ea = exps.find(e => e >= react), eb = [...exps].reverse().find(e => e < before && M.yearFrac(e) * 365 >= 2);
    if (!ea || !q || !q.px) return null;
    const dA = dd(react, ea), dB = eb ? dd(eb, before) : null;
    if (dA > MAXGAP) return { how: "far", react, exp: ea, dA, why: "the first expiry after the report is " + dA + " days after it: not measurable yet (weekly expiries are usually listed 4 to 6 weeks ahead)" };
    const rows = await M.chain(T, ea), Ta = M.yearFrac(ea);
    const F = M.forward(rows, q.px, Ta, R, 0), ks = [...new Set(rows.map(o => o.k))].sort((a, b) => Math.abs(a - F) - Math.abs(b - F));
    const mid = o => o && o.bid > 0 && o.ask > 0 ? (o.bid + o.ask) / 2 : null;
    const spread = o => o && o.bid > 0 && o.ask > 0 ? (o.ask - o.bid) / ((o.ask + o.bid) / 2) : null;
    const C = rows.find(o => o.k === ks[0] && o.cp === "C"), P = rows.find(o => o.k === ks[0] && o.cp === "P");
    let out = null;
    if (ok(mid(C)) && ok(mid(P))) out = { v: (mid(C) + mid(P)) / F * 100, straddle: (mid(C) + mid(P)) / F * 100, exp: ea, k: ks[0], px: q.px, F, how: "straddle",
      spr: Math.max(spread(C), spread(P)) * 100, qt: Math.min(C.qt || 0, P.qt || 0) || null, dA, dB };
    const ivA = M.atmIV(rows, q.px, Ta, R, 0);
    if (ok(ivA) && eb && dB <= MAXGAP) {
      // ordinary vol from the expiry before the report
      const ivB = M.atmIV(await M.chain(T, eb), q.px, M.yearFrac(eb), R, 0);
      if (ok(ivB) && ivA > ivB) out = Object.assign(out || { exp: ea, px: q.px, dA }, { v: evMove(ivA, ivB, Ta), lo: evMove(ivA - .005, ivB + .005, Ta), hi: evMove(ivA + .005, ivB - .005, Ta), eb, ivA, ivB, dB, how: "event", base: "before" });
    } else if (ok(ivA)) {
      // No expiry just before (a report in the next few sessions): ordinary vol from the forward variance between the
      // expiry after the report and the next one (≤ 14 days later), which holds no report
      const ec = exps.find(e => e > ea && dd(ea, e) <= 14);
      if (ec) {
        const Tc = M.yearFrac(ec), ivC = M.atmIV(await M.chain(T, ec), q.px, Tc, R, 0);
        const fwd = ok(ivC) ? (ivC * ivC * Tc - ivA * ivA * Ta) / (Tc - Ta) : null;
        if (ok(fwd) && fwd > 0) {
          const s = Math.sqrt(fwd), mv = (a, b) => { const ev = a * a * Ta - b * b * Ta; return ev > 0 ? Math.sqrt(2 / Math.PI) * Math.sqrt(ev) * 100 : 0; };
          if (ivA > s) out = Object.assign(out || { exp: ea, px: q.px, dA }, { v: mv(ivA, s), lo: mv(ivA - .005, s + .005), hi: mv(ivA + .005, s - .005), ec, ivA, ivB: s, how: "event", base: "after" });
        }
      }
    }
    if (out) out.react = react;
    return out;
  }

  // The company's usual release time: the last four reports, when they agree ("pre" = before or during the session)
  function usualHour(reps) {
    const last = reps.filter(r => !r.excluded && r.hour).slice(0, 4);
    if (last.length < 3) return null;
    const amc = last.filter(r => r.hour === "amc").length;
    return amc === last.length ? "amc" : amc === 0 ? "bmo" : null;
  }
  // Settle the coming report's time: Finnhub's when it agrees with the company's habit; the habit when Finnhub has none,
  // or contradicts four reports in a row (Finnhub listed JPM, a before-the-open reporter, as after the close on 5 Dec 2026)
  function settleNext(next, reps) {
    if (!next) return null;
    const u = usualHour(reps), fh = next.hour || "";
    const n = Object.assign({}, next, { fhHour: fh });
    if (!fh && u) { n.hour = u; n.hourNote = "time not in Finnhub's calendar: the company's usual " + (u === "amc" ? "after-close" : "before-open") + " release assumed"; }
    else if (fh && u && (fh === "amc") !== (u === "amc")) { n.hour = u; n.hourNote = "Finnhub lists " + fh.toUpperCase() + " but the last four reports were all " + (u === "amc" ? "after the close" : "before or during the session") + ": the company's habit is used; confirm it"; n.conflict = true; }
    return n;
  }

  // Is the coming date in line with the company's own rhythm? Same quarter a year earlier (SEC), ±3 weeks.
  function cadence(next, reps) {
    if (!next) return null;
    const ya = reps.filter(r => !r.excluded && Math.abs(dd(r.date, next.date) - 364) <= 30).sort((a, b) => Math.abs(dd(a.date, next.date) - 364) - Math.abs(dd(b.date, next.date) - 364))[0];
    return ya ? { prev: ya.date, shift: dd(ya.date, next.date) - 364, prevHour: ya.hour, sameHour: !next.hour || ya.hour === next.hour || ya.hour === "dmh" } : null;
  }

  // EPS for the quarter a report covers (SEC diluted EPS, 3-month quarters) and its change on a year earlier
  function epsFor(fil, date) {
    const q = fil && fil.f && fil.f.EPSDiluted ? fil.f.EPSDiluted.q || [] : [];
    const cur = q.filter(([e]) => e < date && dd(e, date) < 100).sort((a, b) => a[0] < b[0] ? 1 : -1)[0];
    if (!cur) return null;
    const prev = q.find(([e]) => Math.abs(dd(e, cur[0]) - 364) <= 10);
    return { end: cur[0], eps: cur[1], prev: prev ? prev[1] : null, yoy: prev && prev[1] !== 0 ? (cur[1] - prev[1]) / Math.abs(prev[1]) * 100 : null };
  }
  // Finnhub's surprises (last four quarters) matched to report dates by order, anchored on the calendar's latest actual
  function consensus(reps, earn, cal) {
    const rows = (earn || []).filter(x => x.actual != null).sort((a, b) => a.period < b.period ? 1 : -1);
    const anchor = (cal || []).filter(r => r.epsActual != null).sort((a, b) => a.date < b.date ? 1 : -1)[0];
    if (!rows.length || !anchor) return;
    const ai = rows.findIndex(x => Math.abs(x.actual - anchor.epsActual) < 1e-6 && (x.year == null || x.year === anchor.year) && (x.quarter == null || x.quarter === anchor.quarter));
    const live = reps.filter(r => !r.excluded), ri = live.findIndex(r => Math.abs(dd(r.date, anchor.date)) <= 3);
    if (ai < 0 || ri < 0) return;
    for (let j = 0; ai + j < rows.length && ri + j < live.length; j++) {
      const r = live[ri + j], x = rows[ai + j];
      if (j && (dd(r.date, live[ri + j - 1].date) < 60 || dd(r.date, live[ri + j - 1].date) > 120)) break;   // a gap in the reports: stop matching
      r.est = x.estimate; r.act = x.actual; r.sur = ok(x.estimate) && x.estimate !== 0 ? (x.actual - x.estimate) / Math.abs(x.estimate) * 100 : null;
    }
  }

  // ---------- Assembly ----------
  async function playbook(T, opt = {}) {
    const today = iso(new Date()), from = addD(today, -5 * 365 - 60);
    const D = root.SandyData, F = root.SandyFund;
    const [fil, calR, earn, px, spy, raw, eh] = await Promise.all([
      D ? D.edgar(T).catch(() => null) : null,
      F ? F.raw("calendar/earnings?symbol=" + T + "&from=" + addD(today, -1100) + "&to=" + addD(today, 120), 6).catch(() => null) : null,
      F ? F.raw("stock/earnings?symbol=" + T, 12).catch(() => null) : null,
      sip(T, from, "split"), sip("SPY", from, "split"), sip(T, "2024-01-01", "raw"), D ? D.json("erhist.json", 60).catch(() => null) : null]);
    const cal = (calR && calR.earningsCalendar) || [];
    const reps = reports(fil, cal, today, eh && eh.er && eh.er[T]);
    reps.forEach(r => { if (!r.excluded) r.rx = timed(px, spy, r); r.eps = epsFor(fil, r.date); });
    const past = reps.filter(r => r.rx || r.date < today);
    consensus(past, earn, cal);
    if (opt.onStage) opt.onStage({ reps: past, fil, cal });
    let optErr = null;
    try { await optionHistory(T, past, raw); } catch (e) { optErr = e; }
    const next = settleNext(cal.filter(r => r.epsActual == null && r.date >= today).sort((a, b) => a.date < b.date ? -1 : 1)[0] || null, past);
    let now = null, nowErr = null;
    try { now = await eventImplied(T, next); } catch (e) { nowErr = e; }
    const sum = summarize(past);
    return { T, reps: past, fil, cal, next, cad: cadence(next, past), now, sum, verdict: verdict(sum, now), optErr, nowErr, last: px.length ? px[px.length - 1].d : null };
  }

  // ERAD: reactions only (no option history), for many names
  async function reactionStats(T, fil, spy, hist) {
    const today = iso(new Date()), px = await sip(T, addD(today, -5 * 365 - 60), "split");
    const reps = reports(fil, [], today, hist);
    reps.forEach(r => { if (!r.excluded) r.rx = timed(px, spy, r); });
    const live = reps.filter(r => r.rx && !r.excluded && !r.rx.volFlag);
    return { n: live.length, med: median(live.slice(0, 8).map(r => Math.abs(r.rx.d1))), med5: median(live.map(r => Math.abs(r.rx.d1))), last4: mean(live.slice(0, 4).map(r => Math.abs(r.rx.d1))),
      max: live.length ? Math.max(...live.map(r => Math.abs(r.rx.d1))) : null, up: live.filter(r => r.rx.d1 > 0).length, reps };
  }

  root.SandyEvt = { sip, reports, reactionIdx, reaction, volRatio, checkStraddle, straddleIV, binomP, summarize, verdict, eventImplied, cadence, epsFor,
    consensus, playbook, reactionStats, reactDate, usualHour, settleNext, median, mean, optionHistory };
  if (typeof module !== "undefined") module.exports = root.SandyEvt;
})(typeof window !== "undefined" ? window : globalThis);
