# Sandy functions: design

How Sandy will accept Bloomberg-style commands, which Bloomberg functions it can reproduce with free data, and in what order to build them.

Reference material: Bloomberg equity research and equity options function sheets, and a CFA Level I formula sheet (for the calculators). Status: **step 1 (grammar + directory) is built** (30 Nov 2026). Everything else below is design unless marked ✅ *exists*. The catalogue the terminal uses lives in `assets/functions.js`; type `HELP` for the live directory.

## 1. Command grammar

Bloomberg's command line reads left to right: `SECURITY  MARKET  YELLOW-KEY  FUNCTION  <GO>`. Sandy's command line will accept the same, with every part optional except what's needed:

| Typed | Meaning |
|---|---|
| `NVDA US EQUITY DES` | Description page for NVIDIA |
| `NVDA DES` | Same; market and sector inferred from the symbol list |
| `DES` | Description of the screen's linked security |
| `NVDA` + Enter | Link the screen to NVIDIA (today's behaviour) |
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

**Each function opens as a panel** named like Bloomberg (`GP <NVDA US>`), linked to its security, movable like any other panel. Its panel id carries the function and security (`fn|GP|NASDAQ:NVDA|NVDA US`), so saved layouts rebuild it. A function typed without a security uses the screen's linked one (else the screen's lead symbol). *Not built yet:* re-pointing a function panel by typing a new security into its header.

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
| `EMEQ` | Emerging-market indices | ● | Market-overview widget with an EM list |
| `MRR` | Best/worst performers | ✅◐ | TradingView US hot lists (gainers, losers, most active); US only |
| `EVTS` | Earnings & events calendar | ✅ | Earnings panel (`ECO` opens the economic calendar) |
| `TOP` / `N` | News | ✅ | News wire |
| `DES` | Company tear sheet | ● | One panel: TradingView profile + symbol info + key stats; Finnhub metrics with a key |
| `BICO` | Company primer | ◐ | Same as DES plus company news |
| `FA` | Financial statements | ● | Finnhub SEC-reported statements (audited, as filed) with the TradingView financials widget for charts; no forward estimates |
| `GF` | Graph fundamentals | ◐ | Financials widget charts only |
| `EM` | Earnings actuals vs estimates | ◐ | Finnhub earnings surprises (recent quarters) |
| `SURP` | Surprise impact | ◐ | Surprise table; price reaction needs history (see HVG) |
| `ANR` | Analyst recommendations | ● | Finnhub recommendation trends (buy/hold/sell counts by month); price targets are premium |
| `RV` | Comparable valuation table | ● | Finnhub peers + metrics, one row per peer |
| `RVC` | Valuation bubble chart | ● | Same data as RV, drawn as a scatter (e.g. P/E vs growth, bubble = market cap) |
| `SPLC` | Suppliers / customers / competitors | ◐ | Competitors only (Finnhub peers) |
| `INS` *(Sandy)* | Insider transactions | ● | Finnhub insider transactions (Form 4 filings) |
| `EVT` | One company's events | ◐ | Finnhub earnings dates + company news |
| `IPOTRA` | IPO monitor | ● | Finnhub IPO calendar |
| `BETA` | Beta regression | ◐ | Beta value from Finnhub; full regression needs price history |
| `EV` | Enterprise value breakdown | ◐ | From Finnhub metrics where available (formula sheet #171) |
| `WACC` | Cost of capital | ● | Calculator: CAPM cost of equity (beta, 10Y yield, equity premium), after-tax cost of debt, weights (formula sheet #138–141, #147); inputs editable |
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
| `GV` | Compare up to four securities | ● | TradingView symbol-overview with several symbols (like CTV WATCH) |
| `OVME` | Option pricer | ● | Black-Scholes calculator with Greeks; put-call parity check (formula sheet #194–198) |
| `OMON` | Option chain monitor | ◐ | Cboe's free delayed (15-min) chains via the data job, for a chosen list of US underlyings; to be confirmed technically |
| `OMST` | Most active options | ◐ | Same source, sorted by volume, for that list |
| `HVG` | Historical volatility | ◐ | Needs daily history (data job, a chosen list); implied vol from the Cboe chains |
| `OSA` | Options risk | ◐ | Portfolio Greeks from OVME applied to holdings you enter |
| `OTD` | Futures options | ✗ | No free source |
| `XLTP` / `XSTR` | Excel templates | ✗ | Not applicable |

### Calculators from the formula sheet (Sandy additions)

| Function | Formulas |
|---|---|
| `TVM` | FV/PV, annuity, perpetuity, EAR, IRR/NPV (#1–10) |
| `DDM` | Gordon growth and multi-stage dividend discount (#142, #168) |
| `DUPONT` | 3- and 5-step ROE decomposition from FA data (#127) |
| `RATIO` | Liquidity, solvency, profitability ratios from FA data (#100–128) |
| `YAS` | Bond price, yield, current yield, Macaulay/modified duration, convexity, PVBP (#175–189) |
| `PORT` | Your portfolio's return, volatility, Sharpe, Treynor, Jensen's alpha, beta (#21, #159–162) |

### Sandy additions with function codes ✅

`TECH` technicals · `BQ` quote and symbol info · `IMAP` S&P 500 heatmap · `FXC` FX cross rates · `ECO` economic calendar · `BTV` TV wall · `WATCH` watchlist and portfolio · `POLY` Polymarket · `PIZZA` PizzINT · `GLOBE` globe. (`IMAP`, `FXC`, `BTV`, `TECH` and `ECO` are real Bloomberg codes for the same idea.)

## 4. Build order

1. ✅ **Grammar and directory** (built 30 Nov 2026). Parser for `SECURITY MARKET YELLOW-KEY FUNCTION`, market-code mapping, the `HELP` directory, and function names for what already exists (`GP`, `GIP`, `WEI`, `WM`, `EVTS`, `ECO`, `EQS`, `TOP`/`N`, `MRR`, `BI` screens).
2. **Security pages with free widgets:** `DES`, `FA`, `GV`, `EMEQ`.
3. **With a Finnhub key:** `ANR`, `EM`/`SURP`, `RV` + `RVC`, `IPOTRA`, `EVT`, `SPLC`, `INS`, `BETA` value. Each panel says clearly when a key is missing or an endpoint is premium.
4. **Calculators:** `WACC`, `OVME`, `DDM`, `YAS`, `TVM`, `PORT`, `DUPONT`/`RATIO`. These connect to the options-modelling and volatility-surface work.
5. **New data-job feeds:** Cboe option chains (`OMON`, `OMST`, implied vol), daily history for a chosen list (`HVG`, `BETA` regression, `SURP` reaction), Damodaran `CRP`.
6. **Keyboard:** shortcuts and F-key mapping once the functions exist.

Not planned (paid data): `PEBD`, `EEG`, `CCB`, `ICS`, `CACT`, `DS RES`, `OTD`.
