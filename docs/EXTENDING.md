# Extending Sandy · Terminal

Recipes for the common changes. Read [HOW-IT-WORKS.md](HOW-IT-WORKS.md) first for the big picture.

## Ground rules

- **No build step.** Every page is plain HTML + JS. Keep markup, styles and script in one file per page.
- **Use the shared theme.** Link `assets/theme.css` (`../assets/theme.css` from `panels/`) and use its variables (`--amber`, `--txt`, `--dim`, `--fs-ui`, `--fs-text`, …). Two text sizes only: `--fs-ui` for chrome, `--fs-text` for reading text.
- **Never hard-code the site address.** Use `new URL(".", location.href)` (root pages) or `new URL("../", location.href)` (panels), and build data addresses from `location` like the existing panels do.
- **Wrap browser storage in `try/catch`.** It can be unavailable inside some embeds.
- **Keep third-party attribution visible** (TradingView's line, Regards of Wallstreet's line).

## Add a TradingView widget panel

No new file needed: use the generic builder in `terminal.html`.

```js
// in EXTRAS (addable anywhere) or a screen's list (default position)
{ id: "nvda", title: "NVIDIA", src: mini("NASDAQ:NVDA"), s: [2, 6] }
{ id: "semis", title: "SEMIS", src: W("market-quotes", { symbolsGroups: [{ name: "SEMIS", symbols: [{ name: "NASDAQ:NVDA" }, { name: "NASDAQ:AMD" }] }] }), s: [3, 9] }
```

Any widget from [TradingView's widget catalogue](https://www.tradingview.com/widget-docs/widgets/) works with `W("<widget-name>", { …settings })`. Check the symbol actually renders (see *Testing*): free widgets refuse some exchanges.

## Add your own panel

1. Copy a similar page from `panels/` (e.g. `breaking.html` for a crawl, `polymarket.html` for a list) to `panels/<name>.html`.
2. Keep the head: `<link rel="stylesheet" href="../assets/theme.css">`, then page-specific `<style>`.
3. Register it in `terminal.html`:
   ```js
   { id: "<name>", title: "MY PANEL", src: BASE + "panels/<name>.html", s: [4, 10] }   // in EXTRAS
   ```
   Add `bare: true` for a slim strip without a title bar.
4. It now appears in `+ PANEL` and in the command line (type its id or title). In `+ PANEL` it sits under the FL group of the function that opens it (`FN_OPEN`); a panel no function opens needs a group in `PANEL_INFO`, else it lands under OTHER.

## Add a function

1. Add it to `FUNCTIONS` in `assets/functions.js`: `{ c: "CODE", n: "What it does", g: "GROUP", st: "live", sec: true }` (`sec` if it works on a security; `st: "plan", step: N` while it isn't built). HELP and the command line pick it up automatically.
2. In `terminal.html`, either map it to an existing panel in `FN_OPEN` (`CODE: "panel-id"`), or add a builder to `FN_PANELS`:
   ```js
   CODE: x => ({ title: "CODE <" + x.lb + "> · NAME", src: W("symbol-profile", { symbol: x.s }), s: [4, 10] })   // x = { s, lb } or null
   ```
3. Test the grammar cases in the command line (`NVDA US EQUITY CODE`, `CODE` alone, `SIE GY CODE`) and that the panel survives a reload.

## Add a screen (preset)

In `PRESETS` in `terminal.html`, add an entry. The template builds the whole screen from symbol groups:

```js
SHIPPING: { label: "SHIPPING", lead: "NYSE:ZIM", tech: "NYSE:ZIM", side: ["TVC:UKOIL", "BRENT"],
  groups: [
    { name: "CONTAINER", syms: [["NYSE:ZIM", "ZIM"], ["OMXCOP:MAERSK_B", "Maersk"]] },
    { name: "TANKERS",   syms: [["NYSE:FRO", "Frontline"], ["NYSE:STNG", "Scorpio Tankers"]] }],
  minis: [["NYSE:ZIM", "ZIM"], ["OMXCOP:MAERSK_B", "MAERSK"], ["NYSE:FRO", "FRONTLINE"], ["NYSE:STNG", "SCORPIO"], ["TVC:UKOIL", "BRENT"], ["FX_IDC:USDCNY", "USD/CNY"]],
  slots: { earn: ECO_CAL } }   // optional: replace a template panel
```

- `lead` drives the chart, `tech` the technicals (use a stock or SPDR/Vanguard ETF; Cboe-listed iShares ETFs are refused), `side` one extra mini chart.
- `groups` feed the ticker tape, overview tabs, quotes table and (for US listings) the earnings panel.
- For a fully custom layout use `panels: [ … ]` instead, like `INTEL`.

The screen appears in the selector and the command line automatically. If you change an existing default layout, bump `KEY` (`mt-layout-v4` → `v5`).

## Add a data feed

1. In `.github/workflows/data-feeds.yml`, inside `refresh()`:
   - add a restore line: `[ -s out/<name>.json ] || curl -fsS --max-time 20 "$RAW/<name>.json" -o out/<name>.json || true`
   - fetch with `curl`, check with `jq -e`, trim with `jq` into `out/<name>.json`; on failure `echo "::warning::…"` and keep the old file.
2. In the page, load `../assets/sandybase.js` before your own script, then read the file from the data branch:
   ```js
   const RAW = SandyBase.branch("data");   // works on every address Sandy is served from, and in the tests
   fetch(RAW + "<name>.json?t=" + Math.floor(Date.now() / 60000))
   ```
3. Push: changing the workflow file starts a run immediately. Check Actions → *Refresh data feeds* for warnings.

Use this route for any source that blocks cross-site reads (no CORS) or rate-limits per viewer. Sources that allow browser reads can be fetched directly from the page. RSS feeds go through the relay's fixed list (`/rss/<id>` in relay/sandy-relay.js): add a feed there and in the panel with the same id.

## Add symbols to search

- **US stocks and ETFs** arrive automatically every day.
- **Anything else:** add `["EXCHANGE:TICKER", "Name", "TYPE"]` to `assets/symbols-extra.json` (`TYPE`: `EQ`, `ETF`, `FX`, `CRYPTO`, `CMDTY`, `INDEX`, `RATE`). Use TradingView's exchange prefix and check the symbol renders in a widget.

## Testing and shipping

1. Work on the `preview` branch and push it; `main` (the live site) stays untouched.
2. Load a changed page from the preview branch (e.g. via `raw.githubusercontent.com/<owner>/sandy-terminal/preview/<file>` injected into a test page, or a fork's Pages site) and check it renders.
3. Syntax-check scripts before pushing: extract the `<script>` blocks and run `node --check`.
   For logic, the terminal also runs headless (Chrome + Playwright) from a local server with GridStack stubbed and `symbols.json` taken from the `data` branch; TradingView frames stay blank offline but the command line, panels and layout storage can all be driven.
4. When it works, fast-forward `main` to `preview` and push. GitHub Pages updates in 1–2 minutes and browsers may cache for up to 10; reload Notion afterwards.

## Ideas queued

- Keyboard shortcuts (`/` to focus the command line, screen hotkeys).
- An in-house globe from open data (earthquakes, NASA natural events, cable routes) fed by the data job.
- More screens (shipping, semis, LatAm, CTV/adtech).
