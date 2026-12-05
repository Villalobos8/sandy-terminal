# Alternative data

Sandy's alternative-data edge: signals that don't come from prices or company filings, taken only from **official or primary sources** that GitHub's servers can read every day, each one checked, dated and linked to its source. Anything that could not be made trustworthy was left out (see the end).

Data job: [`.github/scripts/altdata.py`](../.github/scripts/altdata.py), run every round by *Refresh data feeds*, files under `alt/` on the `data` branch. Page: [`panels/alt.html`](../panels/alt.html). Functions: `ALT` (one stock), `ATTN`, `CONG`, `TSA`; all four on the **ALT DATA** screen.

## 1. Abnormal attention (Wikipedia page views)

**What it says.** When far more people than usual read a company's Wikipedia article, something about the company has reached the wider public: news, a product, a scandal, a squeeze. Research on investor attention (Google search volume in Da, Engelberg and Gao, 2011; Wikipedia views in later work) finds that attention spikes come with larger moves and heavier trading in the following days. Sandy does not assume a direction: for each stock it shows what *that stock* did after its own past spikes.

**Source.** [Wikimedia pageviews API](https://wikimedia.org/api/rest_v1/) (CC0, no key), English Wikipedia, `user` agent only (Wikimedia removes known bots and spiders). Daily, UTC days; a day is published a few hours after it ends, before the US open of the next session.

**Which article.** Ticker → article through Wikidata (CC0), in this order: (1) the Wikidata item carrying the company's **SEC CIK** (the same CIK the EDGAR files use); (2) if two items share the CIK, the one also listed on NYSE or Nasdaq under the ticker; (3) if no item has the CIK, the item listed under the ticker that carries no other CIK; (4) a short hand-checked list for large companies Wikidata can't tie (ExxonMobil, BlackRock, PayPal…). A company that fits none is listed as unmatched, never guessed. ETFs are excluded.

**The numbers.**
- *Z-score*: `(ln(1 + views) − median) / (1.4826 · MAD + 0.05)` against days −60 to −8 of the same article. Logs and median/MAD keep one past spike from hiding the next; skipping the last week keeps a multi-day story from raising its own baseline.
- *Confirmed*: desktop and mobile (all − desktop) each have z ≥ 2.5. A real news spike shows on both; automated traffic that slips past Wikimedia's filters usually shows on one.
- *Spike* (scanner and event study): z ≥ 3, confirmed, at least 1.5× a normal day; events at least 10 days apart.
- *Flags*: **low traffic** (normal day under 100 views), **one channel only**, **history break** (level jumped 8× between the first and last 90 days: the article was probably renamed, so its past views are under another title). Flagged rows are hidden in `ATTN` unless *SHOW FLAGGED* is ticked.

**Event study (`ALT`).** For each confirmed spike of the last year: entry at the **next session's open** (the day's views are only known after the UTC day ends, so there is no look-ahead), that session's open-to-close move against the median of the 60 sessions before, and the 5-session return against SPY. Prices: Alpaca consolidated daily bars (SIP, official opens and closes) through Sandy's relay, in the browser. With fewer than 5 events the panel says it is a description of the past, not a tested edge.

**Checked on 5 Dec 2026.** 531 of 537 covered stocks mapped and fetched, 0 fetch errors; unmatched: ARQQ, FDXF, LAES, QBTS, QUBT. The event study was recomputed independently in Python from the same files and matched to the decimal.

## 2. Congress trades (STOCK Act)

**What it says.** Members of Congress and their families must disclose stock trades within 45 days. Studies since the STOCK Act find little edge in the average member's trades; what is worth watching is **several members trading the same stock**, large amounts and trades the member chose (not a manager). Sandy shows clusters first and leaves managed-account trades out of them by default.

**Sources.** Every periodic transaction report of the current and previous year, read from the official filings:
- House: the Clerk's yearly index (`disclosures-clerk.house.gov/public_disc/financial-pdfs/<year>FD.zip`) and each report's PDF. Electronically filed reports are parsed line by line; **paper filings are scanned images** and are listed, not parsed.
- Senate: the eFD search (`efdsearch.senate.gov`), whose electronic reports are HTML tables. The site asks every visitor to confirm the prohibited uses; the job does so on each visit.

**Checks.** Each House report's parsed lines are counted against the asset-type tags in it: a report with fewer lines than tags is marked *partial* and listed under `CONG › UNREAD` with paper filings, so missing trades are visible. Tickers are checked against the US listings directory; a ticker that is not a current listing is kept but marked `*`. Every row links to its filing. On 5 Dec 2026: 670 reports, 5,400 trades, 71 paper filings; the parser version 2 then recovered the lines near page breaks that version 1 missed.

**Limits.** Trades are disclosed up to 45 days late (median about 25 days), amounts only as ranges (Sandy adds lower ends), and filers sometimes write old tickers. Spouse and dependent-child trades are included and labelled. **Use:** these reports may not be used for any commercial purpose or to determine credit (5 U.S.C. § 13107); Sandy is a personal, non-commercial terminal.

## 3. Air-travel demand (TSA)

**What it says.** Daily travelers screened at US airport checkpoints, the most current read on US air-travel demand. Analysts compare the quarter to date with last year before airline results; Sandy does the same with same-weekday alignment (364 days back).

**Source.** [tsa.gov/travel/passenger-volumes](https://www.tsa.gov/travel/passenger-volumes) and its yearly pages since 2019 (US government, public). Refreshed every 6 hours; TSA publishes each day the next morning (US time). Thanksgiving, Christmas and Easter move between years: read 28 days or the quarter around them.

## Left out, and why

| Idea | Why not (checked 5 Dec 2026) |
|---|---|
| DoD contract announcements (war.gov, daily over $7.5M) | Best defence-contract signal, but war.gov's article pages refuse GitHub's servers (Access Denied); only titles come through the RSS. Possible later through Sandy's Cloudflare relay |
| USAspending / FPDS federal contracts | Official and open, but DoD awards appear with a 90-day delay: not actionable |
| Google Trends | No public API; scraping is unreliable and against Google's terms |
| Reddit and X sentiment | Reddit's API terms restrict this use and X's API is paid; free third-party mention counters can't be verified |
| Job postings | No free source covers large public companies (most use Workday); company job boards (Greenhouse, Lever) cover mostly private firms |
| App-store ranks | Apple's free feed has only top free and top paid (no grossing) and no history; mapping apps to tickers would be hand-made |
| Short volume, 13F, options flow | Positioning data, built in the positioning edge |
