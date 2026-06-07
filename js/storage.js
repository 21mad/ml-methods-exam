const NS = "exam:";

function key(k) { return NS + k; }

export function get(k, fallback = null) {
  try {
    const raw = localStorage.getItem(key(k));
    if (raw === null) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function set(k, value) {
  try {
    localStorage.setItem(key(k), JSON.stringify(value));
  } catch (e) {
    console.warn("storage.set failed", e);
  }
}

export function remove(k) {
  localStorage.removeItem(key(k));
}

export function keys() {
  const out = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(NS)) out.push(k.slice(NS.length));
  }
  return out;
}

// SRS state lives under `srs:<deck>:<id>`
export function getSrs(deck, id) {
  return get(`srs:${deck}:${id}`, null);
}
export function setSrs(deck, id, state) {
  set(`srs:${deck}:${id}`, state);
}

// "known" set of ticket numbers
export function isKnown(num) {
  const set = get("progress:done", []);
  return Array.isArray(set) && set.includes(num);
}
export function toggleKnown(num) {
  const cur = get("progress:done", []);
  const has = cur.includes(num);
  const next = has ? cur.filter((n) => n !== num) : [...cur, num];
  set("progress:done", next);
  return !has;
}
export function knownSet() {
  return new Set(get("progress:done", []));
}

// Settings
export function getApiKey() { return get("apiKey", ""); }
export function setApiKey(v) { set("apiKey", v); }
export function getTutorModel() { return get("tutorModel", "claude-sonnet-4-6"); }
export function setTutorModel(v) { set("tutorModel", v); }

// Reset all SRS / progress
export function resetProgress() {
  for (const k of keys()) {
    if (k.startsWith("srs:") || k.startsWith("progress:") || k.startsWith("exam:lastSession")) {
      remove(k);
    }
  }
}

// Export / import
export function exportAll() {
  const out = {};
  for (const k of keys()) out[k] = localStorage.getItem(key(k));
  return out;
}
export function importAll(obj) {
  if (!obj || typeof obj !== "object") throw new Error("invalid import");
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v !== "string") continue;
    localStorage.setItem(key(k), v);
  }
}
