#!/usr/bin/env python3
"""Offline benchmark viewer server.

Serves a fully static, dependency-free viewer plus a single JSON endpoint
with the parsed log data. No network access required or used.

Usage: python3 server.py [--port 8017] [--no-cache]
"""
import argparse
import json
import os
import sys
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path

from bench_data import load_bundle

ROOT = Path(__file__).parent.resolve()
STATIC = ROOT / "static"

CACHE_BUNDLE = None
CACHE_STAMP = None


def get_bundle():
    """Load the parsed bundle; reload when the logs change under data/."""
    global CACHE_BUNDLE, CACHE_STAMP
    stamp = _logs_stamp()
    if CACHE_BUNDLE is None or CACHE_STAMP != stamp:
        CACHE_BUNDLE = load_bundle(str(ROOT / "data"))
        CACHE_STAMP = stamp
    return CACHE_BUNDLE


def _logs_stamp():
    stamps = []
    for path in sorted((ROOT / "data").rglob("*.jsonl")):
        try:
            stamps.append((str(path), os.stat(path).st_mtime_ns))
        except OSError:
            pass
    return tuple(stamps)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(STATIC), **kwargs)

    def log_message(self, fmt, *args):
        sys.stdout.write("%s - %s\n" % (self.address_string(), fmt % args))
        sys.stdout.flush()

    def do_GET(self):
        if self.path.split("?")[0] == "/api/bundle":
            self._send_bundle()
            return
        super().do_GET()

    def _send_bundle(self):
        payload = json.dumps(get_bundle(), separators=(",", ":")).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(payload)

    def guess_type(self, path):
        # SimpleHTTPRequestHandler only maps ~40 extensions; serve JS correctly
        from mimetypes import guess_type
        kind = guess_type(path)[0]
        return kind or super().guess_type(path)


def main():
    ap = argparse.ArgumentParser(description="Offline benchmark viewer")
    ap.add_argument("--port", type=int, default=8017)
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--no-cache", action="store_true", help="disable bundle cache")
    args = ap.parse_args()

    if args.no_cache:
        global CACHE_BUNDLE, CACHE_STAMP
        CACHE_BUNDLE = None
        CACHE_STAMP = None

    server = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"Benchmark viewer serving on http://{args.host}:{args.port}/")
    print(f"Static files: {STATIC}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
