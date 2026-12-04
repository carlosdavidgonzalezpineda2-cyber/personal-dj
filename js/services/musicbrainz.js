// MusicBrainz: géneros de artistas (Spotify ya no los entrega).
// Ruta: ISRC de la canción → artista (MBID) → géneros. Si el ISRC no aparece,
// se busca el artista por nombre.
//
// Reglas del servicio: como máximo 1 petición por segundo. Desde el navegador,
// MusicBrainz comparte una cuota global y a veces responde 503: se reintenta.
// Todo se guarda 30 días en caché: los géneros de un artista casi no cambian.

import { fetchJson } from '../net/http.js';
import { createRateLimiter } from '../net/rate-limiter.js';
import { cache, TTL } from '../storage/cache.js';
import { quota } from '../spotify/quota.js';

const BASE = 'https://musicbrainz.org/ws/2';
const schedule = createRateLimiter({ minIntervalMs: 1100 });
const LONG = 30 * TTL.day;
const NOT_FOUND_TTL = 7 * TTL.day; // un «no encontrado» se vuelve a intentar a la semana

async function request(path) {
  quota.check('external');
  quota.record('external');
  return schedule(() => fetchJson(`${BASE}${path}${path.includes('?') ? '&' : '?'}fmt=json`, {
    retries: 3,
    backoffMs: 1500,
    timeoutMs: 12_000,
  }));
}

// El cargador devuelve undefined ante un fallo pasajero (no se guarda),
// null si MusicBrainz no tiene el dato (se guarda una semana) o el valor.
async function cached(key, ttl, loader) {
  const hit = await cache.get(key);
  if (hit !== undefined) return hit;
  const value = await loader();
  if (value !== undefined) await cache.set(key, value, value === null ? NOT_FOUND_TTL : ttl);
  return value;
}

/** @returns {Promise<{id:string, name:string}[]>} artistas acreditados en la grabación con ese ISRC. */
export function artistCreditsForIsrc(isrc) {
  return cached(`mb:isrc:${isrc}`, LONG, async () => {
    const res = await request(`/isrc/${encodeURIComponent(isrc)}?inc=artist-credits`);
    if (!res.ok) return res.status === 404 ? [] : undefined;
    const credits = res.data?.recordings?.[0]?.['artist-credit'] ?? [];
    return credits
      .map((credit) => ({ id: credit?.artist?.id, name: credit?.artist?.name ?? credit?.name ?? '' }))
      .filter((c) => c.id);
  }).then((value) => value ?? []);
}

/** Busca un artista por nombre. Solo acepta coincidencias con puntuación alta. */
export function findArtistByName(name) {
  const clean = name.trim().toLowerCase();
  return cached(`mb:artist-name:${clean}`, LONG, async () => {
    const query = encodeURIComponent(`artist:"${name.replace(/"/g, '')}"`);
    const res = await request(`/artist?query=${query}&limit=3`);
    if (!res.ok) return undefined;
    const best = (res.data?.artists ?? []).find((artist) =>
      artist.score >= 90 && artist.name?.trim().toLowerCase() === clean);
    return best ? { id: best.id, name: best.name } : null;
  });
}

/** @returns {Promise<{ genres: {name:string,count:number}[], tags: {name:string,count:number}[] }>} */
export function artistGenres(mbid) {
  return cached(`mb:artist-genres:${mbid}`, LONG, async () => {
    const res = await request(`/artist/${encodeURIComponent(mbid)}?inc=genres+tags`);
    if (!res.ok) return res.status === 404 ? null : undefined;
    const pick = (list) => (list ?? [])
      .filter((item) => item?.name)
      .map((item) => ({ name: item.name.toLowerCase(), count: item.count ?? 0 }))
      .sort((a, b) => b.count - a.count);
    return { genres: pick(res.data?.genres), tags: pick(res.data?.tags) };
  }).then((value) => value ?? { genres: [], tags: [] }); // sin dato o fallo: lista vacía
}
