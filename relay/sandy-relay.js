// Sandy's relay: a Cloudflare Worker (Workers & Pages → sandy-finnhub) that adds API keys server-side so pages never
// carry them. Paste this whole file into the Worker's code editor and Deploy. Keys live in the Worker's
// Settings → Variables and Secrets, never here:
//   FINNHUB_API_KEY     Finnhub key (step 3)
//   ALPACA_KEY_ID       Alpaca paper-account API key ID (step 5: option chains and daily price history)
//   ALPACA_SECRET_KEY   Alpaca paper-account API secret key
// Last change (Dec 2026): /rss/<id> (news outlets' RSS feeds for NEWS and the ticker, replacing the public converters rss2json and allorigins).
//
// Routes
//   /<finnhub path>?…              → https://finnhub.io/api/v1/<path>?…&token=FINNHUB_API_KEY   (paths in FINNHUB_PATHS)
//   /alpaca/data/<path>?…          → https://data.alpaca.markets/<path>?…       (market data; paths matching ALPACA_DATA)
//   /alpaca/paper/<path>?…         → https://paper-api.alpaca.markets/<path>?…  (option contract list only)
//   /rss/<id>                      → the outlet's own RSS feed in RSS below (fixed list; no other address can be fetched)
// Only the Sandy site may call it (Origin check), only for the paths listed, GET only. Nothing is stored.
// See docs/DATA-SOURCES.md (Finnhub relay; Alpaca through the relay).

const SITE = "https://villalobos8.github.io";
const FINNHUB_PATHS = ["quote", "search", "company-news", "stock/profile2", "stock/metric", "stock/peers", "stock/recommendation",
  "stock/earnings", "stock/insider-transactions", "stock/financials-reported", "calendar/earnings", "calendar/ipo"];
const ALPACA_DATA = [/^v2\/stocks\/[A-Z0-9.]{1,12}\/(bars|snapshot)$/, /^v1beta1\/options\/snapshots\/[A-Z0-9.]{1,12}$/, /^v1beta1\/options\/bars$/];
const ALPACA_PAPER = [/^v2\/options\/contracts$/];
// News outlets' public RSS feeds, read by panels/news-wire.html and news-ticker.html (the same ids there).
const RSS = {
  bloomberg: "https://feeds.bloomberg.com/markets/news.rss", ft: "https://www.ft.com/rss/home", cnbc: "https://www.cnbc.com/id/100003114/device/rss/rss.html",
  bbc: "https://feeds.bbci.co.uk/news/world/rss.xml", euronews: "https://www.euronews.com/rss", dw: "https://rss.dw.com/rdf/rss-en-all",
  lemonde: "https://www.lemonde.fr/en/rss/une.xml", france24: "https://www.france24.com/en/rss",
  bbglinea: "https://www.bloomberglinea.com/arc/outboundfeeds/rss/?outputType=xml", infobae: "https://www.infobae.com/arc/outboundfeeds/rss/?outputType=xml",
  elpais: "https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/america/portada", mercopress: "https://en.mercopress.com/rss/",
  riotimes: "https://www.riotimesonline.com/feed/", nikkei: "https://asia.nikkei.com/rss/feed/nar", scmp: "https://www.scmp.com/rss/91/feed",
  cna: "https://www.channelnewsasia.com/rssfeeds/8395986", japantimes: "https://www.japantimes.co.jp/feed/", aljazeera: "https://www.aljazeera.com/xml/rss/all.xml",
  thenational: "https://www.thenationalnews.com/arc/outboundfeeds/rss/?outputType=xml", arabnews: "https://www.arabnews.com/rss.xml",
  africanews: "https://www.africanews.com/feed/rss"
};

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const cors = { "Access-Control-Allow-Origin": SITE, "Vary": "Origin" };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...cors, "Access-Control-Allow-Methods": "GET", "Access-Control-Allow-Headers": "Accept" } });
    if (request.method !== "GET") return new Response("Method not allowed", { status: 405, headers: cors });
    if (origin !== SITE) return new Response("Forbidden", { status: 403, headers: cors });

    const url = new URL(request.url);
    let path = url.pathname.replace(/^\/+/, "");
    let upstream, headers = {};
    if (path.startsWith("rss/")) {
      const id = path.slice("rss/".length);
      if (!Object.hasOwn(RSS, id)) return new Response("Not allowed", { status: 404, headers: cors });
      const r = await fetch(RSS[id], { headers: { Accept: "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8", "User-Agent": "Mozilla/5.0 (compatible; SandyRelay/1.0; RSS reader)" },
        cf: { cacheTtl: 120, cacheEverything: true } });
      return new Response(r.body, { status: r.ok ? 200 : 502, headers: { ...cors, "Content-Type": /xml|rss|atom/i.test(r.headers.get("Content-Type") || "") ? r.headers.get("Content-Type") : "application/xml", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=120" } });
    }
    if (path.startsWith("alpaca/")) {
      path = path.slice("alpaca/".length);
      const [kind, ...rest] = path.split("/"), sub = rest.join("/");
      const rules = kind === "data" ? ALPACA_DATA : kind === "paper" ? ALPACA_PAPER : [];
      if (!rules.some(re => re.test(sub)) || !env.ALPACA_KEY_ID || !env.ALPACA_SECRET_KEY) return new Response("Not allowed", { status: 404, headers: cors });
      upstream = (kind === "data" ? "https://data.alpaca.markets/" : "https://paper-api.alpaca.markets/") + sub + url.search;
      headers = { "APCA-API-KEY-ID": env.ALPACA_KEY_ID, "APCA-API-SECRET-KEY": env.ALPACA_SECRET_KEY, Accept: "application/json" };
    } else {
      if (!FINNHUB_PATHS.includes(path)) return new Response("Not allowed", { status: 404, headers: cors });
      const q = new URLSearchParams(url.search); q.delete("token"); q.set("token", env.FINNHUB_API_KEY);
      upstream = "https://finnhub.io/api/v1/" + path + "?" + q.toString();
    }
    const r = await fetch(upstream, { headers });
    return new Response(r.body, { status: r.status, headers: { ...cors, "Content-Type": r.headers.get("Content-Type") || "application/json", "Cache-Control": "private, max-age=60" } });
  }
};
