import assert from "node:assert/strict";
import { test } from "node:test";
import { select, sessionState, summarize, updatedAt } from "../static/model.mjs";

const open = { url: "https://example.org/pull/7", state: "OPEN" };
const tickets = [
  { key: "ST-1", title: "Photo library", folder: "Cloud Space", status: "Working",
    session: { status: "running", status_detail: "waiting_for_user", pull_requests: [open] } },
  { key: "ST-2", title: "Repository audit", folder: "Repo refresh", status: "In review",
    session: { status: "suspended", status_detail: "blocked", pull_requests: [open] } },
  { key: "ST-3", title: "Set up dashboard", folder: "Setup", status: "Complete", session: null },
  { key: "ST-4", title: "Photo index", folder: "Cloud Space", status: "Up next", session: null },
];

test("summary counts ticket statuses, both waiting details, and unique open PRs", () => {
  assert.deepEqual(Object.fromEntries(summarize(tickets)), {
    "Total streams": 4, Working: 1, "Waiting for Brian": 2, "In review": 1, Done: 1, "Open PRs": 1,
  });
});

test("folder, state, and case-insensitive search combine", () => {
  assert.deepEqual(select(tickets, { folder: "Cloud Space", state: "Waiting for Brian", search: " PHOTO " }), [tickets[0]]);
  assert.deepEqual(select(tickets, { folder: "", state: "Up next", search: "st-4" }), [tickets[3]]);
  assert.deepEqual(select(tickets, { folder: "Setup", state: "Working", search: "" }), []);
});

test("blocked sessions take priority over raw session status, and absent sessions are labeled", () => {
  assert.deepEqual(sessionState(tickets[1]), ["Waiting for Brian", "waiting"]);
  assert.deepEqual(sessionState(tickets[2]), ["No session", "neutral"]);
});

test("updates use relative time with a fallback for unknown dates", () => {
  const now = Date.parse("2026-01-02T12:00:00Z");
  assert.equal(updatedAt("2026-01-02T11:00:00Z", now), "1 hour ago");
  assert.equal(updatedAt(undefined, now), "—");
});
