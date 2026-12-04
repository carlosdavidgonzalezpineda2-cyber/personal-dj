// Modos del DJ:
//   buscador → puede buscar y descubrir música nueva (Spotify, MusicBrainz, ListenBrainz, ReccoBeats).
//   ahorro   → SOLO DESCARGADAS: no busca nada nuevo, no carga portadas y usa solo
//              tus playlists marcadas como descargadas, sonando en la app oficial de Spotify.
//
// Limitación real: ni la Web API ni el SDK dicen qué canciones tienes descargadas
// ni pueden reproducir esos archivos. Por eso tú marcas qué playlists tienes
// descargadas y el DJ las reproduce en la app de Spotify, que sí tiene los archivos.

import { setState, getState } from '../core/store.js';
import { emit } from '../core/event-bus.js';
import { settings } from '../storage/settings.js';

export function initModes() {
  const saved = settings.get('mode');
  setState('mode', saved === 'ahorro' ? 'ahorro' : 'buscador');
}

export function setMode(mode, reason = 'usuario') {
  const next = mode === 'ahorro' ? 'ahorro' : 'buscador';
  if (getState().mode === next) return false;
  setState('mode', next);
  settings.set('mode', next);
  emit('mode:changed', { mode: next, reason });
  return true;
}

export const downloadedPlaylistIds = () => settings.get('downloadedPlaylists') ?? [];
export const savedTracksDownloaded = () => Boolean(settings.get('downloadedSaved'));

export function setPlaylistDownloaded(id, downloaded) {
  const set = new Set(downloadedPlaylistIds());
  if (downloaded) set.add(id); else set.delete(id);
  settings.set('downloadedPlaylists', [...set]);
}

export function setSavedDownloaded(downloaded) {
  settings.set('downloadedSaved', Boolean(downloaded));
}

/** Canciones que puedes oír sin datos (según lo que marcaste). null si no marcaste nada. */
export function downloadedTrackIds(raw) {
  const ids = new Set();
  const marked = new Set(downloadedPlaylistIds());
  for (const p of raw?.playlists ?? []) if (marked.has(p.id)) for (const id of p.trackIds ?? []) ids.add(id);
  if (savedTracksDownloaded()) for (const s of raw?.saved ?? []) ids.add(s.id);
  return ids.size ? ids : null;
}

/** En modo ahorro, el dispositivo ideal es la app de Spotify del teléfono (tiene las descargas). */
export function preferredDevice(devices) {
  if (getState().mode !== 'ahorro') return null;
  return devices.find((d) => !d.isThisApp && /smartphone|tablet/i.test(d.type ?? ''))
    ?? devices.find((d) => !d.isThisApp)
    ?? null;
}
