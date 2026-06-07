import { renderMarkdown } from "./markdown.js";
import { getApiKey, getTutorModel } from "./storage.js";

// Lazy-load the Anthropic SDK. Loading it eagerly at module-import time breaks the
// whole app if esm.sh hiccups; this way the rest of the app works regardless and
// the SDK only fetches on first user message.
let sdkPromise = null;
function loadAnthropic() {
  if (!sdkPromise) {
    sdkPromise = import("https://esm.sh/@anthropic-ai/sdk?bundle")
      .then((mod) => mod.default || mod.Anthropic)
      .catch((err) => { sdkPromise = null; throw err; });
  }
  return sdkPromise;
}

const TUTOR_SYSTEM_PROMPT = `Ты — репетитор по курсу «Методы машинного обучения» (МГТУ им. Баумана, кафедра ИУ6, преподаватель Папулин С.Ю.).

Студент готовится к экзамену. Сейчас он изучает конкретный билет — его содержимое приведено в следующем блоке системного сообщения.

Твои задачи:
- Объяснять непонятные места простым и точным языком.
- Разъяснять формулы пошагово (что такое каждый символ, откуда берётся выражение).
- Приводить числовые примеры если попросят.
- Проверять понимание контр-вопросом, если разговор уходит в сторону.
- Указывать на связи с другими билетами (например, «градиентный спуск из билета 5 здесь используется так-то»).

Стиль:
- Отвечай по-русски, кратко и по делу. Без преамбул вроде «Хороший вопрос!».
- Формулы — в LaTeX (\`$inline$\` и \`$$display$$\`).
- Код — в \`\`\`code blocks\`\`\` если нужен.
- Не извиняйся за «упрощения» — студенту нужен точный, не воды.

Если студент спрашивает то, чего нет в билете, но это часть курса — ответь, но в конце укажи «это выходит за рамки билета». Если вопрос совсем не по теме — мягко верни к подготовке.`;

let currentTicket = null;
let chatHistory = [];
let isStreaming = false;
let panelInited = false;

function panelEl() { return document.getElementById("tutor-panel"); }
function messagesEl() { return document.getElementById("tutor-messages"); }
function contextEl() { return document.getElementById("tutor-context"); }
function formEl() { return document.getElementById("tutor-form"); }
function textareaEl() { return document.getElementById("tutor-text"); }
function sendBtn() { return document.getElementById("tutor-send"); }

function appendMessage(role, content, classes = "") {
  const msg = document.createElement("div");
  msg.className = `tutor-msg ${role} ${classes}`.trim();
  if (role === "user") {
    msg.textContent = content;
  } else {
    const body = document.createElement("div");
    body.className = "markdown-body";
    body.innerHTML = renderMarkdown(content);
    msg.appendChild(body);
  }
  messagesEl().appendChild(msg);
  messagesEl().scrollTop = messagesEl().scrollHeight;
  return msg;
}

function appendHint(text) {
  return appendMessage("assistant", text, "system-hint");
}

function appendError(text) {
  return appendMessage("assistant", text, "error");
}

function clearChat() {
  chatHistory = [];
  messagesEl().innerHTML = "";
  if (!currentTicket) {
    appendHint("Открой какой-нибудь билет в режиме «Конспект», чтобы задать вопрос по нему.");
  } else if (!getApiKey()) {
    appendHint("⚠️ Нужен API-ключ Anthropic. Открой <a href='?mode=settings' style='color:var(--accent)'>Настройки</a> и вставь ключ.");
  } else {
    appendHint(`Готов помочь по билету «${currentTicket.title}». Спроси что угодно — про формулы, шаги вывода, числовые примеры.`);
  }
}

async function sendMessage(userText) {
  if (isStreaming) return;
  const apiKey = getApiKey();
  if (!apiKey) {
    appendError("Нужен API-ключ. Открой <a href='?mode=settings' style='color:var(--accent)'>Настройки</a>.");
    return;
  }
  if (!currentTicket) {
    appendError("Выбери билет в режиме «Конспект» — без контекста репетитор не сможет помочь.");
    return;
  }

  appendMessage("user", userText);
  chatHistory.push({ role: "user", content: userText });

  const assistantMsg = appendMessage("assistant", "");
  const body = assistantMsg.querySelector(".markdown-body");
  body.textContent = "…";

  isStreaming = true;
  sendBtn().disabled = true;
  textareaEl().disabled = true;

  const ticketBlock = `# Билет №${currentTicket.number}. ${currentTicket.title}\n\n${currentTicket.body}`;
  const model = getTutorModel();
  let fullText = "";
  let renderTimer = null;
  const scheduleRender = () => {
    if (renderTimer) return;
    renderTimer = setTimeout(() => {
      body.innerHTML = renderMarkdown(fullText);
      messagesEl().scrollTop = messagesEl().scrollHeight;
      renderTimer = null;
    }, 80);
  };

  try {
    const Anthropic = await loadAnthropic();
    const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
    const stream = client.messages.stream({
      model,
      max_tokens: 2048,
      system: [
        { type: "text", text: TUTOR_SYSTEM_PROMPT },
        {
          type: "text",
          text: ticketBlock,
          cache_control: { type: "ephemeral" },
        },
      ],
      messages: chatHistory,
    });

    stream.on("text", (delta) => {
      fullText += delta;
      scheduleRender();
    });

    const finalMessage = await stream.finalMessage();
    if (renderTimer) { clearTimeout(renderTimer); renderTimer = null; }
    body.innerHTML = renderMarkdown(fullText);
    messagesEl().scrollTop = messagesEl().scrollHeight;

    chatHistory.push({ role: "assistant", content: fullText });

    const u = finalMessage.usage;
    if (u) {
      const cached = u.cache_read_input_tokens || 0;
      const created = u.cache_creation_input_tokens || 0;
      const input = u.input_tokens || 0;
      const output = u.output_tokens || 0;
      const meta = document.createElement("div");
      meta.style.fontSize = "11px";
      meta.style.color = "var(--text-muted)";
      meta.style.marginTop = "4px";
      meta.textContent = `tokens: in ${input + created + cached} (cache hit ${cached}) · out ${output}`;
      assistantMsg.appendChild(meta);
    }
  } catch (e) {
    if (renderTimer) clearTimeout(renderTimer);
    assistantMsg.remove();
    chatHistory.pop(); // remove user message from history so retry works
    const msg = e?.message || String(e);
    if (msg.includes("401") || /authentication/i.test(msg)) {
      appendError("401: неверный API-ключ. Проверь в Настройках.");
    } else if (msg.includes("429") || /rate.?limit/i.test(msg)) {
      appendError("429: превышен rate limit. Подожди ~30 секунд и повтори.");
    } else if (msg.includes("CORS") || /Failed to fetch|NetworkError/i.test(msg)) {
      appendError(`Сетевая ошибка. Если открыто через file:// — запусти локальный сервер: <code>python3 -m http.server 8000</code> и открой <code>http://localhost:8000</code>.`);
    } else {
      appendError(`Ошибка: ${msg}`);
    }
  } finally {
    isStreaming = false;
    sendBtn().disabled = false;
    textareaEl().disabled = false;
    textareaEl().focus();
  }
}

export function initTutor() {
  if (panelInited) return;
  panelInited = true;

  const toggle = document.getElementById("tutor-toggle");
  const close = document.getElementById("tutor-close");
  const clearBtn = document.getElementById("tutor-clear");

  toggle?.addEventListener("click", () => {
    panelEl().classList.toggle("open");
    if (panelEl().classList.contains("open")) {
      setTimeout(() => textareaEl()?.focus(), 250);
    }
  });
  close?.addEventListener("click", () => panelEl().classList.remove("open"));
  clearBtn?.addEventListener("click", clearChat);

  formEl()?.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = textareaEl().value.trim();
    if (!text) return;
    textareaEl().value = "";
    sendMessage(text);
  });

  textareaEl()?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      formEl().requestSubmit();
    }
  });

  clearChat();
}

export function setTutorContext(ticket) {
  currentTicket = ticket;
  const ctx = contextEl();
  if (ctx) {
    ctx.textContent = ticket ? `Билет №${ticket.number}: ${ticket.title}` : "выбери билет в режиме «Конспект»";
  }
  // Reset chat history when ticket changes — prompt cache for new ticket needs fresh history
  chatHistory = [];
  if (messagesEl()) {
    messagesEl().innerHTML = "";
    clearChat();
  }
}
