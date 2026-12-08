// Sandy ASK: plain-English questions turned into a screen over Sandy's own data. No language model: a fixed vocabulary is
// matched phrase by phrase, every phrase understood is shown back ("read as"), and every word not understood is listed,
// so a question is never answered on a silent guess. The numbers come only from Sandy's sources (see FIELDS).
//
//   SandyAsk.parse("tech names with IV rank above 80 before earnings")
//     → { uni: { k: "SECTOR", v: "XLK", lab }, filters: [{ f, op, v, v2, lab }], sort: { f, dir } | null, limit, read: [..], unknown: [..] }
//   SandyAsk.FIELDS   field → { lab, unit, src, stage }   stage: "ern" (one call), "px" (Alpaca per name), "fund" (Finnhub per name), "vol" (option history per name)
(function (root) {
  const FIELDS = {
    ern:  { lab: "NEXT EARNINGS", unit: "d", src: "Finnhub earnings calendar", stage: "ern" },
    r1d:  { lab: "1D %", unit: "%", src: "Alpaca SIP daily bars", stage: "px" },
    r5d:  { lab: "5D %", unit: "%", src: "Alpaca SIP daily bars", stage: "px" },
    r1m:  { lab: "1M %", unit: "%", src: "Alpaca SIP daily bars", stage: "px" },
    r3m:  { lab: "3M %", unit: "%", src: "Alpaca SIP daily bars", stage: "px" },
    rytd: { lab: "YTD %", unit: "%", src: "Alpaca SIP daily bars", stage: "px" },
    hi52: { lab: "FROM 52W HIGH %", unit: "%", src: "Alpaca SIP daily bars (closes)", stage: "px" },
    lo52: { lab: "FROM 52W LOW %", unit: "%", src: "Alpaca SIP daily bars (closes)", stage: "px" },
    pe:   { lab: "P/E TTM", unit: "x", src: "Finnhub metrics", stage: "fund" },
    fpe:  { lab: "FORWARD P/E", unit: "x", src: "Finnhub metrics", stage: "fund" },
    ps:   { lab: "P/S", unit: "x", src: "Finnhub metrics", stage: "fund" },
    pb:   { lab: "P/B", unit: "x", src: "Finnhub metrics", stage: "fund" },
    dy:   { lab: "DIV YIELD %", unit: "%", src: "SEC 10-K dividends per share, else Finnhub metrics", stage: "fund" },
    beta: { lab: "BETA", unit: "", src: "Finnhub metrics", stage: "fund" },
    cap:  { lab: "MKT CAP $B", unit: "$B", src: "Finnhub metrics", stage: "fund" },
    rg:   { lab: "REV GROWTH %", unit: "%", src: "Finnhub metrics (TTM y/y)", stage: "fund" },
    gm:   { lab: "GROSS MARGIN %", unit: "%", src: "Finnhub metrics (TTM)", stage: "fund" },
    om:   { lab: "OP MARGIN %", unit: "%", src: "Finnhub metrics (TTM)", stage: "fund" },
    roe:  { lab: "ROE %", unit: "%", src: "Finnhub metrics (TTM)", stage: "fund" },
    ivr:  { lab: "IV RANK", unit: "", src: "Sandy IVR (Alpaca option history)", stage: "vol" },
    iv:   { lab: "30D IV %", unit: "%", src: "Sandy IVR (Alpaca option chain)", stage: "vol" }
  };
  const SECTORS = [
    [/\b(information technology|technology|tech)\b/, "XLK", "TECHNOLOGY"], [/\b(communication services|communications?|comm services|media)\b/, "XLC", "COMMUNICATION"],
    [/\b(consumer discretionary|discretionary)\b/, "XLY", "CONSUMER DISCRETIONARY"], [/\b(consumer staples|staples)\b/, "XLP", "CONSUMER STAPLES"],
    [/\benergy\b/, "XLE", "ENERGY"], [/\b(financials?|banks?)\b/, "XLF", "FINANCIALS"], [/\b(health ?care|healthcare|pharma)\b/, "XLV", "HEALTH CARE"],
    [/\bindustrials?\b/, "XLI", "INDUSTRIALS"], [/\bmaterials\b/, "XLB", "MATERIALS"], [/\b(real estate|reits?)\b/, "XLRE", "REAL ESTATE"], [/\butilit(y|ies)\b/, "XLU", "UTILITIES"]];
  const GT = "(?:above|over|greater than|more than|higher than|at least|>=|>|≥)", LT = "(?:below|under|less than|lower than|at most|<=|<|≤)";
  const N = "(-?\\d+(?:\\.\\d+)?)";
  const STOP = new Set("which what show me list find give the a an of with that have has having and are is in names name stocks stock companies company shares equities tickers whose their its for on to who where all any by than i".split(" "));
  // Comparison after a field phrase: "above 80", "> 80", "between 20 and 40", "of at least 3%"
  function cmp(s, field, unitRe = "") {
    const u = unitRe ? "\\s*(?:" + unitRe + ")?" : "";
    field = "(?:" + field + ")";
    let m = new RegExp(field + "\\s*(?:is|of|at)?\\s*between\\s*" + N + u + "\\s*(?:and|-|to)\\s*" + N + u).exec(s);
    if (m) return { m, op: "between", v: +m[1], v2: +m[2] };
    m = new RegExp(field + "\\s*(?:is|of|at)?\\s*" + GT + "\\s*" + N + u).exec(s); if (m) return { m, op: ">=", v: +m[1] };
    m = new RegExp(field + "\\s*(?:is|of|at)?\\s*" + LT + "\\s*" + N + u).exec(s); if (m) return { m, op: "<=", v: +m[1] };
    m = new RegExp(GT + "\\s*" + N + u + "\\s*" + field).exec(s); if (m) return { m, op: ">=", v: +m[1] };
    m = new RegExp(LT + "\\s*" + N + u + "\\s*" + field).exec(s); if (m) return { m, op: "<=", v: +m[1] };
    return null;
  }
  const opTxt = (op, v, v2, u) => op === "between" ? v + u + " to " + v2 + u : (op === ">=" ? "≥ " : "≤ ") + v + u;

  function parse(q0) {
    const out = { uni: null, filters: [], sort: null, limit: null, read: [], unknown: [], tickers: [] };
    let s = " " + String(q0 || "").toLowerCase().replace(/[’']/g, "").replace(/[?!,;]/g, " ").replace(/\s+/g, " ") + " ";
    const eat = m => { s = s.slice(0, m.index) + " ".repeat(m[0].length) + s.slice(m.index + m[0].length); };
    const add = (f, op, v, v2, extra) => { const F = FIELDS[f]; out.filters.push(Object.assign({ f, op, v, v2, lab: F.lab + " " + opTxt(op, v, v2, F.unit === "%" ? "%" : F.unit === "$B" ? "B" : "") }, extra || {})); };
    let m;
    // Universe
    if ((m = /\b(my (book|holdings|positions|portfolio)|what i (hold|own)|i (hold|own)|held)\b/.exec(s))) { out.uni = { k: "MINE", lab: "YOUR HOLDINGS AND OPEN TRADES" }; eat(m); }
    else if ((m = /\b(my )?(watch ?list)\b/.exec(s))) { out.uni = { k: "WATCH", lab: "YOUR WATCHLIST" }; eat(m); }
    else if ((m = /\b(my )?(journal|open trades|my trades)\b/.exec(s))) { out.uni = { k: "JOURNAL", lab: "JOURNAL OPEN TRADES" }; eat(m); }
    if (!out.uni) for (const [re, k, lab] of SECTORS) if ((m = re.exec(s))) { out.uni = { k: "SECTOR", v: k, lab: "S&P 500 " + lab + " (" + k + " HOLDINGS)" }; eat(m); break; }
    if ((m = /\b(s ?& ?p ?500|s&p|sp ?500|spx)\b/.exec(s))) { if (!out.uni) out.uni = { k: "INDEX", v: "SPX", lab: "S&P 500" }; eat(m); }
    if ((m = /\b(nasdaq[- ]?100|nasdaq|ndx)\b/.exec(s))) { if (!out.uni) out.uni = { k: "INDEX", v: "NDX", lab: "NASDAQ-100" }; else if (out.uni.k === "SECTOR") out.uni.ndx = true; eat(m); }
    // Explicit tickers: written in capitals in the original question (NVDA, AMD)
    const RES = new Set(["IV", "IVR", "PE", "P", "E", "ETF", "YTD", "EPS", "AND", "OR", "US", "ATM", "ROE", "S", "B", "T", "M", "I", "A", "TTM", "SPX", "NDX", "SP", "BETA", "REIT", "REITS", "OF"]);
    const caps = (String(q0 || "").match(/\b[A-Z]{1,5}(?:\.[A-Z])?\b/g) || []).filter(x => !RES.has(x));
    if (caps.length) { out.tickers = [...new Set(caps)]; if (!out.uni) out.uni = { k: "TICKERS", v: out.tickers, lab: out.tickers.join(", ") }; caps.forEach(c => { const r = new RegExp("\\b" + c.toLowerCase().replace(".", "\\.") + "\\b"); const mm = r.exec(s); if (mm) eat(mm); }); }

    // Explicit sort first ("sorted by IV rank"), so its field words are not read as a filter
    const SORTF = [["ivr", /iv ?rank|ivr/], ["iv", /implied vol(atility)?|\biv\b/], ["pe", /p ?\/ ?e|\bpe\b|valuation/], ["dy", /yield|dividend/], ["rg", /growth/], ["cap", /market cap|size/],
      ["r1d", /today|move|mover/], ["r5d", /week/], ["r1m", /month/], ["rytd", /ytd|year/], ["beta", /beta/], ["roe", /roe/], ["ern", /earnings|report/]];
    if ((m = /\b(sorted|sort|ranked|rank|ordered|order) by ([a-z/ ]+?)( (asc|ascending|desc|descending|lowest first|highest first))?(?=\s{2}|\s*$)/.exec(s)) || (m = /\b(by) ([a-z/ ]{2,20})$/.exec(s.trimEnd()))) {
      const x = SORTF.find(([, re]) => re.test(m[2])); if (x) { out.sort = { f: x[0], dir: /asc|lowest/.test(m[3] || "") ? 1 : -1 }; eat(m); } }
    // IV rank, IV
    let c;
    if ((c = cmp(s, "(?:iv|implied vol(?:atility)?) ?(?:rank|rk)|ivr"))) { add("ivr", c.op, c.v, c.v2); eat(c.m); }
    if ((m = /\b(high|elevated|rich) (iv|implied vol(atility)?)( rank)?\b/.exec(s))) { add("ivr", ">=", 70, null, { note: "high = rank 70 or more" }); eat(m); }
    if ((m = /\b(low|cheap) (iv|implied vol(atility)?)( rank)?\b/.exec(s))) { add("ivr", "<=", 30, null, { note: "low = rank 30 or less" }); eat(m); }
    if ((c = cmp(s, "(?:30[- ]?day )?(?:iv|implied vol(?:atility)?)", "%|percent"))) { add("iv", c.op, c.v, c.v2); eat(c.m); }
    // Earnings
    if ((m = /\b(before|ahead of|into|going into) (their |its |the )?(next )?(earnings|report(s)?|results)\b/.exec(s))) { add("ern", "<=", 30, 0, { lab: "REPORTS WITHIN 30 DAYS", note: "before earnings = report due in the next 30 days" }); eat(m); }
    else if ((m = /\b(earnings|report(s|ing)?|results)( date)? (this week)\b|\b(report(s|ing)?) this week\b/.exec(s))) { add("ern", "week", 0, null, { lab: "REPORTS THIS WEEK" }); eat(m); }
    else if ((m = /\b(earnings|report(s|ing)?|results)( date)? next week\b/.exec(s))) { add("ern", "week", 1, null, { lab: "REPORTS NEXT WEEK" }); eat(m); }
    else if ((m = /\b(earnings|report(s|ing)?|results)( date)? (today|tomorrow)\b/.exec(s))) { const d = m[5] === "today" ? 0 : 1; add("ern", "<=", d, d, { lab: "REPORTS " + m[5].toUpperCase() }); eat(m); }
    else if ((m = /\b(?:earnings|report(?:s|ing)?|results)(?: date)? (?:with)?in (?:the next )?(\d+) (days?|weeks?)\b|\b(?:earnings|report(?:s|ing)?) (?:in )?(?:the )?next (\d+) (days?|weeks?)\b/.exec(s))) {
      const n = +(m[1] || m[3]), unit = m[2] || m[4], d = /week/.test(unit) ? n * 7 : n; add("ern", "<=", d, 0, { lab: "REPORTS WITHIN " + d + " DAYS" }); eat(m); }
    else if ((m = /\b(no earnings|not reporting|without earnings)( soon)?\b/.exec(s))) { add("ern", "none", 30, null, { lab: "NO REPORT IN 30 DAYS" }); eat(m); }
    else if ((m = /\b(earnings|reporting|report)\b/.exec(s))) { add("ern", "<=", 30, 0, { lab: "REPORTS WITHIN 30 DAYS", note: "\"earnings\" alone = report due in the next 30 days" }); eat(m); }
    // Price moves: "up more than 5% this week", "down 10% this month", "fell over 3% today"
    const WIN = [[/today|on the day|1d|in a day/, "r1d"], [/this week|in a week|over a week|5d|past week|last week/, "r5d"], [/this month|in a month|over a month|1m|past month|last month/, "r1m"],
      [/(in |over )?(3|three) months|3m|this quarter|past quarter/, "r3m"], [/ytd|this year|year to date/, "rytd"]];
    const mv = /\b(up|down|rose|risen|fell|fallen|gained|lost|dropped|rallied|declined)\s*(?:by\s*)?(more than|over|at least|less than|under)?\s*(\d+(?:\.\d+)?)\s*(?:%|percent)\s*([a-z0-9 ]{0,18})/g;
    while ((m = mv.exec(s))) {
      const w = WIN.find(([re]) => re.test(m[4])), f = w ? w[1] : "r1d", neg = /down|fell|fallen|lost|dropped|declined/.test(m[1]), less = /less than|under/.test(m[2] || "");
      const v = +m[3];
      if (neg) add(f, less ? "between" : "<=", less ? -v : -v, less ? 0 : null); else add(f, less ? "between" : ">=", less ? 0 : v, less ? v : null);
      // eat the move phrase and its time window only
      const winTxt = w ? m[4].match(w[0])[0] : "", cut = m[0].length - m[4].length + (w ? m[4].indexOf(winTxt) + winTxt.length : 0);
      s = s.slice(0, m.index) + " ".repeat(cut) + s.slice(m.index + cut); mv.lastIndex = m.index + cut;
    }
    if ((m = /\bnear (their |its |a |the )?(52[- ]?week|52w|yearly|annual) highs?\b/.exec(s))) { add("hi52", ">=", -5, null, { lab: "WITHIN 5% OF 52W HIGH" }); eat(m); }
    if ((m = /\bnear (their |its |a |the )?(52[- ]?week|52w|yearly|annual) lows?\b/.exec(s))) { add("lo52", "<=", 5, null, { lab: "WITHIN 5% OF 52W LOW" }); eat(m); }
    if ((m = /\b(at|making|new) (new )?(52[- ]?week|52w) highs?\b/.exec(s))) { add("hi52", ">=", -0.5, null, { lab: "AT 52W HIGH (WITHIN 0.5%)" }); eat(m); }
    // Valuation and fundamentals
    const FUND = [["fpe", "(?:forward|fwd) ?(?:p ?/ ?e|pe|p\\/e|price[- ]to[- ]earnings)(?: ratio)?", ""], ["pe", "(?:p ?/ ?e|pe|price[- ]to[- ]earnings)(?: ratio)?", ""], ["ps", "(?:p ?/ ?s|price[- ]to[- ]sales)", ""],
      ["pb", "(?:p ?/ ?b|price[- ]to[- ]book)", ""], ["dy", "(?:dividend yield|yield|dividend)", "%|percent"], ["beta", "beta", ""], ["rg", "(?:revenue|sales) growth", "%|percent"],
      ["gm", "gross margins?", "%|percent"], ["om", "(?:operating|op) margins?", "%|percent"], ["roe", "(?:roe|return on equity)", "%|percent"]];
    for (const [f, re, u] of FUND) { if ((c = cmp(s, re, u))) { add(f, c.op, c.v, c.v2); eat(c.m); } }
    if ((c = cmp(s, "(?:market cap(?:italization)?|mkt cap|cap)", "b|bn|billion|t|tn|trillion|m|mn|million"))) {
      const unit = (/(\d)\s*(t|tn|trillion|m|mn|million)\b/.exec(c.m[0]) || [])[2] || "b", k = /^t/.test(unit) ? 1000 : /^m/.test(unit) ? 0.001 : 1;
      add("cap", c.op, c.v * k, c.v2 != null ? c.v2 * k : null); eat(c.m); }
    if ((m = /\b(large|mega)[- ]caps?\b/.exec(s))) { add("cap", ">=", m[1] === "mega" ? 200 : 10); eat(m); }
    if ((m = /\b(small)[- ]caps?\b/.exec(s))) { add("cap", "<=", 2); eat(m); }
    if ((m = /\bdividend (payers|paying|stocks)\b|\bpays? (a )?dividends?\b/.exec(s))) { add("dy", ">=", 0.01, null, { lab: "PAYS A DIVIDEND" }); eat(m); }
    if ((m = /\b(profitable|positive earnings)\b/.exec(s))) { add("pe", ">=", 0.01, null, { lab: "PROFITABLE (P/E > 0)" }); eat(m); }
    // Sorting and limits
    if ((m = /\b(?:top|first)\s*(\d+)\b/.exec(s))) { out.limit = +m[1]; eat(m); }
    if (!out.sort && (m = /\b(highest|most|biggest|largest|richest|best)\s+([a-z/ ]{2,20}?)(?=\s{2}|\s*$|\s(in|with|among|of)\b)/.exec(s))) { const x = SORTF.find(([, re]) => re.test(m[2])); if (x) { out.sort = { f: x[0], dir: -1, abs: /mover|move/.test(m[2]) }; eat(m); } }
    if (!out.sort && (m = /\b(lowest|least|smallest|cheapest|worst)\s+([a-z/ ]{2,20}?)(?=\s{2}|\s*$|\s(in|with|among|of)\b)/.exec(s))) { const x = SORTF.find(([, re]) => re.test(m[2])); if (x) { out.sort = { f: x[0], dir: 1 }; eat(m); } }
    if (!out.sort && (m = /\b(biggest|top) (gainers|winners)\b/.exec(s))) { out.sort = { f: "r1d", dir: -1 }; eat(m); }
    if (!out.sort && (m = /\b(biggest|top|worst) (losers|decliners|fallers)\b/.exec(s))) { out.sort = { f: "r1d", dir: 1 }; eat(m); }
    if (!out.sort && (m = /\bcheapest\b/.exec(s))) { out.sort = { f: "pe", dir: 1 }; eat(m); }
    if (!out.sort && (m = /\b(biggest )?movers\b/.exec(s))) { out.sort = { f: "r1d", dir: -1, abs: true }; eat(m); }

    // A field named without a condition ("NVDA AMD iv rank") is shown as a column
    out.show = [];
    for (const [f, re] of [["ivr", /\b(iv ?rank|ivr)\b/], ["iv", /\b(implied vol(atility)?|iv)\b/], ["pe", /\b(p ?\/ ?e|pe)( ratio)?\b/], ["dy", /\b(dividend yield|yield)\b/], ["beta", /\bbeta\b/],
      ["ern", /\b(earnings|report) dates?\b/], ["rytd", /\bytd\b/], ["cap", /\bmarket cap\b/], ["rg", /\b(revenue|sales) growth\b/]])
      if ((m = re.exec(s))) { out.show.push(f); eat(m); }
    if (!out.uni) out.uni = { k: "INDEX", v: "SPX", lab: "S&P 500", dflt: true };
    out.read.push("UNIVERSE: " + out.uni.lab + (out.uni.ndx ? " ∩ NASDAQ-100" : "") + (out.uni.dflt ? " (default: no universe named)" : ""));
    out.filters.forEach(f => out.read.push(f.lab + (f.note ? " (" + f.note + ")" : "")));
    if (out.show.length) out.read.push("SHOW: " + out.show.map(f => FIELDS[f].lab).join(", "));
    if (out.sort) out.read.push("SORT: " + FIELDS[out.sort.f].lab + (out.sort.abs ? " (size of move)" : out.sort.dir > 0 ? " ASCENDING" : " DESCENDING"));
    if (out.limit) out.read.push("SHOW: TOP " + out.limit);
    out.unknown = s.split(/\s+/).filter(w => w && !STOP.has(w) && !/^\d+$/.test(w) && w.length > 1);
    return out;
  }

  // Does a value pass a filter? (null never passes: missing data is not a match)
  function pass(f, v) {
    if (f.f === "ern") {
      if (f.op === "none") return v == null || v > f.v;
      if (v == null) return false;
      if (f.op === "week") return v >= f.wkLo && v <= f.wkHi;
      return v >= (f.v2 || 0) && v <= f.v;
    }
    if (v == null || isNaN(v)) return false;
    return f.op === ">=" ? v >= f.v : f.op === "<=" ? v <= f.v : v >= Math.min(f.v, f.v2) && v <= Math.max(f.v, f.v2);
  }

  const api = { FIELDS, parse, pass };
  root.SandyAsk = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
