#!/usr/bin/env python3
"""Static server for looking at the panel in a browser.

Plain http.server sends no cache headers, so an edited js file keeps being
served from the browser's cache and you end up debugging code that is no
longer on disk. This sends no-store, so a reload always gets the file.

    python3 tools/serve.py [port]      # default 8777
"""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class NoCache(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8777
    root = Path(__file__).resolve().parent.parent
    handler = partial(NoCache, directory=str(root))
    print(f"serving {root} at http://127.0.0.1:{port} (no-store)")
    ThreadingHTTPServer(("127.0.0.1", port), handler).serve_forever()
