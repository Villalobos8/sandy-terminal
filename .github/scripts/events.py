"""Sandy data job, event edge (open data only, Tier A in docs/DATA-SOURCES.md).

  events.json   IPO lock-up expiries read from the IPO prospectuses themselves (form 424B4, SEC EDGAR):
                lock-up length in days, prospectus date, early-release terms, the sentence each value was read from.

Run from .github/workflows/data-feeds.yml after feeds.py:  python .github/scripts/events.py out
Uses feeds.py's SEC client (User-Agent with the SEC_CONTACT secret, at most ~7 requests a second). Refreshed every
6 hours; each prospectus is read once and kept, so a round costs a few full-text searches plus the new prospectuses.

How a lock-up is found (and when it is dropped rather than guessed):
  1. EDGAR full-text search: 424B4 prospectuses of the last ~13 months that mention a lock-up and an initial public offering.
  2. The prospectus must say there has been no public market for the shares (an IPO, not a follow-on); blank-check
     companies (SPACs) are skipped: their founder-share lock-ups run to a business combination, not a date.
  3. The prospectus date is read from its own text ("The date of this prospectus is …"); the lock-up length from sentences
     that mention a lock-up and "N days after the date of this prospectus". The most frequent length wins; other lengths
     found (e.g. a shorter one for some holders) are listed. No date or no length → not published.
  4. Early-release wording (the lock-up can end sooner, often after an earnings release or above a share price) is flagged
     with its sentence, so the page can say the date shown is the latest it can be.
"""
import datetime as dt, html as htmlmod, json, os, re, sys, urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import feeds as F   # noqa: E402  (shares OUT, the SEC client, load/save, warn/log)

NUMS = {"thirty": 30, "forty-five": 45, "sixty": 60, "ninety": 90, "one hundred twenty": 120, "one hundred fifty": 150,
        "one hundred eighty": 180, "two hundred seventy": 270, "three hundred sixty-five": 365, "three hundred sixty": 360}
MONTHS = {m: i for i, m in enumerate(["january", "february", "march", "april", "may", "june", "july", "august", "september",
                                       "october", "november", "december"], 1)}


def text_of(raw):
    t = raw.decode("utf8", "replace") if isinstance(raw, bytes) else raw
    t = re.sub(r"(?is)<(script|style)[^>]*>.*?</\1>", " ", t)
    t = re.sub(r"(?s)<[^>]+>", " ", t)
    t = htmlmod.unescape(t).replace(" ", " ").replace("’", "'").replace("“", '"').replace("”", '"')
    t = t.replace("‐", "-").replace("‑", "-").replace("–", "-").replace("—", "-")
    return re.sub(r"\s+", " ", t)


def sentences(t, pat, width=420):
    """Short windows of text around each match (the 'sentence' a value was read from)."""
    out = []
    for m in re.finditer(pat, t, re.I):
        a = max(0, m.start() - width // 2)
        s = t[a:m.end() + width // 2]
        out.append(s.strip())
    return out


def parse_date(s):
    m = re.search(r"(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2}),?\s+(\d{4})", s, re.I)
    if not m: return None
    try: return dt.date(int(m.group(3)), MONTHS[m.group(1).lower()], int(m.group(2))).isoformat()
    except ValueError: return None


def parse_prospectus(t):
    """Text of a 424B4 → dict, or (None, reason) when it is not a usable IPO lock-up."""
    low = t.lower()
    if "blank check" in low and "business combination" in low: return None, "blank-check company (SPAC)"
    if not re.search(r"(prior to|before) (this|the) offering,? there (has|have) been no (established )?public (trading )?market", low) \
       and not re.search(r"there is (currently )?no (established )?public (trading )?market for our", low):
        return None, "not an IPO (no 'no public market' statement)"
    dm = re.search(r"the date of this prospectus is\s+([a-z]+\s+\d{1,2},?\s+\d{4})", t, re.I) or re.search(r"prospectus dated\s+([a-z]+\s+\d{1,2},?\s+\d{4})", t, re.I)
    pdate = parse_date(dm.group(1)) if dm else None
    if not pdate: return None, "no prospectus date"
    num = r"(\d{2,3}|" + "|".join(sorted(NUMS, key=len, reverse=True)) + r")(?:\s*\(\d{2,3}\))?"
    pat = r"(?:period of|ending|end of the|through|until|for)\s+(?:the\s+)?" + num + r"[\s-]+days?\s+(?:after|following|from)\s+the\s+date\s+of\s+(?:this|the\s+final)\s+prospectus"
    found = {}
    quote = {}
    for m in re.finditer(pat, t, re.I):
        ctx = t[max(0, m.start() - 600):m.end() + 200].lower()
        if "lock-up" not in ctx and "lockup" not in ctx and "lock up" not in ctx: continue
        v = m.group(1).lower()
        d = int(v) if v.isdigit() else NUMS.get(v)
        if not d or d < 30 or d > 730: continue
        found[d] = found.get(d, 0) + 1
        quote.setdefault(d, t[max(0, m.start() - 220):m.end() + 40].strip())
    if not found: return None, "no lock-up length found"
    days = max(found, key=lambda d: (found[d], d))
    early = None
    for s in sentences(t, r"(early release|released early|earlier of|shall terminate|will terminate|terminate early|closing price of our (common stock|class a common stock|ordinary shares|ads))", 500):
        sl = s.lower()
        if ("lock-up" in sl or "lockup" in sl or "restricted period" in sl) and ("earnings" in sl or "closing price" in sl or "trading day" in sl or "earlier of" in sl):
            early = s[:500]; break
    sym = re.search(r"under the (?:trading )?symbols? \"?([A-Z]{1,5}(?:\.[A-Z])?)\"?", t)
    return {"priced": pdate, "days": days, "others": sorted(d for d in found if d != days), "quote": quote[days][:400],
            "early": early, "sym": sym.group(1) if sym else None}, None


def debug(acc, url, why, t):
    """Test runs only: print the passages the parser looked at, to tune it on real prospectuses."""
    F.log("---- %s %s: %s" % (acc, url, why))
    pats = {"no prospectus date": r"prospectus (is )?dated|date of this prospectus", "no lock-up length found": r"lock-?up",
            "not an IPO (no 'no public market' statement)": r"public market"}
    for s in sentences(t, pats.get(why, r"lock-?up"), 300)[:4]: F.log("   | " + s)


def efts(q, forms, start, end, frm=0):
    url = "https://efts.sec.gov/LATEST/search-index?" + urllib.parse.urlencode({"q": q, "forms": forms, "dateRange": "custom", "startdt": start, "enddt": end, "from": frm})
    return json.loads(F.sec_get(url))


def lockups():
    if not F.SEC_CONTACT:
        F.warn("SEC_CONTACT secret is not set: lock-up expiries (events.json) are skipped"); return
    old = F.load("events.json") or {}
    if F.age_h(old) < 6 and not os.environ.get("EVENTS_FORCE"): return
    seen = old.get("seen") or {}          # accession → "ok" or the reason it was dropped (each prospectus read once)
    rows = {r["acc"]: r for r in (old.get("lockups") or [])}
    start = (F.NOW - dt.timedelta(days=400)).strftime("%Y-%m-%d"); end = F.NOW.strftime("%Y-%m-%d")
    hits, total = [], None
    try:
        for frm in range(0, 1000, 100):
            j = efts('"lock-up" "initial public offering"', "424B4", start, end, frm)
            hh = (j.get("hits") or {}).get("hits") or []
            total = ((j.get("hits") or {}).get("total") or {}).get("value")
            hits += hh
            if len(hh) < 100: break
    except Exception as e:
        F.warn("EDGAR full-text search failed, keeping previous lock-ups: %s" % e); return
    budget, read, kept, dropped = int(os.environ.get("EVENTS_BUDGET", "40")), 0, 0, {}
    for h in sorted(hits, key=lambda h: (h.get("_source") or {}).get("file_date", ""), reverse=True):
        src = h.get("_source") or {}
        acc = src.get("adsh") or h.get("_id", "").split(":")[0]
        fn = h.get("_id", "").split(":")[-1]
        if not acc or acc in seen or not fn: continue
        if read >= budget: break
        ciks = src.get("ciks") or []
        if not ciks: continue
        cik = int(ciks[0])
        url = "https://www.sec.gov/Archives/edgar/data/%d/%s/%s" % (cik, acc.replace("-", ""), fn)
        try:
            raw = F.sec_get(url, timeout=90); read += 1
        except Exception as e:
            F.warn("424B4 %s unreadable: %s" % (acc, e)); continue
        r, why = parse_prospectus(text_of(raw))
        if not r:
            seen[acc] = [why, url]; dropped[why] = dropped.get(why, 0) + 1
            if os.environ.get("EVENTS_DEBUG"): debug(acc, url, why, text_of(raw))
            continue
        name = (src.get("display_names") or [""])[0]
        tick = re.search(r"\(([A-Z.\-]{1,6}(?:, [A-Z.\-]{1,6})*)\)\s+\(CIK", name)
        r.update({"acc": acc, "cik": cik, "filed": src.get("file_date"), "url": url,
                  "name": re.sub(r"\s+\(.*$", "", name).strip() or None,
                  "ticker": (tick.group(1).split(",")[0] if tick else None) or r.pop("sym", None),
                  "expiry": (dt.date.fromisoformat(r["priced"]) + dt.timedelta(days=r["days"])).isoformat()})
        r.pop("sym", None)
        rows[acc] = r; seen[acc] = ["ok", url]; kept += 1
    cut = (F.NOW - dt.timedelta(days=30)).strftime("%Y-%m-%d")
    out = sorted((r for r in rows.values() if r["expiry"] >= cut), key=lambda r: r["expiry"])
    F.save("events.json", {"fetched_at": F.STAMP, "source": "SEC EDGAR: 424B4 IPO prospectuses (full-text search), lock-up terms as written in each prospectus",
                           "search_hits": total, "lockups": out, "seen": seen,
                           "method": "expiry = prospectus date + the lock-up length in days stated in the prospectus; early-release terms flagged, not applied"})
    F.log("Lock-ups: %d prospectuses read (%d kept, dropped: %s), %d published" % (read, kept, json.dumps(dropped), len(out)))


if __name__ == "__main__":
    os.makedirs(F.OUT, exist_ok=True)
    try:
        lockups()
    except Exception as e:
        F.warn("events.py crashed: %s: %s" % (type(e).__name__, e))
