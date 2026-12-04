// Sandy market data: daily price history, option expirations and option chains for US listings (build step 5).
//
//   SandyMkt.history("AAPL", 760)        → [{ d, o, h, l, c, v }…] oldest first (calendar days back)
//   SandyMkt.expirations("AAPL")         → ["2026-12-18", …]
//   SandyMkt.chain("AAPL", "2026-12-18") → [{ sym, k, cp: "C"|"P", bid, ask, last, vol, oi, exp }…]
//   SandyMkt.quote("AAPL")               → { px, chg, pct, t }
//
// Source: Tradier's market data API (15-minute delayed, personal developer token), reached through Sandy's
// Cloudflare relay at /tradier/<path>, which adds the token server-side (Tier B in docs/DATA-SOURCES.md:
// browser only, never published by the data job). Responses are cached per tab: history for 6 hours, chains 5 minutes.
(function (root) {
  const RELAY = "https://sandy-finnhub.fabiovillalobos2005.workers.dev/tradier/";
  const SOURCE = { name: "Tradier", url: "https://tradier.com/", note: "15-minute delayed" };
  const mem = {};
  const ss = {
    get(k, ms) { try { const v = JSON.parse(sessionStorage.getItem("sandy-mkt:" + k)); return v && Date.now() - v.at < ms ? v.d : null; } catch (e) { return null; } },
    set(k, d) { try { sessionStorage.setItem("sandy-mkt:" + k, JSON.stringify({ at: Date.now(), d })); } catch (e) {} }
  };
  class NotSetUp extends Error {}
  async function get(path, ms) {
    const c = ss.get(path, ms); if (c) return c;
    if (!mem[path]) mem[path] = (async () => {
      let r;
      try { r = await fetch(RELAY + path, { headers: { Accept: "application/json" } }); }
      catch (e) { throw new Error("MARKET DATA RELAY UNREACHABLE"); }
      if (r.status === 404 || r.status === 403 || r.status === 401) throw new NotSetUp("PRICE AND OPTION DATA ARE NOT SET UP YET (TRADIER TOKEN IN THE RELAY)");
      if (r.status === 429) throw new Error("MARKET DATA RATE LIMIT: TRY AGAIN IN A MINUTE");
      if (!r.ok) throw new Error("MARKET DATA ERROR " + r.status);
      const d = await r.json();
      ss.set(path, d);
      return d;
    })().finally(() => setTimeout(() => delete mem[path], 1000));
    return mem[path];
  }
  const arr = x => x == null ? [] : Array.isArray(x) ? x : [x];   // Tradier returns an object, not a list, when there is one item
  const iso = d => d.toISOString().slice(0, 10);
  const sym = t => encodeURIComponent(String(t).toUpperCase().replace(/[._/]/g, "/").replace(/\//g, "."));

  async function history(t, daysBack = 760) {
    const start = new Date(Date.now() - daysBack * 864e5);
    const d = await get("markets/history?symbol=" + sym(t) + "&interval=daily&start=" + iso(start), 6 * 3600e3);
    return arr(d && d.history && d.history.day).map(x => ({ d: x.date, o: +x.open, h: +x.high, l: +x.low, c: +x.close, v: +x.volume }))
      .filter(x => x.c > 0).sort((a, b) => a.d < b.d ? -1 : 1);
  }
  async function expirations(t) {
    const d = await get("markets/options/expirations?symbol=" + sym(t) + "&includeAllRoots=true", 30 * 60e3);
    return arr(d && d.expirations && d.expirations.date);
  }
  async function chain(t, exp) {
    const d = await get("markets/options/chains?symbol=" + sym(t) + "&expiration=" + exp + "&greeks=true", 5 * 60e3);
    return arr(d && d.options && d.options.option).map(o => ({
      sym: o.symbol, k: +o.strike, cp: String(o.option_type).toLowerCase() === "put" ? "P" : "C", exp: o.expiration_date || exp,
      bid: +o.bid || 0, ask: +o.ask || 0, last: o.last == null ? null : +o.last, vol: +o.volume || 0, oi: +o.open_interest || 0,
      chg: o.change == null ? null : +o.change, iv: o.greeks && o.greeks.mid_iv > 0 ? +o.greeks.mid_iv : null
    })).filter(o => o.k > 0);
  }
  async function quote(t) {
    const d = await get("markets/quotes?symbols=" + sym(t), 60e3);
    const q = arr(d && d.quotes && d.quotes.quote)[0];
    return q ? { px: +q.last || +q.prevclose, chg: +q.change, pct: +q.change_percentage, t: q.trade_date } : null;
  }

  // ---------- Statistics shared by HVG, BETA, PORT ----------
  const logRet = closes => closes.slice(1).map((c, i) => Math.log(c / closes[i]));            // formula sheet #44
  const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
  const sd = a => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };   // #19, #20
  const cov = (a, b) => { const ma = mean(a), mb = mean(b); return a.reduce((s, x, i) => s + (x - ma) * (b[i] - mb), 0) / (a.length - 1); };   // #31
  // Align two price series on common dates → [[date, a, b]…]
  const align = (A, B) => { const m = new Map(B.map(x => [x.d, x.c])); return A.filter(x => m.has(x.d)).map(x => [x.d, x.c, m.get(x.d)]); };
  // Every Friday (or the last trading day of each week) → weekly closes
  const weekly = rows => { const out = []; rows.forEach(r => { const d = new Date(r[0] + "T00:00:00Z"), k = Math.floor((d - Date.UTC(1970, 0, 5)) / 6048e5);
    if (out.length && out[out.length - 1].k === k) out[out.length - 1] = { k, r }; else out.push({ k, r }); }); return out.map(x => x.r); };
  // OLS of y on x → { b, a, r2, seB, t, n, corr }
  function ols(x, y) {
    const n = x.length, mx = mean(x), my = mean(y);
    let sxx = 0, sxy = 0, syy = 0; for (let i = 0; i < n; i++) { sxx += (x[i] - mx) ** 2; sxy += (x[i] - mx) * (y[i] - my); syy += (y[i] - my) ** 2; }
    const b = sxy / sxx, a = my - b * mx, sse = syy - b * sxy, r2 = 1 - sse / syy, seB = Math.sqrt(sse / (n - 2) / sxx);
    return { b, a, r2, seB, t: b / seB, n, corr: sxy / Math.sqrt(sxx * syy) };
  }
  // Black-Scholes-Merton and implied volatility (same model as OVME)
  const N = x => { const t = 1 / (1 + .2316419 * Math.abs(x)), d = .3989423 * Math.exp(-x * x / 2);
    const p = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
  function bsPrice(cp, S, K, T, r, q, v) {
    if (T <= 0 || v <= 0) return Math.max(cp === "C" ? S - K : K - S, 0);
    const d1 = (Math.log(S / K) + (r - q + v * v / 2) * T) / (v * Math.sqrt(T)), d2 = d1 - v * Math.sqrt(T);
    return cp === "C" ? S * Math.exp(-q * T) * N(d1) - K * Math.exp(-r * T) * N(d2) : K * Math.exp(-r * T) * N(-d2) - S * Math.exp(-q * T) * N(-d1);
  }
  function iv(cp, price, S, K, T, r, q) {
    const lo0 = Math.max(cp === "C" ? S * Math.exp(-q * T) - K * Math.exp(-r * T) : K * Math.exp(-r * T) - S * Math.exp(-q * T), 0);
    if (!(price > lo0) || T <= 0) return null;
    let lo = 1e-4, hi = 5;
    if (bsPrice(cp, S, K, T, r, q, hi) < price) return null;
    for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (bsPrice(cp, S, K, T, r, q, m) > price) hi = m; else lo = m; }
    return (lo + hi) / 2;
  }
  const mid = o => o.bid > 0 && o.ask > 0 ? (o.bid + o.ask) / 2 : o.last > 0 ? o.last : null;
  // Implied vol of one contract: Tradier's mid IV when given, else solved from the mid price
  const ivOf = (o, S, T, r, q) => o.iv || (mid(o) ? iv(o.cp, mid(o), S, o.k, T, r, q) : null);
  // At-the-money implied vol for an expiry: average of the call and put IVs at the two strikes around the forward
  function atmIV(rows, S, T, r, q) {
    const F = S * Math.exp((r - q) * T), ks = [...new Set(rows.map(o => o.k))].sort((a, b) => a - b);
    const hiK = ks.find(k => k >= F), loK = [...ks].reverse().find(k => k <= F);
    const pick = [loK, hiK].filter(k => k != null), vals = [];
    pick.forEach(k => rows.filter(o => o.k === k).forEach(o => { const v = ivOf(o, S, T, r, q); if (v) vals.push([v, 1 / (1 + Math.abs(k - F))]); }));
    if (!vals.length) return null;
    return vals.reduce((s, [v, w]) => s + v * w, 0) / vals.reduce((s, [, w]) => s + w, 0);
  }
  const yearFrac = exp => Math.max(1, (new Date(exp + "T21:00:00Z") - Date.now()) / 864e5) / 365;

  root.SandyMkt = { SOURCE, NotSetUp, history, expirations, chain, quote, logRet, mean, sd, cov, align, weekly, ols, bsPrice, iv, ivOf, mid, atmIV, yearFrac };
  if (typeof module !== "undefined") module.exports = root.SandyMkt;
})(typeof window !== "undefined" ? window : globalThis);
