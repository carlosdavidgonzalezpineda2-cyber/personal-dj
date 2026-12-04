// Preferencias pequeñas de la app en localStorage (sin datos sensibles):
// modo activo, pesos del motor, playlists marcadas como descargadas, volumen.

const KEY = 'pdj_settings_v1';

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; }
}

let cache = read();
const listeners = new Set();

export const settings = {
  get(key) {
    return cache[key];
  },
  set(key, value) {
    cache = { ...cache, [key]: value };
    try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* almacenamiento lleno o bloqueado */ }
    for (const fn of listeners) fn(key, value);
  },
  all() {
    return { ...cache };
  },
  clear() {
    cache = {};
    try { localStorage.removeItem(KEY); } catch { /* nada */ }
    for (const fn of listeners) fn(null, null);
  },
  onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
