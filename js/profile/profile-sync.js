// Descarga de tu biblioteca de Spotify para construir el perfil.
// Sincronización completa (cada 12 h o al pedirla): top de 3 periodos, canciones
// guardadas, tus playlists y sus canciones, escuchas recientes. Unas 60 llamadas.
// Sincronización rápida (cada sesión): escuchas recientes y lo último guardado. 2 llamadas.

import * as ep from '../spotify/endpoints.js';
import { normalizeTrack } from '../player/track.js';
import { importSpotifyPlays } from './history.js';

const RANGES = ['short_term', 'medium_term', 'long_term'];
const MAX_PLAYLISTS = 25;
const MAX_ITEMS_PER_PLAYLIST = 200;
const MAX_SAVED = 2000;

function slim(track) {
  const t = normalizeTrack(track);
  if (!t?.id) return null;
  return { id: t.id, uri: t.uri, title: t.title, artist: t.artist, artistIds: t.artistIds, albumId: t.albumId, isrc: t.isrc, cover: t.cover, durationMs: t.durationMs };
}

function addTrack(raw, item) {
  const t = slim(item);
  if (!t) return null;
  raw.tracks[t.id] = { ...raw.tracks[t.id], ...t };
  for (const artist of item.artists ?? []) {
    if (artist?.id) raw.artists[artist.id] = { id: artist.id, name: artist.name ?? raw.artists[artist.id]?.name ?? artist.id };
  }
  return t.id;
}

// Tras el cambio de feb 2026 la canción puede venir en `item` o en `track`.
const playlistEntryTrack = (entry) => entry?.item ?? entry?.track ?? null;

export function emptyRaw() {
  return { version: 1, syncedAt: 0, quickSyncedAt: 0, userId: null, tracks: {}, artists: {}, top: {}, saved: [], playlists: [] };
}

/**
 * @param {(step:{label:string, done:number, total:number}) => void} [onProgress]
 */
export async function fullSync(onProgress = () => {}) {
  const raw = emptyRaw();
  const total = 5;
  let done = 0;
  const step = (label) => onProgress({ label, done: done++, total });

  step('Leyendo tu cuenta');
  raw.userId = (await ep.getMe())?.id ?? null;

  step('Leyendo lo que más escuchas');
  for (const range of RANGES) {
    const [artists, tracks] = await Promise.all([
      ep.getTopArtists({ timeRange: range, limit: 50 }),
      ep.getTopTracks({ timeRange: range, limit: 50 }),
    ]);
    for (const a of artists?.items ?? []) raw.artists[a.id] = { id: a.id, name: a.name };
    raw.top[range] = {
      artists: (artists?.items ?? []).map((a) => a.id),
      tracks: (tracks?.items ?? []).map((t) => addTrack(raw, t)).filter(Boolean),
    };
  }

  step('Leyendo tus canciones guardadas');
  const saved = await ep.collectAll((page) => ep.getSavedTracks(page), { pageSize: 50, max: MAX_SAVED });
  raw.saved = saved
    .map((entry) => ({ id: addTrack(raw, entry.track), addedAt: Date.parse(entry.added_at) || 0 }))
    .filter((s) => s.id);

  step('Leyendo tus playlists');
  const playlists = await ep.collectAll((page) => ep.getMyPlaylists(page), { pageSize: 50, max: 200 });
  const own = playlists.filter((p) => p?.id && (p.owner?.id === raw.userId || p.collaborative)).slice(0, MAX_PLAYLISTS);
  for (const p of own) {
    let entries = [];
    try {
      entries = await ep.collectAll((page) => ep.getPlaylistItems(p.id, page), { pageSize: 50, max: MAX_ITEMS_PER_PLAYLIST });
    } catch { /* una playlist que falla no detiene la sincronización */ }
    raw.playlists.push({
      id: p.id,
      name: p.name,
      trackIds: entries.map((e) => addTrack(raw, playlistEntryTrack(e))).filter(Boolean),
    });
  }

  step('Leyendo tus escuchas recientes');
  await syncRecent(raw);

  raw.syncedAt = Date.now();
  raw.quickSyncedAt = raw.syncedAt;
  onProgress({ label: 'Listo', done: total, total });
  return raw;
}

async function syncRecent(raw) {
  const recent = await ep.getRecentlyPlayed({ limit: 50 });
  for (const item of recent?.items ?? []) addTrack(raw, item.track);
  return importSpotifyPlays(recent?.items ?? []);
}

/** Actualización barata: escuchas recientes y canciones guardadas nuevas. */
export async function quickSync(raw) {
  await syncRecent(raw);
  const first = await ep.getSavedTracks({ limit: 50, offset: 0 });
  const known = new Set(raw.saved.map((s) => s.id));
  const fresh = (first?.items ?? [])
    .map((entry) => ({ id: addTrack(raw, entry.track), addedAt: Date.parse(entry.added_at) || 0 }))
    .filter((s) => s.id && !known.has(s.id));
  raw.saved = [...fresh, ...raw.saved];
  raw.quickSyncedAt = Date.now();
  return raw;
}
