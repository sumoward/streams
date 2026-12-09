import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from app import application


class StreamsAppTest(unittest.TestCase):
    def setUp(self):
        self.temp = TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name) / "streams.json"
        override = patch.dict("os.environ", {"STREAMS_DATA": str(self.path)})
        override.start()
        self.addCleanup(override.stop)

    def request(self, route, method="GET"):
        result = {}

        def start(status, headers):
            result.update(status=status, headers=dict(headers))

        body = b"".join(application({"REQUEST_METHOD": method, "PATH_INFO": route}, start))
        return result["status"], result["headers"], body

    def test_snapshot_is_read_on_each_request_with_empty_fallback(self):
        status, headers, body = self.request("/api/streams")
        self.assertEqual(status, "200 OK")
        self.assertEqual(headers["Cache-Control"], "no-store")
        self.assertEqual(json.loads(body), {"board": None, "generated_at": None, "tickets": []})

        example = {
            "generated_at": "2026-01-02T00:00:00Z",
            "board": {"id": "example", "name": "Demo", "url": "https://example.org"},
            "tickets": [{"key": "EX-1", "title": "First", "note": "**Update**"}],
        }
        self.path.write_text(json.dumps(example), encoding="utf-8")
        self.assertIn("<strong>Update</strong>", json.loads(self.request("/api/streams")[2])["tickets"][0]["note_html"])
        example["tickets"][0]["title"] = "Second"
        self.path.write_text(json.dumps(example), encoding="utf-8")
        self.assertEqual(json.loads(self.request("/api/streams")[2])["tickets"][0]["title"], "Second")

    def test_invalid_snapshot_is_a_retryable_error(self):
        self.path.write_text("{", encoding="utf-8")
        with self.assertLogs(level="WARNING"):
            self.assertEqual(self.request("/api/streams")[0], "503 Service Unavailable")

    def test_notes_render_markdown_without_executable_html(self):
        self.path.write_text(json.dumps({"tickets": [
            {"key": "EX-1", "note": "[Board](https://example.org)\n\n<script>alert(1)</script>\n\n[unsafe](javascript:alert(1))"},
        ]}), encoding="utf-8")
        note = json.loads(self.request("/api/streams")[2])["tickets"][0]["note_html"]
        self.assertIn('<a href="https://example.org">Board</a>', note)
        self.assertNotIn("<script>", note)
        self.assertNotIn('href="javascript:', note)

    def test_notes_strip_html_comments_before_rendering_markdown(self):
        self.path.write_text(json.dumps({"tickets": [
            {"key": "EX-1", "note": "<!-- devin-status -->\n**Latest<!-- hidden\nmetadata --> update**"},
            {"key": "EX-2", "note": "<!-- devin-status -->"},
        ]}), encoding="utf-8")
        notes = [ticket["note_html"] for ticket in json.loads(self.request("/api/streams")[2])["tickets"]]
        self.assertEqual(notes, ["<p><strong>Latest update</strong></p>\n", ""])

    def test_dashboard_and_manifest_icons_are_served(self):
        status, _, page = self.request("/")
        self.assertEqual(status, "200 OK")
        self.assertIn(b'crossorigin="use-credentials"', page)
        for icon in json.loads(self.request("/manifest.webmanifest")[2])["icons"]:
            status, headers, body = self.request(icon["src"])
            self.assertEqual(status, "200 OK")
            self.assertEqual(headers["Content-Type"], "image/png")
            self.assertTrue(body.startswith(b"\x89PNG"))
        self.assertEqual(self.request("/streams.json")[0], "404 Not Found")
