import os as _os, sys as _sys; _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__))); from paths import *  # repo-relative paths (tests/paths.py)
# UI check of panels/fed.html against the fed-sample branch (or the data branch). Serves the repo through playwright routing.
#   python ui_fed.py [repo_dir] [screenshot]
import asyncio, os, sys
from playwright.async_api import async_playwright

REPO = sys.argv[1] if len(sys.argv) > 1 else REPO
SHOT = sys.argv[2] if len(sys.argv) > 2 else OUT + "/fed.png"
PFX = "http://sandy.test/Villalobos8/sandy-terminal/preview/"


async def serve(route):
    rel = route.request.url[len(PFX):].split("?")[0].split("#")[0]
    p = os.path.join(REPO, rel)
    if os.path.isfile(p): await route.fulfill(path=p)
    else: await route.fulfill(status=404, body="nf")


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        pg = await b.new_page(viewport={"width": 1200, "height": 900})
        errs = []
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.route(PFX + "**", serve)
        await pg.goto(PFX + "panels/fed.html")
        await pg.wait_for_timeout(5000)
        print((await pg.inner_text("body"))[:2000])
        print("ERRORS", errs)
        rows = await pg.query_selector_all("tr[data-id]")
        print("rows", len(rows))
        if len(rows) > 5:
            await rows[5].click(); await pg.wait_for_timeout(2000)
            print("DETAIL", (await pg.inner_text(".detrow"))[:600])
        await pg.screenshot(path=SHOT)
        await b.close()

asyncio.run(main())
