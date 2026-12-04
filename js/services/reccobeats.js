// ReccoBeats: energía, valencia, bailabilidad, tempo y acusticidad por ID de Spotify.
// Servicio gratuito y no oficial. En el diagnóstico conocía 1 de cada 4 de tus canciones,
// así que es un complemento: si no conoce una canción, el DJ la estima por género.
//
// GET /v1/audio-features?ids=<ids de Spotify separados por coma>
// Respuesta: { content: [{ href: "https://open.spotify.com/track/<id>", energy, valence, ... }] }

import { fetchJson } from '../net/http.js';
import { cache, TTL } from '../storage/cache.js';
import { quota } from '../spotify/quota.js';

const BASE = 'https://api.reccobeats.com/v1';
const BATCH = 40;
const FEATURE_KEYS = ['energy', 'valence', 'danceability', 'tempo', 'acousticness', 'instrumentalness', 'speechiness', 'loudness'];
const UNKNOWN = { unknown: true }; // marca para no volver a preguntar por canciones que no conoce

function spotifyIdFromHref(href) {
  const match = /open\.spotify\.com\/track\/([A-Za-z0-9]+)/.exec(href ?? '');
  return match ? match[1] : null;
}

/**
 * @param {string[]} spotifyIds
 * @returns {Promise<Map<string, object>>} solo las canciones con rasgos conocidos
 */
export async function audioFeatures(spotifyIds) {
  const result = new Map();
  const missing = [];

  for (const id of new Set(spotifyIds)) {
    const hit = await cache.get(`rb:features:${id}`);
    if (hit === undefined) missing.push(id);
    else if (!hit.unknown) result.set(id, hit);
  }

  for (let i = 0; i < missing.length; i += BATCH) {
    const chunk = missing.slice(i, i + BATCH);
    quota.check('external');
    quota.record('external');
    const res = await fetchJson(`${BASE}/audio-features?ids=${chunk.join(',')}`, { retries: 2, backoffMs: 1200 });
    if (!res.ok) continue; // se reintentará en la próxima sesión

    const found = new Set();
    for (const item of res.data?.content ?? []) {
      const id = spotifyIdFromHref(item.href);
      if (!id) continue;
      const features = Object.fromEntries(FEATURE_KEYS.filter((k) => typeof item[k] === 'number').map((k) => [k, item[k]]));
      result.set(id, features);
      found.add(id);
      await cache.set(`rb:features:${id}`, features, 90 * TTL.day);
    }
    for (const id of chunk) {
      if (!found.has(id)) await cache.set(`rb:features:${id}`, UNKNOWN, 30 * TTL.day);
    }
  }
  return result;
}
