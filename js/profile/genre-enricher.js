// Géneros (MusicBrainz) y artistas similares (ListenBrainz) en segundo plano.
// MusicBrainz admite 1 petición por segundo, así que esto avanza despacio
// (unos 2 s por artista) y se reanuda en la siguiente sesión donde se quedó.
// En modo AHORRO no corre: los servicios externos están bloqueados.

import { artistCreditsForIsrc, findArtistByName, artistGenres } from '../services/musicbrainz.js';
import { similarArtists } from '../services/listenbrainz.js';
import { ErrorCode } from '../core/errors.js';
import { createLogger } from '../core/logger.js';

const log = createLogger('enricher');
const RECHECK_MS = 30 * 86_400_000;
const STOP_CODES = new Set([ErrorCode.MODE_BLOCKED, ErrorCode.BUDGET_EXCEEDED, ErrorCode.NETWORK]);

export const simplifyName = (name) => String(name ?? '')
  .toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/^the\s+/, '')
  .replace(/[^a-z0-9]+/g, '');

/** Busca el MBID: primero por ISRC de una de sus canciones, luego por nombre. */
export async function findMbid(artistId, raw) {
  const name = raw.artists?.[artistId]?.name;
  const target = simplifyName(name);
  const tracks = Object.values(raw.tracks ?? {}).filter((t) => t.isrc && t.artistIds?.includes(artistId)).slice(0, 2);
  for (const track of tracks) {
    const credits = await artistCreditsForIsrc(track.isrc);
    const match = credits.find((c) => simplifyName(c.name) === target);
    if (match) return match.id;
    if (credits.length === 1 && track.artistIds.length === 1) return credits[0].id;
  }
  if (!name) return null;
  return (await findArtistByName(name))?.id ?? null;
}

/**
 * @param {object} options
 * @param {object} options.raw
 * @param {object} options.enrichment     se modifica en el sitio
 * @param {string[]} options.order        artistas por orden de afinidad
 * @param {number} [options.maxArtists=60]
 * @param {number} [options.similarFor=6] cuántos artistas top consultan similares
 * @param {(done:number,total:number)=>Promise<void>|void} [options.onProgress]
 * @param {() => boolean} [options.shouldStop]
 * @returns {Promise<{processed:number, stoppedBy:string|null}>}
 */
export async function enrichArtists({ raw, enrichment, order, maxArtists = 60, similarFor = 6, onProgress, shouldStop = () => false }) {
  enrichment.artists ??= {};
  enrichment.similar ??= {};
  const now = Date.now();
  const pending = order.filter((id) => {
    const e = enrichment.artists[id];
    return !e || now - (e.checkedAt ?? 0) > RECHECK_MS;
  }).slice(0, maxArtists);

  let processed = 0;
  let stoppedBy = null;
  try {
    for (const id of pending) {
      if (shouldStop()) { stoppedBy = 'stop'; break; }
      const mbid = await findMbid(id, raw);
      const g = mbid ? await artistGenres(mbid) : { genres: [], tags: [] };
      enrichment.artists[id] = { mbid, genres: g.genres.slice(0, 10), tags: g.tags.slice(0, 10), checkedAt: Date.now() };
      processed += 1;
      await onProgress?.(processed, pending.length);
    }

    for (const id of order.slice(0, similarFor)) {
      if (shouldStop()) { stoppedBy = 'stop'; break; }
      const mbid = enrichment.artists[id]?.mbid;
      if (!mbid || enrichment.similar[id]?.length) continue;
      enrichment.similar[id] = await similarArtists(mbid, { limit: 25 });
    }
  } catch (error) {
    if (STOP_CODES.has(error.code)) {
      stoppedBy = error.code;
      log.info(`Enriquecimiento en pausa: ${error.code}`);
    } else {
      throw error;
    }
  }
  return { processed, stoppedBy };
}
