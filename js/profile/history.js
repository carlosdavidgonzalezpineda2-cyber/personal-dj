// Historial dentro de la app: lo que sonó, lo que saltaste y tus valoraciones.
// Complementa a «recently played» de Spotify, que solo guarda las últimas 50.
// Se guarda en IndexedDB (almacén history) y se recorta a las últimas 3000 entradas.

import { db } from '../storage/db.js';
import { on, emit } from '../core/event-bus.js';
import { getState } from '../core/store.js';

const MAX_ENTRIES = 3000;
const SKIP_THRESHOLD_MS = 30_000; // menos de 30 s escuchada = saltada

let current = null; // { key, trackId, startedAt }

function keyFor(kind, at) {
  return `${kind}:${String(at).padStart(14, '0')}:${Math.random().toString(36).slice(2, 6)}`;
}

async function put(kind, value) {
  const at = value.at ?? Date.now();
  const key = keyFor(kind, at);
  try { await db.set('history', key, { kind, ...value, at }); } catch { /* no crítico */ }
  return key;
}

/** Todas las entradas, de la más antigua a la más reciente. */
export async function readHistory() {
  try {
    const entries = await db.values('history');
    return entries.filter(Boolean).sort((a, b) => a.at - b.at);
  } catch {
    return [];
  }
}

/** Reproducciones de Spotify (recently played). Evita duplicados por played_at. */
export async function importSpotifyPlays(items) {
  const existing = new Set((await readHistory()).filter((e) => e.kind === 'play').map((e) => `${e.trackId}@${e.at}`));
  let added = 0;
  for (const item of items ?? []) {
    const at = Date.parse(item.played_at);
    const trackId = item.track?.id;
    if (!trackId || !Number.isFinite(at) || existing.has(`${trackId}@${at}`)) continue;
    await put('play', { trackId, artistIds: (item.track.artists ?? []).map((a) => a.id), at, source: 'spotify' });
    added += 1;
  }
  if (added) await trim();
  return added;
}

/** «Me gusta» (+1) o «no me gusta» (−1) desde el chat o la cabina (fase 10). */
export function recordFeedback(trackId, artistIds, value) {
  emit('history:changed');
  return put('feedback', { trackId, artistIds, value: value > 0 ? 1 : -1 });
}

async function trim() {
  try {
    const keys = (await db.keys('history')).sort();
    for (const key of keys.slice(0, Math.max(0, keys.length - MAX_ENTRIES))) await db.delete('history', key);
  } catch { /* no crítico */ }
}

// Cada cambio de canción confirmado por Spotify se anota; si la anterior duró
// menos de 30 s, queda marcada como saltada.
export function initHistoryRecorder() {
  on('player:track-changed', async ({ track }) => {
    if (getState().demo || !track?.id) return;
    const now = Date.now();
    if (current && now - current.startedAt < SKIP_THRESHOLD_MS) {
      await put('skip', { trackId: current.trackId, artistIds: current.artistIds, listenedMs: now - current.startedAt });
    }
    await put('play', { trackId: track.id, artistIds: track.artistIds ?? [], source: 'app' });
    current = { trackId: track.id, artistIds: track.artistIds ?? [], startedAt: now };
    await trim();
    emit('history:changed');
  });
}

/** Canciones sonadas hace poco, para no repetirlas. */
export function recentTrackSets(entries, now = Date.now()) {
  const played2h = new Set();
  const played24h = new Set();
  for (const e of entries) {
    if (e.kind !== 'play') continue;
    if (now - e.at < 2 * 3_600_000) played2h.add(e.trackId);
    if (now - e.at < 24 * 3_600_000) played24h.add(e.trackId);
  }
  return { played2h, played24h };
}
