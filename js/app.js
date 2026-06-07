import { getTickets, getTicket } from "./content.js";
import { mountNotes } from "./modes/notes.js";
import { mountFlashcards } from "./modes/flashcards.js";
import { mountExam } from "./modes/exam.js";
import { mountCheatsheet } from "./modes/cheatsheet.js";
import { mountSettings } from "./modes/settings.js";
import { initTutor, setTutorContext } from "./tutor.js";

const MODES = {
  notes: { mount: mountNotes, label: "Конспект" },
  flashcards: { mount: mountFlashcards, label: "Карточки" },
  exam: { mount: mountExam, label: "Mock exam" },
  cheatsheet: { mount: mountCheatsheet, label: "Шпаргалка" },
  settings: { mount: mountSettings, label: "Настройки" },
};

const root = document.getElementById("app-root");
const navEl = document.getElementById("app-nav");

function parseParams() {
  const u = new URL(location.href);
  const mode = u.searchParams.get("mode") || "notes";
  const t = u.searchParams.get("t");
  return { mode: MODES[mode] ? mode : "notes", ticketNum: t ? Number(t) : null };
}

function highlightNav(mode) {
  for (const a of navEl.querySelectorAll("a")) {
    a.classList.toggle("active", a.dataset.mode === mode);
  }
}

function go(mode, params = {}) {
  const u = new URL(location.href);
  u.searchParams.set("mode", mode);
  for (const [k, v] of Object.entries(params)) {
    if (v === null || v === undefined) u.searchParams.delete(k);
    else u.searchParams.set(k, String(v));
  }
  history.pushState(null, "", u);
  render();
}

let currentUnmount = null;

function render() {
  const { mode, ticketNum } = parseParams();
  highlightNav(mode);
  if (typeof currentUnmount === "function") {
    try { currentUnmount(); } catch (e) { console.warn(e); }
  }
  currentUnmount = null;
  root.innerHTML = "";
  const env = {
    root,
    ticketNum,
    tickets: getTickets(),
    getTicket,
    go,
    setTutorContext,
    onUnmount(fn) { currentUnmount = fn; },
  };
  MODES[mode].mount(env);
}

// Intercept clicks on nav and internal links
document.addEventListener("click", (e) => {
  const a = e.target.closest && e.target.closest("a[href]");
  if (!a) return;
  const href = a.getAttribute("href");
  if (!href || !href.startsWith("?")) return;
  e.preventDefault();
  const u = new URL(href, location.origin + location.pathname);
  history.pushState(null, "", u);
  render();
});

window.addEventListener("popstate", render);

// Tutor wiring
initTutor({ root, getTicket });

// Register service worker for offline support (PWA). Only runs on http/https —
// not on file:// (where SW is forbidden) and not on first-load failures.
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((err) => {
      console.warn("Service worker registration failed:", err);
    });
  });
}

render();
