import os as _os, sys as _sys; _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)) + '/..'); from paths import *  # repo-relative paths (tests/paths.py)
import sys; sys.path.insert(0, TESTS)
from harness import *
from playwright.sync_api import sync_playwright
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS); pg = b.new_page(); pg.route('**/*', route)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://sandy.test/sandy-terminal/panels/regime.html'); pg.wait_for_timeout(3000)
    print(pg.inner_text('#view')[:700]); print("errors:", errs or "none"); b.close()
