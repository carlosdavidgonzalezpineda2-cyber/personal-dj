// Presupuesto de llamadas por categoría y reglas de cada modo.
//
// Categorías:
//   player    → estado, cola y controles del reproductor. Siempre permitido.
//   library   → tu perfil: top, recientes, guardadas, playlists. Siempre permitido.
//   catalog   → datos de canciones, artistas o álbumes ya conocidos. Siempre permitido (con caché).
//   discovery → búsquedas y exploración de música nueva. Bloqueado en AHORRO.
//   external  → MusicBrainz, ListenBrainz, ReccoBeats. Bloqueado en AHORRO.
//
// Spotify cuenta la cuota por cuenta de desarrollador. Si responde 429 con
// QUOTA_EXCEEDED, todo lo que no sea reproductor se detiene hasta la hora indicada.

import { getState } from '../core/store.js';
import { AppError, ErrorCode } from '../core/errors.js';
import { db } from '../storage/db.js';

const BLOCK_KEY = 'spotify_quota_blocked_until';
const DEFAULT_BLOCK_S = 3600; // si Spotify no dice cuánto esperar, una hora

export const SESSION_BUDGET = Object.freeze({
  player: Infinity,
  library: 300,
  catalog: 600,
  discovery: 150,
  external: 500,
});

const BLOCKED_IN_AHORRO = new Set(['discovery', 'external']);

let used = { player: 0, library: 0, catalog: 0, discovery: 0, external: 0 };
let blockedUntil = 0;

export const quota = {
  async init() {
    try { blockedUntil = Number(await db.get('kv', BLOCK_KEY)) || 0; } catch { blockedUntil = 0; }
  },

  /** Lanza un AppError si la llamada no está permitida ahora. */
  check(category) {
    if (!(category in SESSION_BUDGET)) throw new Error(`Categoría de cuota desconocida: ${category}`);
    if (getState().mode === 'ahorro' && BLOCKED_IN_AHORRO.has(category)) {
      throw new AppError(ErrorCode.MODE_BLOCKED, `Categoría ${category} bloqueada en modo ahorro`);
    }
    if (category !== 'player' && category !== 'external' && Date.now() < blockedUntil) {
      throw new AppError(ErrorCode.QUOTA_EXCEEDED, 'Cuota de Spotify agotada', { detail: new Date(blockedUntil).toISOString() });
    }
    if (used[category] >= SESSION_BUDGET[category]) {
      throw new AppError(ErrorCode.BUDGET_EXCEEDED, `Presupuesto de ${category} agotado en esta sesión`);
    }
  },

  record(category) {
    used[category] = (used[category] ?? 0) + 1;
  },

  async markExceeded(retryAfterSeconds) {
    const seconds = Number(retryAfterSeconds) > 0 ? Number(retryAfterSeconds) : DEFAULT_BLOCK_S;
    blockedUntil = Date.now() + seconds * 1000;
    try { await db.set('kv', BLOCK_KEY, blockedUntil); } catch { /* en memoria basta */ }
  },

  blockedUntil() {
    return blockedUntil > Date.now() ? blockedUntil : null;
  },

  stats() {
    return Object.fromEntries(Object.entries(used).map(([key, value]) => [key, { used: value, budget: SESSION_BUDGET[key] }]));
  },

  /** Solo para pruebas. */
  async reset() {
    used = { player: 0, library: 0, catalog: 0, discovery: 0, external: 0 };
    blockedUntil = 0;
    try { await db.delete('kv', BLOCK_KEY); } catch { /* nada */ }
  },
};
