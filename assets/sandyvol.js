// Sandy volatility: 30-day implied volatility now, its one-year history, IV rank and IV percentile (IVR, BOOK, ALRT).
//
//   SandyVol.now("AAPL")      → { iv, exp, dte }            ATM IV (decimal) of the listed expiry nearest 30 days (live chain)
//   SandyVol.history("AAPL")  → [{ d, iv, hv, e, k, s, cp }…] one point per trading day, last ~12 months (from Feb 2024 at most):
//                               e expiry, k strike, s traded close, cp call + put closes (the ATM straddle) when both traded
//   SandyVol.rank("AAPL")     → { iv, rank, pct, lo, hi, n, hist, now }
//
// History is rebuilt from Alpaca's historical option bars (through Sandy's relay): for each day, the monthly expiry nearest
// 30 days out, the strike nearest that day's close, call and put closing prices → Black-Scholes-Merton implied vol, averaged.
// Last-trade closes are noisier than end-of-day quotes, so a point is kept only when its call and put agree within 15 vol
// points (or one side alone traded). hv = 20-day realised volatility of the stock, annualised.
// IV rank = (IV now − 1-year low) / (1-year high − low). IV percentile = share of days in the year with a lower IV.
// History is kept 12 hours in this browser, the current IV 15 minutes.
(function (root) {
  const M = root.SandyMkt;
  const iso = d => d.toISOString().slice(0, 10);
  const addD = (d, n) => iso(new Date(new Date(d + "T12:00:00Z").getTime() + n * 864e5));
  const ok = n => n != null && !isNaN(n) && isFinite(n);
  const ls = {
    get(k, ms) { try { const v = JSON.parse(localStorage.getItem("sandy-vol:" + k)); return v && Date.now() - v.at < ms ? v.d : null; } catch (e) { return null; } },
    set(k, d) { try { localStorage.setItem("sandy-vol:" + k, JSON.stringify({ at: Date.now(), d })); } catch (e) {} }
  };
  const R = 0.04;
  const yf = (exp, d) => Math.max(1, (new Date(exp + "T21:00:00Z") - new Date(d + "T21:00:00Z")) / 864e5) / 365;
  // Third Friday of a month (standard monthly expiry)
  const thirdFri = (y, m) => { const d = new Date(Date.UTC(y, m, 1)); const f = 1 + (5 - d.getUTCDay() + 7) % 7; return iso(new Date(Date.UTC(y, m, f + 14))); };

  const mem = {};
  async function now(t) {
    const c = ls.get("now:" + t, 15 * 60e3); if (c) return c;
    if (!mem["n" + t]) mem["n" + t] = (async () => {
      const [exps, q] = await Promise.all([M.expirations(t), M.quote(t)]);
      if (!exps.length || !q || !q.px) return null;
      const e = exps.map(x => [x, M.yearFrac(x) * 365]).filter(x => x[1] >= 7).sort((a, b) => Math.abs(a[1] - 30) - Math.abs(b[1] - 30))[0];
      if (!e) return null;
      const v = M.atmIV(await M.chain(t, e[0]), q.px, M.yearFrac(e[0]), R, 0);
      const out = ok(v) ? { iv: v, exp: e[0], dte: Math.round(e[1]), px: q.px } : null;
      if (out) ls.set("now:" + t, out);
      return out;
    })().finally(() => setTimeout(() => delete mem["n" + t], 1000));
    return mem["n" + t];
  }

  // back: calendar days of history (default one year; VRP asks for everything since February 2024)
  async function history(t, back = 366) {
    const key = "hist2:" + t + (back === 366 ? "" : ":" + back);
    const c = ls.get(key, 12 * 3600e3); if (c) return c;
    if (mem["h" + key]) return mem["h" + key];
    return mem["h" + key] = (async () => {
      // Option strikes are in prices as traded, so the option math uses raw (unadjusted) consolidated closes. Dividend- and
      // split-adjusted closes would sit below the traded price before each ex-date (KO on 1 Mar 2024: 54.74 adjusted vs 59.53
      // traded; NVDA before its June 2024 split: 82 vs 823) and pick the wrong strikes. Realised vol uses adjusted returns.
      const [adj, raw] = await Promise.all([M.history(t, back + 54), M.history(t, back + 54, { adj: "raw", feed: "sip" }).catch(() => null)]);
      const rawAt = raw && raw.length ? new Map(raw.map(b => [b.d, b.c])) : null;
      const px = adj.map(b => Object.assign({}, b, { c: rawAt ? rawAt.get(b.d) : b.c, ca: b.c })).filter(b => b.c > 0);
      if (px.length < 40) return [];
      const start = [addD(iso(new Date()), -back), "2024-02-15"].sort()[1];
      const days = px.filter(b => b.d >= start);
      // monthly expiries from the first day to two months ahead
      const exps = [];
      for (let d = new Date(start + "T12:00:00Z"); exps.length < 48; d.setUTCMonth(d.getUTCMonth() + 1)) {
        const e = thirdFri(d.getUTCFullYear(), d.getUTCMonth()); if (e > addD(iso(new Date()), 70)) break; if (e >= start) exps.push(e);
      }
      // each day → the monthly expiry nearest 30 days out (at least 14)
      const plan = {};
      days.forEach(b => {
        const e = exps.filter(x => (new Date(x) - new Date(b.d)) / 864e5 >= 14).sort((x, y) => Math.abs((new Date(x) - new Date(b.d)) / 864e5 - 30) - Math.abs((new Date(y) - new Date(b.d)) / 864e5 - 30))[0];
        if (e) (plan[e] = plan[e] || []).push(b);
      });
      const today = iso(new Date());
      // strikes listed for each expiry inside that expiry's spot range (holiday weeks expire on Thursday: window −1 day)
      const lists = await Promise.all(Object.entries(plan).map(async ([e, bs]) => {
        const lo = Math.min(...bs.map(b => b.c)) * .96, hi = Math.max(...bs.map(b => b.c)) * 1.04;
        try { return [e, await M.contractsRange(t, e < today ? "inactive" : "active", addD(e, -1), e, lo, hi)]; } catch (x) { return [e, []]; }
      }));
      const want = new Set(), pick = {};
      lists.forEach(([e, cons]) => {
        if (!cons.length) return;
        const realExp = cons[0].expiration_date;
        const ks = [...new Set(cons.map(c => +c.strike_price))];
        plan[e].forEach(b => {
          const k = ks.slice().sort((x, y) => Math.abs(x - b.c) - Math.abs(y - b.c))[0];
          const cc = cons.find(c => +c.strike_price === k && c.type === "call"), pp = cons.find(c => +c.strike_price === k && c.type === "put");
          if (!cc || !pp) return;
          pick[b.d] = { e: realExp, k, c: cc.symbol, p: pp.symbol, s: b.c };
          want.add(cc.symbol); want.add(pp.symbol);
        });
      });
      const syms = [...want], bars = {};
      for (let i = 0; i < syms.length; i += 100) Object.assign(bars, await M.optionBars(syms.slice(i, i + 100), days[0].d, days[days.length - 1].d));
      const at = (s, d) => { const x = (bars[s] || []).find(b => b.d === d); return x ? x.c : null; };
      // 20-day realised volatility
      const lr = px.map((b, i) => i ? Math.log(b.ca / px[i - 1].ca) : null);
      const hvAt = i => { if (i < 21) return null; const a = lr.slice(i - 19, i + 1), m = a.reduce((s, x) => s + x, 0) / a.length; return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1) * 252); };
      const out = [];
      days.forEach(b => {
        const p = pick[b.d]; const i = px.indexOf(b), hv = hvAt(i);
        if (!p) return;
        const T = yf(p.e, b.d);
        const c = at(p.c, b.d), q = at(p.p, b.d);
        const ivc = ok(c) && c > 0 ? M.iv("C", c, b.c, p.k, T, R, 0) : null, ivp = ok(q) && q > 0 ? M.iv("P", q, b.c, p.k, T, R, 0) : null;
        const good = [ivc, ivp].filter(v => ok(v) && v > .03 && v < 3);
        if (!good.length || (good.length === 2 && Math.abs(good[0] - good[1]) > .15)) return;
        out.push({ d: b.d, iv: good.reduce((s, v) => s + v, 0) / good.length, hv, e: p.e, k: p.k, s: b.c, cp: ok(c) && ok(q) ? c + q : null });
      });
      ls.set(key, out);
      return out;
    })().finally(() => setTimeout(() => delete mem["h" + key], 1000));
  }

  async function rank(t) {
    const [hist, cur] = await Promise.all([history(t), now(t).catch(() => null)]);
    const year = hist.slice(-252);
    const iv = cur ? cur.iv : year.length ? year[year.length - 1].iv : null;
    if (!ok(iv) || year.length < 20) return { iv, rank: null, pct: null, n: year.length, hist, now: cur };
    const v = year.map(x => x.iv), lo = Math.min(...v, iv), hi = Math.max(...v, iv);
    return { iv, rank: hi > lo ? (iv - lo) / (hi - lo) * 100 : null, pct: v.filter(x => x < iv).length / v.length * 100, lo, hi, n: year.length, hist, now: cur };
  }
  root.SandyVol = { now, history, rank };
})(typeof window !== "undefined" ? window : globalThis);
