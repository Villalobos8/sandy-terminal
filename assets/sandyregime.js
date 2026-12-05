// Sandy regime: the REGIME panel's signals and scoring rules, shared so that BRIEF and JRNL read exactly the same verdict.
//
//   SandyRegime.SIGNALS        the signals and their written-down rules (see panels/regime.html)
//   SandyRegime.liveSeries()   SPY trend and HYG/IEF series from Alpaca (needs SandyMkt)
//   SandyRegime.read()         → { score, n, read: "RISK-ON"|"NEUTRAL"|"RISK-OFF", sig: [{ id, n, v, d1m, s, why, d }], fredAt, err }
//
// Needs assets/sandydata.js and assets/sandymkt.js loaded first.
(function (root) {
  // Central bank decision days (announcement day). Sources: federalreserve.gov FOMC calendar (2027 schedule revised
  // 12 Nov 2026: the 26-27 Oct 2027 meeting is a strategy review, no decision) and ecb.europa.eu Governing Council calendar.
  const FOMC = ["2026-12-09", "2027-01-27", "2027-03-17", "2027-04-28", "2027-06-09", "2027-07-28", "2027-09-15", "2027-11-17", "2028-01-26"];
  const ECB  = ["2026-12-17", "2027-02-04", "2027-03-18", "2027-04-29", "2027-06-10", "2027-07-22", "2027-09-09", "2027-10-28", "2027-12-16"];
  // Each signal: value shown, change columns, and a rule → { s: +1 | 0 | −1, why }.
  // kind "lvl": changes in the series' own unit (percentage points for rates); "pct": % changes.
  const SIGNALS = [
    { id: "T10Y3M", n: "YIELD CURVE 10Y − 3M", g: "RATES", u: "pp", kind: "lvl", zero: true,
      rule: (v) => v < 0 ? [-1, "inverted: short rates above long rates, the classic late-cycle warning"]
                 : v > 0.5 ? [1, "positively sloped (above +0.50pp): normal expansion shape"] : [0, "flat (0 to +0.50pp)"],
      def: "10-year minus 3-month Treasury yield. Below 0 (inverted): −1. Above +0.50pp: +1. Between: 0." },
    { id: "DFII10", n: "10Y REAL YIELD (TIPS)", g: "RATES", u: "%", kind: "lvl",
      rule: (v, d1m) => d1m > 0.25 ? [-1, "real yields up more than 25bp in a month: financial conditions tightening"]
                      : d1m < -0.25 ? [1, "real yields down more than 25bp in a month: easing"] : [0, "real yields stable over the month"],
      def: "10-year TIPS yield. Up more than 25bp over one month: −1. Down more than 25bp: +1. Otherwise 0." },
    { id: "T5YIE", n: "5Y BREAKEVEN INFLATION", g: "INFLATION", u: "%", kind: "lvl",
      rule: v => v > 2.75 ? [-1, "above 2.75%: markets price an inflation problem"] : v < 1.75 ? [-1, "below 1.75%: markets price a deflation scare"]
               : [1, "between 1.75% and 2.75%: inflation expectations anchored"],
      def: "5-year nominal minus TIPS yield. Between 1.75% and 2.75%: +1 (anchored). Outside: −1." },
    { id: "DTWEXBGS", n: "BROAD DOLLAR (TRADE-WEIGHTED)", g: "FX · COMMODITIES", u: "", kind: "pct",
      rule: (v, d1m) => d1m > 2 ? [-1, "dollar up more than 2% in a month: global liquidity tightening"]
                      : d1m < -2 ? [1, "dollar down more than 2% in a month: easier global liquidity"] : [0, "dollar range-bound over the month"],
      def: "Fed broad trade-weighted dollar index. Up more than 2% over one month: −1. Down more than 2%: +1. Otherwise 0." },
    { id: "DCOILWTICO", n: "WTI CRUDE ($/BBL)", g: "FX · COMMODITIES", u: "", kind: "pct",
      rule: (v, d1m) => d1m > 15 ? [-1, "oil up more than 15% in a month: supply shock risk"]
                      : d1m < -20 ? [-1, "oil down more than 20% in a month: demand scare"] : [0, "no oil shock"],
      def: "WTI spot. Up more than 15% over one month (supply shock) or down more than 20% (demand scare): −1. Otherwise 0." },
    { id: "NFCI", n: "FINANCIAL CONDITIONS (NFCI)", g: "CREDIT · CONDITIONS", u: "", kind: "lvl", zero: true,
      rule: v => v > 0 ? [-1, "tighter than average (NFCI above 0)"] : v < -0.3 ? [1, "looser than average (NFCI below −0.30)"] : [0, "close to average"],
      def: "Chicago Fed National Financial Conditions Index (0 = average, positive = tighter). Above 0: −1. Below −0.30: +1. Otherwise 0." },
    { id: "NFCICREDIT", n: "CREDIT CONDITIONS (NFCI CREDIT)", g: "CREDIT · CONDITIONS", u: "", kind: "lvl", zero: true,
      rule: v => v > 0 ? [-1, "credit tighter than average"] : v < -0.3 ? [1, "credit looser than average"] : [0, "credit close to average"],
      def: "NFCI credit subindex (credit spreads, lending standards). Above 0: −1. Below −0.30: +1. Otherwise 0." },
    { id: "HYIEF", n: "HY BONDS vs TREASURIES (HYG / IEF)", g: "CREDIT · CONDITIONS", u: "", kind: "pct", live: true,
      rule: (v, d1m) => d1m > 0.5 ? [1, "high yield beat Treasuries by more than 0.5% over the month: spreads tightening"]
                      : d1m < -1 ? [-1, "high yield lagged Treasuries by more than 1%: spreads widening"] : [0, "high yield in line with Treasuries"],
      def: "Price ratio of the HYG high-yield ETF to the IEF 7-10Y Treasury ETF: a market-priced stand-in for high-yield spreads (ICE BofA spread series are copyrighted and not republished here). Ratio up more than 0.5% over one month: +1. Down more than 1%: −1. Otherwise 0." },
    { id: "SPY200", n: "S&P 500 TREND (SPY vs 200-DAY)", g: "EQUITY TREND", u: "%", chg: "pp", kind: "lvl", live: true, zero: true,
      rule: v => v > 0 ? [1, "SPY above its 200-day average: equity uptrend"] : [-1, "SPY below its 200-day average: equity downtrend"],
      def: "SPY close against its 200-day simple moving average, in %. Above: +1. Below: −1." }
  ];

  async function liveSeries() {
    const out = {};
    try {
      const [spy, hyg, ief] = await Promise.all(["SPY", "HYG", "IEF"].map(t => root.SandyMkt.history(t, 420)));
      if (spy.length > 200) {
        const s = spy.map((b, i) => i < 199 ? null : [b.d, (b.c / (spy.slice(i - 199, i + 1).reduce((a, x) => a + x.c, 0) / 200) - 1) * 100]).filter(Boolean);
        out.SPY200 = s;
      }
      const m = Object.fromEntries(ief.map(b => [b.d, b.c]));
      out.HYIEF = hyg.filter(b => m[b.d]).map(b => [b.d, b.c / m[b.d] * 100]);
    } catch (e) { out.err = e.message; }
    return out;
  }

  const back = (obs, days) => {
    if (!obs || !obs.length) return null;
    const cut = new Date(new Date(obs[obs.length - 1][0]).getTime() - days * 864e5).toISOString().slice(0, 10);
    for (let i = obs.length - 1; i >= 0; i--) if (obs[i][0] <= cut) return obs[i][1];
    return null;
  };
  const ok = n => n != null && !isNaN(n) && isFinite(n);
  // Same verdict as the REGIME panel: sum of the signals' scores; +2 or more RISK-ON, −2 or less RISK-OFF, else NEUTRAL.
  async function read() {
    const macro = await root.SandyData.json("macro.json", 15);
    const fred = (macro && macro.fred && macro.fred.series) || {};
    const live = await liveSeries();
    let score = 0, n = 0; const sig = [];
    for (const S of SIGNALS) {
      const obs = S.live ? live[S.id] : fred[S.id] && fred[S.id].obs, last = obs && obs.length ? obs[obs.length - 1] : null;
      if (!last || !ok(last[1])) { sig.push({ id: S.id, n: S.n, v: null, s: null, why: "no data" }); continue; }
      const b = back(obs, 30), d1m = ok(b) ? (S.kind === "pct" ? (last[1] / b - 1) * 100 : last[1] - b) : null;
      const [s, why] = S.rule(last[1], d1m); score += s; n++;
      sig.push({ id: S.id, n: S.n, v: last[1], d1m, s, why, d: last[0] });
    }
    return { score, n, read: score >= 2 ? "RISK-ON" : score <= -2 ? "RISK-OFF" : "NEUTRAL", sig,
      fredAt: macro && macro.fred && macro.fred.fetched_at, err: live.err || null, at: new Date().toISOString() };
  }
  root.SandyRegime = { SIGNALS, liveSeries, read, FOMC, ECB };
})(typeof window !== "undefined" ? window : globalThis);
