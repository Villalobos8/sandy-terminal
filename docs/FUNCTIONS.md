# Sandy functions: design

How Sandy will accept Bloomberg-style commands, which Bloomberg functions it can reproduce with free data, and in what order to build them.

Reference material: Bloomberg equity research and equity options function sheets, a CFA Level I formula booklet (formula numbers `#n` below refer to it) and the 2026 CFA Program Level I curriculum as the theory reference (see §5). Status: **steps 1 (grammar + directory), 2 (security pages: `DES`, `FA`, `GV`, `EMEQ`), 3 (Finnhub functions) and 4 (calculators) are built** (30 Nov and 4 Dec 2026). Everything else below is design unless marked ✅ *exists*. The catalogue the terminal uses lives in `assets/functions.js`; type `HELP` for the live directory.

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

See [DATA-SOURCES.md](DATA-SOURCES.md) for the full policy. Official sources added there upgrade several functions: **SEC EDGAR** filings feed `FA`, `EV`, `RATIO`, `DUPONT`, `WACC`, `DDM` and `DVD` with audited figures; **FRED / US Treasury** feed the risk-free rate, the yield curve and `ECO`; **IMF / World Bank** feed country data and `CRP` inputs.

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
| `MEMB` | Index members | ◐ | Heatmap per index; curated constituent lists via the data job (step 5) |
| `MRR` | Best/worst performers | ✅◐ | TradingView US hot lists (gainers, losers, most active); US only |
| `EVTS` | Earnings & events calendar | ✅ | Earnings panel (`ECO` opens the economic calendar) |
| `TOP` / `N` | News | ✅ | News wire |
| `DES` | Company tear sheet | ✅ | `panels/des.html`: TradingView quote strip, company profile and fundamental data; for US listings a Finnhub row (logo, industry, market cap, shares, P/E, P/B, EV/EBITDA, net margin, ROE, beta, 52-week range, dividend yield, IPO date, website) with source and time |
| `BICO` | Company primer | ✅ | Opens `DES` (company news to follow with step 3) |
| `FA` | Financial statements | ✅◐ | TradingView financials widget (income statement, balance sheet, cash flow, with charts). Audited as-filed statements from SEC EDGAR come with step 5 |
| `GF` | Graph fundamentals | ◐ | Charts of SEC EDGAR company facts (step 5); until then `FA` shows the widget's charts |
| `EM` | Earnings actuals vs estimates | ✅◐ | Last four quarters (EPS estimate, actual, surprise) and the next report date with EPS and revenue estimates; estimate history is premium |
| `SURP` | Surprise impact | ✅◐ | Surprise % per quarter as diverging bars; price reaction needs daily history (step 5) |
| `ANR` | Analyst recommendations | ✅ | Monthly strong buy → strong sell counts with stacked bars, consensus and mean rating; price targets are premium |
| `RV` | Comparable valuation table | ✅ | Peers (up to 12) with market cap, P/E, forward P/E, P/S, P/B, EV/FCF, revenue growth, net margin, ROE, dividend yield, beta; sortable; median row; ticker opens its DES |
| `RVC` | Valuation bubble chart | ✅ | Same data as RV: X = a multiple, Y = growth or quality, bubble area = market cap; axes selectable; hover and click |
| `SPLC` | Suppliers / customers / competitors | ✅◐ | Competitors only (Finnhub peers with industry, country, size) |
| `INS` *(Sandy)* | Insider transactions | ✅ | SEC Form 4 trades (non-derivative), 90-day open-market net buying/selling, OPEN MARKET ONLY filter |
| `EVT` | One company's events | ✅◐ | Earnings dates a year back and ahead + the week's company news |
| `IPOTRA` / `IPO` | IPO monitor | ✅ | Finnhub IPO calendar, 30 days back to 60 ahead: UPCOMING / PRICED / ALL |
| `BETA` | Beta regression | ✅◐ | Finnhub's beta with 13/26/52-week, YTD and S&P-relative returns and 3-month volatility; the regression itself needs daily history (step 5) |
| `EV` | Enterprise value breakdown | ✅◐ | Market cap + total debt − cash (formula sheet #171), debt and cash rebuilt from Finnhub's quarterly per-share and ratio figures, next to Finnhub's own EV |
| `WACC` | Cost of capital | ✅ | `panels/calc.html`: CAPM cost of equity (Finnhub beta, Treasury yield for a chosen tenor, equity and country risk premiums), after-tax cost of debt (10-K interest ÷ average debt, 10-K effective tax rate), market-cap and latest-quarter debt weights, asset beta, β × ERP sensitivity (#138–141, #144, #146) |
| `CRP` | Country risk premiums | ◐ | Damodaran's yearly dataset via the data job (annual, not live) |
| `MEMB` | Index members | ◐ | Heatmap per index; curated lists for majors |
| `DVD` | Dividend history | ◐ | SEC filings (dividends per share) via EDGAR; Finnhub dividends are premium |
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
| `OVME` | Option pricer | ✅ | Black-Scholes-Merton with a dividend yield: call and put value, intrinsic and time value, delta, gamma, vega, theta, rho, risk-neutral P(ITM), implied vol from a quoted price, put-call parity check, value and Greeks across spot; rate from the Treasury curve at expiry (#194–197). Spot and 3-month realised vol from Finnhub; ADD TO OSA |
| `OMON` | Option chain monitor | ◐ | Cboe's free delayed (15-min) chains via the data job, for a chosen list of US underlyings; to be confirmed technically |
| `OMST` | Most active options | ◐ | Same source, sorted by volume, for that list |
| `HVG` | Historical volatility | ◐ | Needs daily history (data job, a chosen list); implied vol from the Cboe chains |
| `OSA` | Option scenario analysis | ✅ | A book of calls, puts and stock lines you enter (any underlying; spot and vol prefill for US listings): dollar delta, gamma, vega, theta, rho, spot × vol P&L grid now / +1D / +1W / +1M, P&L curve now and at first expiry. Full revaluation |
| `OTD` | Futures options | ✗ | No free source |
| `XLTP` / `XSTR` | Excel templates | ✗ | Not applicable |

### Calculators from the formula sheet (Sandy additions)

| Function | Formulas |
|---|---|
| `TVM` ✅ | N, I/Y, PV, PMT, FV with CPT (BGN/END, P/Y) and a balance schedule; NPV, IRR, payback, NPV profile; EAR at any compounding; perpetuities and growing perpetuities (#3–7) |
| `DDM` ✅ | Gordon growth and two-stage (#142, #168), CAPM required return, sustainable growth (#129), implied k and g, k × g sensitivity; Finnhub's FY, TTM and indicated dividends side by side |
| `DUPONT` ✅ | 3- and 5-step ROE decomposition for up to four fiscal years from 10-K figures as filed (Finnhub financials-reported), and which factor moved ROE (#106, #117, #120, #122, #127) |
| `RATIO` ✅ | Activity, liquidity, solvency, profitability and cash-flow ratios for up to four fiscal years from 10-K figures, with trends; valuation tiles from Finnhub (#100–128, #172, #174) |
| `YAS` ✅ | Price ↔ yield for a fixed-rate bond (frequency, day count), accrued interest, current yield, Macaulay/modified duration, convexity (exact and approximate), money duration, PVBP, ±bp repricing vs the duration-convexity estimate, G-spread to the FRED Treasury curve, Treasury templates (#177–179, #182, #186–189) |
| `PORT` ✅ | Holdings you search and weight (or import from WATCHLIST › PORT): expected return, beta, volatility from the single-index model, Sharpe, Treynor, M², Jensen's alpha, security market line (#23, #159–162). Daily history for a full covariance matrix comes with step 5 |

### Sandy additions with function codes ✅

`TECH` technicals · `BQ` quote and symbol info · `IMAP` S&P 500 heatmap · `FXC` FX cross rates · `ECO` economic calendar · `BTV` TV wall · `WATCH` watchlist and portfolio · `POLY` Polymarket · `PIZZA` PizzINT · `GLOBE` globe. (`IMAP`, `FXC`, `BTV`, `TECH` and `ECO` are real Bloomberg codes for the same idea.)

## 4. Build order

1. ✅ **Grammar and directory** (built 30 Nov 2026). Parser for `SECURITY MARKET YELLOW-KEY FUNCTION`, market-code mapping, the `HELP` directory, and function names for what already exists (`GP`, `GIP`, `WEI`, `WM`, `EVTS`, `ECO`, `EQS`, `TOP`/`N`, `MRR`, `BI` screens).
2. ✅ **Security pages with free widgets** (built 4 Dec 2026): `DES` (and `BICO`), `FA`, `GV`, `EMEQ`. Catalogue also lists `GF`, `MEMB`, `OSA` and `IPO` (= `IPOTRA`).
3. ✅ **Finnhub functions** (built 4 Dec 2026): `ANR`, `EM`/`SURP`, `RV` + `RVC`, `IPOTRA`, `EVT`, `SPLC`, `INS`, `BETA`, `EV`, all in `panels/company.html`, through the relay (no Worker change needed: every endpoint was already allowed). US listings only on the free plan; each panel says so, and says when an endpoint is premium or rate-limited.
4. ✅ **Calculators** (built 4 Dec 2026): `WACC`, `OVME`, `OSA`, `DDM`, `YAS`, `TVM`, `PORT`, `DUPONT`, `RATIO`, all in `panels/calc.html`, prefilled from Finnhub, SEC 10-K figures (Finnhub financials-reported) and the FRED curve (`rates.json`). `OVME`/`OSA` connect to the options-modelling and volatility-surface work; implied vol surfaces need the step-5 option chains.
5. **New data-job feeds:** Cboe option chains (`OMON`, `OMST`, implied vol), daily history for a chosen list (`HVG`, `BETA` regression, `SURP` reaction), Damodaran `CRP`.
6. **Keyboard:** shortcuts and F-key mapping once the functions exist.

Not planned (paid data): `PEBD`, `EEG`, `CCB`, `ICS`, `CACT`, `DS RES`, `OTD`.

## 5. Theory references

The calculators and the reading of statements follow the CFA Program Level I curriculum: financial statement analysis for `FA`, `DES` ratios, `RATIO` and `DUPONT`; corporate issuers for `WACC`; equity valuation for `DDM` and `EV`; fixed income for `YAS`; portfolio management for `PORT` and `BETA`; derivatives for `OVME` ([CFA Institute. 2025](https://www.cfainstitute.org/programs/cfa-program/curriculum)). Formula numbers (`#n`) refer to the Level I formula booklet ([Centre for Financial Learning. 2023](https://res.cloudinary.com/dun3slcfg/image/upload/v1697129772/cloud-files/ICFLCFABooklet.pdf)). The curriculum is licensed for candidate use: cite it, never copy its text into this repository.

Neither the booklet nor the Level I derivatives volume gives the Black-Scholes-Merton formula (Level I covers intrinsic value, put-call parity and the binomial model), so `OVME` and `OSA` cite the original paper ([Black and Scholes. 1973](https://doi.org/10.1086/260062)) and the dividend-yield extension ([Merton. 1973](https://doi.org/10.2307/3003143)). Each calculator's footer names its curriculum topic and formula numbers.
