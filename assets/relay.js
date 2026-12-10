// Sandy's relay (Cloudflare Worker, code in relay/sandy-relay.js): the one place its address is written.
// Pages call SANDY_RELAY + "<finnhub path>" or SANDY_RELAY + "alpaca/…"; the Worker adds the API keys server-side.
// If the Worker's address changes (workers.dev subdomain or a custom domain), change it here only.
// API keys never live in the browser: a Finnhub key saved by an older version (mt-finnhub-key) is wiped here (security review, Dec 2026).
(function (root) { root.SANDY_RELAY = "https://sandy-finnhub.sandy-relay.workers.dev/";
  try { root.localStorage && root.localStorage.removeItem("mt-finnhub-key"); } catch (e) {} })(typeof window !== "undefined" ? window : globalThis);
