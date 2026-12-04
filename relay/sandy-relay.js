// Sandy's relay: a Cloudflare Worker (Workers & Pages → sandy-finnhub) that adds API keys server-side so pages never
// carry them. Paste this whole file into the Worker's code editor and Deploy. Keys live in the Worker's
// Settings → Variables and Secrets, never here:
//   FINNHUB_API_KEY   Finnhub key (step 3)
//   TRADIER_TOKEN     Tradier developer (sandbox) access token (step 5: option chains and daily price history)
//
// Routes
//   /<finnhub path>?…            → https://finnhub.io/api/v1/<path>?…&token=FINNHUB_API_KEY   (paths in FINNHUB_PATHS)
//   /tradier/<tradier path>?…    → https://sandbox.tradier.com/v1/<path>?…  (Bearer TRADIER_TOKEN; paths in TRADIER_PATHS)
// Only the Sandy site may call it (Origin check), only for the paths listed, GET only. Nothing is stored.
// See docs/DATA-SOURCES.md (Finnhub relay; Tradier through the relay).

const SITE = "https://villalobos8.github.io";
const FINNHUB_PATHS = ["quote", "search", "company-news", "stock/profile2", "stock/metric", "stock/peers", "stock/recommendation",
  "stock/earnings", "stock/insider-transactions", "stock/financials-reported", "calendar/earnings", "calendar/ipo"];
const TRADIER_PATHS = ["markets/quotes", "markets/history", "markets/options/expirations", "markets/options/chains"];
const TRADIER_BASE = "https://sandbox.tradier.com/v1/";   // the free developer sandbox (15-minute delayed)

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
    if (path.startsWith("tradier/")) {
      path = path.slice("tradier/".length);
      if (!TRADIER_PATHS.includes(path) || !env.TRADIER_TOKEN) return new Response("Not allowed", { status: 404, headers: cors });
      upstream = TRADIER_BASE + path + url.search;
      headers = { Authorization: "Bearer " + env.TRADIER_TOKEN, Accept: "application/json" };
    } else {
      if (!FINNHUB_PATHS.includes(path)) return new Response("Not allowed", { status: 404, headers: cors });
      const q = new URLSearchParams(url.search); q.delete("token"); q.set("token", env.FINNHUB_API_KEY);
      upstream = "https://finnhub.io/api/v1/" + path + "?" + q.toString();
    }
    const r = await fetch(upstream, { headers });
    return new Response(r.body, { status: r.status, headers: { ...cors, "Content-Type": r.headers.get("Content-Type") || "application/json", "Cache-Control": "private, max-age=60" } });
  }
};
