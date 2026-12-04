// ListenBrainz: artistas similares a partir del MBID de MusicBrainz.
// Sustituye a Related Artists de Spotify. Gratis, sin clave y con CORS.

import { fetchJson } from '../net/http.js';
import { cache, TTL } from '../storage/cache.js';
import { quota } from '../spotify/quota.js';

const BASE = 'https://labs.api.listenbrainz.org';
// Algoritmo comprobado el 4 dic 2026: devuelve hasta 100 artistas con puntuación.
const ALGORITHM = 'session_based_days_7500_session_300_contribution_5_threshold_10_limit_100_filter_True_skip_30';

/** @returns {Promise<{ mbid: string, name: string, score: number }[]>} de mayor a menor similitud */
export async function similarArtists(mbid, { limit = 30 } = {}) {
  const key = `lb:similar:${mbid}`;
  let list = await cache.get(key);
  if (list === undefined) {
    quota.check('external');
    quota.record('external');
    const res = await fetchJson(`${BASE}/similar-artists/json?artist_mbids=${encodeURIComponent(mbid)}&algorithm=${ALGORITHM}`, {
      retries: 2,
      backoffMs: 1500,
    });
    list = res.ok && Array.isArray(res.data)
      ? res.data
        .filter((item) => item?.artist_mbid && item.artist_mbid !== mbid)
        .map((item) => ({ mbid: item.artist_mbid, name: item.name, score: item.score ?? 0 }))
        .sort((a, b) => b.score - a.score)
      : [];
    await cache.set(key, list, (list.length ? 14 : 2) * TTL.day);
  }
  return list.slice(0, limit);
}
