// Una función por endpoint de Spotify verificado con el diagnóstico del 4 dic 2026.
// Nada más: si un endpoint no está aquí, la app no lo usa.
//
// Retirados para esta app (no implementar): recommendations, related-artists,
// audio-features, audio-analysis, artists/{id}/top-tracks, lecturas en lote
// (/tracks?ids=, /artists?ids=, /albums?ids=), browse, playlists de otros usuarios.
//
// POST /me/playlists y POST /playlists/{id}/items existen desde feb 2026, pero hay
// reportes de 403 en Development Mode: quien los use debe manejar ese error.

import { api } from './api-client.js';
import { TTL } from '../storage/cache.js';

export const SEARCH_MAX_LIMIT = 10; // límite de Development Mode desde feb 2026
const clampLimit = (value, max) => Math.max(1, Math.min(max, Number(value) || max));

// ---------- Usuario ----------
export const getMe = () =>
  api.get('/me', null, { category: 'library', cacheTtl: 30 * TTL.minute }).then((r) => r.data);

// ---------- Perfil (biblioteca) ----------
export const getTopArtists = ({ timeRange = 'medium_term', limit = 50, offset = 0 } = {}) =>
  api.get('/me/top/artists', { time_range: timeRange, limit: clampLimit(limit, 50), offset },
    { category: 'library', cacheTtl: 6 * TTL.hour }).then((r) => r.data);

export const getTopTracks = ({ timeRange = 'medium_term', limit = 50, offset = 0 } = {}) =>
  api.get('/me/top/tracks', { time_range: timeRange, limit: clampLimit(limit, 50), offset },
    { category: 'library', cacheTtl: 6 * TTL.hour }).then((r) => r.data);

// Sin caché: el historial reciente cambia con cada canción.
export const getRecentlyPlayed = ({ limit = 50, before, after } = {}) =>
  api.get('/me/player/recently-played', { limit: clampLimit(limit, 50), before, after },
    { category: 'library' }).then((r) => r.data);

export const getSavedTracks = ({ limit = 50, offset = 0 } = {}) =>
  api.get('/me/tracks', { limit: clampLimit(limit, 50), offset },
    { category: 'library', cacheTtl: 30 * TTL.minute }).then((r) => r.data);

export const getMyPlaylists = ({ limit = 50, offset = 0 } = {}) =>
  api.get('/me/playlists', { limit: clampLimit(limit, 50), offset },
    { category: 'library', cacheTtl: 30 * TTL.minute }).then((r) => r.data);

// Solo playlists propias o colaborativas; las ajenas devuelven 403.
export const getPlaylistItems = (playlistId, { limit = 50, offset = 0 } = {}) =>
  api.get(`/playlists/${encodeURIComponent(playlistId)}/items`, { limit: clampLimit(limit, 50), offset },
    { category: 'library', cacheTtl: 30 * TTL.minute }).then((r) => r.data);

// ---------- Catálogo ----------
export const getArtist = (artistId) =>
  api.get(`/artists/${encodeURIComponent(artistId)}`, null, { category: 'catalog', cacheTtl: 7 * TTL.day }).then((r) => r.data);

export const getAlbumTracks = (albumId, { limit = 50, offset = 0 } = {}) =>
  api.get(`/albums/${encodeURIComponent(albumId)}/tracks`, { limit: clampLimit(limit, 50), offset },
    { category: 'catalog', cacheTtl: 7 * TTL.day }).then((r) => r.data);

export const getTrack = (trackId) =>
  api.get(`/tracks/${encodeURIComponent(trackId)}`, null, { category: 'catalog', cacheTtl: 7 * TTL.day }).then((r) => r.data);

// ---------- Descubrimiento (bloqueado en modo AHORRO) ----------
/**
 * @param {string} q        Admite filtros de Spotify: genre:"indie pop", artist:"Frank Ocean", year:2015-2020
 * @param {string} [type]   'track' | 'artist' | 'album' (o varios separados por coma)
 */
export const search = (q, { type = 'track', limit = SEARCH_MAX_LIMIT, offset = 0 } = {}) =>
  api.get('/search', { q, type, limit: clampLimit(limit, SEARCH_MAX_LIMIT), offset },
    { category: 'discovery', cacheTtl: 1 * TTL.day }).then((r) => r.data);

export const getArtistAlbums = (artistId, { includeGroups = 'album,single', limit = 10, offset = 0 } = {}) =>
  api.get(`/artists/${encodeURIComponent(artistId)}/albums`,
    { include_groups: includeGroups, limit: clampLimit(limit, 10), offset },
    { category: 'discovery', cacheTtl: 7 * TTL.day }).then((r) => r.data);

// ---------- Reproductor (sin caché) ----------
const player = { category: 'player' };

export const getDevices = () => api.get('/me/player/devices', null, player).then((r) => r.data?.devices ?? []);
export const getPlaybackState = () => api.get('/me/player', null, player).then((r) => r.data); // null si no hay nada activo (204)
export const getQueue = () => api.get('/me/player/queue', null, player).then((r) => r.data);

/** Reproduce una lista de URIs o un contexto (álbum o playlist) en un dispositivo. */
export const play = ({ deviceId, uris, contextUri, offsetPosition, positionMs } = {}) =>
  api.put(`/me/player/play${deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : ''}`, {
    ...(uris ? { uris } : {}),
    ...(contextUri ? { context_uri: contextUri } : {}),
    ...(Number.isInteger(offsetPosition) ? { offset: { position: offsetPosition } } : {}),
    ...(Number.isInteger(positionMs) ? { position_ms: positionMs } : {}),
  }, player);

export const pause = ({ deviceId } = {}) => api.put('/me/player/pause', null, { ...player, query: { device_id: deviceId } });
export const next = ({ deviceId } = {}) => api.post('/me/player/next', null, { ...player, query: { device_id: deviceId } });
export const previous = ({ deviceId } = {}) => api.post('/me/player/previous', null, { ...player, query: { device_id: deviceId } });
export const seek = (positionMs, { deviceId } = {}) => api.put('/me/player/seek', null, { ...player, query: { position_ms: Math.max(0, Math.round(positionMs)), device_id: deviceId } });
export const setVolume = (percent, { deviceId } = {}) => api.put('/me/player/volume', null, { ...player, query: { volume_percent: Math.max(0, Math.min(100, Math.round(percent))), device_id: deviceId } });
export const addToQueue = (uri, { deviceId } = {}) => api.post('/me/player/queue', null, { ...player, query: { uri, device_id: deviceId } });
export const transferPlayback = (deviceId, { play: startPlaying = false } = {}) => api.put('/me/player', { device_ids: [deviceId], play: startPlaying }, player);

// ---------- Biblioteca (escritura) ----------
/** «Me gusta»: guarda canciones en tu biblioteca. Acepta URIs (spotify:track:…). */
export const saveToLibrary = (uris) => api.put('/me/library', { uris }, { category: 'library' });

/** Crea una playlist privada vacía. Puede responder 403 en Development Mode. */
export const createPlaylist = (name, description = '') =>
  api.post('/me/playlists', { name, description, public: false }, { category: 'library' }).then((r) => r.data);

/** Añade canciones (hasta 100 por llamada) a una playlist tuya. */
export async function addItemsToPlaylist(playlistId, uris) {
  for (let i = 0; i < uris.length; i += 100) {
    await api.post(`/playlists/${encodeURIComponent(playlistId)}/items`, { uris: uris.slice(i, i + 100) }, { category: 'library' });
  }
}

// ---------- Paginación ----------
/**
 * Recorre todas las páginas de un endpoint con limit/offset.
 * @param {(page:{limit:number,offset:number}) => Promise<{items:any[], total?:number, next?:string|null}>} fetchPage
 * @param {{ pageSize?: number, max?: number }} [options]
 */
export async function collectAll(fetchPage, { pageSize = 50, max = 1000 } = {}) {
  const items = [];
  let offset = 0;
  for (;;) {
    const page = await fetchPage({ limit: pageSize, offset });
    const batch = page?.items ?? [];
    items.push(...batch);
    offset += batch.length;
    const total = page?.total ?? Infinity;
    if (!batch.length || !page?.next || offset >= total || items.length >= max) break;
  }
  return items.slice(0, max);
}
