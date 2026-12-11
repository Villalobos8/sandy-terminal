// Sandy's relay (Cloudflare Worker, code in relay/sandy-relay.js): the one place its address is written.
// Pages call SANDY_RELAY + "<finnhub path>" or SANDY_RELAY + "alpaca/…"; the Worker adds the API keys server-side.
// GitHub Pages, the local server, the browser tests (sandy.test) and githack previews call the relay's own address.
// The private site (Cloudflare Worker behind the Access login) calls /relay/ on its own origin: its Worker checks the
// login, then passes the call to the relay inside Cloudflare (service binding), so the relay needs no public address there.
// If the relay's public address changes (workers.dev subdomain or a custom domain), change it here only.
// API keys never live in the browser: a Finnhub key saved by an older version (mt-finnhub-key) is wiped here (security review, Dec 2026).
(function (root) {
  const loc = root.location || {}, host = String(loc.hostname || "");
  const ghHosted = /(github\.io|\.localhost|\.test)$/.test(host) || /(^|\.)githack\.com$/.test(host);
  root.SANDY_RELAY = ghHosted || !loc.origin ? "https://sandy-finnhub.sandy-relay.workers.dev/" : loc.origin + "/relay/";
  try { root.localStorage && root.localStorage.removeItem("mt-finnhub-key"); } catch (e) {} })(typeof window !== "undefined" ? window : globalThis);
