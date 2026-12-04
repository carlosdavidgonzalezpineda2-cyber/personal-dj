// Forma única de una canción dentro de la app, venga del SDK o de la Web API.
// { id, uri, title, artist, artistIds, albumId, cover, durationMs, isrc }

function pickCover(images) {
  if (!Array.isArray(images) || !images.length) return null;
  // La más pequeña que mida al menos 300 px: suficiente para el disco y ahorra datos.
  const sorted = [...images].sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
  return (sorted.find((img) => (img.width ?? 0) >= 300) ?? sorted.at(-1))?.url ?? null;
}

export function normalizeTrack(item) {
  if (!item || (item.type && item.type !== 'track')) return null;
  const artists = item.artists ?? [];
  const uri = item.uri ?? (item.id ? `spotify:track:${item.id}` : null);
  return {
    id: item.id ?? uri?.split(':').pop() ?? null,
    uri,
    title: item.name ?? 'Canción sin título',
    artist: artists.map((a) => a.name).filter(Boolean).join(', ') || 'Artista desconocido',
    artistIds: artists.map((a) => a.id ?? a.uri?.split(':').pop()).filter(Boolean),
    albumId: item.album?.id ?? item.album?.uri?.split(':').pop() ?? null,
    cover: pickCover(item.album?.images),
    durationMs: item.duration_ms ?? 0,
    isrc: item.external_ids?.isrc ?? null,
  };
}

export const sameTrack = (a, b) => Boolean(a && b) && (a.uri === b.uri || (a.id && a.id === b.id));
