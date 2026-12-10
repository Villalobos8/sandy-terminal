"""Download what the tests need into tests/.data (git-ignored). Run from anywhere:  python tests/fetch_data.py

  - a snapshot of the `data` branch (symbols.json, rates.json, edgar/, fed/, earn/, ...) read through git, so no API key is needed
  - the GridStack build the terminal loads (npm package gridstack@10.3.1), for ui_controls.py
Needs git; the GridStack step also needs npm (Node.js). Re-run it to refresh the snapshot.
"""
import io, os, shutil, subprocess, sys, tarfile

TESTS = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(TESTS)
DATA = os.path.join(TESTS, ".data")
GRIDSTACK = "gridstack@10.3.1"   # keep in step with the version in terminal.html


def run(*cmd, **kw):
    return subprocess.run(cmd, cwd=REPO, check=True, **kw)


def main():
    os.makedirs(DATA, exist_ok=True)
    print("fetching the data branch (shallow) ...")
    run("git", "fetch", "--depth", "1", "origin", "data")
    tar = run("git", "archive", "--format=tar", "FETCH_HEAD", stdout=subprocess.PIPE).stdout
    with tarfile.open(fileobj=io.BytesIO(tar)) as t:
        t.extractall(DATA, filter="data") if sys.version_info >= (3, 12) else t.extractall(DATA)
    print("  ->", DATA)
    npm = shutil.which("npm")
    if not npm:
        print("npm not found: skipped GridStack (only ui_controls.py needs it)")
        return
    gs = os.path.join(DATA, "gridstack")
    os.makedirs(gs, exist_ok=True)
    name = subprocess.run([npm, "pack", GRIDSTACK, "--silent"], cwd=gs, check=True, stdout=subprocess.PIPE, text=True).stdout.strip().splitlines()[-1]
    with tarfile.open(os.path.join(gs, name)) as t:
        t.extractall(gs, filter="data") if sys.version_info >= (3, 12) else t.extractall(gs)
    print("  ->", os.path.join(gs, "package", "dist"))


if __name__ == "__main__":
    main()
