// Where the data files are read from: one rule for every page.
//
//   SandyBase.branch("data")      -> base URL of the data branch, ending in "/"
//   SandyBase.branch("data-pos")  -> base URL of the positioning branch
//   SandyBase.github              -> true when the files come from GitHub (raw.githubusercontent.com)
//
// GitHub Pages (<owner>.github.io/<repo>/), the local server (<owner>.localhost:8000/<repo>/) and raw.githack.com
// previews (/<owner>/<repo>/<branch>/...) read the branches on raw.githubusercontent.com, as before.
// The browser tests use sandy.test (.test is reserved, RFC 2606) in both layouts: /<repo>/panels/x.html (Pages-like)
// and /<owner>/<repo>/<branch>/panels/x.html (githack-like, 5+ path parts); they fake raw.githubusercontent.com.
// Any other address is the private site (Cloudflare Worker): it serves the same files at /data/... and /data-pos/...
// on its own origin, behind the Access login, so nothing is read from GitHub there.
(function (root) {
  const loc = root.location || {};
  const host = String(loc.hostname || ""), parts = String(loc.pathname || "").split("/");
  const pathStyle = /(^|\.)githack\.com$/.test(host) || (/\.test$/.test(host) && parts.length >= 6);
  const gh = pathStyle ? [parts[1], parts[2]]
    : /(github\.io|\.localhost|\.test)$/.test(host) ? [host.split(".")[0], parts[1]] : null;
  root.SandyBase = {
    github: !!gh,
    branch: b => gh ? "https://raw.githubusercontent.com/" + gh[0] + "/" + gh[1] + "/" + b + "/" : String(loc.origin || "") + "/" + b + "/",
  };
})(typeof window !== "undefined" ? window : globalThis);
