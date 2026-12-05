// Sandy positioning: dealer gamma exposure (GEX) and unusual options activity (FLOW) for one US underlying, from its option chain.
//
//   SandyPos.load("SPY", { days: 1200, span: 1, r: 0.04 })  → the chain (default: every listed expiry, strikes 0 to 2× spot) with own IVs
//   SandyPos.gex(book, { sign: "classic" | "unsigned" })     → GEX by strike and by expiry, the profile over spot, flip, walls
//   SandyPos.flow(book, { minVol: 100 })                     → contracts by premium traded, unusual flags, call/put totals
//   SandyPos.normalVol(book, contracts)                      → 20-session average daily volume of those contracts (up to 300)
//   SandyPos.confirm(t, book, flagged)                       → next-day open-interest change of the contracts flagged earlier
//
// Data: Alpaca's indicative option feed (derived from OPRA; trades delayed 15 minutes, quotes modified) and its contracts list (open
// interest from OCC, as of the previous session's close), through Sandy's relay. Checked on 5 Dec 2026 against a second public
// source (NVDA 11 Dec 2026 chain, 32 contracts): open interest identical, session volume within 0.02%.
//
// Method (docs/POSITIONING.md has the long version):
//   * Session: the latest daily bar date across the chain. A contract's volume counts only if its daily bar is from that session
//     (a contract that has not traded since keeps an older bar, which must not be read as today's volume).
//   * Forward per expiry from put-call parity (SandyMkt.forward), so a stale stock print does not move strikes in or out of the money.
//     The spot used for GEX is the nearest expiries' parity forward discounted back, else the IEX last trade.
//   * IV per strike from the out-of-the-money side's mid (calls at or above the forward, puts below), solved with Black-76 on that
//     forward; the same IV is used for the call and the put of the strike. Strikes with no usable quote take the IV of their
//     neighbours (linear in strike, flat beyond the ends) and are counted as interpolated in the coverage line. Within 5% of the
//     forward the in-the-money side stands in when the OTM side has no two-sided quote.
//   * Gamma per share Γ = e^(−rT)·(F/S)·φ(d1)/(S·σ·√T). GEX of one contract in dollars per 1% move = Γ·OI·100·S²·1%.
//   * Sign ("classic", the usual public convention): dealers are long the calls and short the puts that customers hold, so call
//     gamma counts +, put gamma −. That is an assumption: free data does not say who holds what. "unsigned" drops it and shows
//     where gamma sits.
//   * Profile: total GEX re-priced at spot levels ±15% with each contract's IV held (sticky strike). Flip = where it crosses zero.
(function (root) {
  const M = root.SandyMkt;
  const RELAY = root.SANDY_RELAY + "alpaca/";
  const ok = n => n != null && !isNaN(n) && isFinite(n);
  const iso = d => d.toISOString().slice(0, 10);
  const PHI = x => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);

  // ---------- Fetch (same relay and error words as SandyMkt; cached per tab) ----------
  const mem = {};
  const ss = {
    get(k, ms) { try { const v = JSON.parse(sessionStorage.getItem("sandy-pos:" + k)); return v && Date.now() - v.at < ms ? v.d : null; } catch (e) { return null; } },
    set(k, d) { try { sessionStorage.setItem("sandy-pos:" + k, JSON.stringify({ at: Date.now(), d })); } catch (e) {} }
  };
  async function get(path) {
    let r;
    try { r = await fetch(RELAY + path, { headers: { Accept: "application/json" } }); }
    catch (e) { throw new Error("MARKET DATA RELAY UNREACHABLE"); }
    if (r.status === 404 || r.status === 403 || r.status === 401) throw new M.NotSetUp("PRICE AND OPTION DATA ARE NOT SET UP YET (ALPACA KEY IN THE RELAY)");
    if (r.status === 429) throw new Error("MARKET DATA RATE LIMIT: TRY AGAIN IN A MINUTE");
    if (!r.ok) throw new Error("MARKET DATA ERROR " + r.status);
    return r.json();
  }
  async function pages(path, key, max = 40) {
    let out = null, tok = null, n = 0;
    do {
      const d = await get(path + (tok ? "&page_token=" + encodeURIComponent(tok) : ""));
      const part = (d && d[key]) || (Array.isArray(out) ? [] : {});
      out = out == null ? part : Array.isArray(out) ? out.concat(part) : Object.assign(out, part);
      tok = d && d.next_page_token;
    } while (tok && ++n < max);
    if (tok) throw new Error("CHAIN TOO LARGE FOR ONE LOAD: NARROW THE WINDOW");
    return out || [];
  }
  const sym = t => encodeURIComponent(String(t).toUpperCase().replace(/[_/]/g, "."));

  // Hours to the 16:00 New York close of an expiry day, in years (can be ≤ 0 once it has passed)
  const nyDST = d => { const y = d.getUTCFullYear(), s = new Date(Date.UTC(y, 2, 8)), e = new Date(Date.UTC(y, 10, 1));
    s.setUTCDate(8 + (7 - s.getUTCDay()) % 7); e.setUTCDate(1 + (7 - e.getUTCDay()) % 7); return d >= s && d < e; };
  const tYears = (exp, now) => { const d = new Date(exp + "T21:00:00Z"); if (nyDST(d)) d.setUTCHours(20); return (d - now) / (365 * 864e5); };

  // Parity pairs of one expiry's rows: the 3 strikes with two-sided call and put quotes whose mids are closest
  function parity(rows) {
    const by = {}; rows.forEach(o => { if (o.bid > 0 && o.ask >= o.bid) (by[o.k] = by[o.k] || {})[o.cp] = (o.bid + o.ask) / 2; });
    return Object.entries(by).filter(([, x]) => x.C != null && x.P != null).map(([k, x]) => [+k, x.C - x.P])
      .sort((a, b) => Math.abs(a[1]) - Math.abs(b[1])).slice(0, 3);
  }

  // One expiry: forward, then one IV per strike from the OTM side, neighbours for the rest → each row gets .iv and .ivSrc
  function smile(rows, S, T, r) {
    rows.forEach(o => o.par = rows.par);
    const F = M.forward(rows, S, T, r, 0);
    const ks = [...new Set(rows.map(o => o.k))].sort((a, b) => a - b), own = new Map();
    ks.forEach(k => {
      const side = rows.find(o => o.k === k && o.cp === (k >= F ? "C" : "P"));
      const usable = o => o && o.bid > 0 && o.ask >= o.bid && (o.ask - o.bid) <= Math.max(0.1, 0.6 * (o.ask + o.bid) / 2);
      let v = usable(side) ? M.ivOf(side, S, T, r, 0) : null;
      // the in-the-money side only near the money: deep in the money its time value is too small a share of the price to solve
      if (!(ok(v) && v > .01 && v < 5) && Math.abs(k / F - 1) < 0.05) { const other = rows.find(o => o.k === k && o.cp !== side?.cp); v = usable(other) ? M.ivOf(other, S, T, r, 0) : null; }
      if (ok(v) && v > .01 && v < 5) own.set(k, v);
    });
    const have = ks.filter(k => own.has(k));
    const at = k => {
      if (own.has(k)) return [own.get(k), "own"];
      if (!have.length) return [null, "none"];
      const hi = have.find(x => x > k), lo = [...have].reverse().find(x => x < k);
      if (lo == null) return [own.get(hi), "interp"];
      if (hi == null) return [own.get(lo), "interp"];
      return [own.get(lo) + (own.get(hi) - own.get(lo)) * (k - lo) / (hi - lo), "interp"];
    };
    rows.forEach(o => { const [v, s] = at(o.k); o.iv = v; o.ivSrc = s; });
    return F;
  }

  // ---------- Load the chain in a window ----------
  async function load(t, opt = {}) {
    const days = opt.days || 1200, span = opt.span || 1, r = ok(opt.r) ? opt.r : 0.04, now = opt.now || Date.now();
    const key = [t, days, span].join("|"), c = ss.get(key, 5 * 60e3);
    if (c) return finish(c, r, now);
    if (!mem[key]) mem[key] = (async () => {
      const q = await M.quote(t);
      if (!q || !q.px) throw new Error("NO PRICE FOR " + t);
      const gte = iso(new Date(now)), lte = iso(new Date(now + days * 864e5));
      const kLo = Math.max(0, q.px * (1 - span)).toFixed(2), kHi = (q.px * (1 + span)).toFixed(2);
      const [snaps, cons, all] = await Promise.all([
        pages("data/v1beta1/options/snapshots/" + sym(t) + "?feed=indicative&limit=1000&expiration_date_gte=" + gte + "&expiration_date_lte=" + lte +
          "&strike_price_gte=" + kLo + "&strike_price_lte=" + kHi, "snapshots"),
        pages("paper/v2/options/contracts?underlying_symbols=" + sym(t) + "&status=active&limit=10000&expiration_date_gte=" + gte + "&expiration_date_lte=" + lte +
          "&strike_price_gte=" + kLo + "&strike_price_lte=" + kHi, "option_contracts"),
        // every listed contract, for the coverage line (open interest outside the window)
        pages("paper/v2/options/contracts?underlying_symbols=" + sym(t) + "&status=active&limit=10000&expiration_date_gte=" + gte + "&expiration_date_lte=" + iso(new Date(now + 1500 * 864e5)), "option_contracts").catch(() => null)]);
      const oi = new Map(cons.map(x => [x.symbol, [+x.open_interest || 0, x.open_interest_date || null]]));
      const rows = Object.entries(snaps).map(([s, o]) => {
        const p = M.occ(s); if (!p) return null;
        const qq = o.latestQuote || {}, tr = o.latestTrade || {}, db = o.dailyBar || null, [oiN, oiD] = oi.get(s) || [0, null];
        return { sym: s, k: p.k, cp: p.cp, exp: p.exp, bid: +qq.bp || 0, ask: +qq.ap || 0, last: tr.p > 0 ? +tr.p : null,
          vol: db ? +db.v || 0 : 0, vw: db && +db.vw > 0 ? +db.vw : null, n: db ? +db.n || 0 : 0, bar: db ? String(db.t).slice(0, 10) : null,
          oi: oiN, oiDate: oiD, qt: qq.t ? Date.parse(qq.t) || null : null };
      }).filter(o => o && o.k > 0);
      // contracts with open interest but no snapshot (never quoted): kept for gamma with neighbours' IV
      const seen = new Set(rows.map(o => o.sym));
      cons.forEach(x => { if (!seen.has(x.symbol) && +x.open_interest > 0) { const p = M.occ(x.symbol); if (p) rows.push({ sym: x.symbol, k: p.k, cp: p.cp, exp: p.exp,
        bid: 0, ask: 0, last: null, vol: 0, vw: null, n: 0, bar: null, oi: +x.open_interest, oiDate: x.open_interest_date || null, qt: null }); } });
      const allOI = all ? all.reduce((s, x) => s + (+x.open_interest || 0), 0) : null;
      const d = { t, px: q.px, pxT: q.t, rows, allOI, fetched: now, days, span };
      ss.set(key, d);
      return d;
    })().finally(() => setTimeout(() => delete mem[key], 1000));
    return finish(await mem[key], r, now);
  }

  // Group by expiry, forwards and IVs, spot, session and open-interest dates
  function finish(d, r, now) {
    const rows = d.rows.map(o => Object.assign({}, o)), byExp = {};
    rows.forEach(o => (byExp[o.exp] = byExp[o.exp] || []).push(o));
    const exps = Object.keys(byExp).sort().map(e => {
      const T = tYears(e, now); if (T <= 0) return null;
      const rs = byExp[e]; rs.par = parity(rs);
      const Tc = Math.max(T, 1 / (365 * 24 * 2));            // at least half an hour
      const F = smile(rs, d.px, Tc, r);
      return { exp: e, T: Tc, F, rows: rs, parity: rs.par.length > 0 };
    }).filter(Boolean);
    // Spot: median of the first three parity forwards discounted back (dividends over a few days are negligible)
    const imp = exps.filter(x => x.parity).slice(0, 3).map(x => x.F * Math.exp(-r * x.T)).sort((a, b) => a - b);
    const spot = imp.length ? imp[Math.floor(imp.length / 2)] : d.px;
    const live = exps.flatMap(x => x.rows);
    const session = live.reduce((m, o) => o.bar && o.bar > m ? o.bar : m, "");
    const oiDates = live.filter(o => o.oiDate).map(o => o.oiDate).sort();
    const quoteT = live.reduce((m, o) => o.qt && o.qt > m ? o.qt : m, 0);
    return { t: d.t, r, now, spot, spotSrc: imp.length ? "parity" : "iex", px: d.px, pxT: d.pxT, exps, rows: live, session,
      oiDate: oiDates.length ? oiDates[oiDates.length - 1] : null, oiDateOld: oiDates.length ? oiDates[0] : null, quoteT, allOI: d.allOI,
      fetched: d.fetched, days: d.days, span: d.span };
  }

  // ---------- Gamma ----------
  // Γ per share at spot X, given the expiry's forward F0 at spot S0 (the forward scales with spot)
  function gammaAt(o, X, ex, S0, r) {
    const v = o.iv; if (!(v > 0)) return 0;
    const T = ex.T, F = ex.F * X / S0, sd = v * Math.sqrt(T), d1 = (Math.log(F / o.k) + sd * sd / 2) / sd;
    return Math.exp(-r * T) * (F / X) * PHI(d1) / (X * sd);
  }
  const sgn = (o, mode) => mode === "unsigned" ? 1 : o.cp === "C" ? 1 : -1;
  // Dollars of GEX per 1% move for one contract at spot X
  const gexAt = (o, X, ex, S0, r, mode) => sgn(o, mode) * gammaAt(o, X, ex, S0, r) * o.oi * 100 * X * X * 0.01;

  function gex(b, opt = {}) {
    const mode = opt.sign || "classic", S = b.spot, r = b.r, lo = opt.lo || 0.85, hi = opt.hi || 1.15, steps = opt.steps || 120;
    const strikes = new Map(), byExp = [];
    let net = 0, abs = 0, callG = 0, putG = 0, oiUsed = 0, oiOwn = 0, oiNone = 0;
    b.exps.forEach(ex => {
      let en = 0, ea = 0;
      ex.rows.forEach(o => {
        if (!(o.oi > 0)) return;
        oiUsed += o.oi; if (o.ivSrc === "own") oiOwn += o.oi; if (!(o.iv > 0)) { oiNone += o.oi; return; }
        const g = gexAt(o, S, ex, S, r, "classic"), a = Math.abs(g);
        const s = strikes.get(o.k) || { k: o.k, call: 0, put: 0, oiC: 0, oiP: 0 };
        if (o.cp === "C") { s.call += a; s.oiC += o.oi; callG += a; } else { s.put += a; s.oiP += o.oi; putG += a; }
        strikes.set(o.k, s);
        const gs = mode === "unsigned" ? a : g; net += gs; abs += a; en += gs; ea += a;
      });
      byExp.push({ exp: ex.exp, T: ex.T, dte: ex.T * 365, F: ex.F, net: en, abs: ea, parity: ex.parity });
    });
    const byStrike = [...strikes.values()].map(s => Object.assign(s, { net: mode === "unsigned" ? s.call + s.put : s.call - s.put, abs: s.call + s.put })).sort((a, b) => a.k - b.k);
    // Profile over spot levels (sticky strike)
    const profile = [];
    for (let i = 0; i <= steps; i++) {
      const X = S * (lo + (hi - lo) * i / steps); let tot = 0;
      b.exps.forEach(ex => ex.rows.forEach(o => { if (o.oi > 0 && o.iv > 0) tot += gexAt(o, X, ex, S, r, mode); }));
      profile.push([X, tot]);
    }
    // Flip: the zero crossing nearest spot
    let flip = null;
    if (mode !== "unsigned") for (let i = 1; i < profile.length; i++) {
      const [x0, y0] = profile[i - 1], [x1, y1] = profile[i];
      if ((y0 <= 0 && y1 > 0) || (y0 >= 0 && y1 < 0)) { const x = x0 + (x1 - x0) * (-y0) / (y1 - y0); if (flip == null || Math.abs(x - S) < Math.abs(flip - S)) flip = x; }
    }
    const top = (arr, f) => arr.slice().sort((a, b) => f(b) - f(a))[0] || null;
    const callWall = top(byStrike.filter(s => s.k >= S), s => s.call), putWall = top(byStrike.filter(s => s.k <= S), s => s.put);
    const magnet = top(byStrike, s => s.abs);
    const first = byExp[0], next = first ? byExp.filter(x => x.exp === first.exp)[0] : null;
    return { mode, spot: S, net, abs, callG, putG, byStrike, byExp, profile, flip, callWall, putWall, magnet,
      nextExp: next ? { exp: next.exp, share: abs ? next.abs / abs : null, dte: next.dte } : null,
      coverage: { oiUsed, ownShare: oiUsed ? oiOwn / oiUsed : null, noIV: oiNone, windowShare: b.allOI ? oiUsed / b.allOI : null, allOI: b.allOI } };
  }

  // ---------- Flow ----------
  // Delta of a contract (Black-76 on the expiry forward, discounted)
  function delta(o, ex, r) {
    if (!(o.iv > 0)) return null;
    const sd = o.iv * Math.sqrt(ex.T), d1 = (Math.log(ex.F / o.k) + sd * sd / 2) / sd;
    return Math.exp(-r * ex.T) * (o.cp === "C" ? cdf(d1) : cdf(d1) - 1);
  }
  function cdf(x) { const t = 1 / (1 + .2316419 * Math.abs(x)), d = .3989423 * Math.exp(-x * x / 2);
    const p = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; }

  function flow(b, opt = {}) {
    const minVol = opt.minVol || 100, S = b.spot, r = b.r, out = [];
    let cPrem = 0, pPrem = 0, cVol = 0, pVol = 0, stale = 0;
    b.exps.forEach(ex => ex.rows.forEach(o => {
      if (!(o.vol > 0)) return;
      if (o.bar !== b.session) { stale++; return; }                       // last traded before this session: not today's volume
      const px = o.vw || o.last || M.mid(o); if (!(px > 0)) return;
      const prem = o.vol * px * 100;
      if (o.cp === "C") { cPrem += prem; cVol += o.vol; } else { pPrem += prem; pVol += o.vol; }
      if (o.vol < minVol) return;
      const dl = delta(o, ex, r);
      const otm = o.cp === "C" ? o.k / ex.F - 1 : 1 - o.k / ex.F;          // > 0 out of the money
      out.push({ sym: o.sym, k: o.k, cp: o.cp, exp: o.exp, dte: ex.T * 365, vol: o.vol, oi: o.oi, ratio: o.oi > 0 ? o.vol / o.oi : null,
        vw: px, prem, trades: o.n, avgSize: o.n ? o.vol / o.n : null, iv: o.iv, ivSrc: o.ivSrc, delta: dl, dNotional: dl != null ? dl * o.vol * 100 * S : null,
        otm, bid: o.bid, ask: o.ask, newMoney: o.vol > o.oi, excess: Math.max(0, o.vol - o.oi) });
    }));
    out.sort((a, b) => b.prem - a.prem);
    return { list: out, session: b.session, oiDate: b.oiDate, totals: { cPrem, pPrem, cVol, pVol, pcVol: cVol ? pVol / cVol : null, pcPrem: cPrem ? pPrem / cPrem : null }, staleBars: stale };
  }

  // 20-session average daily volume of some contracts (historical option bars, up to 100 symbols a call) → Map(sym → avg)
  async function normalVol(b, list, sessions = 20) {
    const syms = [...new Set(list.map(x => x.sym))].slice(0, 300); if (!syms.length) return new Map();
    const end = b.session || iso(new Date()), start = iso(new Date(Date.parse(end + "T12:00:00Z") - Math.ceil(sessions * 1.6 + 5) * 864e5));
    const bars = {};
    for (let i = 0; i < syms.length; i += 100) Object.assign(bars, await M.optionBars(syms.slice(i, i + 100), start, end));
    const m = new Map();
    syms.forEach(s => {
      const prior = (bars[s] || []).filter(x => x.d < end).slice(-sessions);
      // days without a bar had no trades: count them as zero over the contract's listed sessions in the window
      m.set(s, prior.length ? { avg: prior.reduce((a, x) => a + x.v, 0) / sessions, days: prior.length } : { avg: 0, days: 0 });
    });
    return m;
  }

  // Remember today's flagged contracts; once open interest of a later date arrives, report how much of the flow stayed open
  function confirm(t, b, flagged) {
    const K = "sandy-flow:" + t, ls = (() => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch (e) { return {}; } })();
    const cur = new Map(b.rows.map(o => [o.sym, o]));
    const result = [];
    Object.entries(ls).forEach(([session, rec]) => {
      if (!(b.oiDate && b.oiDate >= session)) return;                   // OI for that session not published yet
      rec.c.forEach(([s, vol, oi0]) => { const o = cur.get(s); if (o && o.oiDate >= session) result.push({ sym: s, session, vol, oi0, oi1: o.oi, chg: o.oi - oi0 }); });
    });
    if (b.session && flagged.length) ls[b.session] = { c: flagged.slice(0, 40).map(x => [x.sym, x.vol, x.oi]) };
    const keep = Object.keys(ls).sort().slice(-10), slim = {}; keep.forEach(k => slim[k] = ls[k]);
    try { localStorage.setItem(K, JSON.stringify(slim)); } catch (e) {}
    return result;
  }

  root.SandyPos = { load, finish, gex, flow, normalVol, confirm, gammaAt, tYears, parity, smile, cdf };
  if (typeof module !== "undefined") module.exports = root.SandyPos;
})(typeof window !== "undefined" ? window : globalThis);
