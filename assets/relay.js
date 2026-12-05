// Sandy's relay (Cloudflare Worker, code in relay/sandy-relay.js): the one place its address is written.
// Pages call SANDY_RELAY + "<finnhub path>" or SANDY_RELAY + "alpaca/…"; the Worker adds the API keys server-side.
// If the Worker's address changes (workers.dev subdomain or a custom domain), change it here only.
(function (root) { root.SANDY_RELAY = "https://sandy-finnhub.fabiovillalobos2005.workers.dev/"; })(typeof window !== "undefined" ? window : globalThis);
