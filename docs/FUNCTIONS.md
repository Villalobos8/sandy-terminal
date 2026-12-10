# Sandy functions: design

How Sandy will accept Bloomberg-style commands, which Bloomberg functions it can reproduce with free data, and in what order to build them.

Reference material: Bloomberg equity research and equity options function sheets, a CFA Level I formula booklet (formula numbers `#n` below refer to it) and the 2026 CFA Program Level I curriculum as the theory reference (see §5). Status: **steps 1 (grammar + directory), 2 (security pages: `DES`, `FA`, `GV`, `EMEQ`), 3 (Finnhub functions), 4 (calculators) and 5 (data feeds: SEC filings, options, prices, country risk, macro, index members) are built** (30 Nov and 4 Dec 2026). Everything else below is design unless marked ✅ *exists*. The catalogue the terminal uses lives in `assets/functions.js`; type `HELP` for the live directory.

## 1. Command grammar

Bloomberg's command line reads left to right: `SECURITY  MARKET  YELLOW-KEY  FUNCTION  <GO>`. Sandy's command line will accept the same, with every part optional except what's needed:

| Typed | Meaning |
|---|---|
| `NVDA US EQUITY DES` | Description page for NVIDIA |
| `NVDA DES` | Same; market and sector inferred from the symbol list |
| `DES` | Description of the screen's linked security |
| `NVDA` + Enter | Link the screen to NVIDIA (today's behaviour) |
| `NVDA AMD INTC GV` | Compare several securities (GV only, up to four; a market code belongs to the ticker before it: `SIE GY SAP GY GV`) |
| `BRK/B US DES` | Bloomberg share-class tickers (`BRK/B`) map to TradingView's `BRK.B` |
| `WEI` | A function that needs no security |
| `EURUSD CURNCY GP` | Chart of EUR/USD |
| `SIE GY EQUITY FA` | Financials for Siemens on Xetra |

**Yellow keys → symbol type:** `EQUITY` (EQ/ETF), `INDEX`, `CURNCY` (FX, crypto), `COMDTY` (Bloomberg's spelling; `CMDTY` also accepted), `GOVT` (rates). They narrow the search; they don't have to be typed.

**Bloomberg tickers understood** (mapped to symbols the free widgets accept): `SPX` `NDX` `CCMP` `INDU` `SX5E` `DAX` `CAC` `UKX` `NKY` `VIX` `INDEX`; `USGG2YR`/`5YR`/`10YR`/`30YR INDEX` and `GT2`/`5`/`10`/`30 GOVT` → FRED yields; `CL1` `CO1` `GC1` `SI1` `HG1` `NG1` `PL1 COMDTY` → spot/CFD; `XBT`, `XET`, `XAU`, `XAG CURNCY`; any `EURUSD CURNCY` pair. The list is `ALIASES` in `assets/functions.js`.

**Function or ticker?** Read right to left, like Bloomberg: a function code typed alone is the function (`WM` = world markets); with a market code or yellow key it is a security (`WM US` = Waste Management). In the suggestions, an exact ticker comes before function and panel suggestions unless a function or screen name was typed exactly.

**Market codes → TradingView exchange prefix** (the widgets need the prefix):

| Bloomberg | Sandy / TradingView | Notes |
|---|---|---|
| `US` | `NASDAQ` / `NYSE` / `AMEX` / `CBOE` | resolved from the US directory |
| `FP` `NA` `BB` | `EURONEXT` | Paris, Amsterdam, Brussels |
| `GY` | `XETR` | |
| `IM` | `MIL` | |
| `SM` | `BME` | |
| `SW` | `SIX` | |
| `SS` `DC` `NO` | `OMXSTO` `OMXCOP` `OSL` | |
| `BZ` | `BMFBOVESPA` | |
| `CN` | `TSX` | |
| `LN` `JP` `HK` `KS` `TT` `IN` | refused by the free widgets | Sandy says so and asks for the company name to find the US listing (ADR) |

**Keys** (with the keyboard-shortcut work): Enter = `<GO>`, Esc = `<CANCEL>`, `/` = focus the command line, `F1` = `HELP` (function directory). The yellow keys can map to F-keys later as on a Bloomberg keyboard.

**Each function opens as a panel** named like Bloomberg (`GP <NVDA US>`), linked to its security, movable like any other panel. Its panel id carries the function and security (`fn|GP|NASDAQ:NVDA|NVDA US`), so saved layouts rebuild it. A function typed without a security uses the screen's linked one (else the screen's lead symbol). Calculator panels have a `CHANGE SECURITY ›` box that re-points the panel in place (the terminal swaps it for the same function on the new security); other function panels don't have the box yet.

## 2. Data we can reach

See [DATA-SOURCES.md](DATA-SOURCES.md) for the full policy. Official sources added there upgrade several functions: **SEC EDGAR** filings feed `FA`, `EV`, `RATIO`, `DUPONT`, `WACC`, `DDM` and `DVD` with audited figures; **FRED / US Treasury** feed the risk-free rate, the yield curve and `ECO`; **IMF / World Bank** feed country data and `CRP` inputs. Option chains and daily prices come from Alpaca through Sandy's relay (personal token, browser only).

| Source | Gives | Cost |
|---|---|---|
| TradingView widgets | charts (any interval), symbol info, company profile, financial statements and ratios, screener, heatmaps, quotes, technicals, economic calendar, world indices | free, display only (we can't read the numbers) |
| Finnhub (user's free key) | quote, company profile, basic metrics (P/E, beta, margins, 52-week…), peers, analyst recommendation trends, earnings surprises, earnings and IPO calendars, company news, SEC-reported financial statements, insider transactions | free tier, 60 calls/min, browser requests allowed. **Premium (refused on the free tier, checked 30 Nov 2026):** price history (candles), dividends, price targets, EPS estimates |
| Data job (GitHub Action) | anything without CORS: PizzINT, Polymarket, Nasdaq directory today; candidates: Cboe delayed options chains, FRED rates, Damodaran country risk premiums | free |
| Calculators | pure math from the formula sheet | free |

## 3. Function map

✅ exists · ● buildable with free data · ◐ partial (with limits noted) · ✗ needs paid data

### Equity research

| Function | What it does | Sandy | How |
|---|---|---|---|
| `HELP` / `FL` | Function directory | ✅ | `panels/help.html`: every function with its status, grammar examples, market codes; click to run |
| `SECF` | Find a security | ✅ | Command-line search |
| `EQS` | Equity screener | ✅◐ | TradingView screener panel; no saved custom screens |
| `BI` | Industry dashboards | ✅ | The sector screens: `DEFENSE BI`, `AI BI`… |
| `WEI` | World equity indices | ✅ | Quotes table: index CFDs where the free widgets allow, country ETFs elsewhere (Hong Kong, Korea, Taiwan, India…) |
| `WM` | World markets summary | ✅ | TradingView world market summary |
| `EMEQ` | Emerging-market indices | ✅◐ | Quotes table: broad EM, LatAm, Asia and EMEA through US-listed country ETFs (USD), plus the Ibovespa; most EM exchanges are refused by the free widgets |
| `MEMB` | Index members | ✅ | `panels/macro.html`: S&P 500, Nasdaq-100, Euro Stoxx 50 and DAX members with weights, from the SEC N-PORT holdings of IVV, QQQ, FEZ and DAX (quarterly, ~60 days lag), tickers via OpenFIGI; `NDX INDEX MEMB` opens on that index; click a ticker for its DES |
| `ECST` | World economic statistics | ✅ | `panels/macro.html`: US monitor (24 FRED series: growth, inflation, labour, rates and money, markets, with history) and an IMF World Economic Outlook table by country (8 indicators, 2 years back to 2 ahead), sortable |
| `FED` | Fed speech tone | ✅ | `panels/fed.html` (also on the MACRO screen): FOMC statements, minutes, the Chair's press-conference answers and Board members' speeches, each policy sentence labelled hawkish / dovish / neutral (FOMC-RoBERTa, int8 ONNX, with a rule-based check); index = 100 × (hawkish − dovish) / policy sentences, change vs the prior text of the same kind or official, statement wording added and removed, dissents, 30-day Fed-speak average, timeline. Data: `fed/*.json` from `.github/scripts/fedtone.py` |
| `FEDS` `FEDC` `FEDW` `FEDO` `FEDX` | FED's parts as separate panels | ✅ | `panels/fed.html#v=sum|chart|words|people|texts`: latest read and tiles, timeline, statement wording, officials, texts. Together they make the FED screen (+ SCREEN) |
| `REGIME` | Macro regime (risk-on / risk-off) | ✅ | `panels/regime.html`: 9 signals scored +1/0/−1 by written rules (10Y−3M curve, 10Y TIPS real yield, 5Y breakeven, broad dollar, WTI, NFCI, NFCI credit, HYG/IEF as a high-yield spread stand-in, SPY vs 200-day), Treasury curve now vs a week ago, next FOMC and ECB decisions. FRED via the data job, ETFs via Alpaca. Re-reads every 15 min. On the MACRO screen |
| `XAST` | Cross-asset monitor | ✅ | `panels/xasset.html`: equities, bonds (yields in bp), FX, commodities and crypto with last, 1D, 1W, 1M, YTD and a 3-month line. ETFs and crypto from Alpaca every 2 min, FX from ECB reference rates (Frankfurter, daily), yields from FRED. On the MACRO screen |
| `RRG` | Sector rotation | ✅ | `panels/rotation.html`: the 11 Select Sector SPDRs against SPY on a relative rotation graph (weekly or daily, tail 2-12 periods) and a table of quadrant, RS-Ratio, RS-Momentum, 1D and relative 1W/1M/3M/YTD returns. Sandy's own open approximation of RRG (not the licensed JdK formula). Alpaca prices, every 5 min. On the SECTORS screen |
| `BRDTH` | Market breadth | ✅ | TradingView quotes: % of S&P 500 members above their 50- and 200-day averages (`INDEX:S5FI`, `INDEX:S5TH`), NYSE new highs and lows. On the SECTORS screen with 12-month charts of both |
| `PEER` | Peer comparison | ✅ | `panels/peers.html`: the security against its Finnhub peers in four views (valuation, growth, margins, returns), each cell shaded by rank in the group, median and rank rows, average-rank tiles, and a price chart rebased to 100 (3M to 2Y, Alpaca). Add or drop peers (kept per company). Follows the tab's security. On the PEERS screen |
| `SCRN` | Sector screener | ✅ | `panels/scr.html`: one S&P 500 sector (members from the sector SPDR's N-PORT holdings, data job `sectors.json`) with valuation, growth, margins, 3M/6M/1Y/YTD returns, % off the 52-week high and on-demand 30-day ATM implied vol. Text filter on column codes (`FPE<20 REV>10 3M>0 IV<40`) and presets (VALUE, GROWTH, MOMENTUM, QUALITY, HIGH IV, LOW IV). Finnhub metrics kept 12 h in the browser. On the PEERS screen |
| `ERN` | Earnings vs implied move | ✅ | `panels/ern.html`: every report of the last ~3 years (SEC 8-K Item 2.02 dates, Finnhub calendar), EPS vs consensus (Finnhub, last 4 quarters; SEC diluted EPS before), the stock's move over the report, the move the options priced (ATM straddle on the last close before, first expiry after; Alpaca historical option bars from Feb 2024, needs the relay's `v1beta1/options/bars` route) and the coming report's earnings-only implied move from the IV term structure. On the STOCK screen |
| `FEED` | Filings and insiders | ✅ | `panels/feed.html`: SEC filings (8-K items decoded, material ones flagged; 10-Q/K, 13D/G, offerings, proxies) from the data job's live EDGAR stream (`filings.json`, ~10 min) and company history (`edgar/<T>.json` `fl`), merged with Finnhub's parsed Form 4 trades per insider. On the STOCK screen |
| `IVR` | IV rank and percentile | ✅ | `panels/ivr.html` + `assets/sandyvol.js`: 30-day ATM implied volatility now (live chain, expiry nearest 30 days), a year of daily 30-day IV rebuilt from Alpaca historical option bars (monthly expiry nearest 30 days, strike nearest the close, call and put → Black-Scholes-Merton IV, days where they disagree by over 15 points dropped), IV rank = (now − 1y low)/(1y high − low), IV percentile = share of days lower, 20-day realised volatility, chart. IV now cached 15 min, history 12 h in the browser. On the RISK screen |
| `BOOK` | Portfolio net Greeks | ✅ | `panels/book.html`: WATCH holdings (`mt-watch-v1`) and OSA lines (`mt-osa-v1`) priced live per underlying: options repriced with their own contract's live IV (OSA's VOL % if the chain has no price), Black-Scholes-Merton Greeks at 4%: delta shares and $, gamma $ per 1%, vega $ per vol point, theta $ per day; beta (Finnhub) → beta-weighted delta in SPY $ and SPY shares; SPY ±2% estimate; stock P&L vs average cost; IV rank per underlying. Every minute while visible. On the RISK screen |
| `ALRT` | Alerts | ✅ | `panels/alerts.html`: price above/below, day move beyond ±%, IV rank at or above/below, 30-day IV above, earnings within N days (Finnhub calendar). Checked every minute in the browser while Sandy is open (no server), one panel leads when several are open; each alert fires once (desktop notification if allowed, beep, amber row, log) and waits to be re-armed. Kept in `mt-alerts-v1`. On the RISK screen |
| `ALT` | Alternative data on a stock | ✅ | `panels/alt.html#f=ALT`: Wikipedia attention (views, robust z-score, desktop vs mobile check, 400-day chart), every confirmed spike of the last year with what the stock did next (entry at the next open, open-to-close move against normal, 5-session return against SPY, Alpaca bars), Congress trades in the stock with links to each filing, TSA tiles for airlines and travel. See [ALT-DATA.md](ALT-DATA.md). On the ALT DATA screen |
| `ATTN` | Abnormal attention scanner | ✅ | `panels/alt.html#f=ATTN`: S&P 500, Nasdaq-100 and screen stocks ranked by Wikipedia attention z-score; flagged rows (low traffic, one channel only, renamed article) hidden unless asked |
| `CONG` | Congress trades | ✅ | `panels/alt.html#f=CONG`: House and Senate STOCK Act reports parsed from the official filings; clusters of members trading one stock (90 days, managed-account trades excluded), latest disclosures, reports that could not be read |
| `TSA` | Air-travel demand | ✅ | `panels/alt.html#f=TSA`: daily TSA checkpoint numbers since 2019, 7-day, 28-day and quarter-to-date change against the same weekdays a year earlier |
| `CROWD` | Crowd psychology | ✅ | `panels/crowd.html`: for the tab's stock when covered (the most discussed US stocks plus abnormal-attention movers), else the US stock market: cycle label with its reasons (quiet, emerging, crowded, capitulation, fading, active), attention z-scores against a 90-day baseline (Wikipedia, GDELT news share, Bluesky posts, 4chan /biz/ posts), each voice on its own (Bluesky, /biz/, finance newsletters, news), positive and negative tone kept apart (Bluesky posts, news headlines, GDELT article tone), bull/bear, disagreement, dominant emotion, narratives by share, example posts and headlines, sample sizes and what was filtered. Data job `sent/*.json` (`sentiment.py`, `textpipe.py`). See [ALT-DATA.md](ALT-DATA.md). On the ALT DATA screen |
| `TONE` | Earnings tone | ✅ | `panels/etone.html` (also on the STOCK screen): each management sentence of the company's SEC earnings releases (8-K Item 2.02: EX-99.1 press release, and prepared remarks, CFO commentary, shareholder letters or transcripts when filed) labelled positive / negative / neutral (FinBERT, with Loughran-McDonald words); index = 100 × (positive − negative) / sentences, change vs the prior release and vs the 4-quarter average, outlook-sentence tone, guidance raised / lowered / reaffirmed, call and Q&A tone, most positive and negative sentences; ALL COMPANIES view: last 45 days ranked, weekly season tone. Data: `earn/*.json` from `.github/scripts/eartone.py` |
| `MRR` | Best/worst performers | ✅◐ | TradingView US hot lists (gainers, losers, most active); US only |
| `EVTS` | Earnings & events calendar | ✅ | Earnings panel (`ECO` opens the economic calendar) |
| `TOP` / `N` | News | ✅ | News wire |
| `DES` | Company tear sheet | ✅ | `panels/des.html`: TradingView quote strip, company profile and fundamental data; for US listings a Finnhub row (logo, industry, market cap, shares, P/E, P/B, EV/EBITDA, net margin, ROE, beta, 52-week range, dividend yield, IPO date, website) with source and time |
| `BICO` | Company primer | ✅ | Opens `DES` |
| `FA` | Financial statements | ✅ | `panels/sec.html`: income statement, balance sheet and cash flow as filed with the SEC (XBRL company facts), 6 fiscal years or 8 quarters (Q4 derived from the 10-K), margins and ratios, columns linked to the filing, click a line to chart it. Companies outside the SEC coverage (S&P 500, Nasdaq-100, screen stocks) and foreign listings fall back to TradingView's financials widget |
| `GF` | Graph fundamentals | ✅ | Any FA line over 10 years or 12 quarters, with growth and CAGR, from the SEC filings |
| `EM` | Earnings actuals vs estimates | ✅◐ | Last four quarters (EPS estimate, actual, surprise) and the next report date with EPS and revenue estimates; estimate history is premium |
| `SURP` | Surprise impact | ✅ | Surprise % per quarter as diverging bars, plus the price reaction to each report of the last two years (close before → close after, and in excess of SPY) |
| `ANR` | Analyst recommendations | ✅ | Monthly strong buy → strong sell counts with stacked bars, consensus and mean rating; price targets are premium |
| `RV` | Comparable valuation table | ✅ | Peers (up to 12) with market cap, P/E, forward P/E, P/S, P/B, EV/FCF, revenue growth, net margin, ROE, dividend yield, beta; sortable; median row; ticker opens its DES |
| `RVC` | Valuation bubble chart | ✅ | Same data as RV: X = a multiple, Y = growth or quality, bubble area = market cap; axes selectable; hover and click |
| `SPLC` | Suppliers / customers / competitors | ✅◐ | Competitors only (Finnhub peers with industry, country, size) |
| `INS` *(Sandy)* | Insider transactions | ✅ | SEC Form 4 trades (non-derivative), 90-day open-market net buying/selling, OPEN MARKET ONLY filter |
| `EVT` | One company's events | ✅◐ | Earnings dates a year back and ahead + the week's company news |
| `IPOTRA` / `IPO` | IPO monitor | ✅ | Finnhub IPO calendar, 30 days back to 60 ahead: UPCOMING / PRICED / ALL |
| `BETA` | Beta regression | ✅ | OLS regression vs SPY (2 years weekly by default, Bloomberg's choice; 1 year daily or 5 years weekly): raw and adjusted (Blume) beta, R², standard error, t-stat, correlation, alpha, scatter with the fitted line; Finnhub's beta and returns alongside |
| `EV` | Enterprise value breakdown | ✅ | From the latest SEC balance sheet: market value (price × cover-page shares) + debt + non-controlling interest − cash and short-term investments (#171), EV/revenue, EV/EBITDA and EV/EBIT on the last four quarters, EV/FCF, net debt, operating leases shown apart, cross-checked against Finnhub's EV. Not covered: the Finnhub breakdown |
| `WACC` | Cost of capital | ✅ | `panels/calc.html`: CAPM cost of equity (Finnhub beta, Treasury yield for a chosen tenor, equity and country risk premiums), after-tax cost of debt (10-K interest ÷ average debt, 10-K effective tax rate), market-cap and latest-quarter debt weights, asset beta, β × ERP sensitivity (#138–141, #144, #146) |
| `CRP` | Country risk premiums | ✅ | `panels/macro.html`: Damodaran's dataset (178 countries: rating, default spread, CRP, total ERP, CDS-based CRP, tax rate) with the IMF's growth, inflation and debt for this year; region filter, search, sort (#146) |
| `DVD` | Dividend history | ✅ | Dividends declared per share by fiscal year and quarter from the SEC filings, growth and CAGR, cash payout, DPS ÷ EPS, yield on the last four quarters (#129). No ex/pay dates (not in XBRL facts) |
| `PEBD` | P/E bands | ✗ | Needs long EPS and price history |
| `EEG` | Estimate revisions over time | ✗ | Premium estimates history |
| `CCB` | Revenue by segment | ✗ | No free source |
| `ICS` | Industry classification with revenue estimates | ✗ | Sector filter in the screener is the closest |
| `CACT` | Corporate actions calendar | ✗ | No free source |
| `DS RES` | Broker research reports | ✗ | Licensed content |

### Equity options

| Function | What it does | Sandy | How |
|---|---|---|---|
| `GP` | Price chart | ✅ | Advanced chart, daily |
| `GIP` | Intraday chart | ✅ | Advanced chart, 5-minute (European listings: daily data only) |
| `GV` | Compare up to four securities | ✅ | Advanced chart, daily, 12 months, with the others overlaid on the same % scale. One security is compared with its home benchmark (S&P 500 for US listings, DAX, CAC 40, Euro Stoxx 50, Ibovespa, DXY for FX) |
| `OVME` | Option pricer | ✅ | Black-Scholes-Merton with a dividend yield: call and put value, intrinsic and time value, delta, gamma, vega, theta, rho, risk-neutral P(ITM), implied vol from a quoted price, put-call parity check, value and Greeks across spot; rate from the Treasury curve at expiry (#194–197). Spot from Finnhub; σ is the implied vol of the nearest listed strike's out-of-the-money contract (delayed chain, solved on the parity forward), updated as strike, expiry or call/put change, else 3-month realised; ADD TO OSA |
| `OMON` | Option chain monitor | ✅ | `panels/opt.html`: calls │ strike │ puts for any listed expiry (bid, ask, last, volume, open interest, IV solved from the mid with Black-76 on the expiry's put-call-parity forward), forward and implied spot, ATM IV, expected move, put/call ratios, volatility smile. US listings, 15-minute delayed (Alpaca through the relay) |
| `OMST` | Most active options | ✅ | The underlying's most traded contracts across its next 8 expiries, by volume, open interest or volume/OI |
| `HVG` | Historical volatility | ✅ | Close-to-close realised vol over 10–252 days and Parkinson 20-day, 30-day history over 3 years with its percentile, ATM implied-vol term structure vs realised (#19, #20, #44) |
| `IVS` | Implied volatility surface | ✅ | IV by forward moneyness (K/F) and expiry over up to 14 expiries. Forward from put-call parity per expiry (Cboe VIX method); IV solved from mids with Black-76 on that forward, out-of-the-money side only; quotes kept with open interest ≥ 100 (default), two-sided, mid ≥ 0.05, spread ≤ 60% of mid, within 30 min of the newest quote; isolated spikes removed worst first; linear between listed strikes, never extrapolated. Calendar (total variance) and butterfly (call convexity, half-vol-point tolerance) no-arbitrage checks flag cells. 3D view (√time spacing, drag to turn) and heatmap. Audited 5 Dec 2026: the feed's own IV is not used (it is computed from a stale underlying price) |
| `OSA` | Option scenario analysis | ✅ | A book of calls, puts and stock lines you enter (any underlying; spot and vol prefill for US listings): dollar delta, gamma, vega, theta, rho, spot × vol P&L grid now / +1D / +1W / +1M, P&L curve now and at first expiry. Full revaluation |
| `OTD` | Futures options | ✗ | No free source |
| `XLTP` / `XSTR` | Excel templates | ✗ | Not applicable |

**Option IVs, all functions (since 5 Dec 2026).** `assets/sandymkt.js` takes each expiry's forward from put-call parity (`SandyMkt.forward`, median of the 3 closest call/put pairs; spot carried at r − q only when no pair exists) and solves every IV from the contract's mid with Black-76 on that forward (`SandyMkt.ivOf`). The feed's own `impliedVolatility` is ignored: on 5 Dec it sat about 11 points from the market, with puts low and calls high, because it is computed from a stale underlying price. OMON, OMST, HVG, OVME, OSA, IVS, and the functions that call `ivOf`/`atmIV` (BOOK, ERN, SCR, IVR history) all use this.

### Calculators from the formula sheet (Sandy additions)

| Function | Formulas |
|---|---|
| `TVM` ✅ | N, I/Y, PV, PMT, FV with CPT (BGN/END, P/Y) and a balance schedule; NPV, IRR, payback, NPV profile; EAR at any compounding; perpetuities and growing perpetuities (#3–7) |
| `DDM` ✅ | Gordon growth and two-stage (#142, #168), CAPM required return, sustainable growth (#129), implied k and g, k × g sensitivity; Finnhub's FY, TTM and indicated dividends side by side |
| `DUPONT` ✅ | 3- and 5-step ROE decomposition for up to four fiscal years from 10-K figures as filed (Finnhub financials-reported), and which factor moved ROE (#106, #117, #120, #122, #127) |
| `RATIO` ✅ | Activity, liquidity, solvency, profitability and cash-flow ratios for up to four fiscal years from 10-K figures, with trends; valuation tiles from Finnhub (#100–128, #172, #174) |
| `YAS` ✅ | Price ↔ yield for a fixed-rate bond (frequency, day count), accrued interest, current yield, Macaulay/modified duration, convexity (exact and approximate), money duration, PVBP, ±bp repricing vs the duration-convexity estimate, G-spread to the FRED Treasury curve, Treasury templates (#177–179, #182, #186–189) |
| `PORT` ✅ | Holdings you search and weight (or import from WATCHLIST › PORT): expected return, beta, volatility from the full covariance matrix of a year of daily returns (correlation matrix, each holding's share of risk, 1-year betas) next to the single-index figure, Sharpe, Treynor, M², Jensen's alpha, security market line (#23, #31–36, #159–162) |

### Workflow, positioning and quant ✅

| Function | What it does | Sandy | How |
|---|---|---|---|
| `BRIEF` | Daily briefing | ✅ | `panels/brief.html`: action list, REGIME verdict and changes since the last briefing, market and sector ETFs, your names with earnings and implied moves, SEC filings, new macro prints; every figure sourced |
| `JRNL` | Trade journal | ✅ | `panels/jrnl.html` + `assets/sandyjournal.js`: plan, auto-tracked stop / target and excursions on consolidated bars, hit rate and expectancy by setup, regime and mistake |
| `ASK` | Plain-English screens | ✅ | `panels/ask.html` + `assets/sandyask.js`: a fixed vocabulary (no language model) over Sandy's data, showing how the question was read |
| `GEX` `FLOW` `SI` `HDS` | Positioning and flow | ✅ | `panels/pos.html`: dealer gamma, unusual options activity, short interest / short volume / fails, 13F holders. Details in [POSITIONING.md](POSITIONING.md) |
| `VRP` | Volatility risk premium | ✅ | `panels/quant.html`: implied vs forecast realised volatility, past premium, monthly short-straddle record |
| `PAIR` | Pairs trade | ✅ | `panels/quant.html`: cointegration, hedge ratio, half-life, z-score, walk-forward backtest (two securities, e.g. `KO PEP PAIR`) |
| `FACT` | Factor exposure | ✅ | `panels/quant.html`: market, size, value, momentum, quality, low vol and sector, for a security or the watchlist portfolio |
| `SEAS` | Seasonality | ✅ | `panels/quant.html`: monthly returns, turn of month, option expiry, pre-holiday and weekday effects, with false-discovery control |
| `RBT` | Regime backtest | ✅ | `panels/quant.html`: the security's returns under MACRO's risk-on / risk-off read, using first-release FRED data (`regime-hist.json`) |

### Sandy additions with function codes ✅

`TECH` technicals · `BQ` quote and symbol info · `IMAP` S&P 500 heatmap · `FXC` FX cross rates · `ECO` economic calendar · `BTV` TV wall · `WATCH` watchlist and portfolio · `POLY` Polymarket · `PIZZA` PizzINT · `GLOBE` globe. (`IMAP`, `FXC`, `BTV`, `TECH` and `ECO` are real Bloomberg codes for the same idea.)

### Event edge ✅ (`panels/evt.html`, `assets/sandyevt.js`, `assets/sandycal.js`, `.github/scripts/events.py`)

| Code | What it does and how it can be trusted |
|---|---|
| `EPB` | **Earnings playbook** for one company. For every report of the last ~3 years (SEC 8-K Item 2.02 times, cross-checked with Finnhub's calendar; when they point to different sessions, the bigger volume spike decides and the row says so): gap, reaction-day move, move vs SPY, drift over sessions 2-5 and 2-20, EPS change on a year earlier (SEC) and consensus surprise (Finnhub, last 4). From February 2024, two option strategies priced from Alpaca's historical option bars: the ATM straddle bought at the close before and valued at the reaction close (at expiry: intrinsic value from the official close), and the straddle bought 5 sessions earlier and sold at the close before (vol run-up); plus IV before and after (crush). Each option price must pass stale-print checks (both legs traded that day, at or above intrinsic, put-call parity within tolerance) or it is dropped and counted. Verdicts (SELL, BUY, FAIR, RUNUP, RICH, CHEAP, WAIT) need at least 6 clean reports, a consistent pattern and a binomial chance of luck at or under 10% (20% for BUY); the coming report's implied move is compared with past moves only when it can be measured (below). A CHECK line appears when the coming date breaks last year's rhythm or quotes are wide |
| `ERAD` | **Earnings radar**: Finnhub's coming reports (7, 14 or 30 days) for Sandy's SEC-covered companies, largest index weights first: the report-only implied move now, the median, last-4 and largest past reaction (SEC dates, consolidated-tape closes), NOW / PAST ratio (RICH ≥ 1.25×, CHEAP ≤ 0.8×). A click opens the company's `EPB` |
| `XCAL` | **Market-structure calendar**, 120 days: monthly and quarterly expiries, VIX expiries, S&P 500 quarterly rebalances, the Nasdaq-100 annual reconstitution, published Russell dates, NYSE holidays and early closes (rules and published dates only, in `assets/sandycal.js`), and IPO lock-up expiries read from the prospectuses (`events.json`, below) |

**Prices for events.** Daily bars from the consolidated tape (`feed=sip`, free on Alpaca for data older than 15 minutes): on 5 Dec 2026, 9 of 9 NVDA closes matched Nasdaq's official closes exactly, while the IEX feed differed by up to 0.1%. Split-adjusted closes for returns; raw, as-traded closes for strikes and option maths (adjusted closes sit below the traded price before dividends and splits). `ERN` uses the same since 5 Dec 2026.

**Report-only implied move.** With the expiries just before (B) and just after (A) the reaction day: event variance = (IV_A² − IV_B²) × T_A, expected absolute move = √(2/π) × √(event variance); IV_B stands for ordinary volatility over the whole tenor. It is computed only when both expiries are within 10 days of the reaction day, with a range for ±0.5 vol point of quote noise: on 5 Dec 2026 NVDA's next report had expiries 4 and 24 days around it, and the formulas gave anything from ±1.2% to ±12%. Otherwise the plain straddle (marked, includes ordinary volatility) or "not yet". `ERN` uses the same function.

**Lock-ups.** `events.py` searches EDGAR full text for 424B4 prospectuses (last ~13 months) that mention a lock-up and an IPO, keeps IPOs only (the "no public market" statement; blank-check companies skipped), reads the prospectus date and every insiders' lock-up length (release stages, e.g. 180 days, then 20% at 195 days, the rest at 365), ignores Rule 144/701 waiting periods and purchase-agreement standstills, and flags early-release terms. A prospectus it cannot read with certainty is left out. First run on 5 Dec 2026: 60 prospectuses read, 12 IPO lock-ups kept, 27 SPACs and 14 non-IPOs skipped, 7 left out as unreadable.

## 4. Build order

1. ✅ **Grammar and directory** (built 30 Nov 2026). Parser for `SECURITY MARKET YELLOW-KEY FUNCTION`, market-code mapping, the `HELP` directory, and function names for what already exists (`GP`, `GIP`, `WEI`, `WM`, `EVTS`, `ECO`, `EQS`, `TOP`/`N`, `MRR`, `BI` screens).
2. ✅ **Security pages with free widgets** (built 4 Dec 2026): `DES` (and `BICO`), `FA`, `GV`, `EMEQ`. Catalogue also lists `GF`, `MEMB`, `OSA` and `IPO` (= `IPOTRA`).
3. ✅ **Finnhub functions** (built 4 Dec 2026): `ANR`, `EM`/`SURP`, `RV` + `RVC`, `IPOTRA`, `EVT`, `SPLC`, `INS`, `BETA`, `EV`, all in `panels/company.html`, through the relay (no Worker change needed: every endpoint was already allowed). US listings only on the free plan; each panel says so, and says when an endpoint is premium or rate-limited.
4. ✅ **Calculators** (built 4 Dec 2026): `WACC`, `OVME`, `OSA`, `DDM`, `YAS`, `TVM`, `PORT`, `DUPONT`, `RATIO`, all in `panels/calc.html`, prefilled from Finnhub, SEC 10-K figures (Finnhub financials-reported) and the FRED curve (`rates.json`). `OVME`/`OSA` connect to the options-modelling and volatility-surface work; since step 5 they take implied vol from the listed chain (`OMON` shows the smile, `HVG` the term structure).
5. ✅ **Data feeds** (built 4 Dec 2026): the data job publishes SEC company facts (`FA`, `GF`, `EV`, `DVD`, and `RATIO`/`DUPONT`/`WACC` inputs), index members from N-PORT (`MEMB`), Damodaran (`CRP`), FRED and IMF macro (`ECST`). Option chains and daily prices (`OMON`, `OMST`, `HVG`, `BETA` regression, `SURP` reaction, `PORT` covariance, `OVME`/`OSA` implied vol) come from Alpaca (free paper-only account) through the relay (Tier B: Cboe's terms need a licence). Pages: `panels/sec.html`, `panels/macro.html`, `panels/opt.html`; readers `assets/sandydata.js`, `assets/sandymkt.js`.
6. ✅ **Workflow edge** (built 5 Dec 2026): `BRIEF`, `JRNL`, `ASK`, with the shared regime module.
7. ✅ **Event edge** (built 5 Dec 2026): `EPB`, `ERAD`, `XCAL`, report-only implied move, IPO lock-ups.
8. ✅ **Alternative data** (built 5 Dec 2026): `ALT`, `ATTN`, `CONG`, `TSA` and the ALT DATA screen.
9. ✅ **Quant tools** (built 5 Dec 2026): `VRP`, `PAIR`, `FACT`, `SEAS`, `RBT`.
10. ✅ **Positioning and flow** (built 6 Dec 2026): `GEX`, `FLOW`, `SI`, `HDS` and the POSITIONING screen.
11. ✅ **Crowd psychology and tone** (built 6–7 Dec 2026): `CROWD` (6 Dec), `FED` (6 Dec, rule-based until the FOMC-RoBERTa model is switched on), `TONE` (7 Dec).
12. **Keyboard:** shortcuts and F-key mapping (not started).

Not planned (paid data): `PEBD`, `EEG`, `CCB`, `ICS`, `CACT`, `DS RES`, `OTD`.

## 5. Theory references

The calculators and the reading of statements follow the CFA Program Level I curriculum: financial statement analysis for `FA`, `DES` ratios, `RATIO` and `DUPONT`; corporate issuers for `WACC`; equity valuation for `DDM` and `EV`; fixed income for `YAS`; portfolio management for `PORT` and `BETA`; derivatives for `OVME`, `OMON` and `HVG`; quantitative methods for `HVG` and `PORT` correlations; corporate issuers and Damodaran's country risk work for `CRP` ([CFA Institute. 2025](https://www.cfainstitute.org/programs/cfa-program/curriculum)). Formula numbers (`#n`) refer to the Level I formula booklet ([Centre for Financial Learning. 2023](https://res.cloudinary.com/dun3slcfg/image/upload/v1697129772/cloud-files/ICFLCFABooklet.pdf)). The curriculum is licensed for candidate use: cite it, never copy its text into this repository.

Neither the booklet nor the Level I derivatives volume gives the Black-Scholes-Merton formula (Level I covers intrinsic value, put-call parity and the binomial model), so `OVME` and `OSA` cite the original paper ([Black and Scholes. 1973](https://doi.org/10.1086/260062)) and the dividend-yield extension ([Merton. 1973](https://doi.org/10.2307/3003143)). Each calculator's footer names its curriculum topic and formula numbers.
