// Shared security search for the terminal pages: suggestions update with every keystroke,
// arrow keys move, Enter picks (the top hit if none is highlighted), Esc closes.
//
// Universe: symbols-extra.json (ETFs, indices, rates, FX, crypto, commodities, non-US stocks) plus
// every US-listed stock and ETF (Nasdaq Trader symbol directory), which the "Refresh data feeds" job publishes daily on the data branch.
//
//   SymSearch.attach(inputElement, { onPick(item), extra(query) -> [items], filter(item) -> bool,
//                                   merge(extraItems, securities, query) -> [items] (default: extra first) })
//   item = { s: "NASDAQ:NVDA", n: "NVIDIA CORP", t: "EQ", ex: "NASDAQ", tk: "NVDA" }
(function () {
  const RAW = "https://raw.githubusercontent.com/" + location.hostname.split(".")[0] + "/" + location.pathname.split("/")[1] + "/data/" + "symbols.json";
  const EXTRA = new URL("symbols-extra.json", (document.currentScript && document.currentScript.src) || location.href).href;   // next to this file
  const EXCH = { NASDAQ: "NASDAQ", NYSE: "NYSE", AMEX: "NYSE ARCA", CBOE: "CBOE", OTC: "OTC", XETR: "XETRA", EURONEXT: "EURONEXT",
    MIL: "MILAN", BME: "MADRID", SIX: "SIX", LSE: "LONDON", TSE: "TOKYO", HKEX: "HONG KONG", KRX: "KOREA", TWSE: "TAIWAN", NSE: "NSE INDIA",
    BMFBOVESPA: "B3", TSX: "TORONTO", OMXCOP: "COPENHAGEN", OMXSTO: "STOCKHOLM", OSL: "OSLO", FX_IDC: "SPOT", BITSTAMP: "BITSTAMP",
    COINBASE: "COINBASE", BINANCE: "BINANCE", TVC: "TVC", CAPITALCOM: "CFD", FOREXCOM: "CFD", FRED: "FRED" };
  const TYPE = { EQ: "EQUITY", ETF: "ETF", FX: "FX", CRYPTO: "CRYPTO", CMDTY: "CMDTY", INDEX: "INDEX", RATE: "RATE",
    SCREEN: "SCREEN", PANEL: "PANEL", CMD: "COMMAND" };

  let rows = null, loading = null, added = [];
  const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  function make(r, rank) {
    const s = r[0], i = s.indexOf(":");
    const ex = i > 0 ? s.slice(0, i) : "", tk = i > 0 ? s.slice(i + 1) : s;
    return { s, n: r[1] || "", t: r[2] || "EQ", ex, tk, ns: norm(s), ntk: norm(tk), nn: norm(r[1]), rank };
  }
  function load() {
    if (rows) return Promise.resolve(rows);
    if (loading) return loading;
    const get = u => fetch(u).then(r => (r.ok ? r.json() : null)).catch(() => null);
    loading = Promise.all([get(EXTRA), get(RAW)]).then(([x, sec]) => {
      const map = new Map();
      // One entry per symbol; US tickers are de-duplicated across NYSE / NASDAQ / NYSE Arca / Cboe prefixes (first source wins).
      const key = s => /^(NASDAQ|NYSE|AMEX|CBOE):/.test(s) ? "US:" + s.split(":")[1] : s;
      const put = (r, rank) => { if (r && r[0] && !map.has(key(r[0]))) map.set(key(r[0]), make(r, rank)); };
      ((x && x.rows) || []).forEach(r => put(r, 3));          // curated list first: it has the right type labels
      added.forEach(r => put(r, 3));
      ((sec && sec.rows) || []).forEach(r => put(r, 2));
      rows = [...map.values()];
      return rows;
    });
    return loading;
  }
  // Extra symbols a page knows about (e.g. the presets' lists): [[symbol, name, type], …]
  function addSymbols(list) {
    added = added.concat(list);
    if (rows) list.forEach(r => { if (!rows.some(x => x.s === r[0] || (x.tk === r[0].split(":").pop() && /^(NASDAQ|NYSE|AMEX|CBOE)$/.test(x.ex)))) rows.push(make(r, 3)); });
  }

  function score(it, q, qs) {
    let sc;
    if (it.ntk === q || it.ns === q) sc = 1000;                       // exact ticker
    else if (it.ntk.startsWith(q)) sc = 800 - (it.ntk.length - q.length) * 10;
    else if (it.ns.startsWith(q)) sc = 700;                            // typed with exchange prefix
    else {                                                             // every word must match the name or ticker
      let s2 = 0;
      for (const t of qs) {
        const w = it.nn.indexOf(t);
        if (it.ntk.startsWith(t)) s2 += 300;
        else if (w === 0) s2 += 400;
        else if (w > 0 && /[^a-z0-9]/.test(it.nn[w - 1])) s2 += 250;   // start of a word
        else if (w > 0 && t.length > 2) s2 += 60;
        else return 0;
      }
      sc = 250 + s2 / qs.length;
    }
    return sc + it.rank * 60;
  }
  function search(q, limit, filter) {
    q = norm(String(q || "").trim());
    if (!q || !rows) return [];
    const qs = q.split(/\s+/), out = [];
    for (const it of rows) {
      if (filter && !filter(it)) continue;
      const sc = score(it, q, qs);
      if (sc > 0) out.push([sc, it]);
    }
    out.sort((a, b) => b[0] - a[0] || a[1].tk.length - b[1].tk.length);
    return out.slice(0, limit || 12).map(x => x[1]);
  }

  // ---------- Dropdown ----------
  let styled = false;
  function style() {
    if (styled) return; styled = true;
    const css = document.createElement("style");
    css.textContent =
      ".ss-dd{position:fixed;z-index:9999;background:#050505;border:1px solid var(--amber,#ff9f1c);box-shadow:0 6px 18px rgba(0,0,0,.7);" +
      "font-family:var(--font,monospace);font-size:var(--fs-ui,10px);letter-spacing:.5px;overflow-y:auto;max-height:320px;display:none}" +
      ".ss-dd.on{display:block}.ss-dd::-webkit-scrollbar{width:6px}.ss-dd::-webkit-scrollbar-thumb{background:#444}" +
      ".ss-it{display:grid;grid-template-columns:minmax(64px,auto) 1fr auto auto;gap:10px;align-items:baseline;padding:4px 8px;cursor:pointer;" +
      "border-bottom:1px solid var(--rule,#1f1f1f);white-space:nowrap}" +
      ".ss-it b{color:var(--amber,#ff9f1c);font-weight:700;font-size:var(--fs-text,11px)}" +
      ".ss-it .n{color:var(--txt,#e6e6e6);overflow:hidden;text-overflow:ellipsis}.ss-it .x,.ss-it .t{color:var(--dim,#8a8a8a)}" +
      ".ss-it .t{border:1px solid var(--line,#333);padding:0 4px;font-size:9px}" +
      ".ss-it.act{background:var(--amber,#ff9f1c)}.ss-it.act *{color:#000!important;border-color:#000!important}" +
      ".ss-it mark{background:none;color:inherit;text-decoration:underline}" +
      ".ss-hd{padding:3px 8px;color:var(--dim,#8a8a8a);font-size:9px;letter-spacing:1px;background:var(--hdr,#0d0d0d);border-bottom:1px solid var(--rule,#1f1f1f)}" +
      ".ss-none{padding:6px 8px;color:var(--dim,#8a8a8a)}";
    document.head.appendChild(css);
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Highlight on the raw text, then escape each piece (highlighting escaped text broke entities such as &gt;).
  function mark(text, q) {
    const words = norm(q).split(/\s+/).filter(w => w.length > 0);
    if (!words.length) return esc(text);
    const re = new RegExp("(" + words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")", "gi");
    return String(text).split(re).map((part, i) => i % 2 ? "<mark>" + esc(part) + "</mark>" : esc(part)).join("");
  }

  function attach(input, opts) {
    opts = opts || {};
    style();
    load();
    input.setAttribute("autocomplete", "off");
    input.setAttribute("spellcheck", "false");
    const dd = document.createElement("div");
    dd.className = "ss-dd";
    document.body.appendChild(dd);
    let items = [], act = -1;

    function place() {
      const r = input.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight;
      const w = Math.min(Math.max(r.width, opts.minWidth || 360), vw - 8);
      dd.style.width = w + "px";
      dd.style.left = Math.max(4, Math.min(r.left, vw - w - 4)) + "px";
      const below = vh - r.bottom - 6;
      dd.style.maxHeight = Math.max(120, Math.min(320, below)) + "px";
      dd.style.top = (r.bottom + 2) + "px";
    }
    function close() { dd.classList.remove("on"); act = -1; }
    function draw() {
      const q = input.value;
      if (!q.trim()) { close(); return; }
      const fn = opts.extra ? opts.extra(q) || [] : [];
      const sec = search(q, opts.limit || 12, opts.filter);
      items = opts.merge ? opts.merge(fn, sec, q) : fn.concat(sec);
      if (!items.length) {
        dd.innerHTML = '<div class="ss-none">' + (rows ? "No match. Try a ticker or a company name." : "Loading symbol list…") + "</div>";
      } else {
        let html = "", lastGroup = "";
        items.forEach((it, i) => {
          const group = it.group || "SECURITIES";
          if (fn.length && group !== lastGroup) { html += '<div class="ss-hd">' + esc(group) + "</div>"; lastGroup = group; }
          html += '<div class="ss-it' + (i === act ? " act" : "") + '" data-i="' + i + '"><b>' + mark(it.tk || it.s, q) + '</b><span class="n">' + mark(it.n, q) +
            '</span><span class="x">' + esc(it.xl || EXCH[it.ex] || it.ex || "") + '</span><span class="t">' + esc(TYPE[it.t] || it.t || "") + "</span></div>";
        });
        dd.innerHTML = html;
      }
      place();
      dd.classList.add("on");
      const a = dd.querySelector(".ss-it.act");
      if (a) a.scrollIntoView({ block: "nearest" });
    }
    function pick(i) {
      const it = items[i];
      if (!it) return;
      close();
      if (opts.clearOnPick !== false) input.value = "";
      opts.onPick && opts.onPick(it);
    }
    input.addEventListener("input", () => { act = -1; if (!rows) load().then(draw); draw(); });
    input.addEventListener("focus", () => { if (input.value.trim()) draw(); });
    input.addEventListener("keydown", e => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!dd.classList.contains("on")) { draw(); return; }
        act = items.length ? (act + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length : -1;
        draw();
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (items.length && dd.classList.contains("on")) pick(act >= 0 ? act : 0);
        else if (opts.onEnter) opts.onEnter(input.value);
      } else if (e.key === "Escape") { close(); input.blur(); }
      else if (e.key === "Tab" && dd.classList.contains("on") && items.length) { e.preventDefault(); pick(act >= 0 ? act : 0); }
    });
    dd.addEventListener("mousedown", e => {
      e.preventDefault();                                   // keep focus in the input
      const el = e.target.closest(".ss-it");
      if (el) pick(+el.dataset.i);
    });
    dd.addEventListener("mousemove", e => {
      const el = e.target.closest(".ss-it");
      if (el && +el.dataset.i !== act) { act = +el.dataset.i; dd.querySelectorAll(".ss-it").forEach(x => x.classList.toggle("act", +x.dataset.i === act)); }
    });
    input.addEventListener("blur", () => setTimeout(close, 120));
    window.addEventListener("resize", () => { if (dd.classList.contains("on")) place(); });
    return { close, refresh: draw };
  }

  window.SymSearch = { attach, load, search, addSymbols, EXCH, TYPE };
})();
