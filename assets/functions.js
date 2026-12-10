// Sandy functions: the Bloomberg-style catalogue and command-line grammar, shared by terminal.html and panels/help.html.
//
//   SECURITY  [MARKET]  [YELLOW KEY]  [FUNCTION]  <GO>        e.g.  NVDA US EQUITY GP · SIE GY GIP · EURUSD CURNCY GP · WEI
//
// SandyFn.parse(text, search) -> { fn, sec, secs, as, mkt, yk, q, refused, error }
//   fn is the function opened (BICO gives DES; "as" keeps the code typed). secs: the securities of a
//   multi-security function (GV), e.g. NVDA AMD INTC GV or SIE GY SAP GY GV.
//   search(query, filter) must return SymSearch-style items ({ s, n, t, ex, tk }), best first.
// See docs/FUNCTIONS.md for the design and build order.
(function (root) {
  // st: "live" (works now) · "plan" (buildable, with its build step) · "paid" (needs paid data, not planned)
  // sec: the function works on a security (uses the screen's linked security when none is typed)
  const FUNCTIONS = [
    // Directory and navigation
    { c: "HELP",   n: "Function directory",                 g: "DIRECTORY", st: "live" },
    { c: "FL",     n: "Function list (same as HELP)",       g: "DIRECTORY", st: "live" },
    { c: "SECF",   n: "Security finder: type a ticker or a company name in the command line", g: "DIRECTORY", st: "live" },
    { c: "BI",     n: "Industry dashboards: the sector screens (e.g. DEFENSE BI)", g: "DIRECTORY", st: "live" },
    // Markets
    { c: "WEI",    n: "World equity indices",                g: "MARKETS",   st: "live" },
    { c: "WM",     n: "World markets summary",               g: "MARKETS",   st: "live" },
    { c: "MRR",    n: "Best and worst performers (US hot lists)", g: "MARKETS", st: "live" },
    { c: "EQS",    n: "Equity screener",                     g: "MARKETS",   st: "live" },
    { c: "IMAP",   n: "Market heatmap · S&P 500",                   g: "MARKETS",   st: "live" },
    { c: "FXC",    n: "FX cross rates",                      g: "MARKETS",   st: "live" },
    { c: "EMEQ",   n: "Emerging-market equity monitor (country ETFs and indices)", g: "MARKETS", st: "live" },
    { c: "MEMB",   n: "Index members (S&P 500, Nasdaq-100, Euro Stoxx 50, DAX), e.g. NDX INDEX MEMB", g: "MARKETS", st: "live" },
    { c: "REGIME", n: "Macro regime: risk-on / risk-off read from curve, real rates, breakevens, dollar, oil, credit", g: "MARKETS", st: "live" },
    { c: "RRG",    n: "Sector rotation: 11 S&P sectors against the S&P 500 (relative rotation graph, relative returns)", g: "MARKETS", st: "live" },
    { c: "BRDTH",  n: "Market breadth: S&P members above 50/200-day averages, NYSE new highs and lows", g: "MARKETS", st: "live" },
    { c: "XAST",   n: "Cross-asset monitor: equities, bonds, FX, commodities, crypto (1D, 1W, 1M, YTD)", g: "MARKETS", st: "live" },
    { c: "ECST",   n: "Economic statistics: US macro (FRED) and world outlook (IMF)", g: "MARKETS", st: "live" },
    { c: "ECUS",   n: "US economic statistics: FRED growth, inflation, labour, rates and money series (part of ECST)", g: "MARKETS", st: "live" },
    { c: "ECWO",   n: "World economic outlook: IMF WEO by country, sortable (part of ECST)", g: "MARKETS", st: "live" },
    { c: "FED",    n: "Fed speech tone: FOMC statements, minutes, press conferences and Board speeches scored hawkish / dovish, change vs prior, statement wording changes", g: "MARKETS", st: "live" },
    { c: "FEDS",   n: "Fed tone, latest read: statement, press conference, minutes and Fed-speak index with change vs prior (part of FED)", g: "MARKETS", st: "live" },
    { c: "FEDC",   n: "Fed tone timeline: every FOMC text and Board speech scored hawkish / dovish since 2024 (part of FED)", g: "MARKETS", st: "live" },
    { c: "FEDW",   n: "FOMC statement wording: sentences added and removed vs the prior statement, dissents (part of FED)", g: "MARKETS", st: "live" },
    { c: "FEDO",   n: "Fed officials' tone: each Board member's last three policy speeches vs the three before (part of FED)", g: "MARKETS", st: "live" },
    { c: "FEDX",   n: "Fed texts scored: statements, minutes, press conferences, speeches with their most hawkish and dovish sentences (part of FED)", g: "MARKETS", st: "live" },
    { c: "CRP",    n: "Country risk premiums (Damodaran) with IMF growth and inflation", g: "MARKETS", st: "live" },
    { c: "IPOTRA", n: "IPO monitor",                         g: "MARKETS",   st: "live" },
    { c: "IPO",    n: "IPO monitor (same as IPOTRA)",        g: "MARKETS",   to: "IPOTRA" },
    // News and events
    { c: "TOP",    n: "Top news (news wire)",                g: "NEWS · EVENTS", st: "live" },
    { c: "N",      n: "News wire",                           g: "NEWS · EVENTS", st: "live" },
    { c: "ECO",    n: "Economic calendar",                   g: "NEWS · EVENTS", st: "live" },
    { c: "EVTS",   n: "Earnings and events calendar",        g: "NEWS · EVENTS", st: "live" },
    { c: "ERAD",   n: "Earnings radar: coming reports, the move options price now vs each company's past moves", g: "NEWS · EVENTS", st: "live" },
    { c: "XCAL",   n: "Market-structure calendar: option expiries, S&P / Nasdaq-100 / Russell rebalances, holidays, IPO lock-up expiries", g: "NEWS · EVENTS", st: "live" },
    { c: "BTV",    n: "TV wall (live news channels)",        g: "NEWS · EVENTS", st: "live" },
    { c: "POLY",   n: "Polymarket prediction markets",       g: "NEWS · EVENTS", st: "live" },
    { c: "PIZZA",  n: "PizzINT · Pentagon pizza index",      g: "NEWS · EVENTS", st: "live" },
    { c: "GLOBE",  n: "Globe · world events · weather",      g: "NEWS · EVENTS", st: "live" },
    // Charts and quotes
    { c: "GP",     n: "Price chart (daily)",                 g: "CHARTS",    st: "live", sec: true },
    { c: "GIP",    n: "Intraday chart (5-minute)",           g: "CHARTS",    st: "live", sec: true },
    { c: "TECH",   n: "Technical ratings",                   g: "CHARTS",    st: "live", sec: true },
    { c: "BQ",     n: "Quote and symbol info",               g: "CHARTS",    st: "live", sec: true },
    { c: "GV",     n: "Compare up to four securities",       g: "CHARTS",    st: "live", sec: true, multi: 4 },
    { c: "WATCH",  n: "Watchlist · portfolio",               g: "CHARTS",    st: "live" },
    // Company analysis
    { c: "DES",    n: "Company description (tear sheet)",    g: "COMPANY",   st: "live", sec: true },
    { c: "BICO",   n: "Company primer (opens DES)",          g: "COMPANY",   to: "DES" },
    { c: "FA",     n: "Financial statements (SEC filings)",  g: "COMPANY",   st: "live", sec: true },
    { c: "GF",     n: "Graph fundamentals (SEC filings)",    g: "COMPANY",   st: "live", sec: true },
    { c: "ANR",    n: "Analyst recommendations",             g: "COMPANY",   st: "live", sec: true },
    { c: "EM",     n: "Earnings actuals vs estimates",       g: "COMPANY",   st: "live", sec: true },
    { c: "SURP",   n: "Earnings surprises",                  g: "COMPANY",   st: "live", sec: true },
    { c: "RV",     n: "Relative valuation (peers)",          g: "COMPANY",   st: "live", sec: true },
    { c: "ERN",    n: "Earnings history: beats and misses, stock move vs the move options implied", g: "COMPANY", st: "live", sec: true },
    { c: "EPB",    n: "Earnings playbook: what paid around past reports (straddle sold or bought, vol run-up, IV crush, drift) and the read for the next one", g: "COMPANY", st: "live", sec: true },
    { c: "TONE",   n: "Earnings tone: press release, prepared remarks and call transcripts filed with the SEC scored positive / negative, change vs prior quarters, outlook, guidance raised or lowered; the season across companies", g: "COMPANY", st: "live", sec: true },
    { c: "FEED",   n: "SEC filings (8-K items decoded) and insider trades, one timeline", g: "COMPANY", st: "live", sec: true },
    { c: "PEER",   n: "Peer comparison: valuation, growth, margins, returns, rebased price chart", g: "COMPANY", st: "live", sec: true },
    { c: "SCRN",   n: "Sector screener: S&P 500 sector by valuation, growth, momentum, IV", g: "COMPANY", st: "live", sec: true },
    { c: "RVC",    n: "Relative valuation bubble chart",     g: "COMPANY",   st: "live", sec: true },
    { c: "SPLC",   n: "Competitors (peers)",                 g: "COMPANY",   st: "live", sec: true },
    { c: "INS",    n: "Insider transactions",                g: "COMPANY",   st: "live", sec: true },
    { c: "EVT",    n: "Company events",                      g: "COMPANY",   st: "live", sec: true },
    { c: "BETA",   n: "Beta",                                g: "COMPANY",   st: "live", sec: true },
    { c: "EV",     n: "Enterprise value breakdown (SEC filings)", g: "COMPANY", st: "live", sec: true },
    { c: "DVD",    n: "Dividend history (SEC filings)",      g: "COMPANY",   st: "live", sec: true },
    // Calculators (CFA formula sheet)
    { c: "WACC",   n: "Weighted average cost of capital",    g: "CALCULATORS", st: "live", sec: true },
    { c: "OVME",   n: "Option pricer · Black-Scholes and Greeks", g: "CALCULATORS", st: "live", sec: true },
    { c: "DDM",    n: "Dividend discount model",             g: "CALCULATORS", st: "live", sec: true },
    { c: "YAS",    n: "Bond yield, duration and spread to Treasuries", g: "CALCULATORS", st: "live" },
    { c: "TVM",    n: "Time value of money",                 g: "CALCULATORS", st: "live" },
    { c: "PORT",   n: "Portfolio risk and return",           g: "CALCULATORS", st: "live" },
    { c: "DUPONT", n: "DuPont ROE decomposition",            g: "CALCULATORS", st: "live", sec: true },
    { c: "RATIO",  n: "Financial ratios",                    g: "CALCULATORS", st: "live", sec: true },
    // Options
    { c: "OMON",   n: "Option chain monitor with IV and smile (15-min delayed)", g: "OPTIONS", st: "live", sec: true },
    { c: "OMST",   n: "Most active options on an underlying", g: "OPTIONS", st: "live", sec: true },
    { c: "HVG",    n: "Historical vs implied volatility", g: "OPTIONS", st: "live", sec: true },
    { c: "IVS",    n: "Implied volatility surface (strike/spot × expiry, 3D and heatmap)", g: "OPTIONS", st: "live", sec: true },
    { c: "OSA",    n: "Option scenario analysis (positions, Greeks, P&L grid)", g: "OPTIONS", st: "live" },
    // Trade and risk
    { c: "IVR",    n: "IV rank and IV percentile: 30-day implied volatility against its last year, vs realised", g: "TRADE · RISK", st: "live", sec: true },
    { c: "BOOK",   n: "Portfolio net Greeks: holdings and option lines priced live, beta-weighted delta, IV rank", g: "TRADE · RISK", st: "live" },
    { c: "ALRT",   n: "Alerts: price, day move, IV rank, IV, earnings date (runs while Sandy is open)", g: "TRADE · RISK", st: "live" },
    // Workflow
    { c: "BRIEF",  n: "Daily briefing: regime, market, your book and journal, earnings and filings ahead, every figure sourced", g: "WORKFLOW", st: "live" },
    { c: "JRNL",   n: "Trade journal: plan, auto-tracked stop/target and excursions, hit rate and expectancy review", g: "WORKFLOW", st: "live" },
    { c: "ASK",    n: "Ask Sandy: plain-English questions over Sandy's data (screens on sector, IV rank, earnings, moves, valuation)", g: "WORKFLOW", st: "live" },
    // Alternative data (data job: .github/scripts/altdata.py, panels/alt.html)
    { c: "ALT",    n: "Alternative data on a stock: abnormal Wikipedia attention and what past spikes did next, Congress trades", g: "ALT DATA", st: "live", sec: true },
    { c: "ALTA",   n: "Wikipedia attention on a stock: spikes and what past spikes did next (part of ALT)", g: "ALT DATA", st: "live", sec: true },
    { c: "ALTC",   n: "Congress trades in a stock: House and Senate STOCK Act filings (part of ALT)", g: "ALT DATA", st: "live", sec: true },
    { c: "ATTN",   n: "Abnormal attention scanner: every covered stock ranked by its Wikipedia page-view spike, bot-checked", g: "ALT DATA", st: "live" },
    { c: "CONG",   n: "Congress trades: House and Senate STOCK Act filings, clusters of members trading the same stock", g: "ALT DATA", st: "live" },
    { c: "TSA",    n: "Air-travel demand: daily TSA checkpoint numbers against last year (airlines, travel)", g: "ALT DATA", st: "live" },
    { c: "CROWD",  n: "Crowd psychology: attention vs 90-day baseline, tone of news, Bluesky, 4chan /biz/ and finance newsletters, bull/bear, disagreement, emotion, narratives, cycle", g: "ALT DATA", st: "live", sec: true },
    { c: "CRDS",   n: "Crowd read: cycle label, attention, bull/bear, disagreement, emotion, sample (part of CROWD)", g: "ALT DATA", st: "live", sec: true },
    { c: "CRDA",   n: "Crowd attention: Wikipedia, news and Bluesky against their 90-day baselines (part of CROWD)", g: "ALT DATA", st: "live", sec: true },
    { c: "CRDT",   n: "Crowd tone and voices: positive and negative tone by source, bull/bear per source (part of CROWD)", g: "ALT DATA", st: "live", sec: true },
    { c: "CRDE",   n: "Crowd emotion and narratives: emotion markers and the stories carried, by share (part of CROWD)", g: "ALT DATA", st: "live", sec: true },
    { c: "CRDX",   n: "Crowd examples: most engaged posts, most positive and negative headlines, newsletters (part of CROWD)", g: "ALT DATA", st: "live", sec: true },
    // Positioning and flow (panels/pos.html, docs/POSITIONING.md)
    { c: "GEX",    n: "Dealer gamma exposure: GEX by strike, gamma flip, call and put walls, profile over spot", g: "POSITIONING", st: "live", sec: true },
    { c: "FLOW",   n: "Unusual options activity: volume vs open interest and vs normal, premium, next-day OI check", g: "POSITIONING", st: "live", sec: true },
    { c: "SI",     n: "Short interest (FINRA), days to cover, off-exchange short volume, fails-to-deliver (SEC)", g: "POSITIONING", st: "live", sec: true },
    { c: "HDS",    n: "13F holders: top holders, quarter-on-quarter crowding, buyers and sellers (SEC)", g: "POSITIONING", st: "live", sec: true },
    // Quant tools (panels/quant.html, statistics in assets/sandyquant.js)
    { c: "VRP",    n: "Volatility risk premium: implied vol vs forecast realised, past premium, monthly short-straddle record", g: "QUANT", st: "live", sec: true },
    { c: "PAIR",   n: "Pairs trade: cointegration, hedge ratio, half-life, z-score, walk-forward backtest (e.g. KO PEP PAIR)", g: "QUANT", st: "live", sec: true, multi: 2 },
    { c: "FACT",   n: "Factor exposure: market, size, value, momentum, quality, low vol, sector (security or watchlist portfolio)", g: "QUANT", st: "live", sec: true },
    { c: "SEAS",   n: "Seasonality: monthly returns, turn of month, option expiry, pre-holiday, weekdays, with false-discovery control", g: "QUANT", st: "live", sec: true },
    { c: "RBT",    n: "Regime backtest: a security's returns under MACRO's risk-on / risk-off read, as known at the time", g: "QUANT", st: "live", sec: true },
    // Needs paid data
    { c: "PEBD",   n: "P/E bands",                           g: "PAID DATA", st: "paid" },
    { c: "EEG",    n: "Estimate revisions over time",        g: "PAID DATA", st: "paid" },
    { c: "CCB",    n: "Revenue by segment",                  g: "PAID DATA", st: "paid" },
    { c: "ICS",    n: "Industry classification with estimates", g: "PAID DATA", st: "paid" },
    { c: "CACT",   n: "Corporate actions calendar",          g: "PAID DATA", st: "paid" },
    { c: "OTD",    n: "Futures options",                     g: "PAID DATA", st: "paid" }
  ];
  const BY_CODE = Object.fromEntries(FUNCTIONS.map(f => [f.c, f]));
  // Other names for a function (to: "DES") share its status and open it.
  FUNCTIONS.forEach(f => { if (f.to) { const t = BY_CODE[f.to]; f.st = t.st; f.step = t.step; f.sec = t.sec; } });

  // Yellow keys narrow the search to a symbol type. COMDTY is Bloomberg's spelling; CMDTY is accepted too.
  const YELLOW = {
    EQUITY: { t: ["EQ", "ETF"], d: "Stocks and ETFs" },
    INDEX:  { t: ["INDEX", "RATE"], d: "Indices (and Bloomberg's yield tickers like USGG10YR)" },
    CURNCY: { t: ["FX", "CRYPTO"], d: "FX and crypto" },
    COMDTY: { t: ["CMDTY"], d: "Commodities" },
    CMDTY:  { t: ["CMDTY"], d: "Commodities" },
    GOVT:   { t: ["RATE"], d: "Government bond yields" }
  };

  // Bloomberg market codes → TradingView exchange prefixes. "no" = the free widgets refuse that exchange.
  const MARKETS = {
    US: { ex: ["NASDAQ", "NYSE", "AMEX", "CBOE"], d: "United States" },
    FP: { ex: ["EURONEXT"], d: "Euronext Paris" },
    NA: { ex: ["EURONEXT"], d: "Euronext Amsterdam" },
    BB: { ex: ["EURONEXT"], d: "Euronext Brussels" },
    GY: { ex: ["XETR"], d: "Xetra (Germany)" },
    IM: { ex: ["MIL"], d: "Borsa Italiana" },
    SM: { ex: ["BME"], d: "Madrid" },
    SW: { ex: ["SIX"], d: "SIX Swiss" },
    SS: { ex: ["OMXSTO"], d: "Stockholm" },
    DC: { ex: ["OMXCOP"], d: "Copenhagen" },
    NO: { ex: ["OSL"], d: "Oslo" },
    BZ: { ex: ["BMFBOVESPA"], d: "B3 (Brazil)" },
    CN: { ex: ["TSX"], d: "Toronto" },
    LN: { no: true, d: "London" },
    JP: { no: true, d: "Tokyo" },
    HK: { no: true, d: "Hong Kong" },
    KS: { no: true, d: "Korea" },
    TT: { no: true, d: "Taiwan" },
    IN: { no: true, d: "India" }
  };
  // Back from a TradingView prefix to the Bloomberg code, for panel titles (NVDA US, SIE GY).
  const CODE_OF = { NASDAQ: "US", NYSE: "US", AMEX: "US", CBOE: "US", EURONEXT: "FP", XETR: "GY", MIL: "IM", BME: "SM", SIX: "SW",
    OMXSTO: "SS", OMXCOP: "DC", OSL: "NO", BMFBOVESPA: "BZ", TSX: "CN" };

  // Bloomberg tickers for indices, rates, FX and commodities → symbols the free widgets accept.
  const ALIASES = {
    "SPX INDEX": ["FOREXCOM:SPXUSD", "S&P 500"], "NDX INDEX": ["FOREXCOM:NSXUSD", "Nasdaq 100"], "CCMP INDEX": ["FOREXCOM:NSXUSD", "Nasdaq 100 (for the Composite)"],
    "INDU INDEX": ["FOREXCOM:DJI", "Dow Jones Industrial Average"], "SX5E INDEX": ["CAPITALCOM:EU50", "Euro Stoxx 50"],
    "DAX INDEX": ["XETR:DAX", "DAX 40"], "CAC INDEX": ["EURONEXT:PX1", "CAC 40"], "UKX INDEX": ["FOREXCOM:UKXGBP", "FTSE 100"],
    "NKY INDEX": ["FOREXCOM:JPXJPY", "Nikkei 225"], "VIX INDEX": ["CAPITALCOM:VIX", "VIX"], "DXY CURNCY": ["CAPITALCOM:DXY", "US Dollar Index"],
    "DXY INDEX": ["CAPITALCOM:DXY", "US Dollar Index"],
    "USGG2YR INDEX": ["FRED:DGS2", "US 2Y yield"], "USGG5YR INDEX": ["FRED:DGS5", "US 5Y yield"], "USGG10YR INDEX": ["FRED:DGS10", "US 10Y yield"],
    "USGG30YR INDEX": ["FRED:DGS30", "US 30Y yield"], "GT2 GOVT": ["FRED:DGS2", "US 2Y yield"], "GT5 GOVT": ["FRED:DGS5", "US 5Y yield"],
    "GT10 GOVT": ["FRED:DGS10", "US 10Y yield"], "GT30 GOVT": ["FRED:DGS30", "US 30Y yield"],
    "CL1 COMDTY": ["TVC:USOIL", "WTI crude"], "CO1 COMDTY": ["TVC:UKOIL", "Brent crude"], "GC1 COMDTY": ["TVC:GOLD", "Gold"],
    "SI1 COMDTY": ["TVC:SILVER", "Silver"], "HG1 COMDTY": ["CAPITALCOM:COPPER", "Copper"], "NG1 COMDTY": ["CAPITALCOM:NATURALGAS", "Natural gas"],
    "PL1 COMDTY": ["TVC:PLATINUM", "Platinum"], "XAU CURNCY": ["TVC:GOLD", "Gold"], "XAG CURNCY": ["TVC:SILVER", "Silver"],
    "XBT CURNCY": ["BITSTAMP:BTCUSD", "Bitcoin"], "XBTUSD CURNCY": ["BITSTAMP:BTCUSD", "Bitcoin"], "XET CURNCY": ["BITSTAMP:ETHUSD", "Ether"],
    "XETUSD CURNCY": ["BITSTAMP:ETHUSD", "Ether"]
  };
  const ALIAS_TYPE = { INDEX: "INDEX", GOVT: "RATE", COMDTY: "CMDTY", CURNCY: "FX" };

  // A Bloomberg-style label: equities get their market code (NVDA US), everything else the bare ticker.
  function label(item) {
    if (!item) return "";
    if (item.bb) return item.bb;
    const code = CODE_OF[item.ex];
    // Share classes: TradingView's BRK.B is Bloomberg's BRK/B US.
    // and OMXSTO's SAAB_B is SAAB B SS.
    const tk = (code === "US" ? item.tk.replace(/\./g, "/") : item.tk).replace(/_/g, " ");
    return tk + (code && (item.t === "EQ" || item.t === "ETF") ? " " + code : "");
  }

  const bare = t => String(t).replace(/[./_]/g, "");
  function parse(text, search) {
    let toks = String(text || "").toUpperCase().replace(/<GO>/g, " ").trim().split(/\s+/).filter(Boolean);
    if (toks.length > 1 && toks[toks.length - 1] === "GO") toks.pop();
    const out = { fn: null, sec: null, mkt: null, yk: null, q: "", refused: null, error: null };
    let unknown = null;   // GV words that matched nothing, for the error message
    if (!toks.length) return out;
    // Read from the right, like Bloomberg: function, then yellow key, then market code.
    if (BY_CODE[toks[toks.length - 1]]) {
      out.fn = BY_CODE[toks.pop()];
      if (out.fn.to) { out.as = out.fn.c; out.fn = BY_CODE[out.fn.to]; }
    }
    if (toks.length && YELLOW[toks[toks.length - 1]]) out.yk = toks.pop();
    // Several securities for GV: each word is a ticker, a market code after a ticker belongs to it.
    if (out.fn && out.fn.multi && toks.length > 1) {
      const parts = [];
      toks.forEach(t => { if (parts.length && MARKETS[t] && parts[parts.length - 1].length === 1) parts[parts.length - 1].push(t); else parts.push([t]); });
      if (parts.length > 1) {
        const subs = parts.map(w => parse(w.join(" ") + (out.yk ? " " + out.yk : ""), search));
        // Each word must be a ticker exactly (or a Bloomberg alias), so company names are not split.
        if (subs.every((x, i) => x.sec && (x.sec.bb || bare(x.sec.tk) === bare(parts[i][0])))) {
          out.q = toks.join(" ");
          out.secs = subs.map(x => x.sec).slice(0, out.fn.multi);
          out.dropped = Math.max(0, subs.length - out.fn.multi);
          out.sec = out.secs[0];
          return out;
        }
        const bad = subs.find(x => x.refused);
        if (bad) { out.q = toks.join(" "); out.refused = bad.refused; return out; }
        unknown = parts.filter((w, i) => !subs[i].sec).map(w => w.join(" "));
        // Otherwise read the words as one name (e.g. BANK OF AMERICA GV).
      }
    }
    if (toks.length > 1 && MARKETS[toks[toks.length - 1]]) out.mkt = toks.pop();
    out.q = toks.join(" ");
    if (!out.q) return out;

    // Bloomberg tickers for indices, rates, FX and commodities.
    const yk = out.yk === "CMDTY" ? "COMDTY" : out.yk;
    const alias = yk && ALIASES[out.q + " " + yk];
    if (alias) {
      const s = alias[0], i = s.indexOf(":");
      out.sec = { s, n: alias[1], t: ALIAS_TYPE[yk] || "INDEX", ex: s.slice(0, i), tk: s.slice(i + 1), bb: out.q };
      return out;
    }
    // A currency pair typed the Bloomberg way: EURUSD CURNCY.
    if (yk === "CURNCY" && /^[A-Z]{6}$/.test(out.q)) {
      const hit = (search(out.q, it => it.tk === out.q && (it.t === "FX" || it.t === "CRYPTO")) || [])[0];
      out.sec = hit || { s: "FX_IDC:" + out.q, n: out.q.slice(0, 3) + "/" + out.q.slice(3), t: "FX", ex: "FX_IDC", tk: out.q };
      return out;
    }

    const M = out.mkt && MARKETS[out.mkt];
    if (M && M.no) { out.refused = M; return out; }
    const types = out.yk ? YELLOW[out.yk].t : null;
    const tk = out.q.replace(/\s+/g, "_").replace(/\//g, "");
    const filter = it => (!types || types.includes(it.t)) && (!M || M.ex.includes(it.ex));
    // With a market code the first word is a ticker: match it exactly (Bloomberg's SIE GY = Siemens on Xetra).
    const dot = out.q.replace(/\//g, ".");   // Bloomberg's BRK/B = TradingView's BRK.B
    let hits = search(M ? tk : out.q, M ? (it => filter(it) && (it.tk === tk || it.tk === out.q || it.tk === dot)) : filter) || [];
    if (!hits.length && dot !== out.q) hits = search(dot, it => filter(it) && it.tk === dot) || [];
    if (!hits.length && M) hits = search(out.q, filter) || [];
    if (hits.length) out.sec = hits[0];
    else if (M && M.ex.length === 1) out.sec = { s: M.ex[0] + ":" + tk, n: "", t: "EQ", ex: M.ex[0], tk };   // not in our list: try it as typed
    else out.error = "NO SECURITY MATCHES " + (unknown && unknown.length ? unknown.join(", ") : out.q + (out.mkt ? " " + out.mkt : "")) + (out.yk ? " " + out.yk : "");
    return out;
  }

  root.SandyFn = { FUNCTIONS, BY_CODE, YELLOW, MARKETS, ALIASES, CODE_OF, parse, label };
  if (typeof module !== "undefined") module.exports = root.SandyFn;
})(typeof window !== "undefined" ? window : globalThis);
