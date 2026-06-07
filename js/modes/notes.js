import { groupByTopic, TOPICS } from "../content.js";
import { renderMarkdown } from "../markdown.js";
import { isKnown, toggleKnown } from "../storage.js";

export function mountNotes(env) {
  const { root, ticketNum, getTicket, go, setTutorContext } = env;
  const layout = document.createElement("div");
  layout.className = "notes-layout";
  layout.innerHTML = `
    <aside class="notes-sidebar">
      <div class="notes-search">
        <input type="search" id="notes-q" placeholder="Поиск по билетам…" autocomplete="off" />
      </div>
      <div class="notes-list" id="notes-list"></div>
    </aside>
    <section class="notes-content" id="notes-content"></section>
  `;
  root.appendChild(layout);

  const listEl = layout.querySelector("#notes-list");
  const contentEl = layout.querySelector("#notes-content");
  const qEl = layout.querySelector("#notes-q");

  let query = "";

  function renderList() {
    listEl.innerHTML = "";
    const q = query.trim().toLowerCase();
    const groups = groupByTopic();
    for (const g of groups) {
      const items = g.items.filter((t) => {
        if (!q) return true;
        return (
          String(t.number).includes(q) ||
          t.title.toLowerCase().includes(q) ||
          (t.body || "").toLowerCase().includes(q)
        );
      });
      if (!items.length) continue;
      const h = document.createElement("div");
      h.className = "notes-topic";
      h.textContent = g.info.label;
      listEl.appendChild(h);
      for (const t of items) {
        const known = isKnown(t.number);
        const item = document.createElement("div");
        item.className = "notes-item" + (t.number === ticketNum ? " active" : "") + (known ? " known" : "");
        item.dataset.num = t.number;
        item.innerHTML = `
          <input type="checkbox" ${known ? "checked" : ""} title="Помечено как изученное" />
          <span class="topic-dot" style="background:${g.info.color}"></span>
          <span class="num">${String(t.number).padStart(2, "0")}</span>
          <span class="title" title="${escape(t.title)}">${escape(t.title)}</span>
        `;
        item.querySelector("input").addEventListener("click", (e) => {
          e.stopPropagation();
          toggleKnown(t.number);
          renderList();
        });
        item.addEventListener("click", () => go("notes", { t: t.number }));
        listEl.appendChild(item);
      }
    }
  }

  function renderContent() {
    contentEl.innerHTML = "";
    if (!ticketNum) {
      contentEl.innerHTML = `
        <div class="ticket-empty">
          <p>Выбери билет слева, чтобы начать.</p>
          <p>Всего ${groupByTopic().reduce((s, g) => s + g.items.length, 0)} билетов.</p>
        </div>`;
      setTutorContext && setTutorContext(null);
      return;
    }
    const t = getTicket(ticketNum);
    if (!t) {
      contentEl.innerHTML = `<div class="ticket-empty"><p>Билет №${ticketNum} не найден.</p></div>`;
      return;
    }
    const topic = TOPICS[t.topic];
    const sourceWarn = t.source === "ai"
      ? `<div class="source-warn">⚠️ Этот билет написан с нуля (в исходном PDF Воронина его не было). Желательно сверить с конспектом лекций.</div>`
      : "";
    contentEl.innerHTML = `
      <div class="ticket-meta">
        <span class="topic-badge" style="color:${topic?.color || ''}">${topic?.label || t.topic}</span>
        <span>Билет №${t.number}</span>
      </div>
      <h1 class="ticket-title">${escape(t.title)}</h1>
      ${sourceWarn}
      <div class="markdown-body" id="ticket-body"></div>
    `;
    const body = contentEl.querySelector("#ticket-body");
    body.innerHTML = renderMarkdown(t.body || "_(пусто)_");
    setTutorContext && setTutorContext(t);
  }

  qEl.addEventListener("input", () => { query = qEl.value; renderList(); });
  renderList();
  renderContent();
}

function escape(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
