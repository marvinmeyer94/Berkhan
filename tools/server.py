#!/usr/bin/env python3
"""Lokaler Vorschau-Server ohne Browser-Cache.  Aufruf: python3 tools/server.py [port]"""

import functools
import http.server
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    handler = functools.partial(Handler, directory=str(ROOT))
    with http.server.ThreadingHTTPServer(("127.0.0.1", PORT), handler) as httpd:
        print(f"Markenscheune läuft auf http://localhost:{PORT}  (Beenden: Strg+C)")
        httpd.serve_forever()
