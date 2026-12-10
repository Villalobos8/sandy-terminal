# Getting started: working on Sandy in VS Code

This is the day-to-day setup for editing Sandy on your own computer. Sandy has no build step: the terminal is plain HTML and
JavaScript served by GitHub Pages, and the data comes from Python jobs that run on GitHub Actions. So "working locally" means:
edit files, look at them in your browser, run the tests, then push a branch and merge it.

## 1. What to install (once)

| Tool | Needed for | Windows install |
|---|---|---|
| VS Code | editing | https://code.visualstudio.com |
| Git | cloning, committing, pushing | `winget install --id Git.Git -e` |
| Node.js LTS | the unit tests (`tests/**/*.test.js`) | `winget install --id OpenJS.NodeJS.LTS -e` |
| Python 3.12 | the local server, the browser tests, the data scripts | `winget install --id Python.Python.3.12 -e` |

On Windows, start Python with `py` (typing `python` can open the Microsoft Store). Close and reopen terminals after installing.

Tell Git who you are, with GitHub's private no-reply address so your real email never appears in the public history:

```
git config --global user.name "Your Name"
git config --global user.email "<id>+<username>@users.noreply.github.com"   # GitHub › Settings › Emails
```

## 2. Clone and open

```
git clone https://github.com/Villalobos8/sandy-terminal.git
```

Keep the folder name `sandy-terminal`: the local server and the browser tests put it in the page address, as GitHub Pages does.
Then in VS Code: **File › Open Folder** › `sandy-terminal`. Accept "Install" for the recommended extensions
(Claude Code, Python, GitHub Pull Requests, GitHub Actions, YAML; see `.vscode/extensions.json`).

## 3. One-time Python environment

**Terminal › Run Task… › Sandy: set up Python environment.** It creates `.venv/` (git-ignored), installs
`requirements-dev.txt` and Playwright's own Chromium for the browser tests. Then **Sandy: fetch test data**, which copies
the `data` branch and GridStack into `tests/.data/` (git-ignored; re-run it to refresh).

## 4. See your changes: serve Sandy locally

**Ctrl+Shift+B** (task "Sandy: serve locally") or `py tools\serve.py`. It opens

    http://villalobos8.localhost:8000/sandy-terminal/terminal.html

`villalobos8.localhost` always points to your own computer in Chrome and Edge. The panels work out where the data lives from
the page address, so with this address they read the real `data` branch on GitHub while the HTML and JS come from your folder.
Save a file and reload the panel (⟳) to see it.

Limits of local serving:
- Prices and anything else through Sandy's relay (Finnhub, Alpaca) fail locally: the relay only answers the live site's
  address (`relay/sandy-relay.js`). Check those on the live site after merging, or with the browser tests, which mock the relay.
- The browser stores layouts, watchlist and keys per site address, so local settings are separate from the live site's.

## 5. Tests

| What | How |
|---|---|
| All unit tests (node, no packages) | **Terminal › Run Task… › Sandy: unit tests** (Ctrl+Shift+P "Run Test Task"), or `node tests/run-unit.js` |
| One test file (node or Python) | open it, then task **Sandy: run this test file**, or **Run and Debug › Debug this …** for breakpoints |
| Browser (UI) tests | `tests/ui_*.py`, `tests/*/ui_*.py`, run one at a time as above. They load the page headless, serve this folder, mock the relay and print `PASS` / `FAIL` lines |
| Statistics references | `tests/quant/ref.py`, `ref2.py` regenerate `ref.json` / `ref2.json` from statsmodels and scipy; `assets/sandyquant.js` must match them |

Paths are relative to the clone (`tests/paths.py` for Python, the first line of each `.test.js` for node). Screenshots go to
`tests/.out/`. A few browser tests use mock data that ends on a fixed date and flag it as stale after a few days (for example
`quant/ui_quant.py` "no data-check flag"): that is the fixture's age, not a bug. Lines like
`net::ERR_FAILED` in a test's error list are third-party widgets the test blocks on purpose.

## 6. Keys and secrets (never in the repo)

| Secret | Where it lives | Used by |
|---|---|---|
| FRED_API_KEY, SEC_CONTACT, BSKY_HANDLE, BSKY_APP_PASSWORD, HF_TOKEN | GitHub › repo Settings › Secrets and variables › Actions | the data jobs in `.github/workflows` |
| Finnhub / Alpaca keys behind the relay | Cloudflare Worker settings | `relay/sandy-relay.js` |
| Your own Finnhub key (optional) | your browser only (WATCHLIST › EDIT) | the watchlist |

To run a data script on your own computer, copy `.env.example` to `.env` (git-ignored) and fill in only what that script needs.
VS Code's Python run and debug load `.env` automatically. Never paste a key into a file that git tracks, an issue or a commit
message; if one leaks, revoke it at the provider first, then remove it.

## 7. Everyday Git

1. Start from up-to-date `main` (Source Control › ⋯ › Pull), then create a branch (status bar, bottom left).
2. Edit, serve, test. Commit from the Source Control view.
3. Publish the branch and open a pull request (GitHub Pull Requests view). Changes reach the live site only when merged to `main`.

`main` is live on GitHub Pages; `preview` is staging. Never edit the `data` or `data-pos` branches: the jobs force-push them.

## 8. Claude Code in VS Code

With the Claude Code extension, Claude reads `CLAUDE.md` at the start of every session: the project's rules, layout
and open items. Keep it current when something important changes. Anything private (local paths, plans, strategy) goes in
`CLAUDE.local.md`, which Claude Code also reads and git ignores: this repository is public.
