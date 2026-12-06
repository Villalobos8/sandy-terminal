// Sandy market data: daily price history, option expirations and option chains for US listings (build step 5).
//
//   SandyMkt.history("AAPL", 760)        → [{ d, o, h, l, c, v }…] oldest first (calendar days back); 3rd argument { adj, feed }
//   SandyMkt.expirations("AAPL")         → ["2026-12-18", …]
//   SandyMkt.chain("AAPL", "2026-12-18") → [{ sym, k, cp: "C"|"P", bid, ask, last, vol, oi, exp, iv (feed, not used), qt (quote time, ms), par }…]
//   SandyMkt.forward(chain, S, T, r, q) → the expiry's forward from put-call parity (S·e^((r−q)T) if none)
//   SandyMkt.quote("AAPL")               → { px, chg, pct, t }
//
// Source: Alpaca's market data API on a free paper-only account (open worldwide, sign-up by email): stock bars and
// quotes from the IEX exchange feed, option snapshots from the free "indicative" feed (derived from OPRA, trades delayed
// 15 minutes, quotes modified), open interest from the contracts list. Reached through Sandy's Cloudflare relay at
// /alpaca/data/<path> and /alpaca/paper/<path>, which adds the key server-side (Tier B in docs/DATA-SOURCES.md:
// browser only, never published by the data job). Responses are cached per tab: history 6 hours, chains 5 minutes.
(function (root) {
  const RELAY = root.SANDY_RELAY + "alpaca/";   // address in assets/relay.js (load it first)
  const SOURCE = { name: "Alpaca", url: "https://alpaca.markets/", note: "IEX stock feed · indicative options, 15-minute delayed" };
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
      if (r.status === 404) {
        // The relay answers "Not allowed" (404) both when its Alpaca key is missing and when the path is not one it serves,
        // e.g. a symbol with characters no US listing has; Alpaca's own 404 means it has no such symbol.
        const b = await r.text().catch(() => ""), m = /stocks\/([^/?]+)|snapshots\/([^/?]+)/.exec(path), sy = m ? decodeURIComponent(m[1] || m[2]) : "";
        if (sy && !/^[A-Z0-9.]{1,12}$/.test(sy)) throw new Error("NO US MARKET DATA FOR " + sy.toUpperCase());
        if (!/^Not allowed/.test(b)) throw new Error("NO MARKET DATA" + (sy ? " FOR " + sy : ""));
      }
      if (r.status === 422 || r.status === 400) {      // Alpaca: a symbol it does not know (e.g. options of a name with none listed)
        const m = /stocks\/([^/?]+)|snapshots\/([^/?]+)|underlying_symbols=([^&]+)/.exec(path);
        throw new Error("NO MARKET DATA FOR " + (m ? decodeURIComponent(m[1] || m[2] || m[3]).toUpperCase() : "THAT SYMBOL"));
      }
      if (r.status === 404 || r.status === 403 || r.status === 401) throw new NotSetUp("PRICE AND OPTION DATA ARE NOT SET UP YET (ALPACA KEY IN THE RELAY)");
      if (r.status === 429) throw new Error("MARKET DATA RATE LIMIT: TRY AGAIN IN A MINUTE");
      if (!r.ok) throw new Error("MARKET DATA ERROR " + r.status);
      const d = await r.json();
      ss.set(path, d);
      return d;
    })().finally(() => setTimeout(() => delete mem[path], 1000));
    return mem[path];
  }
  // Follow next_page_token until done (or max pages); key = the list or map to merge
  async function pages(path, key, ms, max = 10) {
    let out = null, tok = null, n = 0;
    do {
      const d = await get(path + (tok ? "&page_token=" + encodeURIComponent(tok) : ""), ms);
      const part = d && d[key];                      // null when the symbol has no data (e.g. {"bars": null})
      if (part != null) out = out == null ? part : Array.isArray(out) ? out.concat(part) : Object.assign(out, part);
      tok = d && d.next_page_token;
    } while (tok && ++n < max);
    return out || [];
  }
  const iso = d => d.toISOString().slice(0, 10);
  const sym = t => encodeURIComponent(String(t).toUpperCase().replace(/[_/]/g, "."));
  // OCC symbol: ROOT + YYMMDD + C|P + strike × 1000 (8 digits)
  const occ = s => { const m = /^(.+?)(\d{2})(\d{2})(\d{2})([CP])(\d{8})$/.exec(s || ""); return m ? { exp: "20" + m[2] + "-" + m[3] + "-" + m[4], cp: m[5], k: +m[6] / 1000 } : null; };

  // opts.adj: "all" (default: splits and dividends, for returns) or "raw" (prices as traded: what option strikes refer to).
  // opts.feed: "iex" (default) or "sip" (consolidated tape, from 2016; the free plan serves it up to 15 minutes ago).
  async function history(t, daysBack = 760, opts = {}) {
    const start = new Date(Date.now() - daysBack * 864e5), adj = opts.adj || "all", feed = opts.feed || "iex";
    const end = feed === "sip" ? "&end=" + new Date(Math.floor((Date.now() - 16 * 60e3) / 900e3) * 900e3).toISOString() : "";
    const bars = await pages("data/v2/stocks/" + sym(t) + "/bars?timeframe=1Day&adjustment=" + adj + "&feed=" + feed + "&limit=10000&start=" + iso(start) + end, "bars", 6 * 3600e3);
    return bars.map(x => ({ d: String(x.t).slice(0, 10), o: +x.o, h: +x.h, l: +x.l, c: +x.c, v: +x.v }))
      .filter(x => x.c > 0).sort((a, b) => a.d < b.d ? -1 : 1);
  }
  // Consolidated daily bars (SIP: every US exchange, official open/high/low/close and full volume) from a start date. Alpaca's free
  // plan serves SIP only up to 15 minutes ago, so the window ends 16 minutes back (rounded to 5 minutes, which also keys the cache):
  // during the session today's bar is partial up to that time. adj: "split" (default: prices on today's share basis, dividends not
  // taken out, so they compare with fills) or "raw" (as traded). → { bars: [{ d, o, h, l, c, v }…] oldest first, through: ISO time }
  async function sip(t, start, adj = "split") {
    const end = new Date(Math.floor((Date.now() - 16 * 60e3) / 300e3) * 300e3).toISOString();
    const bars = await pages("data/v2/stocks/" + sym(t) + "/bars?timeframe=1Day&adjustment=" + adj + "&feed=sip&limit=10000&start=" + start + "&end=" + end, "bars", 5 * 60e3);
    return { through: end, bars: bars.map(x => ({ d: String(x.t).slice(0, 10), o: +x.o, h: +x.h, l: +x.l, c: +x.c, v: +x.v }))
      .filter(x => x.c > 0).sort((a, b) => a.d < b.d ? -1 : 1) };
  }
  // Listed contracts (expiry, strike, open interest), next two years
  function contracts(t, exp) {
    const lte = exp || iso(new Date(Date.now() + 730 * 864e5)), gte = exp || iso(new Date());
    return pages("paper/v2/options/contracts?underlying_symbols=" + sym(t) + "&status=active&limit=10000&expiration_date_gte=" + gte + "&expiration_date_lte=" + lte, "option_contracts", 30 * 60e3);
  }
  // Contracts that have expired (status inactive), one expiry window: for past earnings (ERN)
  function pastContracts(t, gte, lte) {
    return pages("paper/v2/options/contracts?underlying_symbols=" + sym(t) + "&status=inactive&limit=10000&expiration_date_gte=" + gte + "&expiration_date_lte=" + lte, "option_contracts", 24 * 3600e3);
  }
  // Contracts of one underlying in an expiry window and strike range, active or inactive (expired): IV history (sandyvol.js)
  function contractsRange(t, status, gte, lte, kLo, kHi) {
    return pages("paper/v2/options/contracts?underlying_symbols=" + sym(t) + "&status=" + status + "&limit=10000&expiration_date_gte=" + gte + "&expiration_date_lte=" + lte +
      "&strike_price_gte=" + kLo.toFixed(2) + "&strike_price_lte=" + kHi.toFixed(2), "option_contracts", status === "inactive" ? 7 * 864e5 : 6 * 3600e3);
  }
  // Daily bars of up to 100 option contracts (OCC symbols) → { SYMBOL: [{ d, c, v }…] }. Needs the relay route v1beta1/options/bars.
  async function optionBars(symbols, start, end) {
    const d = await pages("data/v1beta1/options/bars?symbols=" + symbols.map(encodeURIComponent).join(",") + "&timeframe=1Day&limit=10000&start=" + start + "&end=" + end, "bars", 24 * 3600e3);
    const out = {};
    for (const s in d) out[s] = d[s].map(b => ({ d: String(b.t).slice(0, 10), c: +b.c, v: +b.v }));
    return out;
  }
  async function expirations(t) {
    return [...new Set((await contracts(t)).map(c => c.expiration_date))].filter(Boolean).sort();
  }
  async function chain(t, exp) {
    const [snaps, cons] = await Promise.all([
      pages("data/v1beta1/options/snapshots/" + sym(t) + "?feed=indicative&limit=1000&expiration_date=" + exp, "snapshots", 5 * 60e3),
      contracts(t, exp).catch(() => [])]);
    const oi = new Map(cons.map(c => [c.symbol, +c.open_interest || 0]));
    const rows = Object.entries(snaps).map(([s, o]) => {
      const p = occ(s); if (!p) return null;
      const q = o.latestQuote || {}, tr = o.latestTrade || {}, db = o.dailyBar, pb = o.prevDailyBar;
      return { sym: s, k: p.k, cp: p.cp, exp: p.exp, bid: +q.bp || 0, ask: +q.ap || 0, last: tr.p > 0 ? +tr.p : null,
        vol: db ? +db.v || 0 : 0, oi: oi.get(s) || 0, chg: db && pb ? db.c - pb.c : null, iv: o.impliedVolatility > 0 ? +o.impliedVolatility : null,
        qt: q.t ? Date.parse(q.t) || null : null };
    }).filter(o => o && o.k > 0 && o.exp === exp).sort((a, b) => a.k - b.k || (a.cp < b.cp ? -1 : 1));
    // Put-call parity pairs for the forward (see forward()): the 3 strikes with two-sided call and put quotes whose mids are closest
    const by = {}; rows.forEach(o => { if (o.bid > 0 && o.ask >= o.bid) (by[o.k] = by[o.k] || {})[o.cp] = (o.bid + o.ask) / 2; });
    const par = Object.entries(by).filter(([, x]) => x.C != null && x.P != null).map(([k, x]) => [+k, x.C - x.P])
      .sort((a, b) => Math.abs(a[1]) - Math.abs(b[1])).slice(0, 3);
    rows.forEach(o => o.par = par);
    return rows;
  }
  async function quote(t) {
    const d = await get("data/v2/stocks/" + sym(t) + "/snapshot?feed=iex", 60e3);
    if (!d) return null;
    const px = (d.latestTrade && +d.latestTrade.p) || (d.dailyBar && +d.dailyBar.c), pc = d.prevDailyBar && +d.prevDailyBar.c;
    return px ? { px, chg: pc ? px - pc : null, pct: pc ? (px / pc - 1) * 100 : null, t: d.latestTrade && String(d.latestTrade.t).slice(0, 10) } : null;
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
  // Forward of an expiry from put-call parity, F = K + e^(rT)(C − P), median over the chain's 3 closest call/put pairs (the method of
  // Cboe's VIX white paper). The option quotes then set the forward, not the delayed IEX spot print. Falls back to S·e^((r−q)T) when
  // no strike has two-sided call and put quotes, or the parity value is implausible. x = one chain row or the chain.
  function forward(x, S, T, r, q) {
    const par = Array.isArray(x) ? x[0] && x[0].par : x && x.par;
    if (par && par.length) {
      const f = par.map(([k, d]) => k + Math.exp(r * T) * d).sort((a, b) => a - b)[Math.floor(par.length / 2)];
      if (f > 0 && (!(S > 0) || Math.abs(f / S - 1) <= .25 + .1 * T)) return f;
    }
    return S * Math.exp((r - (q || 0)) * T);
  }
  // Implied vol of one contract, solved from its mid with Black-76 on the parity forward (BSM with S·e^(−qT) = F·e^(−rT)).
  // The feed's own impliedVolatility is not used: it is computed from a stale underlying price (puts read low, calls high
  // after a move; audit of 5 Dec 2026 in docs/FUNCTIONS.md). S and q only matter when the chain gives no parity forward.
  const ivOf = (o, S, T, r, q) => { const m = mid(o); if (!m) return null; const F = forward(o, S, T, r, q); return iv(o.cp, m, F * Math.exp(-r * T), o.k, T, r, 0); };
  // At-the-money implied vol for an expiry: average of the call and put IVs at the two strikes around the forward
  function atmIV(rows, S, T, r, q) {
    const F = forward(rows, S, T, r, q), ks = [...new Set(rows.map(o => o.k))].sort((a, b) => a - b);
    const hiK = ks.find(k => k >= F), loK = [...ks].reverse().find(k => k <= F);
    const pick = [loK, hiK].filter(k => k != null), vals = [];
    pick.forEach(k => rows.filter(o => o.k === k).forEach(o => { const v = ivOf(o, S, T, r, q); if (v) vals.push([v, 1 / (1 + Math.abs(k - F))]); }));
    if (!vals.length) return null;
    return vals.reduce((s, [v, w]) => s + v * w, 0) / vals.reduce((s, [, w]) => s + w, 0);
  }
  // Years to the 16:00 New York close on expiry day (20:00 UTC in US daylight time, 21:00 otherwise), at least one day
  const nyDST = d => { const y = d.getUTCFullYear(), s = new Date(Date.UTC(y, 2, 8)), e = new Date(Date.UTC(y, 10, 1));
    s.setUTCDate(8 + (7 - s.getUTCDay()) % 7); e.setUTCDate(1 + (7 - e.getUTCDay()) % 7); return d >= s && d < e; };
  const yearFrac = (exp, now = Date.now()) => { const d = new Date(exp + "T21:00:00Z"); if (nyDST(d)) d.setUTCHours(20);
    return Math.max(1, (d - now) / 864e5) / 365; };

  root.SandyMkt = { SOURCE, NotSetUp, occ, history, sip, expirations, chain, quote, pastContracts, contractsRange, optionBars, logRet, mean, sd, cov, align, weekly, ols, bsPrice, iv, ivOf, mid, atmIV, forward, yearFrac };
  if (typeof module !== "undefined") module.exports = root.SandyMkt;
})(typeof window !== "undefined" ? window : globalThis);
