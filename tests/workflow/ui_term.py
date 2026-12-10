import os as _os, sys as _sys; _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)) + '/..'); from paths import *  # repo-relative paths (tests/paths.py)
import sys; sys.path.insert(0, TESTS)
from harness import *
from playwright.sync_api import sync_playwright
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS)
    ctx = b.new_context(viewport={'width': 1600, 'height': 1000}); pg = ctx.new_page(); pg.route('**/*', route)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://sandy.test/sandy-terminal/terminal.html'); pg.wait_for_timeout(2500)
    ids = lambda: pg.evaluate('grid.engine.nodes.map(n=>n.id)')
    def run(c, w=1500): pg.fill('#cmd', ''); pg.type('#cmd', c); pg.wait_for_timeout(400); pg.press('#cmd', 'Enter'); pg.wait_for_timeout(w)
    for c in ["JRNL", "BRIEF", "ASK"]:
        run(c); print(c, "|", pg.inner_text('#msg')[:60], "|", [i for i in ids() if i.startswith('fn|')][-1:])
    run("DESK", 2500); print("DESK tab panels:", ids(), "|", pg.inner_text('#msg')[:60])
    pg.reload(); pg.wait_for_timeout(2500); print("after reload:", ids())
    run("HELP", 1500); hf = [f for f in pg.frames if 'help.html' in f.url]
    print("HELP lists WORKFLOW:", 'WORKFLOW' in hf[-1].inner_text('body') if hf else 'no help frame')
    print("errors:", errs or "none"); b.close()
