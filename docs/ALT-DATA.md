# Alternative data

Sandy's alternative-data edge: signals that don't come from prices or company filings, taken only from **official or primary sources** that GitHub's servers can read every day, each one checked, dated and linked to its source. Anything that could not be made trustworthy was left out (see the end).

Data job: [`.github/scripts/altdata.py`](../.github/scripts/altdata.py), run every round by *Refresh data feeds*, files under `alt/` on the `data` branch. Page: [`panels/alt.html`](../panels/alt.html). Functions: `ALT` (one stock), `ATTN`, `CONG`, `TSA`, and `CROWD` (crowd psychology, data job [`.github/scripts/sentiment.py`](../.github/scripts/sentiment.py), files under `sent/`, page [`panels/crowd.html`](../panels/crowd.html)); all five on the **ALT DATA** screen.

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

## 4. Crowd psychology (`CROWD`)

**What it says.** Not only whether the crowd is positive, but *how* it is behaving: is it paying unusual attention, is it one-sided, which emotion leads, which story it is telling. Research finds crowd mood mostly follows price (people post after a move) and only negative tone has short-lived predictive power, so the card is **context, not a trade signal**. It is built to make documented behavioural effects visible: attention-driven buying (Barber and Odean), herding and one-sidedness, euphoria and capitulation language at extremes, narratives (Shiller), loss-aversion asymmetry (positive and negative tone are never netted).

**Coverage.** Any US stock typed in the tab gets a *live news read* in the browser through GDELT's search API (it allows cross-site reads, and a person's own address is not rate-limited the way GitHub's runners are): news attention and tone against 90 days, Wikipedia attention and the latest headlines, without posts, FinBERT or a cycle label. The full card covers the US stock market as a whole, the most discussed US stocks (NVDA, AAPL, MSFT, AMZN, GOOGL, META, TSLA, AVGO, AMD, PLTR, NFLX, JPM, COIN, MSTR, INTC, MU, ORCL, LLY, UNH, BA, SMCI, GME) and up to 8 stocks with a confirmed abnormal Wikipedia attention spike (z ≥ 2.5, unflagged), each kept for 7 days. News numbers are rebuilt hourly; Bluesky posts refresh every 3 hours per name, a few names per round within the round's time budget.

**Sources** (free, official APIs or open protocols only; nothing scraped against a platform's terms):
- *News*: GDELT's [Global Knowledge Graph](https://blog.gdeltproject.org/gdelt-2-0-our-global-world-in-realtime/) raw files (`data.gdeltproject.org/gdeltv2/*.gkg.csv.zip`, one every 15 minutes, English-language sources, free, no key). GDELT's search API allows one request every 5 seconds per address and answered GitHub's shared runners with 429 on 3 of 4 calls when tested (6 Dec 2026), so the job reads the raw files instead (`gdeltgkg.py`): every round the new 15-minute files, plus 48 older ones (one per hour) until 98 days are filled, about 8 hours after the first run (a file takes about 0.3 s). An article counts for a company when GDELT lists the company among the organizations it names (exact name, or the name plus corporate words such as *Inc* or *Corp*: "Ball State University" is not Ball Corp); for the market, when it carries GDELT's stock-market theme. From them: articles per day as a share of all articles read that day, average tone, positive and negative word scores, a tone histogram (3 days) and the page titles (7 days).
- *Social*: Bluesky public posts through `app.bsky.feed.searchPosts`, last 72 hours, two queries per name (`$NVDA`, `Nvidia stock`), up to 500 posts each. Optional secrets `BSKY_HANDLE` and `BSKY_APP_PASSWORD` (an [app password](https://bsky.app/settings/app-passwords), never the account password): anonymous search is sometimes closed to cut load.
- *Forum*: 4chan's [/biz/ board](https://boards.4chan.org/biz/) through its [read-only JSON API](https://github.com/4chan/4chan-API) (`a.4cdn.org`, free, no key), `forums.py`. Every 20 minutes the job lists the board's threads and reads up to 60 that changed, one request per 1.1 seconds with `If-Modified-Since` (the API's rules: at most one request a second, a thread no more than every 10 seconds). Posts that name a covered stock (cashtag, ticker or name) or the market go through the same pipeline. Post text is not kept or re-hosted: only scores, daily counts (posts naming the stock as a share of all /biz/ posts, for an attention z once 30 days exist) and up to three bullish and three bearish excerpts per name (220 characters, linked to the post, never one with slurs). 4chan is named and linked as the source on the card, per its API terms.
- *Newsletters*: public RSS feeds of eight finance and markets newsletters on Substack (Net Interest, Apricitas Economics, The Diff, Citrini Research, Noahpinion, TKer, Exponential View, Campbell Ramble), every 3 hours, last 14 days. Title and subtitle are scored for the market; for a stock, the sentences that name it. Feeds on `*.substack.com` answer 403 to GitHub's runners, so only newsletters on their own domains are listed; a failing feed is reported in `sent/subs/state.json` and skipped.
- *Attention*: the Wikipedia page views of §1.

**Text pipeline** (`.github/scripts/textpipe.py`, shared with later text feeds):
1. *Dedupe*: exact duplicates on normalised text (links and mentions removed), near duplicates by 64-bit SimHash within 3 bits, banded so the cost grows about linearly with the sample.
2. *Bot and low-quality filter*: fewer than 4 words, more than 5 cashtags, promotion (Discord, signals groups, giveaways, "DM me"…), accounts under 14 days old, more than 3 posts by one author, spam labels, non-English. Every removal is counted and shown under the card.
3. *Scoring*: FinBERT (ProsusAI, int8 ONNX, batched on CPU, ~110 MB cached by the workflow) gives positive / negative / neutral probabilities; social posts blend it with VADER extended by a finance-slang list (moon, 🚀, bagholder, rug pull, buying puts…); headlines with Loughran-McDonald. Stance (bull / bear / neutral) adds explicit slang. Emotion markers: euphoria, fear, anger, capitulation, surprise. Narrative themes: AI, earnings, rates, tariffs, China, regulation, M&A, layoffs, products, valuation, buybacks, squeeze/meme, crypto, supply chain, management. Scores are cached by text hash, so a text is scored once. Without the model the job falls back to the lexicons and says so.

**The numbers.**
- *Attention z*: each source against its own 90-day baseline that skips the last week, `(x − median) / (1.4826 · MAD + floor)` on logs (the §1 rule). Wikipedia: ln(1 + views), floor 0.05. News: ln(share per 10,000 articles + 0.5), floor 0.25 (so a name GDELT rarely sees can't score a huge z on two articles), compared with the same kind of day only, weekday or weekend, since finance news thins out at weekends (40 weekdays or 20 weekend days needed). Bluesky: ln(1 + posts), 30 days of its own needed. Composite: the median of the available z-scores. Bluesky has no history API, so its baseline is built day by day and needs 30 full days; a day with more posts than the job reads is marked *capped* and kept out of the baseline.
- *Positive and negative*: shares of texts read as positive and as negative, for posts, headlines and GDELT article tone (≥ +2 / ≤ −2), side by side.
- *Bull/bear and disagreement*: directional texts only; disagreement = √(1 − A²), A = (bull − bear)/(bull + bear) (Antweiler and Frank, 2004): 0 one-sided, 1 evenly split. Posts when there are at least 20, otherwise headlines.
- *Cycle label*, always with its reasons: **QUIET** (attention z < 1), **FADING** (z < 1 after z ≥ 2 in the last 3 days), **CROWDED** (z ≥ 2, ≥ 70% of directional voices bullish, disagreement < 0.8, fear not leading), **CAPITULATION** (z ≥ 2, mostly bearish or negative share ≥ 45%, fear, capitulation or anger leading), **EMERGING** (z ≥ 1 and rising), **ACTIVE** (z ≥ 1, past its peak, mixed).
- Every number carries its sample size; under 20 texts is marked **THIN**.

**Limits.** Finance chatter on Bluesky is thin next to X or StockTwits, so many single stocks rely on headlines; /biz/ talks mostly about crypto and the market, so single stocks get a handful of posts a day, and it is anonymous, ironic and abrasive (read it as one voice, never blended with the others: the card shows each source on its own); newsletters post weekly, so their numbers are few; GDELT tone is a dictionary measure over the whole article; FinBERT reads slang and sarcasm poorly (the slang list helps, it doesn't fix it). The narrative themes are keyword lists, not clustering.

## Left out, and why

| Idea | Why not (checked 5 Dec 2026) |
|---|---|
| DoD contract announcements (war.gov, daily over $7.5M) | Best defence-contract signal, but war.gov's article pages refuse GitHub's servers (Access Denied); only titles come through the RSS. Possible later through Sandy's Cloudflare relay |
| USAspending / FPDS federal contracts | Official and open, but DoD awards appear with a 90-day delay: not actionable |
| Google Trends | No public API; scraping is unreliable and against Google's terms |
| Reddit, X, StockTwits, Instagram, TikTok and Facebook sentiment | Reddit's API is closed to new projects and its terms restrict this use, X's API is paid per post read, StockTwits forbids scraping and has no open sign-up, Meta (Instagram, Facebook) and TikTok forbid scraping and offer no open keyword search; free third-party mention counters can't be verified. `CROWD` uses Bluesky, 4chan /biz/, newsletter RSS and GDELT instead |
| Job postings | No free source covers large public companies (most use Workday); company job boards (Greenhouse, Lever) cover mostly private firms |
| App-store ranks | Apple's free feed has only top free and top paid (no grossing) and no history; mapping apps to tickers would be hand-made |
| Short volume, 13F, options flow | Positioning data, built in the positioning edge |
