// Reúne canciones candidatas según el pedido y el modo.
//   Biblioteca (siempre): tus top, guardadas, playlists y recientes.
//   BUSCADOR, además: el artista de referencia y su discografía, artistas parecidos
//   (ListenBrainz), búsqueda por género y artistas que podrían gustarte.
//   SOLO DESCARGADAS: únicamente canciones de tus playlists marcadas como descargadas.
// Cada candidata dice de dónde salió (origin) y por qué (reason).

import * as ep from '../spotify/endpoints.js';
import { normalizeTrack } from '../player/track.js';
import { simplifyName, nameSimilarity, songTitleSimilarity } from '../core/text.js';
import { findArtistByName } from '../services/musicbrainz.js';
import { similarArtists } from '../services/listenbrainz.js';
import { ErrorCode } from '../core/errors.js';
import { createLogger } from '../core/logger.js';

const log = createLogger('candidatas');
const SOFT_STOP = new Set([ErrorCode.MODE_BLOCKED, ErrorCode.BUDGET_EXCEEDED, ErrorCode.QUOTA_EXCEEDED, ErrorCode.NETWORK, ErrorCode.TIMEOUT, ErrorCode.FORBIDDEN]);

async function soft(task, fallback = null) {
  try {
    return await task();
  } catch (error) {
    if (SOFT_STOP.has(error.code)) { log.info(`Paso omitido: ${error.code}`); return fallback; }
    throw error;
  }
}

function withAlbum(track, album) {
  return album && !track.album ? { ...track, album } : track;
}

// ---------- biblioteca ----------

export function libraryCandidates(raw, profile, { onlyTrackIds = null } = {}) {
  const reasons = new Map();
  const add = (id, reason) => { if (!reasons.has(id)) reasons.set(id, reason); };
  for (const id of raw.top?.short_term?.tracks ?? []) add(id, 'De lo que más escuchas este mes');
  for (const id of raw.top?.medium_term?.tracks ?? []) add(id, 'De tus más escuchadas');
  for (const id of raw.top?.long_term?.tracks ?? []) add(id, 'De tus clásicas');
  const occasional = new Set((profile?.occasional ?? []).map((o) => o.id));
  for (const s of raw.saved ?? []) add(s.id, occasional.has(s.id) ? 'Guardada que casi no pones' : 'De tus guardadas');
  for (const p of raw.playlists ?? []) for (const id of p.trackIds ?? []) add(id, `De tu playlist «${p.name}»`);

  const out = [];
  for (const [id, reason] of reasons) {
    if (onlyTrackIds && !onlyTrackIds.has(id)) continue;
    const t = raw.tracks?.[id];
    if (!t?.uri) continue;
    out.push({ ...t, origin: 'library', reason });
  }
  return out;
}

// ---------- descubrimiento ----------

const SAME_NAME = 0.85; // parecido mínimo para dar por hecho que es el artista pedido

/**
 * Busca al artista: primero en tu biblioteca, luego en Spotify.
 * @returns {Promise<{ status: 'ok'|'fuzzy'|'none', artist?: {id,name,known}, alternatives: string[] }>}
 *   ok = coincide el nombre · fuzzy = Spotify sugiere otros nombres · none = nada
 */
export async function resolveArtist(name, raw, { allowSearch = true } = {}) {
  const locals = Object.values(raw.artists ?? {});
  const local = locals
    .map((a) => ({ a, sim: nameSimilarity(a.name, name) }))
    .sort((x, y) => y.sim - x.sim)[0];
  if (local && local.sim >= SAME_NAME) return { status: 'ok', artist: { id: local.a.id, name: local.a.name, known: true }, alternatives: [] };
  if (!allowSearch) return { status: 'none', alternatives: [] };

  const res = await soft(() => ep.search(`artist:"${name}"`, { type: 'artist', limit: 5 }));
  let items = res?.artists?.items ?? [];
  if (!items.length) {
    // Sin comillas Spotify tolera mejor las faltas de ortografía.
    const loose = await soft(() => ep.search(name, { type: 'artist', limit: 5 }));
    items = loose?.artists?.items ?? [];
  }
  const ranked = items.map((a) => ({ a, sim: nameSimilarity(a.name, name) })).sort((x, y) => y.sim - x.sim);
  if (ranked[0] && ranked[0].sim >= SAME_NAME) {
    return { status: 'ok', artist: { id: ranked[0].a.id, name: ranked[0].a.name, known: false }, alternatives: [] };
  }
  const alternatives = items.map((a) => a.name).filter((n, i, all) => n && all.indexOf(n) === i).slice(0, 3);
  return { status: alternatives.length ? 'fuzzy' : 'none', alternatives };
}

/**
 * Busca una canción por título (y artista, si se sabe): primero en tu biblioteca, luego en Spotify.
 * @returns {Promise<object|null>} la pista normalizada o null si no hay una con ese título
 */
export async function findSong(title, artist, raw, { allowSearch = true } = {}) {
  const fits = (t) => songTitleSimilarity(t.title, title) >= SAME_NAME
    && (!artist || String(t.artist ?? '').split(',').some((a) => nameSimilarity(a, artist) >= SAME_NAME));
  const local = Object.values(raw?.tracks ?? {}).find((t) => t.uri && fits(t));
  if (local) return { ...local, origin: 'song', reason: 'La que pediste' };
  if (!allowSearch) return null;
  const q = artist ? `track:"${title}" artist:"${artist}"` : `track:"${title}"`;
  const res = await soft(() => ep.search(q, { type: 'track', limit: 10 }));
  const items = (res?.tracks?.items ?? [])
    .map((item) => ({ item, t: normalizeTrack(item) }))
    .filter(({ t }) => t?.uri && fits(t))
    .sort((a, b) => (b.item.popularity ?? 0) - (a.item.popularity ?? 0));
  return items[0] ? { ...items[0].t, origin: 'song', reason: 'La que pediste' } : null;
}

/** Canciones DEL artista: las de tu biblioteca y, en BUSCADOR, búsqueda y discografía (por ID, no por nombre). */
export async function artistOwnTracks(artist, raw, { discovery = true, want = 15 } = {}) {
  const out = [];
  for (const t of Object.values(raw.tracks ?? {})) {
    if (t.artistIds?.includes(artist.id) && t.uri) out.push({ ...t, origin: 'artist', reason: `De ${artist.name}` });
  }
  if (!discovery) return out;

  // Más canciones pedidas → más páginas de búsqueda y más discos (Spotify da 10 por página).
  const pages = Math.min(10, Math.max(2, Math.ceil((want * 1.5) / 10)));
  for (let page = 0; page < pages; page += 1) {
    const res = await soft(() => ep.search(`artist:"${artist.name}"`, { type: 'track', limit: 10, offset: page * 10 }));
    const items = res?.tracks?.items ?? [];
    for (const item of items) {
      if (!(item.artists ?? []).some((a) => a.id === artist.id)) continue;
      const t = normalizeTrack(item);
      if (t?.uri) out.push({ ...t, origin: 'artist', reason: `De ${artist.name}` });
    }
    if (items.length < 10) break;
  }
  const list = [];
  for (const offset of want > 25 ? [0, 10, 20] : [0]) {
    const albums = await soft(() => ep.getArtistAlbums(artist.id, { limit: 10, offset }));
    list.push(...(albums?.items ?? []));
    if ((albums?.items ?? []).length < 10) break;
  }
  const howMany = Math.min(list.length, Math.max(3, Math.ceil(want / 8)));
  const rest = list.slice(2).sort(() => Math.random() - 0.5);
  const picks = [...list.slice(0, 2), ...rest].slice(0, howMany)
    .filter((a, i, all) => a && all.findIndex((b) => b.id === a.id) === i);
  for (const album of picks) {
    const tracks = await soft(() => ep.getAlbumTracks(album.id, { limit: 20 }));
    for (const item of tracks?.items ?? []) {
      if (!(item.artists ?? []).some((a) => a.id === artist.id)) continue;
      const t = normalizeTrack(withAlbum(item, { id: album.id, images: album.images }));
      if (t?.uri) out.push({ ...t, origin: 'artist', reason: `De ${artist.name}` });
    }
  }
  return out;
}

async function artistTracks(artist, raw, limitTracks = 8) {
  const own = await artistOwnTracks(artist, raw, { want: limitTracks });
  return own.slice(0, limitTracks * 2).map((t) => ({ ...t, origin: 'reference', reason: t.reason, refSimilarity: 1 }));
}

async function tracksByArtistName(name, reason, origin, extra = {}) {
  const res = await soft(() => ep.search(`artist:"${name}"`, { type: 'track', limit: 6 }));
  const target = simplifyName(name);
  return (res?.tracks?.items ?? [])
    .filter((item) => simplifyName(item.artists?.[0]?.name) === target)
    .map(normalizeTrack)
    .filter((t) => t?.uri)
    .map((t) => ({ ...t, origin, reason, ...extra }));
}

async function similarTo(artist, { raw, enrichment, profile, max = 6 }) {
  const mbid = enrichment?.artists?.[artist.id]?.mbid ?? (await soft(() => findArtistByName(artist.name)))?.id;
  if (!mbid) return [];
  const similar = (await soft(() => similarArtists(mbid, { limit: 20 }), [])) ?? [];
  const top = similar.slice(0, max);
  const maxScore = Math.max(1, ...top.map((s) => s.score));
  const seedFamilies = (profile?.familiesByArtist?.[artist.id] ?? []).map((f) => ({ ...f, weight: f.weight * 0.7 }));
  const out = [];
  for (const s of top) {
    const tracks = await tracksByArtistName(s.name, `Parecido a ${artist.name}`, 'similar', {
      refSimilarity: s.score / maxScore,
      familiesHint: seedFamilies,
    });
    out.push(...tracks.slice(0, 3));
  }
  return out;
}

const pagesFor = (want, min) => Math.min(10, Math.max(min, Math.ceil((want * 1.5) / 10)));

async function byGenre(genre, era, want = 15) {
  const out = [];
  const yearFilter = era ? ` year:${era.from}-${era.to}` : '';
  const pages = pagesFor(want, 2);
  const offsets = pages === 2 ? [0, 10 + Math.floor(Math.random() * 3) * 10] : Array.from({ length: pages }, (_, i) => i * 10);
  for (const offset of offsets) {
    const res = await soft(() => ep.search(`genre:"${genre.query}"${yearFilter}`, { type: 'track', limit: 10, offset }));
    for (const item of res?.tracks?.items ?? []) {
      const t = normalizeTrack(item);
      if (t?.uri) {
        out.push({
          ...t, origin: 'genre', reason: `Del género ${genre.label ?? genre.query}${era ? `, años ${String(era.from).slice(2)}` : ''}`,
          genreQuery: genre.query, eraMatch: Boolean(era), familiesHint: [{ family: genre.family, weight: 1 }],
        });
      }
    }
  }
  return out;
}

async function byEra(era, want = 15) {
  const out = [];
  const pages = pagesFor(want, 3);
  const offsets = pages === 3 ? [0, 10, 20 + Math.floor(Math.random() * 3) * 10] : Array.from({ length: pages }, (_, i) => i * 10);
  for (const offset of offsets) {
    const res = await soft(() => ep.search(`year:${era.from}-${era.to}`, { type: 'track', limit: 10, offset }));
    for (const item of res?.tracks?.items ?? []) {
      const t = normalizeTrack(item);
      if (t?.uri) out.push({ ...t, origin: 'era', reason: `De los años ${String(era.from).slice(2)}`, eraMatch: true });
    }
  }
  return out;
}

/**
 * @param {object} session   intención acumulada (las referencias ya traen id si se resolvieron)
 * @param {object} data      { raw, enrichment, profile, mode, downloadedTrackIds, wantDiscovery }
 */
export async function gatherCandidates(session, { raw, enrichment, profile, mode, downloadedTrackIds = null, wantDiscovery = true, target = 15 }) {
  const onlyTrackIds = mode === 'ahorro' ? downloadedTrackIds : null;
  const discovery = mode !== 'ahorro';
  const exact = session.artistasReferencia.filter((a) => a.id && a.relacion !== 'similar');
  const similar = session.artistasReferencia.filter((a) => a.id && a.relacion === 'similar');

  // «Música de X»: solo canciones de esos artistas.
  if (exact.length) {
    const all = [];
    for (const ref of exact.slice(0, 10)) {
      const own = await artistOwnTracks({ id: ref.id, name: ref.name }, raw, { discovery, want: Math.ceil(target / Math.min(10, exact.length)) + 5 });
      all.push(...own.filter((t) => !onlyTrackIds || onlyTrackIds.has(t.id)));
    }
    return dedupe(all);
  }

  const all = [...libraryCandidates(raw, profile, { onlyTrackIds })];

  if (discovery && wantDiscovery) {
    for (const ref of similar.slice(0, 2)) {
      const artist = { id: ref.id, name: ref.name };
      all.push(...await artistTracks(artist, raw, Math.max(8, Math.ceil(target / 3))));
      all.push(...await similarTo(artist, { raw, enrichment, profile }));
    }
    const genres = session.generosIncluidos.slice(0, 2);
    for (const genre of genres) all.push(...await byGenre(genre, session.epoca, Math.ceil(target / genres.length)));
    if (session.epoca && !genres.length) all.push(...await byEra(session.epoca, target));

    // Sin artista, género ni época, pero con ganas de novedad: lo que podría gustarte.
    if (!similar.length && !session.generosIncluidos.length && !session.epoca && (session.novedad ?? 0) >= 0.4) {
      for (const s of (profile?.suggestedArtists ?? []).slice(0, 5)) {
        const tracks = await tracksByArtistName(s.name, `Te podría gustar (por ${s.because?.[0] ?? 'tus gustos'})`, 'suggested', { refSimilarity: Math.min(1, s.score) });
        all.push(...tracks.slice(0, 3));
      }
    }
  }
  return dedupe(all);
}

function dedupe(list) {
  // Sin duplicados (misma canción o misma versión con otro ID).
  const seen = new Set();
  return list.filter((c) => {
    const key = `${simplifyName(c.title)}|${simplifyName(c.artist)}`;
    if (seen.has(c.id) || seen.has(key)) return false;
    seen.add(c.id);
    seen.add(key);
    return true;
  });
}
