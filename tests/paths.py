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
