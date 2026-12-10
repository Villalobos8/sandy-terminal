import os as _os, sys as _sys; _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)) + '/..'); from paths import *  # repo-relative paths (tests/paths.py)
# UI check of panels/etone.html against the earn-sample branch (or data). python ui_tone.py [repo_dir] [shot_prefix]
import asyncio, os, sys
from playwright.async_api import async_playwright

REPO = sys.argv[1] if len(sys.argv) > 1 else REPO
SHOT = sys.argv[2] if len(sys.argv) > 2 else OUT + "/tone"
PFX = "http://sandy.test/Villalobos8/sandy-terminal/preview/"


async def serve(route):
    rel = route.request.url[len(PFX):].split("?")[0].split("#")[0]
    p = os.path.join(REPO, rel)
    if os.path.isfile(p): await route.fulfill(path=p)
    else: await route.fulfill(status=404, body="nf")


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        pg = await b.new_page(viewport={"width": 1200, "height": 1000})
        errs = []
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "404" not in m.text else None)
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.route(PFX + "**", serve)
        await pg.goto(PFX + "panels/etone.html#s=NASDAQ:NVDA&lb=NVDA%20US")
        await pg.wait_for_timeout(5000)
        print((await pg.inner_text("body"))[:1800])
        rows = await pg.query_selector_all("tr[data-i]")
        print("rows", len(rows))
        if len(rows) > 1:
            await rows[1].click(); await pg.wait_for_timeout(500)
            print("DETAIL", (await pg.inner_text(".detrow"))[:300])
        await pg.screenshot(path=SHOT + "-co.png", full_page=False)
        await pg.select_option("#pick", "all"); await pg.wait_for_timeout(800)
        print("ALL", (await pg.inner_text("#view"))[:900])
        await pg.screenshot(path=SHOT + "-all.png")
        await pg.click("a.tk[data-t=HD]"); await pg.wait_for_timeout(1500)
        print("HD", (await pg.inner_text(".read"))[:300])
        pg = await b.new_page(); await pg.route(PFX + "**", serve); await pg.goto(PFX + "panels/etone.html#s=NYSE:ZZZZ&lb=ZZZZ"); await pg.wait_for_timeout(3000)
        print("MISSING", (await pg.inner_text("#view"))[:200])
        print("ERRORS", errs)
        await b.close()

asyncio.run(main())
