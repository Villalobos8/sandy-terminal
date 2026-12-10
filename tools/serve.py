"""Serve your local copy of Sandy at http://villalobos8.localhost:8000/sandy-terminal/terminal.html

    python tools/serve.py [port]        (Windows: py tools\\serve.py)

Why that address: the panels build their data URLs from the page address (owner = first part of the host name,
repo = first folder of the path), exactly as on GitHub Pages. villalobos8.localhost always points to your own computer
in Chrome and Edge, so the data branch on GitHub is read as on the live site, while the HTML/JS come from this folder.

What does not work locally: anything that goes through Sandy's relay (Finnhub, Alpaca prices). The relay only answers
the live site's address (relay/sandy-relay.js, Origin check), so those panels show errors here. The headless tests mock
the relay instead (tests/workflow/harness.py).
"""
import functools, http.server, os, sys, threading, webbrowser

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.dirname(REPO)
NAME = os.path.basename(REPO)
PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 8000)


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")   # always serve the file as saved
        super().end_headers()

    def log_message(self, fmt, *args):
        if args and str(args[1])[:1] in "45":
            sys.stderr.write("%s %s\n" % (args[1], args[0]))


def main():
    if NAME != "sandy-terminal":
        print(f"note: this folder is called {NAME!r}; the panels expect 'sandy-terminal' as the repo name in the address")
    url = f"http://villalobos8.localhost:{PORT}/{NAME}/terminal.html"
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Handler, directory=ROOT))
    print(f"Serving {REPO}\n  open {url}\n  Ctrl+C to stop")
    if "--no-open" not in sys.argv:
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
