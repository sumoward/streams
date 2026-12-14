# AI Lessons Learned — Streams

This page captures what I learned while building, modernizing, and testing **streams** with AI coding tools.

## Key Takeaways

- Building a dedicated read-only dashboard with AI made tracking many concurrent Devin sessions and PRs far easier than hopping across tabs.
- Small polish passes—like stripping HTML comments from status notes—significantly improved signal-to-noise in the UI.
- Keeping the dashboard strictly read-only with periodic polling avoided accidental state mutations while staying simple to run.

## Workflow Notes

- I keep verification automated (unit tests, linters, or offline checks) so AI-assisted changes are validated objectively rather than by eye.
- I review security-sensitive paths—credentials, proxy headers, serialization, and file I/O—explicitly before publishing a repository.
