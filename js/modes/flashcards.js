import { getTickets, TOPICS, groupByTopic } from "../content.js";
import { renderMarkdown } from "../markdown.js";
import { getSrs, setSrs, get, set } from "../storage.js";
import { initialState, nextState, isDue, intervalHints } from "../srs.js";

const GRADE_LABELS = [
  { grade: 0, label: "Снова", hint: "" },
  { grade: 2, label: "Тяжело", hint: "" },
  { grade: 3, label: "Норм", hint: "" },
  { grade: 4, label: "Легко", hint: "" },
  { grade: 5, label: "Идеально", hint: "" },
];

// Deck definitions
function ticketDeck() {
  return getTickets().map((t) => ({
    id: `t${t.number}`,
    deckKind: "ticket",
    ticket: t,
    front: `Билет №${t.number}. ${t.title}`,
    back: t.body,
  }));
}

function atomDeck() {
  const cards = [];
  for (const t of getTickets()) {
    (t.atoms || []).forEach((a, idx) => {
      cards.push({
        id: `a${t.number}-${idx}`,
        deckKind: "atom",
        ticket: t,
        front: a.q,
        back: a.a,
      });
    });
  }
  return cards;
}

function loadState(card) {
  const deck = card.deckKind;
  return getSrs(deck, card.id) || initialState();
}

function saveState(card, state) {
  setSrs(card.deckKind, card.id, state);
}

function buildQueue(deck, filterTopic, filterTicket, mode) {
  const now = Date.now();
  let pool = deck;
  if (filterTicket && filterTicket !== "all") {
    const num = Number(filterTicket);
    pool = pool.filter((c) => c.ticket.number === num);
  } else if (filterTopic && filterTopic !== "all") {
    pool = pool.filter((c) => c.ticket.topic === filterTopic);
  }
  if (mode === "due") {
    return pool.filter((c) => isDue(loadState(c), now));
  }
  if (mode === "new") {
    return pool.filter((c) => {
      const s = getSrs(c.deckKind, c.id);
      return !s || s.reps === 0;
    });
  }
  return pool; // "all"
}

function shuffle(arr) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function escape(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function mountFlashcards(env) {
  const { root, onUnmount } = env;

  let currentDeck = get("flash:deck", "ticket"); // "ticket" | "atom"
  let topicFilter = get("flash:topic", "all");
  let ticketFilter = get("flash:ticket", "all"); // "all" | ticket number as string
  let queueMode = get("flash:mode", "due"); // "due" | "new" | "all"
  let queue = [];
  let position = 0;
  let revealed = false;

  const layout = document.createElement("div");
  layout.className = "flash-root";
  layout.innerHTML = `
    <div class="flash-toolbar">
      <div class="deck-switch">
        <button data-deck="ticket">Билеты</button>
        <button data-deck="atom">Атомы</button>
      </div>
      <select id="flash-topic"></select>
      <select id="flash-ticket" title="Конкретный билет — атомы пойдут в естественном порядке"></select>
      <select id="flash-mode">
        <option value="due">К повторению</option>
        <option value="new">Новые</option>
        <option value="all">Все</option>
      </select>
      <button id="flash-shuffle">Перемешать</button>
      <div class="flash-stats" id="flash-stats"></div>
    </div>
    <div class="flash-card-wrap" id="flash-card-wrap"></div>
  `;
  root.appendChild(layout);

  const topicSel = layout.querySelector("#flash-topic");
  const ticketSel = layout.querySelector("#flash-ticket");
  const modeSel = layout.querySelector("#flash-mode");
  topicSel.innerHTML = `<option value="all">Все темы</option>` +
    Object.entries(TOPICS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join("");
  // Ticket selector — group by topic for navigability
  let ticketOptions = `<option value="all">Все билеты</option>`;
  for (const g of groupByTopic()) {
    ticketOptions += `<optgroup label="${g.info.label}">`;
    for (const t of g.items) {
      ticketOptions += `<option value="${t.number}">№${String(t.number).padStart(2, "0")}. ${escape(t.title)}</option>`;
    }
    ticketOptions += `</optgroup>`;
  }
  ticketSel.innerHTML = ticketOptions;
  ticketSel.value = ticketFilter;
  topicSel.value = topicFilter;
  modeSel.value = queueMode;

  for (const btn of layout.querySelectorAll(".deck-switch button")) {
    btn.classList.toggle("active", btn.dataset.deck === currentDeck);
    btn.addEventListener("click", () => {
      currentDeck = btn.dataset.deck;
      set("flash:deck", currentDeck);
      for (const b of layout.querySelectorAll(".deck-switch button")) {
        b.classList.toggle("active", b.dataset.deck === currentDeck);
      }
      rebuildQueue();
    });
  }
  topicSel.addEventListener("change", () => {
    topicFilter = topicSel.value;
    set("flash:topic", topicFilter);
    rebuildQueue();
  });
  ticketSel.addEventListener("change", () => {
    ticketFilter = ticketSel.value;
    set("flash:ticket", ticketFilter);
    rebuildQueue();
  });
  modeSel.addEventListener("change", () => {
    queueMode = modeSel.value;
    set("flash:mode", queueMode);
    rebuildQueue();
  });
  layout.querySelector("#flash-shuffle").addEventListener("click", () => {
    queue = shuffle(queue);
    position = 0;
    revealed = false;
    renderCard();
  });

  function rebuildQueue() {
    const deck = currentDeck === "ticket" ? ticketDeck() : atomDeck();
    queue = buildQueue(deck, topicFilter, ticketFilter, queueMode);
    // When a specific ticket is selected, preserve source order (atoms 1, 2, 3... by author).
    // For broad pools, randomize to avoid memorizing positions.
    if (!(ticketFilter && ticketFilter !== "all")) {
      queue = shuffle(queue);
    }
    position = 0;
    revealed = false;
    renderStats(deck);
    renderCard();
  }

  function renderStats(deck) {
    const stats = layout.querySelector("#flash-stats");
    const now = Date.now();
    const all = deck.length;
    const dueCount = deck.filter((c) => isDue(loadState(c), now)).length;
    const newCount = deck.filter((c) => {
      const s = getSrs(c.deckKind, c.id);
      return !s || s.reps === 0;
    }).length;
    stats.innerHTML = `Очередь: <b>${queue.length}</b> · К повторению: <b>${dueCount}</b> · Новых: <b>${newCount}</b> · Всего: <b>${all}</b>`;
  }

  function renderCard() {
    const wrap = layout.querySelector("#flash-card-wrap");
    wrap.innerHTML = "";
    if (queue.length === 0) {
      wrap.innerHTML = `<div class="flash-empty">
        <h2>🎉 Очередь пуста</h2>
        <p>Нет карточек по выбранным фильтрам.</p>
        <p>Попробуй сменить «К повторению» на «Все» или выбрать другую тему/режим.</p>
      </div>`;
      return;
    }
    if (position >= queue.length) {
      // Offer "next ticket" shortcut when atoms-by-ticket mode is active
      let nextTicketBtn = "";
      if (ticketFilter && ticketFilter !== "all") {
        const cur = Number(ticketFilter);
        if (cur < 33) {
          nextTicketBtn = `<p><button id="flash-next-ticket" class="flash-show-btn">Перейти к билету ${cur + 1} →</button></p>`;
        }
      }
      wrap.innerHTML = `<div class="flash-empty">
        <h2>✅ Сессия завершена</h2>
        <p>Пройдено карточек: ${queue.length}.</p>
        ${nextTicketBtn}
        <p style="color:var(--text-muted);font-size:13px">Или смени фильтр / нажми «Перемешать».</p>
      </div>`;
      const nextBtn = wrap.querySelector("#flash-next-ticket");
      if (nextBtn) {
        nextBtn.addEventListener("click", () => {
          const next = String(Number(ticketFilter) + 1);
          ticketFilter = next;
          ticketSel.value = next;
          set("flash:ticket", ticketFilter);
          rebuildQueue();
        });
      }
      return;
    }
    const card = queue[position];
    const cardEl = document.createElement("div");
    cardEl.className = "flash-card";
    const topic = TOPICS[card.ticket.topic];
    cardEl.innerHTML = `
      <div class="num-label">${position + 1} / ${queue.length} · <span style="color:${topic?.color || ''}">${topic?.label || card.ticket.topic}</span> · ${card.deckKind === "ticket" ? "Билет" : "Атом"}</div>
      <div class="front markdown-body" id="card-front"></div>
      <div class="back markdown-body hidden" id="card-back"></div>
    `;
    cardEl.querySelector("#card-front").innerHTML = renderMarkdown(card.front);
    cardEl.querySelector("#card-back").innerHTML = renderMarkdown(card.back || "_(нет ответа)_");

    wrap.appendChild(cardEl);

    if (!revealed) {
      const showBtn = document.createElement("button");
      showBtn.className = "flash-show-btn";
      showBtn.textContent = "Показать ответ (пробел)";
      showBtn.addEventListener("click", reveal);
      wrap.appendChild(showBtn);
    } else {
      cardEl.querySelector("#card-back").classList.remove("hidden");
      const hints = intervalHints(loadState(card));
      const gradeRow = document.createElement("div");
      gradeRow.className = "flash-grade";
      gradeRow.innerHTML = GRADE_LABELS.map(({ grade, label }) => {
        const h = hints.find((x) => x.grade === grade);
        return `<button data-grade="${grade}">
          <span class="label">${label}</span>
          <span class="hint">${h.label}</span>
        </button>`;
      }).join("");
      for (const b of gradeRow.querySelectorAll("button")) {
        b.addEventListener("click", () => grade(Number(b.dataset.grade)));
      }
      wrap.appendChild(gradeRow);
      const skipHint = document.createElement("div");
      skipHint.style.color = "var(--text-muted)";
      skipHint.style.fontSize = "12px";
      skipHint.style.marginTop = "10px";
      skipHint.textContent = "Хоткеи: 1 — снова, 2 — тяжело, 3 — норм, 4 — легко, 5 — идеально, s — пропустить";
      wrap.appendChild(skipHint);
    }
  }

  function reveal() {
    revealed = true;
    renderCard();
  }

  function grade(g) {
    const card = queue[position];
    const prev = loadState(card);
    const next = nextState(prev, g);
    saveState(card, next);
    advance();
  }

  function skip() {
    advance();
  }

  function advance() {
    position += 1;
    revealed = false;
    const deck = currentDeck === "ticket" ? ticketDeck() : atomDeck();
    renderStats(deck);
    renderCard();
  }

  // Hotkeys
  function onKey(e) {
    if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.tagName === "SELECT") return;
    if (e.key === " ") {
      if (!revealed) { e.preventDefault(); reveal(); }
      return;
    }
    if (e.key === "s" || e.key === "S" || e.key === "ы" || e.key === "Ы") { skip(); return; }
    if (!revealed) return;
    if (e.key === "1") grade(0);
    else if (e.key === "2") grade(2);
    else if (e.key === "3") grade(3);
    else if (e.key === "4") grade(4);
    else if (e.key === "5") grade(5);
  }
  document.addEventListener("keydown", onKey);
  onUnmount && onUnmount(() => document.removeEventListener("keydown", onKey));

  rebuildQueue();
}
