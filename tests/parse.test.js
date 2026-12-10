const REPO = require('path').join(__dirname, '..').replace(/\\/g, '/'), DATA = REPO + '/tests/.data';  // repo-relative paths
const fs = require("fs"); const R = REPO + "/assets/";
global.location = { hostname: "villalobos8.github.io", pathname: "/sandy-terminal/terminal.html", href: "https://villalobos8.github.io/sandy-terminal/terminal.html" };
global.document = { currentScript: { src: "https://villalobos8.github.io/sandy-terminal/assets/symsearch.js" } };
global.window = global;
const files = { "symbols-extra.json": R + "symbols-extra.json", "symbols.json": DATA + '/symbols.json' };
global.fetch = u => Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(fs.readFileSync(files[u.split("/").pop().split("?")[0]], "utf8"))) });
eval(fs.readFileSync(R + "sandybase.js", "utf8"));
eval(fs.readFileSync(R + "symsearch.js", "utf8"));
const F = require(R + "functions.js");
const search = (q, f) => SymSearch.search(q, 5, f);
SymSearch.load().then(() => {
  for (const c of ["NVDA US EQUITY DES","NVDA DES","DES","WEI","EURUSD CURNCY GP","SIE GY GP","SPX INDEX GP","USGG10YR INDEX GP",
                   "CL1 COMDTY GP","BP/ LN EQUITY DES","WM","WM US","SAAB B SS","ZZZZZZ US GP","DEFENSE BI"]) {
    const p = F.parse(c, search);
    console.log(c.padEnd(22), (p.fn && p.fn.c) || "-", p.sec ? p.sec.s + " (" + F.label(p.sec) + ")" : "-", p.refused ? "REFUSED" : "", p.error || "");
  }
});
