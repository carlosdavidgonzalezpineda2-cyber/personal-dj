// Cálculo del perfil musical. Funciones puras: reciben los datos guardados y
// devuelven un «retrato» del oyente. No hacen peticiones; así se pueden probar
// y recalcular sin red.
//
// Responde a las 9 preguntas del encargo:
//   1-2 géneros predominantes y secundarios     → genres.primary / genres.secondary
//   3   artistas recurrentes                    → artists
//   4   artistas que podrían interesarte        → suggestedArtists
//   5   rasgos musicales preferidos             → features
//   6   tendencias de escucha                   → trends
//   7   canciones que repites                   → repeats
//   8   música que te gusta pero escuchas poco  → occasional
//   9   diversidad (y alerta de cámara de eco)  → diversity

import { familiesOf, isNoiseTag, normalizeGenre, FAMILIES } from '../music/taxonomy.js';
import { estimateFromFamilies, FEATURE_KEYS } from '../music/features/heuristic-features.js';
import { buildArtistGraph } from './artist-graph.js';

const DAY = 86_400_000;
const RANGE_WEIGHT = { short_term: 3, medium_term: 2, long_term: 1.2 };
const TRACK_RANGE_WEIGHT = { short_term: 1.5, medium_term: 1, long_term: 0.6 };

export const ECHO = Object.freeze({ artistShare: 0.3, familyShare: 0.6 });

const round = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;
const rankWeight = (index, length) => 1 - index / Math.max(length, 1);

function normalizeMap(map) {
  const max = Math.max(0, ...Object.values(map));
  if (!max) return {};
  return Object.fromEntries(Object.entries(map).map(([k, v]) => [k, round(Math.max(0, v) / max)]));
}

function shares(map) {
  const total = Object.values(map).reduce((a, b) => a + Math.max(0, b), 0);
  if (!total) return [];
  return Object.entries(map)
    .map(([name, value]) => ({ name, share: round(Math.max(0, value) / total) }))
    .filter((x) => x.share > 0)
    .sort((a, b) => b.share - a.share);
}

// ---------- géneros por artista ----------

/** Géneros de un artista con peso que suma 1 (géneros de MusicBrainz; si no hay, etiquetas útiles). */
export function artistGenreWeights(enrichedArtist) {
  if (!enrichedArtist) return {};
  let list = (enrichedArtist.genres ?? []).filter((g) => !isNoiseTag(g.name));
  if (!list.length) list = (enrichedArtist.tags ?? []).filter((t) => !isNoiseTag(t.name) && familiesOf(t.name).length);
  list = list.slice(0, 6);
  if (!list.length) return {};
  const max = Math.max(1, ...list.map((g) => g.count ?? 0));
  const raw = Object.fromEntries(list.map((g) => [normalizeGenre(g.name), Math.max(0.3, (g.count ?? 0) / max)]));
  const total = Object.values(raw).reduce((a, b) => a + b, 0);
  return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v / total]));
}

export function familyWeightsFromGenres(genreWeights) {
  const out = {};
  for (const [genre, weight] of Object.entries(genreWeights)) {
    const fams = familiesOf(genre);
    for (const f of fams) out[f] = (out[f] ?? 0) + weight / fams.length;
  }
  return out;
}

// ---------- puntuación de artistas ----------

export function scoreArtists(raw, history, now) {
  const score = {};
  const sources = {};
  const bump = (id, value, source) => {
    if (!id) return;
    score[id] = (score[id] ?? 0) + value;
    sources[id] ??= { topShort: false, topMedium: false, topLong: false, savedTracks: 0, playlistTracks: 0, plays30d: 0, skips: 0, feedback: 0 };
    if (source) source(sources[id]);
  };

  for (const [range, w] of Object.entries(RANGE_WEIGHT)) {
    const ids = raw.top?.[range]?.artists ?? [];
    const flag = { short_term: 'topShort', medium_term: 'topMedium', long_term: 'topLong' }[range];
    ids.forEach((id, i) => bump(id, w * rankWeight(i, ids.length), (s) => { s[flag] = true; }));
  }
  for (const [range, w] of Object.entries(TRACK_RANGE_WEIGHT)) {
    const ids = raw.top?.[range]?.tracks ?? [];
    ids.forEach((trackId, i) => {
      for (const artistId of raw.tracks?.[trackId]?.artistIds ?? []) bump(artistId, w * rankWeight(i, ids.length));
    });
  }
  for (const saved of raw.saved ?? []) {
    for (const artistId of raw.tracks?.[saved.id]?.artistIds ?? []) bump(artistId, 0.4, (s) => { s.savedTracks += 1; });
  }
  for (const playlist of raw.playlists ?? []) {
    for (const trackId of new Set(playlist.trackIds ?? [])) {
      for (const artistId of raw.tracks?.[trackId]?.artistIds ?? []) bump(artistId, 0.25, (s) => { s.playlistTracks += 1; });
    }
  }
  for (const entry of history ?? []) {
    const recent = now - entry.at < 30 * DAY;
    for (const artistId of entry.artistIds ?? []) {
      if (entry.kind === 'play') bump(artistId, recent ? 0.6 : 0.2, (s) => { if (recent) s.plays30d += 1; });
      else if (entry.kind === 'skip') bump(artistId, -0.4, (s) => { s.skips += 1; });
      else if (entry.kind === 'feedback') bump(artistId, entry.value > 0 ? 2 : -2, (s) => { s.feedback += entry.value; });
    }
  }
  return { score, sources };
}

// ---------- utilidades estadísticas ----------

function weightedStats(pairs) {
  // pairs: [{ value, weight }]
  const valid = pairs.filter((p) => Number.isFinite(p.value) && p.weight > 0).sort((a, b) => a.value - b.value);
  const total = valid.reduce((s, p) => s + p.weight, 0);
  if (!total) return null;
  const mean = valid.reduce((s, p) => s + p.value * p.weight, 0) / total;
  const quantile = (q) => {
    let acc = 0;
    for (const p of valid) { acc += p.weight; if (acc / total >= q) return p.value; }
    return valid.at(-1).value;
  };
  return { mean: round(mean), p25: round(quantile(0.25)), p75: round(quantile(0.75)) };
}

function evenness(distribution) {
  const values = distribution.map((d) => d.share).filter((s) => s > 0);
  if (values.length <= 1) return 0;
  const h = -values.reduce((s, p) => s + p * Math.log(p), 0);
  return round(h / Math.log(values.length));
}

// ---------- cálculo principal ----------

/**
 * @param {object} raw          datos de Spotify guardados (ver profile-sync.js)
 * @param {object} enrichment   { artists: {id:{mbid,genres,tags}}, features: {trackId:{...}}, similar: {artistId:[{mbid,name,score}]} }
 * @param {object[]} history    entradas de history.js
 * @param {number} [now]
 */
export function computeProfile(raw, enrichment = {}, history = [], now = Date.now()) {
  const artistsInfo = raw.artists ?? {};
  const { score, sources } = scoreArtists(raw, history, now);
  const affinity = normalizeMap(score);

  // Géneros y familias ponderados por afinidad.
  const genreTotals = {};
  const familyTotals = {};
  const familiesByArtist = {};
  let massWithGenres = 0;
  let mass = 0;
  for (const [artistId, a] of Object.entries(affinity)) {
    mass += a;
    const gw = artistGenreWeights(enrichment.artists?.[artistId]);
    const fw = familyWeightsFromGenres(gw);
    familiesByArtist[artistId] = Object.entries(fw).map(([family, weight]) => ({ family, weight }));
    if (Object.keys(gw).length) massWithGenres += a;
    for (const [g, w] of Object.entries(gw)) genreTotals[g] = (genreTotals[g] ?? 0) + a * w;
    for (const [f, w] of Object.entries(fw)) familyTotals[f] = (familyTotals[f] ?? 0) + a * w;
  }
  const genreShares = shares(genreTotals);
  const familyShares = shares(familyTotals);

  const genres = {
    primary: genreShares.filter((g) => g.share >= 0.08).slice(0, 5),
    secondary: genreShares.filter((g) => g.share < 0.08 && g.share >= 0.02).slice(0, 8),
    families: familyShares,
    coverage: mass ? round(massWithGenres / mass) : 0,
  };

  // 3. Artistas recurrentes.
  const artists = Object.entries(affinity)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 25)
    .map(([id, value]) => ({ id, name: artistsInfo[id]?.name ?? id, affinity: value, sources: sources[id] }));

  // 4. Artistas que podrían interesarte (ListenBrainz, sin los que ya escuchas).
  const known = new Set(Object.values(artistsInfo).map((a) => a.name?.toLowerCase()).filter(Boolean));
  const candidates = {};
  for (const [artistId, list] of Object.entries(enrichment.similar ?? {})) {
    const base = affinity[artistId] ?? 0;
    const max = Math.max(1, ...list.map((s) => s.score ?? 0));
    for (const s of list) {
      const name = s.name?.trim();
      if (!name || known.has(name.toLowerCase())) continue;
      const c = (candidates[name.toLowerCase()] ??= { name, mbid: s.mbid, score: 0, because: new Set() });
      c.score += ((s.score ?? 0) / max) * base;
      c.because.add(artistsInfo[artistId]?.name ?? artistId);
    }
  }
  const suggestedArtists = Object.values(candidates)
    .sort((a, b) => b.score - a.score)
    .slice(0, 15)
    .map((c) => ({ name: c.name, mbid: c.mbid, score: round(c.score), because: [...c.because].slice(0, 2) }));

  // 5. Rasgos preferidos: canciones ponderadas por cuánto las escuchas.
  const trackWeight = {};
  const addTrack = (id, w) => { if (id) trackWeight[id] = (trackWeight[id] ?? 0) + w; };
  for (const [range, w] of Object.entries(TRACK_RANGE_WEIGHT)) {
    const ids = raw.top?.[range]?.tracks ?? [];
    ids.forEach((id, i) => addTrack(id, w * rankWeight(i, ids.length)));
  }
  for (const s of raw.saved ?? []) addTrack(s.id, 0.3);
  for (const e of history) if (e.kind === 'play' && now - e.at < 30 * DAY) addTrack(e.trackId, 0.5);

  let measuredWeight = 0;
  let totalWeight = 0;
  const perKey = Object.fromEntries(FEATURE_KEYS.map((k) => [k, []]));
  for (const [trackId, w] of Object.entries(trackWeight)) {
    const track = raw.tracks?.[trackId];
    const measured = enrichment.features?.[trackId];
    const fams = (track?.artistIds ?? []).flatMap((id) => familiesByArtist[id] ?? []);
    const f = measured ?? estimateFromFamilies(fams);
    if (!f) continue;
    totalWeight += w;
    if (measured) measuredWeight += w;
    // Un dato medido pesa el doble que uno estimado.
    const weight = measured ? w * 2 : w;
    for (const k of FEATURE_KEYS) perKey[k].push({ value: f[k], weight });
  }
  const features = Object.fromEntries(FEATURE_KEYS.map((k) => [k, weightedStats(perKey[k])]));
  features.measuredShare = totalWeight ? round(measuredWeight / totalWeight) : 0;

  // 6. Tendencias: familias y artistas del último mes frente a los de siempre.
  const familyDist = (artistIds) => {
    const t = {};
    artistIds.forEach((id, i) => {
      const w = rankWeight(i, artistIds.length);
      for (const { family, weight } of familiesByArtist[id] ?? []) t[family] = (t[family] ?? 0) + w * weight;
    });
    return Object.fromEntries(shares(t).map((s) => [s.name, s.share]));
  };
  const shortIds = raw.top?.short_term?.artists ?? [];
  const longIds = raw.top?.long_term?.artists ?? [];
  const shortF = familyDist(shortIds);
  const longF = familyDist(longIds);
  const famDelta = Object.keys(FAMILIES).map((f) => ({ name: f, delta: round((shortF[f] ?? 0) - (longF[f] ?? 0)) }));
  const longSet = new Set([...longIds, ...(raw.top?.medium_term?.artists ?? [])]);
  const shortSet = new Set(shortIds);
  const trends = {
    risingFamilies: famDelta.filter((d) => d.delta >= 0.08).sort((a, b) => b.delta - a.delta).map((d) => d.name),
    fallingFamilies: famDelta.filter((d) => d.delta <= -0.08).sort((a, b) => a.delta - b.delta).map((d) => d.name),
    newArtists: shortIds.filter((id) => !longSet.has(id)).slice(0, 8).map((id) => artistsInfo[id]?.name ?? id),
    fadingArtists: longIds.filter((id) => !shortSet.has(id) && !(raw.top?.medium_term?.artists ?? []).includes(id)).slice(0, 8).map((id) => artistsInfo[id]?.name ?? id),
  };

  // 7. Canciones que repites (últimos 30 días).
  const playCounts = {};
  for (const e of history) if (e.kind === 'play' && now - e.at < 30 * DAY) playCounts[e.trackId] = (playCounts[e.trackId] ?? 0) + 1;
  const repeats = Object.entries(playCounts)
    .filter(([, n]) => n >= 3)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([id, count]) => ({ id, title: raw.tracks?.[id]?.title ?? id, artist: raw.tracks?.[id]?.artist ?? '', count }));

  // 8. Te gustan pero las escuchas poco: guardadas, sin reproducciones y fuera de tus top.
  const everPlayed = new Set(history.filter((e) => e.kind === 'play').map((e) => e.trackId));
  const inTop = new Set(Object.values(raw.top ?? {}).flatMap((r) => r.tracks ?? []));
  const occasional = (raw.saved ?? [])
    .filter((s) => !everPlayed.has(s.id) && !inTop.has(s.id) && raw.tracks?.[s.id])
    .map((s) => {
      const t = raw.tracks[s.id];
      const a = Math.max(0, ...(t.artistIds ?? []).map((id) => affinity[id] ?? 0));
      return { id: s.id, title: t.title, artist: t.artist, artistAffinity: a };
    })
    .sort((x, y) => y.artistAffinity - x.artistAffinity)
    .slice(0, 15);

  // 9. Diversidad y cámara de eco (últimas reproducciones).
  const recentPlays = history.filter((e) => e.kind === 'play' && now - e.at < 7 * DAY);
  const artistPlays = {};
  for (const e of recentPlays) {
    const main = e.artistIds?.[0];
    if (main) artistPlays[main] = (artistPlays[main] ?? 0) + 1;
  }
  const playShares = shares(artistPlays);
  const topArtist = playShares[0] ?? null;
  const topFamily = familyShares[0] ?? null;
  const echoArtist = Boolean(topArtist && recentPlays.length >= 10 && topArtist.share >= ECHO.artistShare);
  const echoFamily = Boolean(topFamily && topFamily.share >= ECHO.familyShare);
  const diversity = {
    familyEvenness: evenness(familyShares),
    familiesAbove5: familyShares.filter((f) => f.share >= 0.05).length,
    recentPlays: recentPlays.length,
    topArtistShare: topArtist?.share ?? 0,
    topArtist: topArtist ? (artistsInfo[topArtist.name]?.name ?? topArtist.name) : null,
    topArtistId: topArtist?.name ?? null,
    topFamily: topFamily?.name ?? null,
    topFamilyShare: topFamily?.share ?? 0,
    echoChamber: echoArtist || echoFamily,
    reason: echoArtist ? 'artista' : echoFamily ? 'familia' : null,
    // 0 = no hace falta explorar; 1 = conviene mucha novedad. Lo usa el motor (fase 8).
    noveltyNeed: round(Math.min(1, Math.max(
      echoArtist ? (topArtist.share - 0.2) / 0.3 : 0,
      echoFamily ? (topFamily.share - 0.5) / 0.3 : 0,
    ))),
  };

  return {
    version: 1,
    computedAt: now,
    counts: {
      tracks: Object.keys(raw.tracks ?? {}).length,
      artists: Object.keys(artistsInfo).length,
      saved: (raw.saved ?? []).length,
      playlists: (raw.playlists ?? []).length,
      historyPlays: history.filter((e) => e.kind === 'play').length,
      artistsWithGenres: Object.values(enrichment.artists ?? {}).filter((a) => (a?.genres?.length || a?.tags?.length)).length,
    },
    genres,
    artists,
    suggestedArtists,
    features,
    trends,
    repeats,
    occasional,
    diversity,
    affinity: {
      artists: affinity,
      genres: Object.fromEntries(genreShares.map((g) => [g.name, g.share])),
      families: Object.fromEntries(familyShares.map((f) => [f.name, f.share])),
    },
    familiesByArtist,
    graph: buildArtistGraph(raw),
  };
}
