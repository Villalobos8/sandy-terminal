// TEMPORARY (edge-positioning only): open the branch's positioning panels on the real site origin, with real data through the relay
// and the published data-pos branch. Requests for the changed files are answered from this checkout; everything else is live.
import { chromium } from "playwright";
const SITE = "https://villalobos8.github.io/sandy-terminal/";
const LOCAL = ["panels/pos.html", "assets/sandypos.js", "assets/sandymkt.js"];
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 1100, height: 1500 } });
const errs = [];
pg.on("pageerror", e => errs.push(String(e)));
await pg.route("**/*", r => {
  const u = r.request().url();
  const hit = LOCAL.find(f => u.split("?")[0].split("#")[0] === SITE + f);
  if (hit) return r.fulfill({ path: hit, contentType: hit.endsWith(".js") ? "application/javascript" : "text/html" });
  return r.continue();
});
async function show(hash, done, wait = 120000) {
  await pg.goto("about:blank");
  await pg.goto(SITE + "panels/pos.html#" + hash);
  try { await pg.waitForFunction(re => new RegExp(re).test((document.getElementById("status") || {}).textContent || ""), done, { timeout: wait }); } catch (e) { console.log("(timeout)"); }
  await pg.waitForTimeout(2500);
  console.log("\n==================== " + hash + "\n" + (await pg.innerText("body")).slice(0, 7000));
  await pg.screenshot({ path: "shot-" + hash.replace(/[^A-Z]/gi, "").slice(0, 20) + ".png", fullPage: false });
}
await show("f=GEX&s=AMEX:SPY&lb=SPY US", "LOADED");
await show("f=GEX&s=NASDAQ:NVDA&lb=NVDA US", "LOADED");
await show("f=FLOW&s=NASDAQ:NVDA&lb=NVDA US", "LOADED(?!.*NORMAL)");
await show("f=FLOW&s=AMEX:SPY&lb=SPY US", "LOADED(?!.*NORMAL)");
await show("f=SI&s=NASDAQ:NVDA&lb=NVDA US", "UPDATED");
await show("f=HDS&s=NASDAQ:AAPL&lb=AAPL US", "UPDATED");
console.log("\nPAGE ERRORS: " + JSON.stringify(errs));
await b.close();
