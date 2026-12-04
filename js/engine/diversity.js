// Selección con diversidad (MMR): en cada paso elige la candidata con mejor
// puntuación descontando lo parecida que es a las ya elegidas. Así una sesión
// no se llena de un solo artista ni de un solo álbum.

const LAMBDA = 0.35;

function similarity(a, b) {
  if (a.artistIds?.[0] && a.artistIds[0] === b.artistIds?.[0]) return 1;
  if (a.albumId && a.albumId === b.albumId) return 0.7;
  const fa = new Set((a.families ?? []).map((f) => f.family));
  if ((b.families ?? []).some((f) => fa.has(f.family))) return 0.25;
  return 0;
}

/**
 * @param {object[]} scored  candidatas con .score.total y .families
 * @param {number} n
 * @param {{ maxPerArtist?: number, referenceArtistIds?: Set<string>, maxPerReference?: number, maxNew?: number }} [options]
 *   maxNew: tope de canciones nuevas (noveltyValue > 0) según cuánta novedad pediste.
 */
export function selectDiverse(scored, n, { maxPerArtist = 2, referenceArtistIds = new Set(), maxPerReference = 3, maxNew = Infinity } = {}) {
  const pool = [...scored].sort((a, b) => b.score.total - a.score.total).slice(0, Math.max(n * 6, 60));
  const chosen = [];
  const perArtist = new Map();
  let newCount = 0;

  while (chosen.length < n && pool.length) {
    let bestIndex = -1;
    let bestValue = -Infinity;
    for (let i = 0; i < pool.length; i += 1) {
      const c = pool[i];
      const artist = c.artistIds?.[0];
      const cap = referenceArtistIds.has(artist) ? maxPerReference : maxPerArtist;
      if (artist && (perArtist.get(artist) ?? 0) >= cap) continue;
      if (c.noveltyValue === 1 && newCount >= maxNew) continue;
      const maxSim = chosen.reduce((m, s) => Math.max(m, similarity(c, s)), 0);
      const value = c.score.total - LAMBDA * maxSim;
      if (value > bestValue) { bestValue = value; bestIndex = i; }
    }
    if (bestIndex < 0) break;
    const [pick] = pool.splice(bestIndex, 1);
    chosen.push(pick);
    if (pick.noveltyValue === 1) newCount += 1;
    const artist = pick.artistIds?.[0];
    if (artist) perArtist.set(artist, (perArtist.get(artist) ?? 0) + 1);
  }
  return chosen;
}
