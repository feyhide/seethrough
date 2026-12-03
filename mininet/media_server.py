#!/usr/bin/env python3
"""Serve local DASH assets and save one browser telemetry payload per Mininet run."""

from __future__ import annotations

import argparse
import json
import re
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

RUN_NAME = re.compile(r"^[a-z0-9][a-z0-9-]{0,79}$")


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, root: Path, results: Path, **kwargs):
        self.root = root
        self.results = results
        super().__init__(*args, directory=str(root), **kwargs)

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path != "/results":
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        run = parse_qs(parsed.query).get("run", [""])[0]
        if not RUN_NAME.fullmatch(run):
            self.send_error(HTTPStatus.BAD_REQUEST, "invalid run name")
            return
        size = int(self.headers.get("Content-Length", "0"))
        if not 0 < size <= 20_000_000:
            self.send_error(HTTPStatus.REQUEST_ENTITY_TOO_LARGE, "invalid result size")
            return
        body = self.rfile.read(size)
        try:
            payload = json.loads(body)
        except json.JSONDecodeError:
            self.send_error(HTTPStatus.BAD_REQUEST, "invalid JSON")
            return
        destination = self.results / f"{run}.json"
        destination.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
        self.send_response(HTTPStatus.NO_CONTENT)
        self.end_headers()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, required=True)
    parser.add_argument("--results", type=Path, required=True)
    parser.add_argument("--host", default="10.0.0.1")
    parser.add_argument("--port", type=int, default=8080)
    args = parser.parse_args()
    args.root = args.root.resolve()
    args.results.mkdir(parents=True, exist_ok=True)
    if not (args.root / "manifest.mpd").is_file():
        parser.error(f"manifest.mpd is missing from {args.root}")
    server = ThreadingHTTPServer(
        (args.host, args.port),
        lambda *handler_args, **handler_kwargs: Handler(
            *handler_args, root=args.root, results=args.results, **handler_kwargs
        ),
    )
    print(f"Serving {args.root} on http://{args.host}:{args.port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
