import { getTickets, TOPICS } from "../content.js";
import { renderMarkdown } from "../markdown.js";
import { get, set } from "../storage.js";

function shuffle(arr) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function formatTime(ms) {
  if (ms < 0) ms = 0;
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const ss = (s % 60).toString().padStart(2, "0");
  return `${m}:${ss}`;
}

export function mountExam(env) {
  const { root, onUnmount } = env;
  const wrap = document.createElement("div");
  wrap.className = "exam-root";
  root.appendChild(wrap);

  let phase = "setup"; // setup | running | review
  let questions = []; // selected tickets
  let answers = []; // user textareas content
  let selfScores = []; // 1..5 per question
  let startedAt = 0;
  let endsAt = 0;
  let timerId = null;
  let nQuestions = get("exam:nQuestions", 3);
  let minutes = get("exam:minutes", 20);

  function render() {
    if (phase === "setup") renderSetup();
    else if (phase === "running") renderRunning();
    else renderReview();
  }

  function renderSetup() {
    if (timerId) { clearInterval(timerId); timerId = null; }
    const last = get("exam:lastSession", null);
    let lastInfo = "";
    if (last) {
      const dt = new Date(last.finishedAt).toLocaleString("ru-RU");
      const avg = last.selfScores.length
        ? (last.selfScores.reduce((a, b) => a + b, 0) / last.selfScores.length).toFixed(1)
        : "—";
      lastInfo = `<p class="help" style="font-size:13px;color:var(--text-muted);margin-top:18px">Последняя сессия: ${dt}, средняя самооценка <b>${avg}/5</b>.</p>`;
    }
    wrap.innerHTML = `
      <div class="exam-setup">
        <h2>Mock exam</h2>
        <p style="color:var(--text-dim);font-size:14px">Имитация экзамена: случайные билеты + таймер + самопроверка.</p>
        <label>Количество билетов</label>
        <input type="number" id="exam-n" min="1" max="33" value="${nQuestions}" />
        <label>Таймер (мин.)</label>
        <input type="number" id="exam-min" min="1" max="180" value="${minutes}" />
        <button class="primary" id="exam-start">Начать</button>
        ${lastInfo}
      </div>
    `;
    wrap.querySelector("#exam-n").addEventListener("change", (e) => {
      nQuestions = Math.max(1, Math.min(33, Number(e.target.value) || 3));
      set("exam:nQuestions", nQuestions);
    });
    wrap.querySelector("#exam-min").addEventListener("change", (e) => {
      minutes = Math.max(1, Math.min(180, Number(e.target.value) || 20));
      set("exam:minutes", minutes);
    });
    wrap.querySelector("#exam-start").addEventListener("click", startExam);
  }

  function startExam() {
    const all = getTickets();
    questions = shuffle(all).slice(0, nQuestions);
    answers = questions.map(() => "");
    selfScores = questions.map(() => null);
    startedAt = Date.now();
    endsAt = startedAt + minutes * 60_000;
    phase = "running";
    render();
    timerId = setInterval(updateTimer, 1000);
  }

  function updateTimer() {
    const el = document.getElementById("exam-time");
    if (!el) return;
    const left = endsAt - Date.now();
    el.textContent = formatTime(left);
    el.className = "time";
    if (left < 60_000) el.className = "time bad";
    else if (left < 5 * 60_000) el.className = "time warn";
    if (left <= 0) {
      finishExam();
    }
  }

  function renderRunning() {
    wrap.innerHTML = `
      <div class="exam-running">
        <div class="exam-timer">
          <div>Билетов: ${questions.length} · Осталось:</div>
          <div class="time" id="exam-time">${formatTime(endsAt - Date.now())}</div>
          <button id="exam-finish">Завершить</button>
        </div>
        ${questions.map((q, i) => `
          <div class="exam-question">
            <h3>${i + 1}. Билет №${q.number} · ${escapeHtml(q.title)}</h3>
            <textarea data-i="${i}" placeholder="Напиши ответ свободным текстом — после завершения сверишь с эталоном…">${escapeHtml(answers[i])}</textarea>
          </div>
        `).join("")}
      </div>
    `;
    for (const ta of wrap.querySelectorAll("textarea")) {
      ta.addEventListener("input", (e) => {
        const i = Number(e.target.dataset.i);
        answers[i] = e.target.value;
      });
    }
    wrap.querySelector("#exam-finish").addEventListener("click", () => {
      if (!confirm("Завершить досрочно и перейти к самопроверке?")) return;
      finishExam();
    });
    updateTimer();
  }

  function finishExam() {
    if (timerId) { clearInterval(timerId); timerId = null; }
    phase = "review";
    render();
  }

  function renderReview() {
    const blocks = questions.map((q, i) => {
      const topic = TOPICS[q.topic];
      const userAnswer = (answers[i] || "").trim() || "_(пусто)_";
      const score = selfScores[i];
      return `
        <div class="exam-question">
          <h3>${i + 1}. <span style="color:${topic?.color || ''}">${topic?.label || q.topic}</span> · Билет №${q.number} · ${escapeHtml(q.title)}</h3>
          <div class="compare">
            <div class="col">
              <h4>Твой ответ</h4>
              <div class="your-answer">${escapeHtml(userAnswer)}</div>
            </div>
            <div class="col">
              <h4>Эталон</h4>
              <div class="markdown-body" data-ticket="${i}"></div>
            </div>
          </div>
          <div style="margin-top:14px;color:var(--text-dim);font-size:13px">Самооценка:</div>
          <div class="self-score" data-i="${i}">
            ${[1, 2, 3, 4, 5].map((g) => `<button data-grade="${g}" class="${score === g ? 'selected' : ''}">${g}</button>`).join("")}
          </div>
        </div>
      `;
    }).join("");

    wrap.innerHTML = `
      <h1 style="margin-top:0">Самопроверка</h1>
      <p style="color:var(--text-dim);font-size:14px">Сравни свои ответы с эталонами. Поставь себе оценку 1–5 за каждый — будет сохранено в истории сессий.</p>
      <div class="exam-review">
        ${blocks}
        <div style="display:flex;gap:8px;align-items:center;margin-top:12px">
          <button class="primary" id="exam-save" style="background:var(--accent);color:#0f1115;border:none;border-radius:8px;padding:10px 22px;font-weight:600;cursor:pointer">Сохранить результат и вернуться</button>
          <button id="exam-restart" style="background:var(--bg-elev2);border:1px solid var(--border);color:var(--text);padding:10px 18px;border-radius:8px;cursor:pointer">Новая сессия</button>
        </div>
      </div>
    `;

    // Render etalon markdown
    for (const el of wrap.querySelectorAll("[data-ticket]")) {
      const i = Number(el.dataset.ticket);
      el.innerHTML = renderMarkdown(questions[i].body);
    }
    // Self-score buttons
    for (const row of wrap.querySelectorAll(".self-score")) {
      const i = Number(row.dataset.i);
      for (const btn of row.querySelectorAll("button")) {
        btn.addEventListener("click", () => {
          selfScores[i] = Number(btn.dataset.grade);
          for (const b of row.querySelectorAll("button")) {
            b.classList.toggle("selected", b === btn);
          }
        });
      }
    }
    wrap.querySelector("#exam-save").addEventListener("click", () => {
      const cleanScores = selfScores.filter((s) => s != null);
      set("exam:lastSession", {
        ticketIds: questions.map((q) => q.number),
        startedAt,
        finishedAt: Date.now(),
        selfScores: cleanScores,
        durationMs: Date.now() - startedAt,
      });
      phase = "setup";
      render();
    });
    wrap.querySelector("#exam-restart").addEventListener("click", () => {
      phase = "setup";
      render();
    });
  }

  onUnmount && onUnmount(() => {
    if (timerId) { clearInterval(timerId); timerId = null; }
  });
  render();
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
