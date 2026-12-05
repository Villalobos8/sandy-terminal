// Sandy market-structure calendar (XCAL): option expiries, index rebalances and US market holidays.
//
//   SandyCal.events("2026-12-01", "2027-03-31") → [{ d, k, note, srcName, url }…]   k: OPEX QUAD VIX SPX NDX RUSSELL HOLIDAY HALF
//   SandyCal.isTradingDay("2026-12-25")         → false
//
// Everything here is a published rule or a published date; nothing is estimated. Sources (checked 5 Dec 2026):
//   NYSE holidays and early closes 2026-2028: https://www.nyse.com/markets/hours-calendars
//   Monthly equity options expire on the third Friday (the business day before when that Friday is a holiday).
//   VIX: the Wednesday 30 days before the third Friday of the next month; if that Wednesday or that Friday is a holiday,
//     the business day before the Wednesday (Cboe VIX options specifications).
//   S&P 500 quarterly rebalance: effective before the open on the Monday after the third Friday of March, June, September and
//     December, so index funds trade at that Friday's close (S&P U.S. Indices methodology).
//   Nasdaq-100 annual reconstitution: effective before the open on the Monday after the third Friday of December
//     (2025: announced Friday 12 Dec, effective Monday 22 Dec; Nasdaq press release).
//   Russell US indexes: semi-annual from 2026; only the dates FTSE Russell has published are listed (RUSSELL below).
// To extend: add the next years' NYSE holidays to HOL and HALF, and FTSE Russell's next schedule to RUSSELL.
(function (root) {
  const HOL = {
    "2026-01-01": "New Year's Day", "2026-01-19": "Martin Luther King Jr. Day", "2026-02-16": "Washington's Birthday", "2026-04-03": "Good Friday", "2026-05-25": "Memorial Day",
    "2026-06-19": "Juneteenth", "2026-07-03": "Independence Day (observed)", "2026-09-07": "Labor Day", "2026-11-26": "Thanksgiving Day", "2026-12-25": "Christmas Day",
    "2027-01-01": "New Year's Day", "2027-01-18": "Martin Luther King Jr. Day", "2027-02-15": "Washington's Birthday", "2027-03-26": "Good Friday", "2027-05-31": "Memorial Day",
    "2027-06-18": "Juneteenth (observed)", "2027-07-05": "Independence Day (observed)", "2027-09-06": "Labor Day", "2027-11-25": "Thanksgiving Day", "2027-12-24": "Christmas Day (observed)",
    "2028-01-17": "Martin Luther King Jr. Day", "2028-02-21": "Washington's Birthday", "2028-04-14": "Good Friday", "2028-05-29": "Memorial Day", "2028-06-19": "Juneteenth",
    "2028-07-04": "Independence Day", "2028-09-04": "Labor Day", "2028-11-23": "Thanksgiving Day", "2028-12-25": "Christmas Day" };
  const HALF = { "2026-11-27": "Day after Thanksgiving", "2026-12-24": "Christmas Eve", "2027-11-26": "Day after Thanksgiving", "2028-07-03": "Day before Independence Day", "2028-11-24": "Day after Thanksgiving" };
  const HOL_URL = "https://www.nyse.com/markets/hours-calendars";
  const COVER = "2028-12-31";   // holidays are known up to here; rules past it are not computed
  const RUSSELL = [
    { d: "2026-10-30", note: "Rank day: eligibility and market caps fixed at the close (December reconstitution)" },
    { d: "2026-11-13", note: "Preliminary additions and deletions published after the close" },
    { d: "2026-11-30", note: "Lock-down period begins: lists final except for corporate actions" },
    { d: "2026-12-11", note: "Reconstitution effective after the close: index funds trade at this close (markets open on the new indexes Mon 14 Dec)" } ];
  const RUSSELL_URL = "https://www.lseg.com/en/media-centre/press-releases/ftse-russell/2026/ftse-russell-announces-december-2026-russell-us-indexes-reconstitution-schedule";

  const iso = d => d.toISOString().slice(0, 10);
  const addD = (d, n) => iso(new Date(new Date(d + "T12:00:00Z").getTime() + n * 864e5));
  const wd = d => new Date(d + "T12:00:00Z").getUTCDay();
  const isTradingDay = d => wd(d) > 0 && wd(d) < 6 && !HOL[d];
  const prevTrading = d => { let x = addD(d, -1); while (!isTradingDay(x)) x = addD(x, -1); return x; };
  const thirdFri = (y, m) => { const f = new Date(Date.UTC(y, m, 1)); return iso(new Date(Date.UTC(y, m, 1 + (5 - f.getUTCDay() + 7) % 7 + 14))); };
  const expiry = (y, m) => { const f = thirdFri(y, m); return isTradingDay(f) ? f : prevTrading(f); };
  function vixExp(y, m) {   // VIX expiry in month m: 30 days before the third Friday of month m+1
    const f = thirdFri(m === 11 ? y + 1 : y, (m + 1) % 12), w = addD(f, -30);
    return HOL[w] || HOL[f] ? prevTrading(w) : w;
  }

  function events(from, to) {
    const out = [], add = e => { if (e.d >= from && e.d <= to) out.push(e); };
    const end = to < COVER ? to : COVER;
    for (let d = new Date(from.slice(0, 7) + "-01T12:00:00Z"); iso(d) <= end; d.setUTCMonth(d.getUTCMonth() + 1)) {
      const y = d.getUTCFullYear(), m = d.getUTCMonth(), e = expiry(y, m), f = thirdFri(y, m), q = m % 3 === 2;
      const moved = e !== f ? " (moved from Friday " + f + ", a market holiday)" : "";
      add({ d: e, k: q ? "QUAD" : "OPEX", note: (q ? "Stock and index options and index futures expire together" : "Monthly stock and index options expire") + moved, srcName: "exchange rule" });
      add({ d: vixExp(y, m), k: "VIX", note: "Settles on the special opening quotation that morning", srcName: "Cboe rule", url: "https://www.cboe.com/tradable_products/vix/vix_options/specifications/" });
      if (q) add({ d: e, k: "SPX", note: "Index funds trade at this close; effective before the open on Monday " + addD(f, 3), srcName: "S&P DJI rule", url: "https://www.spglobal.com/spdji/en/methodology/article/sp-us-indices-methodology/" });
      if (m === 11) add({ d: e, k: "NDX", note: "Index funds trade at this close; effective before the open on Monday " + addD(f, 3) + ". Names are announced about a week before (2025: Friday 12 Dec, after the close)", srcName: "Nasdaq rule", url: "https://www.nasdaq.com/press-release/annual-changes-nasdaq-100-indexr-2025-12-13" });
    }
    RUSSELL.forEach(r => add({ d: r.d, k: "RUSSELL", note: r.note, srcName: "FTSE Russell", url: RUSSELL_URL }));
    Object.entries(HOL).forEach(([d, n]) => add({ d, k: "HOLIDAY", note: n + ": US stock and options markets closed", srcName: "NYSE", url: HOL_URL }));
    Object.entries(HALF).forEach(([d, n]) => add({ d, k: "HALF", note: n + ": stocks close at 13:00 ET, eligible options 13:15", srcName: "NYSE", url: HOL_URL }));
    return out.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  }
  root.SandyCal = { events, isTradingDay, expiry, vixExp, thirdFri, HOL, HALF };
  if (typeof module !== "undefined") module.exports = root.SandyCal;
})(typeof window !== "undefined" ? window : globalThis);
