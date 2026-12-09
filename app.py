import json
import logging
import os
from pathlib import Path
import re

from markdown_it import MarkdownIt


STATIC = Path(__file__).resolve().parent / "static"
DEFAULT_DATA = "/home/ubuntu/streams-data/streams.json"
MARKDOWN = MarkdownIt("commonmark", {"html": False}).disable("image")
HTML_COMMENT = re.compile(r"<!--.*?-->", re.DOTALL)
ASSETS = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/styles.css": ("styles.css", "text/css; charset=utf-8"),
    "/dashboard.mjs": ("dashboard.mjs", "text/javascript; charset=utf-8"),
    "/model.mjs": ("model.mjs", "text/javascript; charset=utf-8"),
    "/manifest.webmanifest": ("manifest.webmanifest", "application/manifest+json"),
    "/icon.png": ("icon.png", "image/png"),
    "/icon-512.png": ("icon-512.png", "image/png"),
}


def snapshot():
    try:
        data = json.loads(Path(os.environ.get("STREAMS_DATA", DEFAULT_DATA)).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {"generated_at": None, "board": None, "tickets": []}

    if not isinstance(data, dict) or not isinstance(data.get("tickets"), list):
        raise ValueError("Expected a snapshot with a tickets list")
    for ticket in data["tickets"]:
        if not isinstance(ticket, dict):
            raise ValueError("Expected a ticket object")
        note = HTML_COMMENT.sub("", ticket.get("note") or "")
        ticket["note_html"] = MARKDOWN.render(note)
    return data


def respond(start_response, status, content_type, body, *, head=False):
    start_response(status, [
        ("Content-Type", content_type),
        ("Content-Length", str(len(body))),
        ("Cache-Control", "no-store"),
        ("X-Content-Type-Options", "nosniff"),
        ("Content-Security-Policy", "default-src 'self'; object-src 'none'; base-uri 'none'"),
    ])
    return [b"" if head else body]


def application(environ, start_response):
    method, route = environ["REQUEST_METHOD"], environ["PATH_INFO"]
    if method not in ("GET", "HEAD"):
        start_response("405 Method Not Allowed", [("Allow", "GET, HEAD"), ("Content-Length", "0")])
        return [b""]

    status = "200 OK"
    if route == "/api/streams":
        content_type = "application/json; charset=utf-8"
        try:
            body = json.dumps(snapshot()).encode("utf-8")
        except (OSError, ValueError, KeyError, TypeError):
            logging.warning("Streams snapshot could not be read or parsed")
            status = "503 Service Unavailable"
            body = b'{"error":"The Streams snapshot is unavailable."}'
    elif route in ASSETS:
        filename, content_type = ASSETS[route]
        body = (STATIC / filename).read_bytes()
    else:
        status, content_type, body = "404 Not Found", "text/plain; charset=utf-8", b"Not found"

    return respond(start_response, status, content_type, body, head=method == "HEAD")
