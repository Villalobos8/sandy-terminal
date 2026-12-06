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
| **Screens (presets)** | MAIN, OPTIONS, MACRO, SECTORS, PEERS, STOCK, RISK, ALT DATA, POSITIONING, INTEL, Industrial manufacturing, Commodities, FX, Defense, Energy, Mining, Quantum, Cryptography, AI. Each opens in its own tab. MACRO is the top-down macro desk: regime read (`REGIME`), cross-asset monitor (`XAST`), economic calendar with actual vs consensus, `ECST`. SECTORS is the next level down: sector rotation (`RRG`), S&P heatmap by sector, breadth (`BRDTH`), screener. PEERS compares the tab's company with its competitors (`PEER`) and screens its sector (`SCRN`). STOCK is one company: earnings against the implied move (`ERN`), SEC filings and insider trades (`FEED`), description, analysts, events. RISK is trade and risk: the book's net Greeks and beta-weighted delta (`BOOK`), alerts (`ALRT`), IV rank and percentile of the tab's security (`IVR`), option scenarios, chain and volatility. ALT DATA is alternative data: stocks ranked by abnormal Wikipedia attention (`ATTN`), the tab's stock with what its past attention spikes did next and its Congress trades (`ALT`), Congress trades and clusters (`CONG`), air-travel demand (`TSA`), and the crowd's psychology on the tab's stock or the market (`CROWD`: attention, tone, bull/bear, emotion, narratives, cycle). POSITIONING is how others are positioned in one underlying: dealer gamma and its levels (`GEX`), unusual options activity (`FLOW`), short interest, short volume and fails (`SI`), 13F holders and crowding (`HDS`). OPTIONS is an options desk on the tab's security (NVDA until you type one): chart, quote, OMON chain with IV smile and expected move, HVG implied vs realised volatility, IVS volatility surface, OVME pricer and Greeks, OMST most active contracts, OSA strategy P&L, EVT and SURP earnings dates and surprises, economic calendar, VIX, news, technicals. |
| **Panels** | Every box can be dragged by its title bar, resized from its corner, reloaded (⟳), maximized (▢), popped out into its own window (↗), closed with `×`, and re-added from `+ PANEL` or the command line. CLEAR (click twice) empties the tab; UNDO brings the panels back, RESET restores its default layout. `+ PANEL` is laid out like FL: type to filter, ↑ ↓ and Enter to add, panels grouped by FL group with this tab's own panels first and the ones already open marked ON SCREEN. |
| **Controls** (top bar) | `UNDO` (Ctrl+Z), `LOCK` (remembered), `RESET`, `REFRESH` (every panel in the tab), `FULL` (fullscreen or own tab). |
| **Top of every screen** | Market hours (13 exchanges), breaking prediction markets, news crawl, PizzINT Pentagon Pizza Index, globe (world events / weather / wind). |
| **Calculators** | `WACC`, `DDM`, `OVME` (Black-Scholes-Merton and Greeks), `OSA` (option book scenarios), `YAS` (bond yield, duration, spread to Treasuries), `TVM`, `PORT`, `DUPONT`, `RATIO`. Prefilled from Finnhub, SEC 10-K figures and the FRED Treasury curve; every input stays editable and says where its number came from. |
| **Watchlist & portfolio** | Search-driven; starts empty. Optional free Finnhub key gives live P&L. |
| **Earnings** | Free embed (no key) or a detailed table with a Finnhub key. |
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
- **Optional live prices:** paste a free key from finnhub.io/register in WATCHLIST › EDIT. It stays in your browser only.
- **Bloomberg TV stopped?** Bloomberg changes its stream ID. Click **BBG LINK** on the TV wall and paste the current YouTube link.

Settings (layouts, watchlist, keys) live in the browser you use, per site address. They don't sync between devices.

## Repository layout

```
terminal.html        The terminal: command line, screens, panel grid
index.html           Opens the terminal from the bare site address
panels/              Sandy's own panels (built here, use the shared theme)
  news-wire.html       RSS headline wire, 5 regions
  news-ticker.html     Scrolling headline crawl with BREAKING tags
  breaking.html        Breaking prediction markets crawl (PizzINT feed)
  hours.html           Market hours for 13 exchanges
  pizza.html           PizzINT Pentagon Pizza Index (pixel slices + details)
  intel-globe.html     Globe with World events / Weather / Wind tabs
  polymarket.html      Polymarket browser with topic and word filters
  watchlist.html       Watchlist and portfolio
  earnings.html        Earnings calendar
  company.html         Finnhub functions: ANR, EM, SURP, INS, EVT, BETA, EV, RV, RVC, SPLC, IPOTRA
  calc.html            Calculators: WACC, DDM, OVME, OSA, YAS, TVM, PORT, DUPONT, RATIO
  des.html             DES company description (quote, profile, fundamentals, Finnhub key figures)
  tv-wall.html         YouTube live news grid (incl. Bloomberg TV)
  help.html            HELP / FL function directory
  brief.html           BRIEF daily briefing
  jrnl.html            JRNL trade journal
  ask.html             ASK questions over Sandy's data
  pos.html             Positioning and flow: GEX, FLOW, SI, HDS (docs/POSITIONING.md)
widgets/             TradingView widgets
  w.html               Generic builder: any TradingView widget from settings in the address
  *.html               Fixed widgets used by the MAIN screen (chart, heatmap, minis, …)
assets/
  theme.css            Shared fonts, colours and sizes
  symsearch.js         Shared security search (suggestions as you type)
  relay.js             Address of Sandy's relay (Cloudflare Worker), written only here
  functions.js         Function catalogue and Bloomberg command grammar
  symbols-extra.json   Curated symbols the US directory lacks (ETFs, FX, crypto, non-US stocks…)
docs/
  HOW-IT-WORKS.md      Architecture, data flow, storage, limits
  EXTENDING.md         How to add panels, screens, data feeds and symbols
  FUNCTIONS.md         Bloomberg-style functions: design and build order
  DATA-SOURCES.md      Data sources, licensing tiers and reliability rules
.github/workflows/
  data-feeds.yml       Scheduled job that publishes the data feeds on the `data` branch
```

The `data` branch holds the generated JSON (PizzINT, Polymarket, symbols, FRED rates and macro, IMF, Damodaran, index members, SEC filings under `edgar/`; full list in [How it works](docs/HOW-IT-WORKS.md#4-data-job-githubworkflowsdata-feedsyml)). Never edit it by hand; the job replaces it every 10 minutes, around the clock (each run hands over to the next).

## Documentation

- [How it works](docs/HOW-IT-WORKS.md): architecture, data flow, the scheduled job, storage, known limits.
- [Extending Sandy](docs/EXTENDING.md): step-by-step recipes for new panels, screens, feeds and symbols, plus the testing routine.
- [Functions (design)](docs/FUNCTIONS.md): Bloomberg-style command grammar, function map and build order.
- [Positioning and flow](docs/POSITIONING.md): dealer gamma (GEX), unusual options activity (FLOW), short interest (SI), 13F holders (HDS), and their data job.
- [Data sources and policy](docs/DATA-SOURCES.md): which sources Sandy uses, how (public feed, personal key, analysis only) and the reliability rules.

## Sources and terms

- Market widgets: [TradingView](https://www.tradingview.com/widget/) free widgets. Their attribution line must stay visible.
- Pizza index and breaking markets: [PizzINT](https://www.pizzint.watch/), read from the site's own data feed (not a published API; it may change).
- Prediction markets: [Polymarket](https://polymarket.com) public Gamma API.
- US symbol list: [Nasdaq Trader symbol directory](https://www.nasdaqtrader.com/trader.aspx?id=symboldirdefs).
- Earnings (no key): [Regards of Wallstreet](https://www.regardsofwallstreet.com/tools/embed) embed, CC BY 4.0. With a key: [Finnhub](https://finnhub.io).
- Globe: [world-monitor.com](https://world-monitor.com/), [Windy](https://www.windy.com/), [earth.nullschool.net](https://earth.nullschool.net/).
- News: each outlet's public RSS feed, via rss2json / allorigins.

For personal and research use. Nothing here is investment advice.
