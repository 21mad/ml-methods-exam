import { groupByTopic } from "../content.js";
import { renderMarkdown } from "../markdown.js";

export function mountCheatsheet(env) {
  const { root } = env;
  const wrap = document.createElement("div");
  wrap.className = "cheatsheet-root";

  const groups = groupByTopic();
  let html = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
      <h1>Шпаргалка · все 33 билета</h1>
      <button onclick="window.print()" style="background:var(--bg-elev2);border:1px solid var(--border);color:var(--text);padding:8px 16px;border-radius:8px;cursor:pointer">🖨 Печать (Ctrl+P)</button>
    </div>
    <p style="color:var(--text-dim);font-size:13.5px">Сжатые формулы и ключевые идеи. Для печати используй Ctrl+P — UI скрывается автоматически.</p>
  `;

  for (const g of groups) {
    html += `<section class="cheatsheet-section">
      <h2>${g.info.label}</h2>`;
    for (const t of g.items) {
      const content = t.cheatsheet?.trim() || "_(нет шпаргалки)_";
      html += `<div class="cheatsheet-item">
        <span class="num">${String(t.number).padStart(2, "0")}.</span>
        <span class="body" data-num="${t.number}"></span>
      </div>`;
    }
    html += `</section>`;
  }

  wrap.innerHTML = html;
  root.appendChild(wrap);

  // Render cheatsheet content (LaTeX via KaTeX in the markdown renderer)
  for (const el of wrap.querySelectorAll(".body[data-num]")) {
    const num = Number(el.dataset.num);
    const ticket = groups.flatMap((g) => g.items).find((t) => t.number === num);
    const content = ticket?.cheatsheet?.trim() || "_(пусто)_";
    // Prepend title for context, then the cheatsheet body
    el.innerHTML = renderMarkdown(`**${ticket.title}.** ${content}`);
  }
}
