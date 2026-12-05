// Sandy's relay: a Cloudflare Worker (Workers & Pages → sandy-finnhub) that adds API keys server-side so pages never
// carry them. Paste this whole file into the Worker's code editor and Deploy. Keys live in the Worker's
// Settings → Variables and Secrets, never here:
//   FINNHUB_API_KEY     Finnhub key (step 3)
//   ALPACA_KEY_ID       Alpaca paper-account API key ID (step 5: option chains and daily price history)
//   ALPACA_SECRET_KEY   Alpaca paper-account API secret key
// Last change (Dec 2026): v1beta1/options/bars (historical option prices, for the implied move before past earnings in ERN).
//
// Routes
//   /<finnhub path>?…              → https://finnhub.io/api/v1/<path>?…&token=FINNHUB_API_KEY   (paths in FINNHUB_PATHS)
//   /alpaca/data/<path>?…          → https://data.alpaca.markets/<path>?…       (market data; paths matching ALPACA_DATA)
//   /alpaca/paper/<path>?…         → https://paper-api.alpaca.markets/<path>?…  (option contract list only)
// Only the Sandy site may call it (Origin check), only for the paths listed, GET only. Nothing is stored.
// See docs/DATA-SOURCES.md (Finnhub relay; Alpaca through the relay).

const SITE = "https://villalobos8.github.io";
const FINNHUB_PATHS = ["quote", "search", "company-news", "stock/profile2", "stock/metric", "stock/peers", "stock/recommendation",
  "stock/earnings", "stock/insider-transactions", "stock/financials-reported", "calendar/earnings", "calendar/ipo"];
const ALPACA_DATA = [/^v2\/stocks\/[A-Z0-9.]{1,12}\/(bars|snapshot)$/, /^v1beta1\/options\/snapshots\/[A-Z0-9.]{1,12}$/, /^v1beta1\/options\/bars$/];
const ALPACA_PAPER = [/^v2\/options\/contracts$/];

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
