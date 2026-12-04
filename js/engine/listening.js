// Cuánto escuchas cada canción, para «las que más escucho».
// Suma: tus tops de Spotify (mes, meses, siempre), lo que has reproducido,
// tus guardadas y tus «me gusta» / «esta no».

/** @returns {Map<string, number>} id de canción → puntos (más = la escuchas más) */
export function listenScores(raw, history = []) {
  const score = new Map();
  const add = (id, v) => { if (id) score.set(id, (score.get(id) ?? 0) + v); };
  for (const [range, weight] of [['short_term', 3], ['medium_term', 2], ['long_term', 1.5]]) {
    const ids = raw?.top?.[range]?.tracks ?? [];
    ids.forEach((id, i) => add(id, weight * (1 - (i / Math.max(ids.length, 1)) * 0.5)));
  }
  for (const e of history) {
    if (e.kind === 'play') add(e.trackId, 0.4);
    else if (e.kind === 'skip') add(e.trackId, -0.2);
    else if (e.kind === 'feedback') add(e.trackId, e.value > 0 ? 1 : -3);
  }
  for (const s of raw?.saved ?? []) add(s.id, 0.5);
  return score;
}

/**
 * Las más escuchadas de cada artista, repartidas parejo.
 * Si a un artista le faltan, los demás completan. Entre las que nunca has puesto,
 * se respeta el orden de Spotify (las más populares primero).
 */
export function pickMostListened(pool, artistIds, count, scores) {
  const byArtist = new Map(artistIds.map((id) => [id, []]));
  pool.forEach((t, index) => {
    const id = artistIds.find((a) => t.artistIds?.includes(a));
    if (id) byArtist.get(id).push({ t, index, s: scores.get(t.id) ?? 0 });
  });
  for (const list of byArtist.values()) list.sort((a, b) => b.s - a.s || a.index - b.index);
  const chosen = [];
  let added = true;
  while (chosen.length < count && added) {
    added = false;
    for (const list of byArtist.values()) {
      if (chosen.length >= count) break;
      const next = list.shift();
      if (next) { chosen.push(next.t); added = true; }
    }
  }
  return chosen;
}
