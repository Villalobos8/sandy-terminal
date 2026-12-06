# Positioning and flow

Four functions that show how other people are positioned in a stock, and one screen that puts them together.

| Function | What it answers | Data | Freshness |
|---|---|---|---|
| `GEX` | Where dealer hedging damps or speeds up moves: net gamma, the gamma flip, call and put walls | Option chain and open interest (Alpaca, via the relay) | Quotes 15 min delayed, open interest as of the previous close |
| `FLOW` | Which option contracts traded far above normal in the session, and whether that money stayed | Same chain, daily bars, historical option bars | Trades 15 min delayed |
| `SI` | How crowded the short side is, and whether fails are piling up | FINRA short interest and Reg SHO short-sale volume, SEC fails-to-deliver | Short interest twice a month (about a week after settlement), short volume daily, fails twice a month (about two weeks late) |
| `HDS` | Which institutions own it and whether they are crowding in or leaving | SEC Form 13F-HR filings | Quarterly, up to 45 days after quarter end |

Type `SPY US EQUITY GEX`, `NVDA US EQUITY FLOW`, `GME US EQUITY SI`, `AAPL US EQUITY HDS`, or open `+ SCREEN → POSITIONING` (GEX, chart, FLOW, SI, HDS and OMON on one underlying; SPY until you type one).

Code: [`assets/sandypos.js`](../assets/sandypos.js) (GEX and flow maths, unit-tested), [`panels/pos.html`](../panels/pos.html) (the four views), [`.github/scripts/positioning.py`](../.github/scripts/positioning.py) and [`.github/workflows/positioning-feeds.yml`](../.github/workflows/positioning-feeds.yml) (the job that publishes SI and HDS data on the `data-pos` branch).

## GEX: dealer gamma exposure

**What it is.** When dealers have sold options, they hedge with the stock. Gamma is how much that hedge has to change when the price moves. GEX adds it up over every listed contract: the dollars of stock dealers must buy or sell for a 1% move.

**Method.**
1. Load the whole chain: every expiry, strikes from 0 to 2× spot (SPY about 11,000 contracts, 2–3 seconds).
2. Forward per expiry from put-call parity (median of the three strikes where call and put mids are closest, as in Cboe's VIX method). Spot is the nearest expiries' forwards discounted back, so a stale stock print does not shift anything.
3. IV per strike from the out-of-the-money option's mid, solved by Sandy with Black-76 on that forward (not the feed's own IV, which uses a stale spot). Near the money (within 5%) the in-the-money side stands in when the OTM side has no quote. Strikes with no usable quote borrow their neighbours' IV; the share of open interest priced from its own quote is shown.
4. Γ = e^(−rT)·(F/S)·φ(d1)/(S·σ·√T); GEX of a contract = Γ × open interest × 100 × S² × 1%.
5. Sign: calls +, puts −. This is the usual public convention (customers sell calls and buy puts, so dealers are long calls and short puts). **It is an assumption**: free data does not show who holds what. The `UNSIGNED` view drops it and only shows where gamma sits.
6. Profile: every contract re-priced at spot levels ±15% with its IV held (sticky strike). The **flip** is where the profile crosses zero; it is marked weak when the profile stays within 5% of total gamma for 2% either side, because then a small change in positions moves it a lot.
7. **Call wall**: strike at or above spot with the most call gamma. **Put wall**: at or below spot with the most put gamma. **Biggest strike**: most gamma overall (pin candidate into expiry). **Next expiry**: share of gamma that disappears at the next expiry.

**How to use it.** Long gamma (positive): dealers sell rallies and buy dips, so ranges and pins are more likely; fade moves toward the walls. Short gamma (negative): hedging chases the move, so breaks run further; respect momentum, especially below the flip. Levels weaken after the expiry that holds much of the gamma.

**Limits.** Open interest is the previous close's (OCC publishes it the next morning), so intraday opening and closing is not seen. Index options (SPX, NDX) are not in the feed: SPY and QQQ are the proxy. American exercise and dividends are ignored for gamma (small for the strikes that matter). Warnings appear on the panel when open interest is more than 4 days older than the session, when less than 70% of listed open interest is in the window, or when less than 80% has its own quote.

## FLOW: unusual options activity

**What counts as unusual** (all of these):
- volume in the session above the open interest at the previous close (it cannot all be existing holders closing),
- at least 3× the contract's own 20-session average daily volume, when that history is loaded (the 100 contracts with the most premium; days without trades count as zero),
- not deep in the money (|delta| ≥ 0.9 trades are mostly stock replacement, dividend capture or financing, and look huge in premium).

Premium = volume × volume-weighted price × 100. Delta-adjusted dollars = delta × volume × 100 × spot. Size per trade = volume / number of trades (large = blocks).

**Checks built in.** A contract's volume only counts if its daily bar is from the session (a contract that has not traded keeps an old bar, which would otherwise read as today's volume). On 5 Dec 2026, the NVDA 11 Dec 2026 chain (32 contracts near the money) matched a second public source: open interest identical, volume within 0.02%.

**Did the money stay?** Free data has no trade-by-trade side, so a big call print can be a buyer, a seller or one leg of a spread. FLOW remembers the contracts it flagged (in your browser) and, once the next open interest is published, shows how much of the volume stayed open: near 100% means opened and held, near 0 means day trades or closing.

## SI: short interest, short volume, fails

- **Short interest** (FINRA Rule 4560): shares short at broker-dealers on each settlement date, twice a month, one year kept. Shown as % of shares outstanding (SEC cover page: free float is not in free data, so % of float is higher), days to cover (FINRA's, short interest / average daily volume), change against the previous count and 1-year rank. Revised figures (FINRA revision flag) replace the earlier ones.
- **Off-exchange short-sale volume** (FINRA Reg SHO daily file): share of off-exchange volume marked short, last 60 days. It is **not** short interest: most of it is market makers selling short to fill buyers. Around 40–50% is normal; watch changes against the stock's own average.
- **Fails-to-deliver** (SEC): shares not delivered on settlement date, about three months kept. The panel flags a run of settlement days meeting the Reg SHO threshold-list size test (≥10,000 shares and ≥0.5% of shares outstanding).
- **Universe ranking**: every covered stock (S&P 500, Nasdaq-100, screen stocks) by short interest % of shares outstanding, days to cover, change, or largest fails. Click a row to open it.
- **Share counts are checked**: % of shares outstanding is left blank when the SEC cover-page count is more than 15 months old, a placeholder, or covers only one class of a multi-class company (FOX/FOXA, GOOG/GOOGL, BRK, NWS); the ranking also leaves out anything over 100% (ETF creations, not crowding). Each run compares the parsed FINRA file with FINRA's own query API for AAPL and NVDA and warns on any difference.
- **Not available free**: borrow fee, utilisation, shares available to borrow. Not shown rather than guessed.

## HDS: 13F holders and crowding

Every manager with over $100M in US equities files Form 13F-HR each quarter, up to 45 days after quarter end. The job reads every information table from EDGAR for the last two quarters whose deadline has passed and keeps the covered stocks (CUSIPs from the S&P 500 and Nasdaq-100 ETF holdings already used for `MEMB`).

- Shares only (`SH`): put and call rows and principal amounts are left out.
- Amendments: a restatement replaces the original; a "new holdings" amendment is added to it.
- **Same-manager changes**: holders and shares are compared only across managers read in both quarters, so a late or missing filing never shows up as selling. New and closed positions come from the same set.
- Top holders, biggest buyers and sellers by shares, and a universe ranking of crowding in and out (at least 50 holders).
- A stock whose holder count moves by more than half among the same managers is flagged and left out of the ranking: that is a CUSIP change (merger, spin-off, new holding company, as XOM in 2026) or a new listing, not trading.
- While a quarter is still being read (the first run reads about 9,000 filings per quarter over two or three runs), the panel says so.

**Limits.** Quarter-end snapshot, up to 45 days late. Long positions only. Parents and subsidiaries can both report the same shares, so 13F totals can exceed shares outstanding.

## Data job (data-pos branch)

`positioning-feeds.yml` runs every 3 hours (GitHub may fire less often), separate from the 10-minute data job so neither overwrites the other's branch. It reads `members.json` and `edgar/*.json` from the `data` branch for the universe, CUSIPs and shares outstanding, and publishes:

- `short.json`: per ticker `si` [settlement, short shares, avg daily volume, days to cover, revised, split], `sv` [date, short volume, total volume], `ftd` [settlement, fails, price], `so` shares outstanding.
- `own13f.json`: per ticker `q`/`p` [holders, shares, value] now and last quarter, `same` [holders now, holders before, shares now, shares before, new, closed] over managers read in both, `top`, `buy`, `sell` [manager, CIK, shares, change].
- `13f/<quarter end>.json.gz`: working file of one quarter (filers and holdings in covered CUSIPs), so each run reads only new filings.
- `pos-status.json`: the run's warnings.

Licences: SEC data is public domain. FINRA's terms for equity data allow non-commercial redistribution free of charge with FINRA named as owner and source; the SI panel carries that line. Option data (Alpaca) stays browser-only, never published by a job (Tier B).

## Tests

`sandy-terminal-tests/pos.test.js` (17 unit checks: gamma against a finite difference, parity spot, IV recovery, walls, flip, coverage, flow session filter, premium) and `sandy-terminal-tests/ui_pos.py` (headless Chrome with a mocked relay and data-pos files: every view, controls, the POSITIONING screen and command-line wiring).
