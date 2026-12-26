"""Serve the calculus lessons at http://127.0.0.1:8000.

Run:  python src/server.py [--port 8000] [--no-browser]
"""

import argparse
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"


class LessonServer(ThreadingHTTPServer):
    # On Windows, address reuse would let two servers silently share a port.
    allow_reuse_address = False


class LessonHandler(SimpleHTTPRequestHandler):
    # Set these explicitly because Windows registry settings can override them.
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".html": "text/html; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
    }

    def end_headers(self):
        # Make the browser check for edits on every refresh.
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def main():
    parser = argparse.ArgumentParser(description="Run the calculus lessons website.")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--no-browser", action="store_true", help="don't open a browser")
    args = parser.parse_args()

    handler = partial(LessonHandler, directory=str(FRONTEND_DIR))
    try:
        # 127.0.0.1 keeps the site private to this computer.
        server = LessonServer(("127.0.0.1", args.port), handler)
    except OSError as error:
        raise SystemExit(f"Could not use port {args.port} ({error}). Try --port 8001.")

    url = f"http://127.0.0.1:{args.port}"
    print(f"Calculus lessons are running at {url} (press Ctrl+C to stop)", flush=True)
    if not args.no_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("Stopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
