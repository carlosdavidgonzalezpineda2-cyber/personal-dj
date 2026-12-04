// Caché con caducidad en dos niveles: memoria (rápida, se pierde al recargar)
// e IndexedDB (sobrevive entre sesiones). Guarda respuestas de APIs para no
// gastar datos ni cuota pidiendo lo mismo dos veces.
//
// Duraciones típicas:
//   catálogo de Spotify (artista, álbum, canción)  → 7 días
//   tu biblioteca (top, guardadas, playlists)      → 30 min a 6 h
//   géneros de MusicBrainz, rasgos de ReccoBeats   → 30 días
//   reproductor y cola                              → nunca se guardan

import { db } from './db.js';

const MEMORY_LIMIT = 400;
const memory = new Map(); // key -> { value, expiresAt }

export const TTL = Object.freeze({
  minute: 60_000,
  hour: 3_600_000,
  day: 86_400_000,
});

function remember(key, entry) {
  memory.delete(key);
  memory.set(key, entry);
  if (memory.size > MEMORY_LIMIT) memory.delete(memory.keys().next().value); // descarta el más antiguo
}

export const cache = {
  /** Devuelve el valor vigente o undefined. Con { allowStale: true } devuelve también uno caducado. */
  async get(key, { allowStale = false } = {}) {
    const now = Date.now();
    let entry = memory.get(key);
    if (!entry) {
      try { entry = await db.get('cache', key); } catch { entry = null; }
      if (entry) remember(key, entry);
    }
    if (!entry) return undefined;
    if (entry.expiresAt > now || allowStale) return entry.value;
    return undefined;
  },

  async set(key, value, ttlMs) {
    const entry = { value, expiresAt: Date.now() + ttlMs, storedAt: Date.now() };
    remember(key, entry);
    try { await db.set('cache', key, entry); } catch { /* la memoria basta */ }
  },

  async delete(key) {
    memory.delete(key);
    try { await db.delete('cache', key); } catch { /* nada */ }
  },

  async clear() {
    memory.clear();
    try { await db.clear('cache'); } catch { /* nada */ }
  },

  /** Borra de IndexedDB lo caducado. Se llama al arrancar. */
  async prune() {
    let removed = 0;
    try {
      const keys = await db.keys('cache');
      const now = Date.now();
      for (const key of keys) {
        const entry = await db.get('cache', key);
        if (!entry || entry.expiresAt <= now) {
          await db.delete('cache', key);
          memory.delete(key);
          removed += 1;
        }
      }
    } catch { /* no crítico */ }
    return removed;
  },
};
