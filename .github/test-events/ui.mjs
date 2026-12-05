// TEMPORARY (events-edge only): open the branch's event panels on the real site origin, with real data through the relay.
// Requests for the changed files are answered from this checkout; everything else (relay, data branch) is live.
import { chromium } from "playwright";
import fs from "fs";
const SITE = "https://villalobos8.github.io/sandy-terminal/";
const LOCAL = ["panels/evt.html", "panels/ern.html", "assets/sandyevt.js", "assets/sandycal.js"];
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 1200, height: 1400 } });
const errs = [];
pg.on("pageerror", e => errs.push(String(e)));
await pg.route("**/*", r => {
  const u = r.request().url();
  const hit = LOCAL.find(f => u.split("?")[0].split("#")[0] === SITE + f);
  if (hit) return r.fulfill({ path: hit, contentType: hit.endsWith(".js") ? "application/javascript" : "text/html" });
  for (const f of ["events.json", "erhist.json"]) if (u.includes("raw.githubusercontent.com") && u.includes("/data/" + f) && fs.existsSync("out/" + f)) return r.fulfill({ path: "out/" + f, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" } });
  return r.continue();
});
async function show(hash, page = "panels/evt.html", wait = 90000) {
  await pg.goto("about:blank"); await pg.goto(SITE + page + "#" + hash);
  try { await pg.waitForFunction(() => /UPDATED/.test((document.getElementById("status") || {}).textContent || ""), null, { timeout: wait }); } catch (e) { console.log("(timeout)"); }
  await pg.waitForTimeout(1500);
  console.log("\n==================== " + page + "#" + hash + "\n" + (await pg.innerText("body")).slice(0, 9000));
  if (process.env.SHOT) await pg.screenshot({ path: "shot-" + hash.replace(/[^A-Z]/gi, "") + ".png", fullPage: false });
}
for (const t of (process.env.EPB || "NASDAQ:NVDA,NYSE:JPM,NASDAQ:AAPL").split(",")) await show("f=EPB&s=" + t + "&lb=" + t.split(":")[1] + " US");
await show("s=NASDAQ:NVDA&lb=NVDA US", "panels/ern.html");
await show("s=NYSE:JPM&lb=JPM US", "panels/ern.html");
await show("f=XCAL");
await show("f=ERAD", "panels/evt.html", 240000);
console.log("\nPAGE ERRORS: " + JSON.stringify(errs));
await b.close();
