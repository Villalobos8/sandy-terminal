// Runs every node unit test (tests/**/*.test.js) and prints one line per file. No packages needed, only Node.js.
//   node tests/run-unit.js            all of them
//   node tests/run-unit.js quant      only files whose path contains "quant"
// A file fails when it exits non-zero or prints a line starting with FAIL. Exit code = number of failed files.
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const TESTS = __dirname, filter = process.argv[2] || "";
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name.startsWith(".") || e.name === "node_modules") continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else if (e.name.endsWith(".test.js") && p.includes(filter)) files.push(p);
  }
})(TESTS);
const needsData = ["parse.test.js", "parse2.test.js"];
let failed = 0;
for (const f of files.sort()) {
  const rel = path.relative(TESTS, f).replace(/\\/g, "/");
  if (needsData.includes(path.basename(f)) && !fs.existsSync(path.join(TESTS, ".data", "symbols.json"))) {
    console.log("SKIP " + rel + "  (run: python tests/fetch_data.py)"); continue;
  }
  const r = spawnSync(process.execPath, [f], { cwd: path.dirname(f), encoding: "utf8" });
  const out = (r.stdout || "") + (r.stderr || "");
  const bad = out.split(/\r?\n/).filter(l => /^\s*FAIL\b/.test(l));
  const ok = r.status === 0 && !bad.length;
  if (!ok) failed++;
  console.log((ok ? "ok   " : "FAIL ") + rel + (ok ? "" : "\n" + (bad.length ? bad.join("\n") : out.trim().split(/\r?\n/).slice(-8).join("\n")).replace(/^/gm, "       ")));
}
console.log(`\n${files.length - failed} of ${files.length} test files passed`);
process.exit(failed);
