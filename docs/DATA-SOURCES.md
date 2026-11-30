# Data sources and policy

Sandy aims for **reliable, current, high-quality data**: official and primary sources first, every number labelled with its source and date, and nothing republished that the source's licence doesn't allow.

Sandy is a **public** site (public repository, GitHub Pages). Anything committed or published on the `data` branch can be read by anyone. That decides how each source can be used.

## Tier A: open data, publishable through the data job

Official or openly licensed. The data job may fetch these and publish trimmed files on the `data` branch, with attribution.

| Source | Use in Sandy | Access |
|---|---|---|
| **SEC EDGAR** (XBRL company facts) | Financial statements, debt, cash, shares, dividends per share: `FA`, `EV`, `RATIO`, `DUPONT`, `WACC`, `DDM`, `DVD` | Free; requires a descriptive User-Agent with contact email; no CORS, so via the job |
| **FRED** (St. Louis Fed) | Risk-free rates, yield curve, macro series (`ECO`, `WACC`, `YAS`) | ✅ `rates.json` (Treasury curve + fed funds, hourly). Key in the `FRED_API_KEY` secret. Most series are public domain; a few third-party series are copyrighted and flagged on FRED: skip those |
| **US Treasury** (Fiscal Data, daily par yield curve) | Yield curve, bills/notes/bonds | Free, no key |
| **BLS / BEA** (via Data.gov) | CPI, jobs, GDP, PCE | Free; BEA needs a key |
| **IMF** (SDMX / DataMapper) | Country macro: GDP, inflation, debt, current account; inputs for `CRP` | Free, no key |
| **World Bank, OECD, ECB, Eurostat** | Country and euro-area macro, rates, FX references | Free, no key |
| **Nasdaq Trader** symbol directory | US listings for search | ✅ in use |
| **PizzINT, Polymarket** | Pizza index, prediction markets | ✅ in use; PizzINT is the site's own feed, not a published API |
| **Cboe delayed quotes** | Option chains (`OMON`, `OMST`, implied vol) | Free 15-min delayed; check Cboe's display terms before publishing |

## Tier B: personal API keys, browser only

The key is pasted into the terminal (WATCHLIST › EDIT), stays in the user's browser, and data is fetched directly by the page. **Never committed, never published by the job.** Only works where the API allows browser requests (CORS).

| Source | Use | Notes |
|---|---|---|
| **Finnhub** | Quotes, metrics, peers, recommendations, surprises, IPO/earnings calendars | ✅ via **Sandy's relay** (below), or a personal key pasted in WATCHLIST › EDIT; free tier 60 calls/min |
| **Nasdaq Data Link** | Selected datasets (e.g. retail activity) | Free and premium datasets; terms per dataset |
| **Trading Economics** API | Global macro calendar and indicators | Paid API; the free guest access is very limited |

## Tier C: licensed platforms, analysis only

Used by a person (or by Claude in the browser with the user's own login, when asked) for research and cross-checking. **Their data is not copied into the repository, the data branch, or any public page.**

| Source | Use |
|---|---|
| **FactSet** | Estimates, fundamentals, ownership, deep company and market research |
| **Statista** | Industry and market statistics for reports |
| **Yahoo Finance** | Manual checks; its terms don't allow automated scraping or redistribution |

## Not a data source

- **Broadridge Virtual Shareholder Meeting**: hosts AGMs for shareholders with a control number. Useful as a link, not as data.

## Reliability rules

1. **Primary first:** filings (EDGAR) over aggregators; central banks and statistics offices (FRED, Treasury, IMF, ECB) over news sites.
2. **Label everything:** each panel shows the source and the as-of time of its data.
3. **Fail safe:** a failed fetch keeps the last good data and marks it stale; it never shows blanks as zeros.
4. **Cross-check:** where two sources overlap (e.g. EDGAR vs Finnhub figures), flag disagreements rather than silently picking one.
5. **Respect licences:** if a source's terms are unclear, treat it as Tier C until checked.

## Secrets

API keys the job needs are stored as **GitHub repository secrets** (Settings → Secrets and variables → Actions), never in files. Only the repository owner can add them. Current secrets: `FRED_API_KEY` (used by the job) and `FINNHUB_API_KEY` (available to the job, but Finnhub data is never published on the data branch: it stays browser-only per Tier B).

## Finnhub relay (Cloudflare Worker)

`https://sandy-finnhub.fabiovillalobos2005.workers.dev/<finnhub path>` forwards requests to Finnhub and adds the key, stored as the Worker secret `FINNHUB_API_KEY` in Cloudflare (Workers & Pages → sandy-finnhub → Settings → Variables and Secrets). It only answers requests whose `Origin` is the Sandy site, and only for the free endpoints Sandy uses (`quote`, `search`, `company-news`, `stock/profile2|metric|peers|recommendation|earnings|insider-transactions|financials-reported`, `calendar/earnings|ipo`). Nothing is stored or published. To add an endpoint, edit `ALLOWED_PATHS` in the Worker's code; to rotate the key, change the secret in Cloudflare. Pages use it through `fh(path)`; a personal key saved in the browser takes precedence.
