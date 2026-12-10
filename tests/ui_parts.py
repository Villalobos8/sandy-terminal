import os as _os, sys as _sys; _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__))); from paths import *  # repo-relative paths (tests/paths.py)
# UI check of panel parts (#v=…) and the screens built from them, against the live data branch.
# Serves the local repo as if it were the GitHub Pages site (playwright routing).   python ui_parts.py [repo_dir]
import asyncio, os, sys
from playwright.async_api import async_playwright

REPO = sys.argv[1] if len(sys.argv) > 1 else REPO
PFX = "https://villalobos8.github.io/sandy-terminal/"
PAGES = ["panels/fed.html#v=sum", "panels/fed.html#v=chart", "panels/fed.html#v=words", "panels/fed.html#v=people", "panels/fed.html#v=texts",
         "panels/crowd.html#f=CROWD&v=sum&s=NASDAQ:NVDA&lb=NVDA US", "panels/crowd.html#f=CROWD&v=attn&s=NASDAQ:NVDA&lb=NVDA US",
         "panels/crowd.html#f=CROWD&v=tone&s=NASDAQ:NVDA&lb=NVDA US", "panels/crowd.html#f=CROWD&v=emo&s=NASDAQ:NVDA&lb=NVDA US",
         "panels/crowd.html#f=CROWD&v=ex&s=NASDAQ:NVDA&lb=NVDA US", "panels/alt.html#f=ALT&v=attn&s=NASDAQ:NVDA&lb=NVDA US",
         "panels/alt.html#f=ALT&v=cong&s=NASDAQ:NVDA&lb=NVDA US", "panels/macro.html#f=ECST&v=us", "panels/macro.html#f=ECST&v=world"]


async def serve(route):
    rel = route.request.url[len(PFX):].split("?")[0].split("#")[0] or "index.html"
    p = os.path.join(REPO, rel)
    if os.path.isfile(p): await route.fulfill(path=p)
    else: await route.fulfill(status=404, body="nf")


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        for u in PAGES:
            pg = await b.new_page(viewport={"width": 900, "height": 700})
            errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            await pg.route(PFX + "**", serve)
            await pg.goto(PFX + u)
            await pg.wait_for_timeout(4500)
            heads = await pg.eval_on_selector_all("#view > *", "els => els.filter(e => e.style.display !== 'none').map(e => e.classList.contains('grp') ? '[' + e.textContent.trim().slice(0, 40) + ']' : e.tagName)")
            txt = (await pg.inner_text("#view"))[:160].replace("\n", " | ")
            print("==", u, "\n  shown:", heads[:14], "\n  text:", txt, "\n  errors:", errs)
            await pg.close()
        await b.close()

asyncio.run(main())
