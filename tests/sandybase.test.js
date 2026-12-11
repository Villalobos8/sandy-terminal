// assets/sandybase.js: where each kind of address reads its data, and every page that uses SandyBase loads it first.
//   node tests/sandybase.test.js
const fs = require("fs"), path = require("path"), vm = require("vm");
const REPO = path.join(__dirname, "..");
const code = fs.readFileSync(path.join(REPO, "assets", "sandybase.js"), "utf8");
let fails = 0;
const check = (name, cond) => { console.log((cond ? "PASS " : "FAIL ") + name); if (!cond) fails++; };
const at = href => { const u = new URL(href), w = { location: { hostname: u.hostname, pathname: u.pathname, origin: u.origin } }; w.window = w; vm.runInNewContext(code, w); return w.SandyBase; };

let b = at("https://villalobos8.github.io/sandy-terminal/panels/pos.html");
check("GitHub Pages -> raw data branch", b.github && b.branch("data") === "https://raw.githubusercontent.com/villalobos8/sandy-terminal/data/");
check("GitHub Pages -> raw data-pos branch", b.branch("data-pos") === "https://raw.githubusercontent.com/villalobos8/sandy-terminal/data-pos/");
b = at("http://villalobos8.localhost:8000/sandy-terminal/terminal.html");
check("local server -> raw", b.github && b.branch("data") === "https://raw.githubusercontent.com/villalobos8/sandy-terminal/data/");
b = at("http://sandy.test/sandy-terminal/panels/crowd.html");
check("browser tests (sandy.test) -> raw, as the mocks expect", b.github && b.branch("data") === "https://raw.githubusercontent.com/sandy/sandy-terminal/data/");
b = at("http://sandy.test/Villalobos8/sandy-terminal/preview/panels/etone.html");
check("browser tests, githack layout -> raw owner/repo from the path", b.github && b.branch("data") === "https://raw.githubusercontent.com/Villalobos8/sandy-terminal/data/");
b = at("https://raw.githack.com/Villalobos8/sandy-terminal/preview/panels/fed.html");
check("githack preview -> raw", b.github && b.branch("data") === "https://raw.githubusercontent.com/Villalobos8/sandy-terminal/data/");
b = at("https://sandy.sandy-relay.workers.dev/panels/pos.html");
check("private Worker -> same origin", !b.github && b.branch("data") === "https://sandy.sandy-relay.workers.dev/data/"
  && b.branch("data-pos") === "https://sandy.sandy-relay.workers.dev/data-pos/");

// Every page that uses SandyBase (directly or via sandydata.js / symsearch.js) loads sandybase.js before any other script.
const pages = ["terminal.html", ...fs.readdirSync(path.join(REPO, "panels")).filter(f => f.endsWith(".html")).map(f => "panels/" + f)];
for (const p of pages) {
  const s = fs.readFileSync(path.join(REPO, p), "utf8");
  if (!/SandyBase|sandydata\.js|symsearch\.js/.test(s)) continue;
  const first = (s.match(/<script\b[^>]*>/i) || [""])[0];   // any case: <script>, <SCRIPT>
  check(p + " loads sandybase.js first", /src="(\.\.\/)?assets\/sandybase\.js"/.test(first));
}
check("no page builds raw.githubusercontent URLs itself", pages.every(p => !/"https:\/\/raw\.githubusercontent\.com\//.test(fs.readFileSync(path.join(REPO, p), "utf8"))));
process.exit(fails ? 1 : 0);
