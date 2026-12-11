# Sandy · Terminal

A Bloomberg-style market terminal built from free TradingView widgets, live news, prediction markets and open-source intelligence feeds, served by GitHub Pages and embedded in Notion.

**Live:** https://villalobos8.github.io/sandy-terminal/terminal.html

Sandy is the name of the wider platform; this repository is its terminal. Other Sandy tools can live in their own repositories (`sandy-…`).

---

## What you get

| Area | What it does |
|---|---|
| **Command line** (top bar) | Bloomberg grammar: `SECURITY MARKET YELLOW-KEY FUNCTION <GO>`, e.g. `NVDA US EQUITY GP`, `SIE GY GIP`, `SPX INDEX GP`, `WEI`, `DEFENSE BI`. Each function opens as its own panel. A ticker becomes the tab's security: every panel of the tab follows it (chart, technicals, symbol info and every function panel such as `GP`, `DES`, `FA`). `HELP` lists every function. |
| **Tabs** | A tab bar under the command line. Each tab has its own layout, its own security and its own saved layouts. `+` (or `TAB NEW name`) opens a security workspace; `+ SCREEN` opens a sector screen in a tab; double-click a tab to rename it, × twice to close it. `TAB 2`, `TAB MACRO`, `TAB RENAME name`, `TAB CLOSE`. |
| **Saved layouts** | `LAYOUTS` menu or `LAYOUT SAVE name`, `LAYOUT name`, `LAYOUT DEL name`: a named copy of the tab's panels, positions and security. |
| **Screens (presets)** | MAIN, OPTIONS, MACRO, SECTORS, PEERS, STOCK, RISK, DESK, ALT DATA, POSITIONING, INTEL, Industrial manufacturing, Commodities, FX, Defense, Energy, Mining, Quantum, Cryptography, AI. Each opens in its own tab. MACRO is the top-down macro desk: regime read (`REGIME`), cross-asset monitor (`XAST`), economic calendar with actual vs consensus, `ECST`, and Fed speech tone (`FED`: FOMC statements, minutes, press conferences and Board speeches scored hawkish / dovish). SECTORS is the next level down: sector rotation (`RRG`), S&P heatmap by sector, breadth (`BRDTH`), screener. PEERS compares the tab's company with its competitors (`PEER`) and screens its sector (`SCRN`). STOCK is one company: earnings against the implied move (`ERN`), SEC filings and insider trades (`FEED`), description, analysts, events, and the tone of its earnings releases and calls (`TONE`). RISK is trade and risk: the book's net Greeks and beta-weighted delta (`BOOK`), alerts (`ALRT`), IV rank and percentile of the tab's security (`IVR`), option scenarios, chain and volatility. ALT DATA is alternative data: stocks ranked by abnormal Wikipedia attention (`ATTN`), the tab's stock with what its past attention spikes did next and its Congress trades (`ALT`), Congress trades and clusters (`CONG`), air-travel demand (`TSA`), and the crowd's psychology on the tab's stock or the market (`CROWD`: attention, tone, bull/bear, emotion, narratives, cycle). POSITIONING is how others are positioned in one underlying: dealer gamma and its levels (`GEX`), unusual options activity (`FLOW`), short interest, short volume and fails (`SI`), 13F holders and crowding (`HDS`). OPTIONS is an options desk on the tab's security (NVDA until you type one): chart, quote, OMON chain with IV smile and expected move, HVG implied vs realised volatility, IVS volatility surface, OVME pricer and Greeks, OMST most active contracts, OSA strategy P&L, EVT and SURP earnings dates and surprises, economic calendar, VIX, news, technicals. |
| **Panels** | Every box can be dragged by its title bar, resized from its corner, reloaded (⟳), maximized (▢), popped out into its own window (↗), closed with `×`, and re-added from `+ PANEL` or the command line. CLEAR (click twice) empties the tab; UNDO brings the panels back, RESET restores its default layout. `+ PANEL` is laid out like FL: type to filter, ↑ ↓ and Enter to add, panels grouped by FL group with this tab's own panels first and the ones already open marked ON SCREEN. |
| **Controls** (top bar) | `UNDO` (Ctrl+Z), `LOCK` (remembered), `RESET`, `REFRESH` (every panel in the tab), `FULL` (fullscreen or own tab). |
| **Top of every screen** | Market hours (13 exchanges), breaking prediction markets, news crawl, PizzINT Pentagon Pizza Index, globe (world events / weather / wind). |
| **Calculators** | `WACC`, `DDM`, `OVME` (Black-Scholes-Merton and Greeks), `OSA` (option book scenarios), `YAS` (bond yield, duration, spread to Treasuries), `TVM`, `PORT`, `DUPONT`, `RATIO`. Prefilled from Finnhub, SEC 10-K figures and the FRED Treasury curve; every input stays editable and says where its number came from. |
| **Watchlist & portfolio** | Search-driven; starts empty. Live P&L from Finnhub through Sandy's relay. |
| **Earnings** | `EVTS` calendar with EPS and revenue estimates (Finnhub); `ERN`, `EPB` (earnings playbook), `ERAD` (earnings radar) and `XCAL` (expiries, index rebalances, lock-ups) for the event edge. |
| **Quant tools** | `VRP` volatility risk premium, `PAIR` pairs trade, `FACT` factor exposure, `SEAS` seasonality, `RBT` regime backtest. |
| **Workflow** (`DESK` screen) | `BRIEF` morning briefing (action list, regime changes, market, your names, earnings with implied moves, SEC filings, new macro prints), `JRNL` trade journal (plan, auto-tracked stop / target and excursions on consolidated bars, hit rate and expectancy review by setup, regime and mistake), `ASK` plain-English screens over Sandy's data that show how each question was read. Every figure carries its source and time. |
| **News** | RSS wire from 21 outlets in 5 regions, plus a scrolling headline crawl with BREAKING tags. |
| **Polymarket** | 500 most active open markets, filter by topic or words. |
| **TV wall** | YouTube live news channels, including Bloomberg TV. |

## Using it

- **Open it:** the live link above, or embed it in Notion (`/embed` → paste the link) and drag the block to full height (Notion caps embeds at about 1100 px). One embed is all you need: every other view is a panel you add with `+ PANEL` or the command line.
- **Find anything:** start typing in the command line. Arrow keys move, Enter picks, Esc closes. Type `HELP` for the function directory.
- **Arrange a tab:** drag and resize panels; the layout is saved per tab in your browser. `RESET` restores the tab's default; `LOCK` freezes it (and stays locked after a reload); `UNDO` or Ctrl+Z steps back through the tab's last 30 layout changes, a RESET included; `LAYOUT SAVE name` keeps a named copy.
- **Panel buttons:** on each title bar, ⟳ reloads that panel, ▢ maximizes it over the whole grid (Esc, ▢ again or a double-click on the title bar restores it), ↗ opens it in its own window, × closes it.
- **Whole terminal:** `REFRESH` reloads every panel in the tab; `FULL` goes fullscreen, or opens the terminal in its own browser tab when the page around it (Notion) doesn't allow fullscreen. Each also works typed in the command line.
- **Watchlist / portfolio:** use the search box in the WATCHLIST panel; in EDIT add holdings (security → quantity → average cost).
- **Finnhub key:** kept only in the relay's server-side secrets. The terminal never asks for, stores or sends a key (a key saved by an older version is wiped from the browser).
- **Bloomberg TV stopped?** Bloomberg changes its stream ID. Click **BBG LINK** on the TV wall and paste the current YouTube link.

Settings (layouts, watchlist, keys) live in the browser you use, per site address. They don't sync between devices.

## Repository layout

```
terminal.html        The terminal: command line, screens, panel grid, function → panel map
index.html           Opens the terminal from the bare site address
panels/              Sandy's own panels (built here, use the shared theme)
  news-wire.html       RSS headline wire, 5 regions
  news-ticker.html     Scrolling headline crawl with BREAKING tags
  breaking.html        Breaking prediction markets crawl (PizzINT feed)
  hours.html           Market hours for 13 exchanges
  pizza.html           PizzINT Pentagon Pizza Index (pixel slices + details)
  intel-globe.html     Globe with World events / Weather / Wind tabs
  polymarket.html      Polymarket browser with topic and word filters
  tv-wall.html         YouTube live news grid (incl. Bloomberg TV)
  watchlist.html       Watchlist and portfolio
  earnings.html        EVTS earnings calendar
  help.html            HELP / FL function directory
  des.html             DES company description (quote, profile, fundamentals, Finnhub key figures)
  company.html         Finnhub functions: ANR, EM, SURP, INS, EVT, BETA, EV (fallback), RV, RVC, SPLC, IPOTRA
  sec.html             SEC filings functions: FA, GF, EV, DVD
  feed.html            FEED filings and insider trades timeline
  peers.html           PEER peer comparison
  scr.html             SCRN sector screener
  ern.html             ERN earnings vs implied move
  evt.html             Event edge: EPB, ERAD, XCAL
  etone.html           TONE earnings release and call tone
  calc.html            Calculators: WACC, DDM, OVME, OSA, YAS, TVM, PORT, DUPONT, RATIO
  opt.html             Options: OMON, OMST, HVG, IVS
  ivr.html             IVR IV rank and percentile
  pos.html             Positioning and flow: GEX, FLOW, SI, HDS (docs/POSITIONING.md)
  macro.html           Open data: CRP, MEMB, ECST
  regime.html          REGIME risk-on / risk-off read
  xasset.html          XAST cross-asset monitor
  rotation.html        RRG sector rotation
  fed.html             FED Fed speech tone
  alt.html             Alternative data: ALT, ATTN, CONG, TSA (docs/ALT-DATA.md)
  crowd.html           CROWD crowd psychology (docs/ALT-DATA.md)
  quant.html           Quant tools: VRP, PAIR, FACT, SEAS, RBT
  book.html            BOOK portfolio net Greeks
  alerts.html          ALRT alerts
  brief.html           BRIEF daily briefing
  jrnl.html            JRNL trade journal
  ask.html             ASK questions over Sandy's data
widgets/             TradingView widgets
  w.html               Generic builder: any TradingView widget from settings in the address
  *.html               Fixed widgets used by the screens (chart, heatmap, minis, …)
assets/
  theme.css            Shared fonts, colours and sizes
  functions.js         Function catalogue and Bloomberg command grammar
  symsearch.js         Shared security search (suggestions as you type)
  symbols-extra.json   Curated symbols the US directory lacks (ETFs, FX, crypto, non-US stocks…)
  relay.js             Address of Sandy's relay (Cloudflare Worker), written only here
  sandydata.js         Readers for the files on the data branch
  sandymkt.js          Prices and option chains (Alpaca through the relay)
  sandyvol.js          Implied and realised volatility history
  sandyevt.js          Earnings event maths (report-only implied move, past reactions)
  sandycal.js          Market-structure calendar (expiries, rebalances, lock-ups)
  sandypos.js          Dealer gamma and options flow
  sandyquant.js        Statistics for the quant tools
  sandyregime.js       REGIME signals and rules, shared with BRIEF and JRNL
  sandyfund.js         Finnhub key metrics, profile and peers, cached (PEER, SCRN and others)
  sandyjournal.js      JRNL storage and arithmetic
  sandyask.js          ASK question parser
relay/
  sandy-relay.js       The relay's Worker code (pasted into Cloudflare; keys live there, not here)
docs/                See Documentation below
tests/               Node unit tests and Python + Playwright browser tests (docs/GETTING-STARTED.md#5-tests)
tools/serve.py       Local server for development
.vscode/             VS Code tasks, debug configurations, recommended extensions
CLAUDE.md            Instructions for Claude Code: rules, layout, open items, roadmap
.github/workflows/
  data-feeds.yml       Data job: refreshes the `data` branch about every 10 minutes, around the clock
  positioning-feeds.yml  Positioning job: short interest, fails and 13F on the `data-pos` branch, every 3 hours
  fed-model-check.yml  Temporary: daily check for access to the FOMC-RoBERTa model (removed once FED switches to it)
.github/scripts/     Python run by the jobs: feeds, events, altdata, sentiment (+ textpipe, gdeltgkg, forums),
                     fedtone (+ fomc_model), eartone, positioning, regime_hist
```

The `data` branch holds the generated JSON (PizzINT, Polymarket, symbols, FRED rates and macro, IMF, Damodaran, index members, sector holdings, SEC filings under `edgar/`, events, alternative data under `alt/`, crowd psychology under `sent/`, Fed tone under `fed/`, earnings tone under `earn/`; full list in [How it works](docs/HOW-IT-WORKS.md#4-data-job-githubworkflowsdata-feedsyml)). The `data-pos` branch holds the positioning files. Never edit either by hand: the jobs force-push them as a single commit, so they never grow.

## Documentation

- [Getting started](docs/GETTING-STARTED.md): work on Sandy in VS Code: install, clone, serve locally, run the tests, keys and secrets.
- [How it works](docs/HOW-IT-WORKS.md): architecture, data flow, the scheduled job, storage, known limits.
- [Extending Sandy](docs/EXTENDING.md): step-by-step recipes for new panels, screens, feeds and symbols, plus the testing routine.
- [Functions (design)](docs/FUNCTIONS.md): Bloomberg-style command grammar, function map and build order.
- [Alternative data](docs/ALT-DATA.md): Wikipedia attention (ATTN, ALT), Congress trades (CONG), air travel (TSA) and crowd psychology (CROWD).
- [Positioning and flow](docs/POSITIONING.md): dealer gamma (GEX), unusual options activity (FLOW), short interest (SI), 13F holders (HDS), and their data job.
- [Data sources and policy](docs/DATA-SOURCES.md): which sources Sandy uses, how (public feed, keyed API through the relay, analysis only) and the reliability rules.

## Sources and terms

- Market widgets: [TradingView](https://www.tradingview.com/widget/) free widgets. Their attribution line must stay visible.
- Pizza index and breaking markets: [PizzINT](https://www.pizzint.watch/), read from the site's own data feed (not a published API; it may change).
- Prediction markets: [Polymarket](https://polymarket.com) public Gamma API.
- US symbol list: [Nasdaq Trader symbol directory](https://www.nasdaqtrader.com/trader.aspx?id=symboldirdefs).
- Company data and earnings calendar: [Finnhub](https://finnhub.io) (free plan) through Sandy's relay. Prices and option chains: [Alpaca](https://alpaca.markets) (paper account) through the relay.
- Filings and fundamentals: [SEC EDGAR](https://www.sec.gov/edgar). Rates and macro: [FRED](https://fred.stlouisfed.org), IMF. Fed texts: [federalreserve.gov](https://www.federalreserve.gov).
- Everything else (FINRA, Wikimedia, GDELT, Bluesky, House and Senate disclosures, TSA…) and the terms each is used under: [Data sources and policy](docs/DATA-SOURCES.md).
- Globe: [world-monitor.com](https://world-monitor.com/), [Windy](https://www.windy.com/), [earth.nullschool.net](https://earth.nullschool.net/).
- News: each outlet's public RSS feed, fetched by Sandy's relay from a fixed list (no third-party converter).

For personal and research use. Nothing here is investment advice.
