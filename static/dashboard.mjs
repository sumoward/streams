import { prs, select, sessionState, states, summarize, updatedAt, waiting, waitingLabel } from "./model.mjs";

const el = (id) => document.getElementById(id);
const expanded = new Set();
const filters = { folder: "", state: "", search: "" };
const absoluteTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
let current;
let pending = false;

function element(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}

function safeURL(url) {
  try {
    const parsed = new URL(url);
    if (["https:", "http:"].includes(parsed.protocol)) return parsed;
  } catch {
    return null;
  }
  return null;
}

function link(url, label, className) {
  const target = safeURL(url);
  if (!target) return element("span", className, label);
  const anchor = element("a", className, label);
  anchor.href = target.href;
  return anchor;
}

function badge(label, color) {
  return element("span", `badge ${color}`, label);
}

function chips(container, kind, options, allLabel) {
  if (container.dataset.options !== JSON.stringify(options)) {
    container.dataset.options = JSON.stringify(options);
    if (!options.includes(filters[kind])) filters[kind] = "";
    container.replaceChildren(...["", ...options].map((value) => {
      const button = element("button", "chip", value || allLabel);
      button.type = "button";
      button.dataset.value = value;
      button.addEventListener("click", () => {
        filters[kind] = value;
        chips(container, kind, options, allLabel);
        renderRows();
      });
      return button;
    }));
  }
  for (const button of container.children) {
    button.setAttribute("aria-pressed", button.dataset.value === filters[kind]);
  }
}

function cell(label, ...children) {
  const box = element("div", "cell");
  box.append(element("span", "mobile-label", label), ...children);
  return box;
}

function row(ticket) {
  const item = element("li", `stream${waiting(ticket) ? " needs-attention" : ""}`);
  const grid = element("div", "stream-row");
  const name = element("div", "stream-name");
  name.append(link(ticket.url, ticket.title || ticket.key, "stream-title"),
    element("span", "metadata", [ticket.folder, ticket.key].filter(Boolean).join(" · ")));

  const ticketTone = { Working: "active", "In review": "review", Complete: "done" }[ticket.status] || "neutral";
  const session = cell("Session", badge(...sessionState(ticket)));
  const sessionLink = link(ticket.session?.url, "Open session ↗", "metadata session-link");
  if (sessionLink.tagName === "A") session.append(sessionLink);
  const date = ticket.session?.updated_at;
  const time = element("time", "updated", updatedAt(date));
  if (Number.isFinite(Date.parse(date))) {
    time.dateTime = date;
    time.title = absoluteTime.format(new Date(date));
  }

  const pullRequests = prs(ticket).map((pr) => {
    const state = pr.state?.toLowerCase() || "unknown";
    const number = safeURL(pr.url)?.pathname.match(/\/(\d+)\/?$/)?.[1];
    const prLink = link(pr.url, number ? `#${number}` : "PR", "pr-link");
    const wrapper = element("span", "pr");
    wrapper.append(prLink, badge(state, { open: "done", merged: "review" }[state] || "neutral"));
    return wrapper;
  });
  grid.append(name, cell("Ticket", badge(ticket.status || "Unknown", ticketTone)), session,
    cell("Updated", time), cell("Pull requests", ...(pullRequests.length ? pullRequests : [element("span", "metadata", "—")])));
  item.append(grid);

  if (ticket.note_html) {
    const note = element("div", "note");
    note.id = `note-${ticket.key}`;
    note.hidden = !expanded.has(ticket.key);
    note.innerHTML = ticket.note_html;
    const button = element("button", "note-toggle", note.hidden ? "Show note" : "Hide note");
    button.type = "button";
    button.setAttribute("aria-controls", note.id);
    button.setAttribute("aria-expanded", !note.hidden);
    button.addEventListener("click", () => {
      note.hidden = !note.hidden;
      if (note.hidden) expanded.delete(ticket.key);
      else expanded.add(ticket.key);
      button.textContent = note.hidden ? "Show note" : "Hide note";
      button.setAttribute("aria-expanded", !note.hidden);
    });
    grid.append(button);
    item.append(note);
  }
  return item;
}

function renderRows() {
  if (!current) return;
  const { tickets } = current;
  const visible = select(tickets, filters);
  el("streams").replaceChildren(...visible.map(row));
  el("result-count").textContent = `${visible.length} of ${tickets.length} streams`;
  const empty = el("empty");
  empty.hidden = visible.length > 0;
  empty.textContent = tickets.length ? "No streams match your filters." :
    current.generated_at ? "There are no streams on this board yet." : "No board snapshot yet. Streams will appear after the first sync.";
}

function renderBoard() {
  const { board, tickets, generated_at: generatedAt } = current;
  const boardURL = safeURL(board?.url);
  el("board").hidden = !boardURL;
  if (boardURL) el("board").href = boardURL.href;
  const cards = summarize(tickets).map(([label, count]) => {
    const card = element("div", `stat${label === waitingLabel && count ? " stat-waiting" : ""}`);
    card.append(element("span", "stat-label", label), element("strong", "stat-number", count));
    return card;
  });
  el("summary").replaceChildren(...cards);
  el("refreshed").textContent = Number.isFinite(Date.parse(generatedAt))
    ? `Last refreshed: ${absoluteTime.format(new Date(generatedAt))}`
    : "Last refreshed: no snapshot";
  const folders = [...new Set(tickets.map((ticket) => ticket.folder).filter(Boolean))].sort();
  chips(el("folders"), "folder", folders, "All folders");
  chips(el("states"), "state", states.map(([label]) => label), "All states");
  renderRows();
}

async function refresh() {
  if (pending) return;
  pending = true;
  const button = el("refresh");
  button.setAttribute("aria-busy", "true");
  try {
    const response = await fetch("/api/streams", { cache: "no-store" });
    if (!response.ok) throw new Error(response.statusText);
    const data = await response.json();
    if (!current || JSON.stringify(current) !== JSON.stringify(data)) {
      current = data;
      renderBoard();
    } else {
      for (const time of el("streams").querySelectorAll("time[datetime]")) {
        time.textContent = updatedAt(time.dateTime);
      }
    }
    el("error").hidden = true;
  } catch {
    el("error").textContent = current
      ? "Could not refresh streams. Showing the last available snapshot."
      : "Could not load streams. Try refreshing.";
    el("error").hidden = false;
    if (!current) el("empty").hidden = true;
  } finally {
    button.removeAttribute("aria-busy");
    pending = false;
  }
}

el("search").addEventListener("input", (event) => {
  filters.search = event.target.value;
  renderRows();
});
el("refresh").addEventListener("click", refresh);
refresh();
setInterval(refresh, 60_000);
