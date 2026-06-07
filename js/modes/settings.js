import { getApiKey, setApiKey, getTutorModel, setTutorModel, resetProgress, exportAll, importAll } from "../storage.js";

export function mountSettings(env) {
  const { root } = env;
  const layout = document.createElement("div");
  layout.className = "settings-root";
  layout.innerHTML = `
    <h1 style="margin-top:0">Настройки</h1>

    <section class="settings-section">
      <h2>AI-репетитор</h2>
      <p class="help">
        Ключ Anthropic API (получить: <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener" style="color:var(--accent)">console.anthropic.com</a>).
        Хранится только в localStorage этого браузера. Запросы идут напрямую в <code>api.anthropic.com</code>.
      </p>
      <div class="settings-row">
        <input type="password" id="api-key" placeholder="sk-ant-..." autocomplete="off" />
        <button id="api-key-toggle" type="button">👁</button>
        <button id="api-key-save" type="button">Сохранить</button>
      </div>
      <div class="settings-status" id="api-key-status"></div>

      <label style="display:block;margin-top:14px;font-size:13px;color:var(--text-dim)">Модель</label>
      <select id="tutor-model">
        <option value="claude-sonnet-4-6">Claude Sonnet 4.6 (рекомендую — баланс цены/качества)</option>
        <option value="claude-opus-4-7">Claude Opus 4.7 (лучшее качество, дороже)</option>
        <option value="claude-haiku-4-5">Claude Haiku 4.5 (быстрый, дешёвый)</option>
      </select>
    </section>

    <section class="settings-section">
      <h2>Прогресс SRS</h2>
      <p class="help">Прогресс по карточкам и пометки «знаю» хранятся в localStorage. Можно экспортировать / импортировать в JSON.</p>
      <div class="settings-row">
        <button id="export-progress" type="button">Экспорт</button>
        <button id="import-progress" type="button">Импорт</button>
        <button id="reset-progress" type="button" style="color:var(--bad)">Сбросить весь прогресс</button>
      </div>
      <input type="file" id="import-file" accept=".json" style="display:none" />
      <div class="settings-status" id="progress-status"></div>
    </section>

    <section class="settings-section">
      <h2>О приложении</h2>
      <p class="help">
        Локальное web-приложение для подготовки к экзамену ММО (МГТУ им. Баумана, Папулин С.Ю.).
        Билеты 1–25 — транскрипция конспекта Воронина А., ИУ6-22М.
        Билеты 26–33 написаны с помощью ИИ и помечены ⚠️ — сверяй с лекциями.
      </p>
    </section>
  `;
  root.appendChild(layout);

  const keyInput = layout.querySelector("#api-key");
  const keyStatus = layout.querySelector("#api-key-status");
  const modelSelect = layout.querySelector("#tutor-model");
  const progressStatus = layout.querySelector("#progress-status");

  keyInput.value = getApiKey() || "";
  modelSelect.value = getTutorModel();

  layout.querySelector("#api-key-toggle").addEventListener("click", () => {
    keyInput.type = keyInput.type === "password" ? "text" : "password";
  });

  layout.querySelector("#api-key-save").addEventListener("click", () => {
    const v = keyInput.value.trim();
    setApiKey(v);
    keyStatus.textContent = v ? "✓ Ключ сохранён" : "Ключ очищен";
    keyStatus.className = "settings-status ok";
    setTimeout(() => { keyStatus.textContent = ""; }, 2500);
  });

  modelSelect.addEventListener("change", () => {
    setTutorModel(modelSelect.value);
  });

  layout.querySelector("#export-progress").addEventListener("click", () => {
    const data = exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mmo-exam-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  const fileInput = layout.querySelector("#import-file");
  layout.querySelector("#import-progress").addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      importAll(data);
      progressStatus.textContent = "✓ Импорт выполнен. Перезагрузите страницу.";
      progressStatus.className = "settings-status ok";
    } catch (e) {
      progressStatus.textContent = `Ошибка: ${e.message}`;
      progressStatus.className = "settings-status err";
    }
  });

  layout.querySelector("#reset-progress").addEventListener("click", () => {
    if (!confirm("Удалить весь прогресс SRS и пометки «знаю»? Это нельзя отменить.")) return;
    resetProgress();
    progressStatus.textContent = "✓ Прогресс сброшен.";
    progressStatus.className = "settings-status ok";
  });
}
