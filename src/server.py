"""Web server for the calculus lessons. Start it by running main.py."""

import argparse
import json
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from src import day_length

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"
CITIES = day_length.load_cities()
LESSONS = {city: day_length.build_lesson(minutes) for city, minutes in CITIES.items()}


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

    def do_GET(self):
        url = urlsplit(self.path)
        if not url.path.startswith("/api/"):
            return super().do_GET()
        if url.path == "/api/cities":
            return self.send_json(list(CITIES))
        if url.path == "/api/observations":
            return self.send_json(day_length.pick_observation_days())
        city = parse_qs(url.query).get("city", [""])[0]
        if url.path == "/api/lesson" and city in LESSONS:
            return self.send_json(LESSONS[city])
        self.send_error(404)

    def send_json(self, data):
        body = json.dumps(data).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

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
