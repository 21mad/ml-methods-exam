import { marked } from "https://esm.sh/marked@12";
import katex from "https://esm.sh/katex@0.16.10";

// Configure marked: GFM, line breaks, no mangle of escaped chars.
marked.setOptions({ gfm: true, breaks: false });

// We render LaTeX after Markdown to avoid clashes with `_underscores_` inside formulas.
// Strategy: extract $$...$$ and $...$ to placeholders, run marked, then restore with KaTeX HTML.

const DISPLAY_RE = /\$\$([\s\S]+?)\$\$/g;
const INLINE_RE = /(?<!\\)\$([^\n$]+?)(?<!\\)\$/g;

function renderKatex(src, displayMode) {
  try {
    return katex.renderToString(src, {
      displayMode,
      throwOnError: false,
      strict: "ignore",
      output: "html",
      trust: true,
    });
  } catch (e) {
    return `<code class="katex-error" title="${(e && e.message) || ""}">${escapeHtml(src)}</code>`;
  }
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function renderMarkdown(src) {
  if (!src) return "";
  const placeholders = [];
  const stash = (html) => {
    const tok = `@@MD_KATEX_${placeholders.length}@@`;
    placeholders.push(html);
    return tok;
  };
  // 1. display formulas first
  let s = src.replace(DISPLAY_RE, (_, expr) => stash(renderKatex(expr.trim(), true)));
  // 2. inline formulas
  s = s.replace(INLINE_RE, (_, expr) => stash(renderKatex(expr.trim(), false)));
  // 3. markdown to html
  let html = marked.parse(s);
  // 4. restore placeholders
  html = html.replace(/@@MD_KATEX_(\d+)@@/g, (_, i) => placeholders[Number(i)] || "");
  return html;
}

export function mountMarkdown(el, src) {
  el.classList.add("markdown-body");
  el.innerHTML = renderMarkdown(src);
}
