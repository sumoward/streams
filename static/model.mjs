export const waitingLabel = "Waiting for input";

export const waiting = (ticket) =>
  ["waiting_for_user", "blocked"].includes(ticket.session?.status_detail);

export const prs = (ticket) => ticket.session?.pull_requests ?? [];

const openPR = (pr) => pr.state?.toLowerCase() === "open";

export const states = [
  ["Working", (ticket) => ticket.status === "Working"],
  [waitingLabel, waiting],
  ["In review", (ticket) => ticket.status === "In review"],
  ["Up next", (ticket) => ticket.status === "Up next"],
  ["Done", (ticket) => ticket.status === "Complete"],
  ["Open PRs", (ticket) => prs(ticket).some(openPR)],
];

export function summarize(tickets) {
  return [
    ["Total streams", tickets.length],
    ...states.filter(([label]) => label !== "Up next").map(([label, matches]) => [
      label,
      label === "Open PRs"
        ? new Set(tickets.flatMap(prs).filter(openPR).map((pr) => pr.url)).size
        : tickets.filter(matches).length,
    ]),
  ];
}

export function select(tickets, { folder, state, search }) {
  const query = search.trim().toLowerCase();
  const matchState = states.find(([label]) => label === state)?.[1];
  return tickets.filter((ticket) =>
    (!folder || ticket.folder === folder) &&
    (!matchState || matchState(ticket)) &&
    [ticket.key, ticket.title, ticket.folder, ticket.status, ticket.session?.title]
      .some((value) => value?.toLowerCase().includes(query))
  );
}

export function sessionState(ticket) {
  if (waiting(ticket)) return [waitingLabel, "waiting"];
  if (!ticket.session) return ["No session", "neutral"];
  const { status, status_detail: detail } = ticket.session;
  if (detail === "finished" || status === "finished") return ["Finished", "done"];
  if (status === "exit") return ["Ended", "neutral"];
  if (status === "running") return [detail === "working" ? "Working" : "Running", "active"];
  if (status === "suspended") return ["Suspended", "neutral"];
  const label = (detail || status || "Unknown").replaceAll("_", " ");
  return [label.charAt(0).toUpperCase() + label.slice(1), "neutral"];
}

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto", style: "long" });

export function updatedAt(value, now = Date.now()) {
  const date = Date.parse(value);
  if (!Number.isFinite(date)) return "—";
  const seconds = (date - now) / 1000;
  if (Math.abs(seconds) < 60) return "Just now";
  for (const [unit, size] of [["year", 31536000], ["month", 2592000], ["day", 86400], ["hour", 3600], ["minute", 60]]) {
    if (Math.abs(seconds) >= size) return relative.format(Math.trunc(seconds / size), unit);
  }
}
