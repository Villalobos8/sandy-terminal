// Sandy data: shared readers for the files the data job publishes on the "data" branch (build step 5).
//
//   SandyData.json("crp.json")          any data-branch file (cached per tab for 10 minutes)
//   SandyData.edgar("AAPL")             SEC XBRL company facts for one company → Filing object, or null when not covered
//   SandyData.fyLabel("2025-09-27")     fiscal-year label of a period end ("FY2025")
//
// The SEC files are trimmed by .github/scripts/feeds.py: f[LINE] = { u: unit, y: [[end, value]…] (fiscal years),
// q: [[end, value]…] (3-month quarters), i: [[end, value]…] (balance-sheet dates) }, docs[end] = [accession, filed, form].
(function (root) {
  const loc = root.location || {};
  const RAW = "https://raw.githubusercontent.com/" + String(loc.hostname || "").split(".")[0] + "/" + String(loc.pathname || "").split("/")[1] + "/data/";
  const mem = {};
  function json(name, minutes = 10) {
    const k = name + "?t=" + Math.floor(Date.now() / (minutes * 60000));
    if (!mem[k]) mem[k] = fetch(RAW + k).then(r => {
      if (r.status === 404) return null;
      if (!r.ok) throw new Error("DATA BRANCH ERROR " + r.status + " (" + name + ")");
      return r.json();
    }).catch(e => { delete mem[k]; throw e; });
    return mem[k];
  }

  // Fiscal years are named after the calendar year they end in; 52/53-week years ending in the first days of
  // January belong to the year before (e.g. a retailer's year ending 2025-01-03 is FY2024).
  const fyLabel = end => { const y = +end.slice(0, 4), m = +end.slice(5, 7), d = +end.slice(8, 10); return "FY" + (m === 1 && d <= 7 ? y - 1 : y); };
  const qLabel = (end, fyEnd) => {
    // quarter number within the fiscal year that ends on the month of fyEnd
    const em = +end.slice(5, 7), fm = fyEnd ? +fyEnd.slice(5, 7) : 12;
    const k = ((em - fm + 12) % 12) || 12;       // months since the fiscal year started, 1..12
    const qn = Math.min(4, Math.max(1, Math.round(k / 3)));
    const endD = new Date(end + "T00:00:00Z"); endD.setUTCMonth(endD.getUTCMonth() + (4 - qn) * 3);
    return fyLabel(endD.toISOString().slice(0, 10)).replace("FY", "Q" + qn + " FY");
  };
  const near = (a, b, days) => Math.abs(new Date(a) - new Date(b)) <= days * 864e5;

  class Filing {
    constructor(d) { Object.assign(this, d); this.f = d.f || {}; this.docs = d.docs || {}; }
    has(k) { return !!this.f[k]; }
    unit(k) { return (this.f[k] || {}).u; }
    // [[end, value]…] oldest first. kind: "y" | "q" | "i". For "q" on flow lines, Q4 is derived as FY − Q1 − Q2 − Q3
    // when the 10-K gives only the year (flagged in .derived).
    series(k, kind) {
      const L = this.f[k]; if (!L) return [];
      if (kind === "i" || L.i) return (L.i || []).slice();
      if (kind === "y") return (L.y || []).slice();
      const q = (L.q || []).slice(), add = /^(USD)$/.test(L.u) && !/^(EPS|DPS|Shares)/.test(k);
      if (add) (L.y || []).forEach(([fe, fv]) => {
        if (q.some(([e]) => near(e, fe, 8))) return;
        const inYear = q.filter(([e]) => new Date(e) < new Date(fe) && new Date(fe) - new Date(e) < 300 * 864e5);
        if (inYear.length === 3) { const v = fv - inYear.reduce((a, [, x]) => a + x, 0); q.push([fe, v]); (this._der = this._der || new Set()).add(k + fe); }
      });
      return q.sort((a, b) => a[0] < b[0] ? -1 : 1);
    }
    derived(k, end) { return !!(this._der && this._der.has(k + end)); }
    // Value at a period end (balance sheet: same date, ±8 days)
    at(k, end, kind) { const s = this.series(k, kind); const x = s.find(([e]) => near(e, end, 8)); return x ? x[1] : null; }
    // Fiscal-year ends (newest last) for which the income statement has data
    years(n = 5) {
      const set = new Set(); ["Revenue", "NetIncome", "OperatingIncome", "CFO"].forEach(k => (((this.f[k] || {}).y) || []).forEach(([e]) => set.add(e)));
      const ends = [...set].sort(); const out = [];
      ends.forEach(e => { if (!out.length || !near(out[out.length - 1], e, 40)) out.push(e); else out[out.length - 1] = e; });
      return out.slice(-n);
    }
    quarters(n = 8) {
      const set = new Set(); ["Revenue", "NetIncome", "OperatingIncome"].forEach(k => this.series(k, "q").forEach(([e]) => set.add(e)));
      const ends = [...set].sort(); const out = [];
      ends.forEach(e => { if (!out.length || !near(out[out.length - 1], e, 40)) out.push(e); });
      return out.slice(-n);
    }
    fyEnd() { const y = this.years(1)[0]; return y || null; }
    label(end, kind) { return kind === "q" ? qLabel(end, this.fyEnd()) : fyLabel(end); }
    doc(end) {
      const k = Object.keys(this.docs).find(e => near(e, end, 8));
      return k ? { acc: this.docs[k][0], filed: this.docs[k][1], form: this.docs[k][2] } : null;
    }
    docUrl(end) {
      const d = this.doc(end);
      return d ? "https://www.sec.gov/Archives/edgar/data/" + Number(this.cik) + "/" + d.acc.replace(/-/g, "") + "/" + d.acc + "-index.htm" : null;
    }
    // Total debt at a balance-sheet date (formula sheet: interest-bearing debt; operating leases shown separately)
    debt(end) {
      const v = k => this.at(k, end, "i");
      const nonCur = v("LTDebtNoncurrent"), cur = v("DebtCurrent");
      const curParts = [v("LTDebtCurrent"), v("ShortTermBorrowings"), v("CommercialPaper")].filter(x => x != null);
      const current = cur != null ? cur : curParts.length ? curParts.reduce((a, b) => a + b, 0) : null;
      if (nonCur != null) return nonCur + (current || 0);
      const tot = v("LTDebtTotal");
      if (tot != null) return tot + ([v("ShortTermBorrowings"), v("CommercialPaper")].filter(x => x != null).reduce((a, b) => a + b, 0));
      return current;
    }
    // Standard line items for one fiscal-year end, in the shape the RATIO / DUPONT calculators use
    std(end, kind = "y") {
      const d = k => this.at(k, end, kind), b = k => this.at(k, end, "i");
      const rev = d("Revenue"), cogs = d("CostOfRevenue"), gp0 = d("GrossProfit"), op = d("OperatingIncome"), ebt = d("PretaxIncome"), int = d("InterestExpense");
      return {
        rev, cogs, gp: gp0 != null ? gp0 : rev != null && cogs != null ? rev - cogs : null,
        op, ebit: op != null ? op : ebt != null && int != null ? ebt + int : null, ebt, int, tax: d("IncomeTax"), ni: d("NetIncome"),
        assets: b("Assets"), eq: b("Equity"), ca: b("CurrentAssets"), cl: b("CurrentLiabilities"), liab: b("Liabilities"),
        cash: b("Cash"), sti: b("STInvestments"), ar: b("Receivables"), inv: b("Inventory"), ap: b("Payables"), ppe: b("PPE"),
        debt: this.debt(end), ocf: d("CFO"), capex: d("Capex"), div: d("DividendsPaid")
      };
    }
    shares() {
      const s = this.series("SharesOutstanding", "i").pop();
      if (s) return { v: s[1], end: s[0], src: "cover page shares outstanding" };
      const q = this.series("SharesDiluted", "q").pop() || this.series("SharesDiluted", "y").pop();
      return q ? { v: q[1], end: q[0], src: "weighted diluted shares" } : null;
    }
  }

  const cache = {};
  async function edgar(ticker) {
    const t = String(ticker || "").toUpperCase().replace(/_/g, ".");
    if (!t) return null;
    if (!cache[t]) cache[t] = json("edgar/" + encodeURIComponent(t) + ".json", 60).then(d => d ? new Filing(d) : null).catch(e => { delete cache[t]; throw e; });
    return cache[t];
  }

  root.SandyData = { RAW, json, edgar, fyLabel, Filing };
  if (typeof module !== "undefined") module.exports = root.SandyData;
})(typeof window !== "undefined" ? window : globalThis);
