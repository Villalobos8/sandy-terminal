"""Repo-relative paths shared by the Python tests, so they run from any clone on any OS.

    REPO       the repository root (this file's parent folder)
    ROOT       the folder that holds the repository: the test harnesses serve http://sandy.test/sandy-terminal/...
               from ROOT, so the clone's folder must keep its default name, sandy-terminal
    TESTS      this tests/ folder
    DATA       tests/.data: a copy of the data branch, made by `python tests/fetch_data.py` (git-ignored)
    GRIDSTACK  tests/.data/gridstack: the real GridStack build used by ui_controls.py (fetched by the same script)
    OUT        tests/.out: screenshots and scratch output (git-ignored)
    CHROME     a Chrome/Chromium executable: $CHROME_PATH, else Playwright's own Chromium (`playwright install chromium`)
"""
import os, sys

TESTS = os.path.dirname(os.path.abspath(__file__)).replace("\\", "/")
REPO = os.path.dirname(TESTS)
ROOT = os.path.dirname(REPO)
DATA = TESTS + "/.data"
GRIDSTACK = DATA + "/gridstack/package/dist"
OUT = TESTS + "/.out"
CHROME = os.environ.get("CHROME_PATH") or None
CHROME_ARGS = ["--no-sandbox"] if sys.platform.startswith("linux") else []
os.makedirs(OUT, exist_ok=True)
if os.path.basename(REPO) != "sandy-terminal":
    print(f"warning: the repository folder is named {os.path.basename(REPO)!r}; the UI tests expect 'sandy-terminal'", file=sys.stderr)

# terminal.html loads GridStack with Subresource Integrity (integrity="sha384-…"). The UI tests answer that request
# themselves (a stub or a local copy, without CORS headers), which the browser would refuse, so every page the tests
# serve from a file has its integrity/crossorigin attributes removed. Only the test copy changes, never the repo file.
try:
    import re as _re
    from playwright.sync_api import Route as _Route
    _fulfill = _Route.fulfill
    def _fulfill_no_sri(self, *a, path=None, **kw):
        if path and str(path).endswith(".html") and "body" not in kw:
            with open(path, encoding="utf-8") as f:
                body = _re.sub(r'\s(?:integrity="[^"]*"|crossorigin="[^"]*")', "", f.read())
            kw.setdefault("content_type", "text/html")
            return _fulfill(self, *a, body=body, **kw)
        return _fulfill(self, *a, path=path, **kw)
    _Route.fulfill = _fulfill_no_sri
except ImportError:
    pass
