# Data sources and policy

Sandy aims for **reliable, current, high-quality data**: official and primary sources first, every number labelled with its source and date, and nothing republished that the source's licence doesn't allow.

Sandy is a **public** site (public repository, GitHub Pages). Anything committed or published on the `data` branch can be read by anyone. That decides how each source can be used.

## Tier A: open data, publishable through the data job

Official or openly licensed. The data job may fetch these and publish trimmed files on the `data` branch, with attribution.

| Source | Use in Sandy | Access |
|---|---|---|
| **SEC EDGAR** (XBRL company facts) | Financial statements, debt, cash, shares, dividends per share: `FA`, `GF`, `EV`, `RATIO`, `DUPONT`, `WACC`, `DVD` | ✅ `edgar/*.json` (S&P 500, Nasdaq-100 and screen stocks, daily). Free; the SEC refuses automated requests without a User-Agent naming the client and a contact email, kept in the `SEC_CONTACT` secret; at most 10 requests a second; no CORS, so via the job |
| **SEC EDGAR** (latest filings and submissions) | Live filings stream and per-company filing history: `FEED`; earnings release dates: `SURP`, `ERN` | ✅ `filings.json` (every ~10 min, 14 days) and `edgar/<T>.json` (`er`, `fl`) |
| **SEC EDGAR** (full-text search, 424B4 prospectuses) | IPO lock-up expiries with each length's sentence: `XCAL` | ✅ `events.json`, every 6 hours (`.github/scripts/events.py`, same SEC client and contact as `feeds.py`); each prospectus read once |
| **SEC EDGAR** (form N-PORT) | Index members and weights from the quarterly holdings of ETFs that track them (IVV, QQQ, FEZ, DAX): `MEMB`; S&P 500 members by sector from the 11 Select Sector SPDRs (`sectors.json`): `SCRN` | ✅ `members.json`, daily check. Holdings are public about 60 days after each quarter |
| **OpenFIGI** | ISIN → ticker and exchange for those holdings | ✅ open symbology API, no key (25 requests a minute) |
| **Damodaran** (NYU Stern) | Country default spreads, country and equity risk premiums, tax rates: `CRP`, `WACC` input | ✅ `crp.json`, yearly dataset checked daily. The author states the data is free to use with acknowledgement ([Damodaran. 2026](https://aswathdamodaran.blogspot.com/2026/01/data-update-1-for-2026-push-and-pull-of.html)) |
| **FRED** (St. Louis Fed) | Risk-free rates, yield curve, macro series (`ECST`, `WACC`, `YAS`) | ✅ `rates.json` (Treasury curve + fed funds, hourly) and `macro.json` (24 growth, inflation, labour, money and market series, 6-hourly). Key in the `FRED_API_KEY` secret. Most series are public domain; a few third-party series are copyrighted and flagged on FRED: skip those |
| **Federal Reserve Board** (federalreserve.gov RSS feeds, FOMC calendar, press-conference transcripts) | Fed speech tone (`FED`) | ✅ `fed/*.json`, feeds every 20 minutes, calendar every 2 hours (`.github/scripts/fedtone.py`). US government work, public domain; free, no key. Board members only (regional Fed presidents publish on their banks' own sites). Scored with FOMC-RoBERTa (gtfintechlab, CC BY-NC 4.0: personal, non-commercial use) |
| **SEC EDGAR** (8-K earnings releases, Item 2.02, and their EX-99 exhibits) | Earnings tone (`TONE`) | ✅ `earn/*.json`, new releases within a round of filing (`filings.json` stream), backfill of about five quarters per covered company (`erhist.json`), `.github/scripts/eartone.py`. Public filings; EDGAR allows automated access with a declared User-Agent (SEC_CONTACT). Call transcripts only when the company files them: transcript sites and webcast replays don't allow automated reads |
| **SEC EDGAR** (Form 13F-HR information tables) | 13F holders and quarter-on-quarter crowding of covered stocks: `HDS` | ✅ `own13f.json` on the `data-pos` branch ([positioning job](POSITIONING.md#data-job-data-pos-branch)), last two quarters, every filer read from the quarterly form index |
| **SEC fails-to-deliver** | Fails per settlement date, Reg SHO threshold size test: `SI` | ✅ `short.json` on `data-pos`, half-month files, about three months kept |
| **FINRA** equity short interest and Reg SHO daily short-sale volume | Short interest, days to cover, off-exchange short volume: `SI` | ✅ `short.json` on `data-pos` (cdn.finra.org files, no key). FINRA's API terms for equity data allow non-commercial redistribution free of charge with FINRA named as owner and source ([FINRA. 2022](https://developer.finra.org/sites/default/files/2022-12/Developer%20API%20-%20Specific%20Terms%20-%20Equity%20Data%20%2812-2022%29%5B10%5D.pdf)); the panel shows that line |
| **ALFRED** (St. Louis Fed, vintage FRED) | First-release values and their publication dates for the regime series, so RBT never uses data before it was public | ✅ `regime-hist.json`, daily, same key as FRED |
| **US Treasury** (Fiscal Data, daily par yield curve) | Yield curve, bills/notes/bonds | Free, no key |
| **BLS / BEA** (via Data.gov) | CPI, jobs, GDP, PCE | Free; BEA needs a key |
| **IMF** (DataMapper, World Economic Outlook) | Country macro: GDP, inflation, unemployment, debt, fiscal and current-account balances: `ECST`, `CRP` | ✅ `macro.json`, daily. Free, no key |
| **World Bank, OECD, ECB, Eurostat** | Country and euro-area macro, rates, FX references | Free, no key |
| **Frankfurter** (ECB euro reference rates) | FX levels and moves in `XAST` | ✅ read by the page directly (open API, no key, browser reads allowed), one fix a day around 16:00 CET |
| **Alpaca crypto market data** | Bitcoin, ether, solana daily bars and latest trades in `XAST` | ✅ read by the page directly (the crypto endpoints need no key) |
| **Wikimedia pageviews + Wikidata** | Daily page views of each covered company's English Wikipedia article: `ALT`, `ATTN` | ✅ `alt/attention.json`, `alt/wiki/<T>.json`, daily. CC0, no key; article tied to the ticker by SEC CIK on Wikidata ([ALT-DATA.md](ALT-DATA.md)) |
| **US House Clerk, US Senate eFD** | Members' stock trades (STOCK Act periodic transaction reports): `ALT`, `CONG` | ✅ `alt/congress.json`, hourly. Official filings, no key. May not be used for commercial purposes (5 U.S.C. § 13107): Sandy is personal and non-commercial |
| **GDELT Global Knowledge Graph** (raw 15-minute files) | Articles naming each covered company, as a share of all articles, their tone and titles: `CROWD` | ✅ `sent/gkg/*.json`, every round, 98-day history filled by backfill. Free, no key, no rate limit. (GDELT's search API rate-limits GitHub's runners; the CROWD page uses it from the browser for stocks the job does not cover) |
| **Bluesky** (AT Protocol `app.bsky.feed.searchPosts`) | Public posts on covered names (cashtag and name): `CROWD` | ✅ `sent/e/<T>.json`, every 3 hours per name. Free; logs in with an app password when the `BSKY_HANDLE` and `BSKY_APP_PASSWORD` secrets are set (anonymous search is sometimes closed) |
| **4chan /biz/** ([read-only JSON API](https://github.com/4chan/4chan-API), `a.4cdn.org/biz/`) | Posts naming covered stocks or the market: `CROWD` | ✅ `sent/biz/state.json`, every 20 minutes. Free, no key; at most one request a second with `If-Modified-Since`; scores and counts only, excerpts link to the post, source named on the card |
| **Finance newsletters** (public RSS of eight Substack newsletters on their own domains) | Post titles and the sentences naming a stock: `CROWD` | ✅ `sent/subs/state.json`, every 3 hours. Free; `*.substack.com` feeds answer 403 to GitHub runners and are left out |
| **FinBERT** (ProsusAI, int8 ONNX export `Xenova/finbert`), **VADER**, **Loughran-McDonald** | Text scoring in the shared pipeline `textpipe.py`: `CROWD` | ✅ run in the data job on CPU; model cached by the workflow. LM word lists read from the `pysentiment2` package (free for non-commercial use) |
| **TSA** checkpoint numbers | Daily air travelers: `TSA`, `ALT` for airlines | ✅ `alt/tsa.json`, every 6 hours. US government, public |
| **Nasdaq Trader** symbol directory | US listings for search | ✅ in use |
| **PizzINT, Polymarket** | Pizza index, prediction markets | ✅ in use; PizzINT is the site's own feed, not a published API |


## Tier B: keyed APIs, shown in the browser only

The API key lives only in the relay's server-side secrets (see below): it is never pasted into the browser, kept in browser storage, committed or published by the job. Data is shown in the page and not republished.

| Source | Use | Notes |
|---|---|---|
| **Finnhub** | Quotes, metrics, peers, recommendations, surprises, IPO/earnings calendars | ✅ via **Sandy's relay** (below) only; free tier 60 calls/min |
| **Alpaca** (paper-only account, Basic data) | Daily price history and quotes (IEX feed; event functions `EPB`, `ERAD`, `ERN`, the quant functions `VRP`, `PAIR`, `FACT`, `SEAS`, `RBT` and the IV history use the consolidated tape, `feed=sip`, free for data older than 15 minutes, which matched Nasdaq's official closes on 5 Dec 2026), option expirations, open interest and chains (indicative feed, 15-minute delayed): `OMON`, `OMST`, `HVG`, `BETA` regression, `SURP` reaction, `PORT` covariance, `OVME`/`OSA` implied vol, `ERN` and `IVR` (historical option bars), `BOOK`, `ALRT` | Free, open worldwide with an email; keys kept in Sandy's relay (routes `/alpaca/data/…`, `/alpaca/paper/…`), never published. IEX volume is one exchange's share, not the consolidated tape; indicative option quotes are modified, so Sandy treats them as indicative |
| **Nasdaq Data Link** | Selected datasets (e.g. retail activity) | Free and premium datasets; terms per dataset |
| **Trading Economics** API | Global macro calendar and indicators | Paid API; the free guest access is very limited |

## Tier C: licensed platforms, analysis only

Used by a person (or by Claude in the browser with the user's own login, when asked) for research and cross-checking. **Their data is not copied into the repository, the data branch, or any public page.**

| Source | Use |
|---|---|
| **FactSet** | Estimates, fundamentals, ownership, deep company and market research |
| **Statista** | Industry and market statistics for reports |
| **Yahoo Finance** | Manual checks; its terms don't allow automated scraping or redistribution |
| **Stock borrow fees and availability** (Interactive Brokers' public file, data vendors) | Checked 5 Dec 2026: IBKR's FTP file does not answer GitHub's runners and its terms for redistribution are unclear; vendors charge. Not used: `SI` says borrow cost is not shown |
| **Cboe delayed quotes** | Checked 4 Dec 2026: Cboe requires a signed licence for any use of the data on its sites ([Cboe. 2026](https://www.cboe.com/use-of-content)), its servers refuse GitHub's runners and its feed refuses browser reads. Not used |

## Not a data source

- **Broadridge Virtual Shareholder Meeting**: hosts AGMs for shareholders with a control number. Useful as a link, not as data.

## Reliability rules

1. **Primary first:** filings (EDGAR) over aggregators; central banks and statistics offices (FRED, Treasury, IMF, ECB) over news sites.
2. **Label everything:** each panel shows the source and the as-of time of its data.
3. **Fail safe:** a failed fetch keeps the last good data and marks it stale; it never shows blanks as zeros.
4. **Cross-check:** where two sources overlap (e.g. EDGAR vs Finnhub figures), flag disagreements rather than silently picking one.
5. **Respect licences:** if a source's terms are unclear, treat it as Tier C until checked.

## Secrets

API keys the job needs are stored as **GitHub repository secrets** (Settings → Secrets and variables → Actions), never in files. Only the repository owner can add them. Current secrets: `FRED_API_KEY` (used by the job), `SEC_CONTACT` (the contact email sent to sec.gov in the User-Agent; never written to a file) and `FINNHUB_API_KEY` (available to the job, but Finnhub data is never published on the data branch: it stays browser-only per Tier B).

## Sandy's relay (Cloudflare Worker)

The Worker's code is in [`relay/sandy-relay.js`](../relay/sandy-relay.js) (no keys in it). To change it: Cloudflare dashboard → Workers & Pages → sandy-finnhub → Edit code, paste the file, Deploy. Earlier versions stay under Deployments for a one-click rollback.

### Alpaca through the relay (step 5)

Alpaca's **paper-only account** is open worldwide with just an email (no US address, SSN or funding), and it includes free market data: US stocks from the IEX exchange feed and options from the "indicative" feed (derived from OPRA; trades 15-minute delayed, quotes modified), 200 calls a minute.

1. Sign up at [app.alpaca.markets/signup](https://app.alpaca.markets/signup) with an email, confirm it, and stay on the **Paper** account (no need to open a live brokerage account).
2. On the Paper dashboard, find **API Keys** (right-hand side) → Generate New Keys. Copy the **Key ID** and the **Secret Key** (the secret is shown once).
3. In Cloudflare: Workers & Pages → sandy-finnhub → Settings → Variables and Secrets → Add → type *Secret*, name `ALPACA_KEY_ID`, value = the Key ID. Add a second one, `ALPACA_SECRET_KEY`, value = the Secret Key. Deploy.
4. Paste `relay/sandy-relay.js` into the Worker (Edit code → Deploy) so it knows the `/alpaca/` routes.

Until then the options functions say the data is not set up, and BETA, SURP, PORT, OVME and OSA keep their Finnhub-only behaviour. (Tradier was the first choice, but its sign-up needs US details.)

### Finnhub

The relay (address in `assets/relay.js`, the only place it is written) forwards `<relay>/<finnhub path>` requests to Finnhub and adds the key, stored as the Worker secret `FINNHUB_API_KEY` in Cloudflare (Workers & Pages → sandy-finnhub → Settings → Variables and Secrets). It only answers requests whose `Origin` is the Sandy site, and only for the free endpoints Sandy uses (`quote`, `search`, `company-news`, `stock/profile2|metric|peers|recommendation|earnings|insider-transactions|financials-reported`, `calendar/earnings|ipo`). Nothing is stored or published. To add an endpoint, edit `ALLOWED_PATHS` in the Worker's code; to rotate the key, change the secret in Cloudflare. Pages use it through `fh(path)`; no key is ever kept in the browser. Note: the `Origin` check stops other websites, not scripts, which can fake the header (see the security review).
