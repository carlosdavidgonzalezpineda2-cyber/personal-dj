// Grafo de artistas construido con TU biblioteca: dos artistas quedan conectados
// si colaboran en una canción o si conviven en tus playlists. Complementa a
// ListenBrainz (similitud global) con similitud personal: «los que tú juntas».

const COLLAB_WEIGHT = 1;
const MAX_NEIGHBORS = 12;

/**
 * @param {{ tracks: Record<string, {artistIds:string[]}>, playlists: {trackIds:string[]}[] }} raw
 * @returns {Record<string, {id:string, weight:number}[]>} vecinos por artista, de más a menos fuerte
 */
export function buildArtistGraph(raw) {
  const edges = new Map(); // "a|b" -> peso
  const add = (a, b, w) => {
    if (!a || !b || a === b) return;
    const key = a < b ? `${a}|${b}` : `${b}|${a}`;
    edges.set(key, (edges.get(key) ?? 0) + w);
  };

  // Colaboraciones: todos los artistas de una misma canción.
  for (const track of Object.values(raw.tracks ?? {})) {
    const ids = track.artistIds ?? [];
    for (let i = 0; i < ids.length; i += 1) for (let j = i + 1; j < ids.length; j += 1) add(ids[i], ids[j], COLLAB_WEIGHT);
  }

  // Convivencia en playlists: cuanto más pequeña la playlist, más fuerte el vínculo.
  for (const playlist of raw.playlists ?? []) {
    const artists = [...new Set((playlist.trackIds ?? []).flatMap((id) => raw.tracks?.[id]?.artistIds?.slice(0, 1) ?? []))];
    if (artists.length < 2 || artists.length > 80) continue; // playlists gigantes no dicen nada
    const w = 1 / Math.sqrt(artists.length);
    for (let i = 0; i < artists.length; i += 1) for (let j = i + 1; j < artists.length; j += 1) add(artists[i], artists[j], w);
  }

  const neighbors = {};
  for (const [key, weight] of edges) {
    const [a, b] = key.split('|');
    (neighbors[a] ??= []).push({ id: b, weight });
    (neighbors[b] ??= []).push({ id: a, weight });
  }
  for (const id of Object.keys(neighbors)) {
    neighbors[id] = neighbors[id].sort((x, y) => y.weight - x.weight).slice(0, MAX_NEIGHBORS)
      .map((n) => ({ id: n.id, weight: Math.round(n.weight * 1000) / 1000 }));
  }
  return neighbors;
}
