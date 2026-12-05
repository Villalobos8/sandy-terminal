// Sandy fundamentals: Finnhub key metrics, profile and peers for US stocks, trimmed and cached (PEER, SCRN).
//
//   SandyFund.metrics("MSFT")   → { cap, pe, fpe, ps, pb, evEbitda, evRev, pfcf, dy, beta, rg, rg3, rg5, eg, eg3, gm, om, nm, roe, roi,
//                                    r5d, r13w, r26w, r52w, rytd, rmtd, at }   (money in US$ millions, ratios in %, returns in %)
//   SandyFund.profile("MSFT")   → { n, ind, ctry, web, logo }
//   SandyFund.peers("MSFT")     → ["MSFT", "ORCL", …]  (Finnhub: same industry)
//   SandyFund.raw(path, hours)   → any other Finnhub answer, same pacing and cache
//
// Source: Finnhub through Sandy's relay (or the personal key saved in WATCHLIST › EDIT). Finnhub's free plan allows
// 60 calls a minute for everything Sandy runs, so calls go out one at a time, at most ~45 a minute across all open panels, and answers are kept
// in this browser for 12 hours (metrics change once a day). Tier B: shown in the browser only, never published.
(function (root) {
  const RELAY = root.SANDY_RELAY;
  const TTL = 12 * 3600e3, GAP = 1350;
  const key = () => { try { return JSON.parse(localStorage.getItem("mt-finnhub-key")) || "relay"; } catch (e) { return "relay"; } };
  const url = (path, k) => k && k !== "relay" ? "https://finnhub.io/api/v1/" + path + (path.includes("?") ? "&" : "?") + "token=" + encodeURIComponent(k) : RELAY + path;
  const store = {
    get(k) { try { const v = JSON.parse(localStorage.getItem("sandy-fund:" + k)); return v && Date.now() - v.at < TTL ? v : null; } catch (e) { return null; } },
    set(k, d) {
      const put = () => localStorage.setItem("sandy-fund:" + k, JSON.stringify({ at: Date.now(), d }));
      try { put(); } catch (e) {   // storage full: drop the oldest fundamentals and retry once
        try { Object.keys(localStorage).filter(x => x.startsWith("sandy-fund:")).map(x => [x, (JSON.parse(localStorage.getItem(x)) || {}).at || 0])
          .sort((a, b) => a[1] - b[1]).slice(0, 200).forEach(([x]) => localStorage.removeItem(x)); put(); } catch (e2) {}
      }
    }
  };
  // One queue per page, and one shared slot clock for every Sandy panel open in this browser (localStorage), so PEER and
  // SCRN side by side still stay under Finnhub's limit: calls leave GAP ms apart; a 429 pauses everyone 20 s, retried once.
  let chain = Promise.resolve();
  const reserve = (pause = 0) => { let t = Date.now() + pause;
    try { t = Math.max(t, +localStorage.getItem("sandy-fh-next") || 0); localStorage.setItem("sandy-fh-next", String(t + GAP)); } catch (e) {}
    return t; };
  const mem = {};
  function call(path) {
    if (mem[path]) return mem[path];
    const p = chain = chain.catch(() => {}).then(async () => {
      for (let i = 0; i < 2; i++) {
        const wait = reserve(i ? 20000 : 0) - Date.now(); if (wait > 0) await new Promise(r => setTimeout(r, wait));
        let r;
        try { r = await fetch(url(path, key())); } catch (e) { throw new Error("FINNHUB UNREACHABLE"); }
        if (r.status === 429 && i === 0) continue;
        if (r.status === 401) throw new Error("FINNHUB REJECTED THE SAVED KEY (WATCHLIST › EDIT)");
        if (r.status === 403) throw new Error("PREMIUM ON FINNHUB'S FREE PLAN");
        if (r.status === 429) throw new Error("FINNHUB RATE LIMIT: TRY AGAIN IN A MINUTE");
        if (!r.ok) throw new Error("FINNHUB ERROR " + r.status);
        return r.json();
      }
    });
    mem[path] = p; p.finally(() => setTimeout(() => delete mem[path], 1000));
    return p;
  }
  async function cached(k, path, trim) {
    const c = store.get(k); if (c) return c.d;
    const d = trim(await call(path));
    store.set(k, d);
    return d;
  }
  const M = { cap: "marketCapitalization", pe: "peTTM", fpe: "forwardPE", ps: "psTTM", pb: "pbQuarterly", evEbitda: "evEbitdaTTM", evRev: "evRevenueTTM",
    pfcf: "pfcfShareTTM", dy: "currentDividendYieldTTM", beta: "beta", rg: "revenueGrowthTTMYoy", rg3: "revenueGrowth3Y", rg5: "revenueGrowth5Y",
    eg: "epsGrowthTTMYoy", eg3: "epsGrowth3Y", gm: "grossMarginTTM", om: "operatingMarginTTM", nm: "netProfitMarginTTM", roe: "roeTTM", roi: "roiTTM",
    de: "totalDebt/totalEquityQuarterly", r5d: "5DayPriceReturnDaily", r13w: "13WeekPriceReturnDaily", r26w: "26WeekPriceReturnDaily",
    r52w: "52WeekPriceReturnDaily", rytd: "yearToDatePriceReturnDaily", rmtd: "monthToDatePriceReturnDaily", hi52: "52WeekHigh", lo52: "52WeekLow" };
  const metrics = t => cached("m:" + t, "stock/metric?symbol=" + encodeURIComponent(t) + "&metric=all", d => {
    const m = (d && d.metric) || {}, o = { at: Date.now() };
    for (const k in M) { const v = m[M[k]]; o[k] = v == null || v === "" || isNaN(v) ? null : +v; }
    return o;
  });
  const profile = t => cached("p:" + t, "stock/profile2?symbol=" + encodeURIComponent(t), p => ({
    n: (p && p.name) || "", ind: (p && p.finnhubIndustry) || "", ctry: (p && p.country) || "", web: (p && p.weburl) || "", logo: (p && p.logo) || "" }));
  const peers = t => cached("r:" + t, "stock/peers?symbol=" + encodeURIComponent(t), l => [t].concat((Array.isArray(l) ? l : []).filter(x => x !== t))
    .filter((x, i, a) => a.indexOf(x) === i && /^[A-Z.]{1,6}$/.test(x)));
  // Any other Finnhub path, whole answer, same queue; ttl in hours (default 12)
  const raw = (path, ttlH = 12) => { const k = "x:" + path, c = store.get(k); if (c && Date.now() - c.at < ttlH * 3600e3) return Promise.resolve(c.d);
    return call(path).then(d => { store.set(k, d); return d; }); };
  const SOURCE = { name: "Finnhub", url: "https://finnhub.io/" };
  root.SandyFund = { metrics, profile, peers, raw, SOURCE };
})(typeof window !== "undefined" ? window : globalThis);
