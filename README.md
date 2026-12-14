# Streams

A read-only dashboard for parallel Devin work. View board tickets alongside
their child sessions and pull requests, filter by folder or state, search,
and expand the latest status notes. The dashboard checks for updates every minute.

## Run locally

With Python 3.10 or later:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/waitress-serve --listen=127.0.0.1:8101 app:application
```

Open http://127.0.0.1:8101. Waitress serves the app in production as well.
The app does not authenticate its own requests; keep it behind an authenticated
Devin App or equivalent access control if serving real board data.

## Snapshot data

The app reads `/home/ubuntu/streams-data/streams.json` on each API request.
Set `STREAMS_DATA=/path/to/streams.json` before starting Waitress to use a different
path. Keep snapshots outside the checkout and publish them by atomic rename so
the dashboard never reads a partial write. The app does not fetch board data,
and it shows an empty state if the snapshot does not exist.

Minimal example:

```json
{
  "generated_at": "2026-01-02T00:00:00Z",
  "board": {"id": "example", "name": "Tasks", "url": "https://example.org/board"},
  "tickets": [
    {
      "key": "T-1",
      "title": "Example stream",
      "url": null,
      "status": "Working",
      "status_category": "working",
      "folder": "Setup",
      "priority": null,
      "note": "Latest **markdown** update.",
      "session": null
    }
  ]
}
```

## Tests

```sh
.venv/bin/python -m unittest discover -s tests
node --test tests/model.test.mjs
```

## Documentation

- [Wiki seed pages](wiki/Home.md) in this repository (to be published to the GitHub wiki)
- [Contributing](CONTRIBUTING.md)
- [Security policy](SECURITY.md)
- [Code of conduct](CODE_OF_CONDUCT.md)

## Licence

MIT — see [LICENSE](LICENSE).
