# How Sandy · Terminal works

Sandy is a static website: plain HTML, CSS and JavaScript, no build step, no server. GitHub Pages serves the files from `main`; a scheduled GitHub Action publishes the data that free sources won't let a browser read directly.

```mermaid
flowchart LR
  subgraph GitHub
    main["main branch<br/>HTML · JS · CSS"] -->|GitHub Pages| site["villalobos8.github.io/sandy-terminal"]
    job["Action: data-feeds.yml<br/>every 10 min"] -->|force-push| data["data branch<br/>pizza · breaking · polymarket · symbols · rates<br/>crp · macro · members · edgar/*.json · events"]
  end
  PizzINT --> job
  Polymarket["Polymarket Gamma API"] --> job
  Nasdaq["Nasdaq Trader directory"] --> job
  Open["FRED · IMF · SEC EDGAR · OpenFIGI · Damodaran"] --> job
  site --> browser["Browser / Notion embed"]
  data -->|raw.githubusercontent.com| browser
  TV["TradingView widgets"] --> browser
  RSS["RSS via Sandy's relay (fixed feed list)"] --> browser
  Other["Finnhub and Alpaca (via Sandy's relay) · YouTube · globes"] --> browser
```

Pages never write the data address themselves: `assets/sandybase.js` (loaded first on every page) gives it, and `assets/relay.js` gives the relay's. See the comments at the top of both files for which address is used where.

## 1. The terminal (`terminal.html`)

One page holds the command line, screen selector and a [GridStack](https://gridstackjs.com/) grid. **Every panel is an `<iframe>`** pointing at a page in `panels/` or `widgets/`, so a broken panel never takes down the rest.

Key pieces inside `terminal.html`, in order:

| Name | Role |
|---|---|
| `W(name, settings)` and helpers (`mini`, `tape`, `chart`, `overview`, `quotes`, `techs`, `fxHeat`) | Build a `widgets/w.html` address for any TradingView widget. |
| `DAILY_ONLY` | Exchanges whose free widgets only give daily data: their mini charts use the 12-month view. |
| `EXTRAS` | Panels that can be added on any screen from `+ PANEL`. |
| `MAIN` | The MAIN screen's default layout. |
| `PRESETS` | The sector screens. Most use the template (see below); `INTEL` and `OPTIONS` list their own panels (`panels` may be a function of the tab's security, as on `OPTIONS`; `noTop: true` leaves out the top block). |
| `presetPanels(P)` | The template: ticker tape, chart, overview, technicals, side chart, quotes, news, earnings, six minis. `slots` swaps a template panel. |
| `TOP` | Boxes placed at the top of every screen: hours, breaking markets, news crawl, PizzINT, globe. |
| Tabs (`TABS`, `cur`, `tab()`) | `mt-tabs-v1` = `{ tabs: [{ id, name, base }], cur }`. `base` is a screen (`MAIN`, `DEFENSE`…) or `NEW` (security workspace from `starterPanels`: chart, symbol info, technicals, news, DES). A tab opened from a screen has the screen name as id, so its keys are the pre-tab ones. `switchTab`, `newTab`, `openScreen` (`+ SCREEN`, `BI`), `renameTab`, `closeTab`, `tabCommands` (`TAB …`, `LAYOUT …`). First load with tabs: MAIN plus every screen with a saved layout or link, opened on the last screen shown. |
| `panelsFor(tab)` | Combines `TOP` + the tab's screen + `EXTRAS` (or the starter for `NEW`), shifts the screen below the top block, applies the tab's security. |
| Layout storage | One live layout per tab (`mt-layout-v4` for MAIN, `mt-layout-v4:<TAB ID>`). Only panel ids and positions are stored. Named layouts: `mt-saved:<TAB ID>` = `{ NAME: { nodes, link, at } }` (`layoutSave`, `layoutLoad`, `layoutDel`). |
| Command line | `assets/symsearch.js` for securities, `assets/functions.js` for the Bloomberg grammar (`SandyFn.parse`), plus `functions()` for the suggestion list (command line, function codes, screens, panels, commands). Picking a security calls `linkTo()`; a command calls `runCommand()`. |
| Functions | `FN_OPEN` maps function codes to existing panels (`ECO` → calendar…); `FN_PANELS` builds the panels a function creates (charts, `DES`, the `company.html` and `calc.html` functions…). `fnPanel(id)` rebuilds them from a saved layout. Panels talk to the terminal by `postMessage` (same site only): `{ sandy: "run", cmd }` runs a command (HELP, company pages, OVME → OSA); `{ sandy: "repoint", it }` swaps the sending function panel for the same function on another security, in the same place. |

**Panel definition.** Every panel is one object:

```js
{ id: "news", title: "NEWS WIRE", src: BASE + "panels/news-wire.html", d: [x, y, w, h] }   // d: default position
{ id: "tv",   title: "TV WALL",   src: BASE + "panels/tv-wall.html",   s: [w, h] }         // s: size when added later
{ id: "crawl", …, bare: true }                                                            // bare: slim, no title bar
```

The grid has 12 columns. Row height is set so that 38 rows fill the visible height; anything below scrolls.

**Function panels** have ids of the form `fn|CODE` or `fn|CODE|TRADINGVIEW-SYMBOL|LABEL` (e.g. `fn|GP|XETR:SIE|SIE GY`), so they are saved and restored like any panel without extra storage. `GV` puts up to four symbols in the id, comma-separated, with labels joined by ` vs ` (`fn|GV|NASDAQ:NVDA,NASDAQ:AMD|NVDA US vs AMD US`).

**Linked security (one per tab).** Picking a security in the command line, typing one with a function (`MSFT US EQUITY GP`) or re-pointing a function panel stores `{ s, tk, lb }` under `mt-link:<tab id>` (`lb` is the Bloomberg-style label, e.g. `NVDA US`). `panelsFor` rewrites the tab's `chart`, `tech` and `info` panels, and `followLink` swaps every single-security function panel (`fn|CODE|SYMBOL|LABEL`) for the same function on the new security, in place; `GV` changes its first name and keeps the rest. Screen panels that show a fixed set (quotes, overview, minis, tapes) stay as they are. The `<TICKER> ×` button in the top bar unlinks.

## 2. Panels (`panels/`)

Each panel is a standalone page you can also open on its own. They share `assets/theme.css` (fonts, colours, sizes) and a common header pattern (amber brand chip + buttons).

| Panel | Data | Refresh |
|---|---|---|
| `news-wire.html` | 21 outlets' RSS through Sandy's relay (`/rss/<id>`, fixed list in relay/sandy-relay.js) | 10 min |
| `news-ticker.html` | 8 of those feeds; items under 30 min get BREAKING | 10 min |
| `breaking.html` | `data/breaking.json` | 5 min |
| `hours.html` | Clock only (session times in the file) | 20 s |
| `pizza.html` | `data/pizza.json` | 5 min |
| `intel-globe.html` | Embeds world-monitor.com, Windy, earth.nullschool | n/a |
| `polymarket.html` | `data/polymarket.json` | 5 min |
| `watchlist.html` | TradingView quotes widget (watchlist); Finnhub `/quote` through the relay (portfolio) | 60 s (portfolio) |
| `earnings.html` | `EVTS`: Finnhub `/calendar/earnings` through the relay | 30 min |
| `tv-wall.html` | YouTube live embeds by channel; Bloomberg by video ID (BBG LINK to update) | n/a |
| `company.html` | Finnhub through the relay: recommendation, earnings, earnings calendar, insider transactions, company news, metric, profile2, peers, IPO calendar. One page draws every step-3 function from `#f=CODE&s=SYMBOL&lb=LABEL`; responses cached 30 min per tab (sessionStorage `sandy-fh:*`), at most 3 requests at a time, one retry on 429 | on open |
| `calc.html` | Step-4 calculators from `#f=CODE[&s=SYMBOL&lb=LABEL]`, pure math in the browser. Prefills: Finnhub `quote`, `stock/metric`, `stock/profile2` and `stock/financials-reported` (10-K figures as filed) through the relay, same cache as `company.html`; Treasury curve from `data/rates.json`. Each input shows its source tag (FINNHUB …, 10-K …, FRED DGSxx, ASSUMPTION, INPUT). `CHANGE SECURITY ›` re-points the panel | on open |
| `sec.html` | Step-5 SEC functions from `#f=FA|GF|EV|DVD&s=SYMBOL&lb=LABEL`: `data/edgar/<TICKER>.json` through `assets/sandydata.js`; price from Finnhub `quote` (relay). Not covered: FA shows TradingView's financials widget, EV opens the Finnhub breakdown in `company.html` | on open (files cached 1 h) |
| `opt.html` | Step-5 options functions from `#f=OMON|OMST|HVG&s=SYMBOL&lb=LABEL`: `assets/sandymkt.js` (Alpaca through the relay's `/alpaca/` routes: history cached 6 h, chains 5 min, per tab); rates from `data/rates.json`, dividend yield from Finnhub | on open |
| `regime.html` | `REGIME`; signals, rules and FOMC / ECB dates live in `assets/sandyregime.js`, shared with BRIEF and JRNL so all three give the same verdict | 15 min |
| `macro.html` | `#f=CRP` (`data/crp.json` + IMF figures from `data/macro.json`), `#f=MEMB` (`data/members.json`), `#f=ECST` (`data/macro.json`) | on open |
| `des.html` | TradingView symbol-info, symbol-profile and financials widgets (via `widgets/w.html`); Finnhub `stock/profile2` + `stock/metric` for US listings, cached 30 min per tab | on open |
| `evt.html` | Event edge from `#f=EPB&s=SYMBOL&lb=LABEL`, `#f=ERAD`, `#f=XCAL`: `assets/sandyevt.js` (SEC report dates from `data/edgar/<T>.json`, Finnhub calendar and consensus through the relay, Alpaca consolidated-tape bars and historical option bars, at most 3 Alpaca calls in flight, cached per tab), `assets/sandycal.js` (expiry, rebalance and holiday rules), `data/events.json` (lock-ups) | on open |
| `quant.html` | Quant functions from `#f=VRP|PAIR|FACT|SEAS|RBT&s=SYMBOL[,SYMBOL2]&lb=LABEL`. Prices: Alpaca consolidated (SIP) daily bars from January 2016 (`SandyMkt.history(t, days, { feed: "sip" })`, IEX only as a flagged fallback); VRP adds `SandyVol` (live chain, historical option bars), SEC report dates and Finnhub's next date; FACT reads `data/sectors.json`; RBT reads `data/regime-hist.json`. Statistics in `assets/sandyquant.js` (OLS with Newey-West, ADF / Engle-Granger with MacKinnon p-values, HAR-RV, Yang-Zhang, Welch, Benjamini-Hochberg), tested against statsmodels and scipy. Every view shows a DATA CHECK line when a series has gaps, frozen closes, jumps over 25% or a stale last close | on open |
| `help.html` | `assets/functions.js` (function catalogue, market codes, aliases); clicks run commands in the terminal | n/a |
| `jrnl.html` | `JRNL` trade journal. Storage and arithmetic in `assets/sandyjournal.js` (R multiples, MFE / MAE, first stop or target touch, Wilson interval for hit rate, t interval for expectancy). Quote: Finnhub; path since entry: Alpaca **SIP** daily bars (consolidated, split-adjusted and raw to detect splits) via `SandyMkt.sip`; earnings: Finnhub calendar; context at entry: `SandyRegime.read()`, `SandyVol.rank()`. Arms ALRT price alerts at the stop and target | 60 s |
| `brief.html` | `BRIEF` daily briefing: action list, REGIME verdict and signal changes since the last briefing, market and sector ETFs (SIP bars, move in σ of the last 60 days), your names (WATCH, OSA, JRNL) with earnings, implied move (ATM straddle, two-sided quotes only) and 3-day SEC filings, journal checks, new FRED prints, Treasury yields, next FOMC / ECB | 15 min |
| `ask.html` | `ASK` questions over Sandy's data. `assets/sandyask.js` parses a fixed vocabulary (no language model) and shows what it understood and what it ignored; the page runs the screen cheapest step first: membership (`sectors.json`, `members.json`), Finnhub earnings calendar in 7-day slices, SIP bars, Finnhub metrics, IV rank. Names with missing data are listed, never counted as matches | on ask |
| `feed.html` | `FEED`: `data/filings.json` (EDGAR's latest filings, every ~10 min) and `data/edgar/<T>.json` (filing history); insider trades from Finnhub Form 4s (relay) | 10 min |
| `peers.html` | `PEER`: Finnhub peers and key metrics (`assets/sandyfund.js`), price chart from Alpaca; group edits kept per company in the browser | on open |
| `scr.html` | `SCRN`: sector holdings from `data/sectors.json` (Select Sector SPDR N-PORT), Finnhub key metrics (cached 12 h), 30-day ATM IV from Alpaca quotes on demand | on open |
| `ern.html` | `ERN`: SEC 8-K Item 2.02 report dates, Finnhub EPS vs consensus, stock move, ATM straddle implied move (Alpaca historical option bars from Feb 2024, live chain for the coming report) | on open |
| `ivr.html` | `IVR`: ATM IV nearest 30 days from the live chain; one-year history from `assets/sandyvol.js` | on open |
| `xasset.html` | `XAST`: Alpaca ETF bars and trades (relay), Treasury yields from `data/macro.json` + `data/rates.json`, ECB rates via Frankfurter, Alpaca crypto | 2 min |
| `rotation.html` | `RRG`: 11 Select Sector SPDR ETFs against SPY (Alpaca bars), Sandy's open approximation of relative rotation | on open |
| `pos.html` | `GEX`, `FLOW` from the live chain (`assets/sandypos.js`); `SI`, `HDS` from the `data-pos` branch. See [POSITIONING.md](POSITIONING.md) | on open |
| `alt.html` | `ALT`, `ATTN`, `CONG`, `TSA` from `data/alt/*.json` (`.github/scripts/altdata.py`). See [ALT-DATA.md](ALT-DATA.md) | on open |
| `crowd.html` | `CROWD` from `data/sent/*.json` (`.github/scripts/sentiment.py`). See [ALT-DATA.md](ALT-DATA.md#4-crowd-psychology-crowd) | on open |
| `fed.html` | `FED` from `data/fed/*.json` (`.github/scripts/fedtone.py`): Fed texts scored hawkish / dovish, rule-based until the FOMC-RoBERTa model is switched on | on open |
| `etone.html` | `TONE` from `data/earn/*.json` (`.github/scripts/eartone.py`): SEC earnings releases and filed call remarks scored with FinBERT | on open |
| `book.html` | `BOOK`: holdings (WATCHLIST) and OSA option lines repriced from the live chain, Black-Scholes-Merton Greeks, beta from Finnhub | on open |
| `alerts.html` | `ALRT`: alerts kept in `mt-alerts-v1`, checked in the browser every minute while Sandy is open (one ALRT panel leads) | 1 min |

**Addresses are worked out from the page's own location**, never hard-coded: `BASE` is the site root and the data address is built from the host and first path segment. Renaming the repository or forking it therefore breaks nothing.

## 3. TradingView widgets (`widgets/`)

`widgets/w.html` builds **any** TradingView widget from settings after `#` in its address:

```
widgets/w.html#{"w":"mini-symbol-overview","c":{"symbol":"NASDAQ:NVDA","dateRange":"1M"}}   (URL-encoded)
```

`w` is the widget name from TradingView's embed code (`embed-widget-<name>.js`); `c` is its settings. Defaults (dark theme, full size) are added automatically, and the required "Track all markets on TradingView" attribution line is appended. The other files in `widgets/` are fixed widgets used by the MAIN screen; new work should use `w.html`.

## 4. Data job (`.github/workflows/data-feeds.yml`)

GitHub fires frequent schedules only about once a day, so each run **refreshes every 10 minutes for about 5h20**, then its last step starts the next run (`workflow_dispatch`, which `GITHUB_TOKEN` is allowed to trigger; the workflow has `actions: write` for it). The chain therefore runs around the clock. The hourly cron is only a backup that restarts the chain if a handover is ever lost; a new run replaces the running one. The job also runs whenever the workflow or `feeds.py` changes, or on demand (Actions → Refresh data feeds → Run workflow).

Each round:
1. Keeps the previous files (restored from the `data` branch when missing), so a failed source never blanks a panel.
2. Fetches PizzINT dashboard and breaking markets, Polymarket's 500 most active events (gzip required), the FRED yield curve hourly, and once a day the Nasdaq Trader symbol directory.
   Then runs `.github/scripts/feeds.py` (Python; the workflow checks out the repo and installs `openpyxl`): Damodaran country risk premiums (daily check), FRED macro series (6-hourly) and IMF World Economic Outlook (daily), index members from ETF N-PORT filings (daily, only when a new filing appears; OpenFIGI maps ISINs to tickers, cached in `figi-cache.json`), and SEC company facts for about 140 companies a round until each is less than a day old.
3. Trims each to a small JSON file with `jq`.
4. Force-pushes the files as a single commit to `data` (the branch never grows). The run first clones the last `data` commit so the many `edgar/` files carry over.

Failures show as **warnings** on the run page (with the HTTP status) and keep the previous data.

| File | Main fields |
|---|---|
| `pizza.json` | `defcon_level`, `overall_index`, `defcon_details`, `places[]` (`name`, `percentage_of_usual`, `current_popularity`, `is_spike`, `is_closed_now`, `spark[]`, `baseline`) |
| `breaking.json` | `markets[]` (`title`, `slug`, `market_slug`, `start`, `last`, `vol`, `places[]`) |
| `polymarket.json` | `events[]` (`title`, `slug`, `tags[]`, `volume24hr`, `volume`, `endDate`, `markets[]` with `q`, `outcomes[]`, `prices[]`) |
| `symbols.json` | `date`, `rows[]` as `[TradingView symbol, name, "EQ"|"ETF"]` |
| `rates.json` | `fetched_at`, `source`, `series` keyed by FRED id (`DGS1MO` … `DGS30`, `DFF`, `T10Y2Y`), each the 5 latest `{d, v}` observations. Hourly; needs the `FRED_API_KEY` secret |
| `crp.json` | `updated`, `mature_erp`, `us_erp`, `rel_vol`, `countries[]` (`c` country, `reg`, `rt` Moody's rating, `ds` default spread, `crp`, `erp`, `cds`, `crp_cds`, `erp_cds`, `gdp`, `tax`), decimals (0.0423 = 4.23%) |
| `macro.json` | `fred.series[id]` (`n` name, `g` group, `f` frequency, `u` "% y/y" when computed from levels, `obs[]` as `[date, value]`); `imf` (`years`, `labels`, `countries` code → name, `values[indicator][country]` one value per year) |
| `members.json` | `indices.SPX|NDX|SX5E|DAX` (`n`, `etf`, `acc` N-PORT accession, `asof`, `filed`, `count`, `m[]` as `[ticker, exchange code, name, weight %, ISIN, country]`) |
| `edgar/<TICKER>.json` | `t`, `cik`, `name`, `fetched_at`, `docs[end]` = `[accession, filed, form]`, `f[LINE]` = `{u, y: [[end, value]…], q: […], i: […]}` for about 40 standard lines (Revenue, NetIncome, Assets, Cash, LTDebtNoncurrent, DPS…; list in `feeds.py`), `er` = earnings releases `[[date, amc|bmo|dmh]…]` from 8-K Item 2.02 filings (SURP falls back to these when Finnhub's free calendar has no past dates). Needs the `SEC_CONTACT` secret |
| `regime-hist.json` | `fetched_at`, `series[ID]` (`n`, `pit` true when first releases, `lag`, `obs[]` as `[date, value, first public date]`) for the FRED series behind REGIME, from 2015-06 (ALFRED `output_type=4`), daily; script `.github/scripts/regime_hist.py`. Needs `FRED_API_KEY` |
| `feeds-status.json` | `fetched_at`, `sec_contact_set`, `warnings[]` from the last round of `feeds.py` (contact address masked) |
| `edgar/index.json` | `covered[]` tickers and `companies[t].at` (last fetch) |
| `filings.json` | EDGAR's latest filings stream (last 14 days, 8-K items decoded), read by `FEED` and `BRIEF` |
| `sectors.json` | Holdings of the 11 Select Sector SPDR ETFs from their N-PORT filings (`SCRN`, `ASK`, `FACT`) |
| `figi-cache.json` | OpenFIGI ISIN → ticker lookups, kept between rounds so the job doesn't ask again |
| `events.json`, `erhist.json` | `.github/scripts/events.py`: IPO lock-ups read from 424B4 prospectuses (`XCAL`); each company's earnings report history with acceptance times and accessions (`ERN`, `EPB`, `ERAD`, `TONE`) |
| `alt/` | Wikipedia attention, Congress trades, TSA numbers (`altdata.py`); fields in [ALT-DATA.md](ALT-DATA.md) |
| `sent/` | Crowd psychology per stock and for the market (`sentiment.py` with `textpipe.py`, `gdeltgkg.py`, `forums.py`) |
| `fed/` | `fed.json` (scored texts), `d/` per text, `state.json` (`fedtone.py`) |
| `earn/` | `tone.json`, `d/<T>.json` per company, `state.json` (`eartone.py`) |

## 5. Security search (`assets/symsearch.js`)

Loads `assets/symbols-extra.json` (curated) and `data/symbols.json` (≈12,000 US listings), de-duplicates US tickers across exchanges, and ranks matches: exact ticker → ticker prefix → name words. `SymSearch.attach(input, { onPick, extra, filter })` adds the dropdown to any input. The terminal also adds every preset symbol.

## 6. Browser storage

Everything personal stays in the browser (per site address, per browser; Notion embeds get their own copy).

| Key | Contents |
|---|---|
| `mt-tabs-v1` | Tabs (id, name, base screen) and the current tab |
| `mt-layout-v4`, `mt-layout-v4:<TAB ID>` | Live layout per tab (ids and positions); screen tabs use the screen name as id |
| `mt-saved:<TAB ID>` | Named layouts of that tab |
| `mt-link:<TAB ID>` | The tab's security |
| `mt-lock` | LOCK on or off (whole terminal) |
| `mt-undo` (sessionStorage) | UNDO history: per tab, the last 30 layouts `{ n: nodes, l: link }` as JSON; kept for the browser tab's session, so a reload keeps it |
| `mt-preset` | Last screen before tabs (read once, to open the right tab) |
| `mt-watch-v1` | Watchlist and holdings |
| `mt-finnhub-key` | Retired (Dec 2026): wiped on load; Finnhub goes through the relay only |
| `mt-poly-v1` | Polymarket filter, topic and sort |
| `mt-help-live` | HELP panel's LIVE ONLY toggle |
| `mt-globe` | Selected globe tab |
| `mt-osa-v1` | OSA option positions and scenario horizon |
| `mt-port-calc-v1` | PORT holdings (weights, betas, volatilities, expected returns) |
| `mt-yas-v1`, `mt-tvm-v1` | Last YAS bond and TVM worksheets |
| `mt-omon-w`, `mt-omst-sort`, `mt-beta-mode` | OMON strike range, OMST sort, BETA regression window |
| `mt-sec-kind`, `mt-fa-tab`, `mt-gf-line` | FA / GF: annual or quarterly, statement tab, charted line |
| `mt-crp-sort`, `mt-crp-reg`, `mt-memb-ix`, `mt-memb-sort`, `mt-ecst-tab`, `mt-ecst-ind`, `mt-ecst-sort` | CRP, MEMB and ECST choices |
| `tv-bbg-video` | Current Bloomberg TV video ID |
| `mt-journal-v1` | JRNL trades `{ v, acct, trades: [...], exportedAt }` (shape in `assets/sandyjournal.js`). Browser only: JRNL › EXPORT writes a JSON (and a CSV of closed trades) to keep |
| `mt-journal-enc-v1` | JRNL trades when a password is set (JRNL › PASSWORD): only this encrypted copy is kept, `{ v, kdf: "PBKDF2-SHA256", iter: 600000, salt, iv, ct }`, AES-256-GCM. The key is derived from the password and never stored; open Sandy panels share it in memory (BroadcastChannel) until LOCK or the tab closes. Exports are encrypted with the same password. No reset: a forgotten password loses the journal. |
| `mt-jrnl-tab` | JRNL's last tab |
| `mt-brief-v1` | BRIEF snapshots per day (regime read and signal scores, last FRED observation dates), last ten days: the base for "since the last briefing" |
| `mt-ask-hist` | ASK's last twelve questions |

Bump `KEY` in `terminal.html` (e.g. `mt-layout-v5`) whenever default layouts change, so old saved layouts don't hide new panels.

## 7. Known limits

- **TradingView free widgets** refuse some symbols ("Permission denied"): London, Tokyo, Hong Kong, Korea, Taiwan and India listings; `TVC:VIX`, `TVC:US10Y`, `TVC:DXY`, `TVC:CAC40`, `TVC:SX5E`; Cboe-listed iShares ETFs in the technicals widget (e.g. `ITA`). European exchanges give daily data only. Working alternatives: `CAPITALCOM:VIX`, `CAPITALCOM:DXY`, `FRED:DGS10` (12M range), US listings/ADRs.
- **Can't be embedded** (the sites forbid it): PizzINT Polyglobe, worldmonitor.app, Bloomberg TV's channel-wide live link, Sky News, the submarine cable map, Liveuamap, GDACS. They open in a new tab instead.
- **Polymarket** is blocked in France: the data still arrives (fetched from the US), but polymarket.com links may not open there.
- **Notion** caps embed height at about 1100 px and caches a failed embed per page; use a fresh URL if a block shows "Click to view content".
- **RSS**: CNN's feed is frozen, Reuters has none, Google News rate-limits shared fetchers.
- **Market hours** ignore public holidays.
