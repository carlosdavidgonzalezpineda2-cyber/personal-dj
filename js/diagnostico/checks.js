// Fase 0: lista de comprobaciones contra la Spotify Web API real.
// Cada comprobación declara qué esperamos según la documentación de dic 2026:
//   expect: 'available' → debería responder 2xx
//   expect: 'removed'   → debería responder 403/404 (endpoint retirado para Development Mode)
//   expect: 'invalid'   → debería responder 400 (p. ej. límite de búsqueda > 10)
// Las notas nunca incluyen nombres de tus artistas ni datos personales: solo conteos.

import { spotifyRequest } from '../spotify/api-client.js';
import { config } from '../config.js';

const get = (path, query) => spotifyRequest(path, { query, throwOnError: false });

const pct = (part, total) => (total ? `${Math.round((part / total) * 100)} %` : '—');
const hasGenres = (artist) => Array.isArray(artist?.genres) && artist.genres.length > 0;
const fieldReport = (obj, fields) => fields
  .map((field) => `${field}: ${obj && field in obj ? 'sí' : 'no'}`)
  .join(', ');

// ctx se va llenando con IDs que necesitan las comprobaciones siguientes.
export function buildChecks(ctx) {
  return [
    // ---------------- Perfil ----------------
    {
      id: 'me', group: 'Perfil', label: 'Tu usuario (GET /me)', expect: 'available',
      run: async () => {
        const r = await get('/me');
        if (r.ok) ctx.userId = r.data?.id;
        return { r, note: r.ok ? `Campos presentes → ${fieldReport(r.data, ['product', 'country', 'email', 'followers'])}` : '' };
      },
    },
    {
      id: 'top-artists', group: 'Perfil', label: 'Top artists (GET /me/top/artists)', expect: 'available',
      run: async () => {
        const r = await get('/me/top/artists', { limit: 20, time_range: 'medium_term' });
        const items = r.data?.items ?? [];
        if (items.length) ctx.artistId = items[0].id;
        ctx.topArtists = items;
        return {
          r,
          note: r.ok
            ? `${items.length} artistas; con géneros: ${pct(items.filter(hasGenres).length, items.length)}; popularity presente: ${items.some((a) => 'popularity' in a) ? 'sí' : 'no'}`
            : '',
        };
      },
    },
    {
      id: 'top-tracks', group: 'Perfil', label: 'Top tracks (GET /me/top/tracks)', expect: 'available',
      run: async () => {
        const r = await get('/me/top/tracks', { limit: 20, time_range: 'medium_term' });
        const items = r.data?.items ?? [];
        ctx.trackIds = items.map((t) => t.id).filter(Boolean);
        ctx.isrcs = items.map((t) => t.external_ids?.isrc).filter(Boolean);
        if (items[0]?.album?.id) ctx.albumId = items[0].album.id;
        if (!ctx.artistId && items[0]?.artists?.[0]?.id) ctx.artistId = items[0].artists[0].id;
        return { r, note: r.ok ? `${items.length} canciones; external_ids (ISRC) presente: ${items.some((t) => t.external_ids?.isrc) ? 'sí' : 'no'}` : '' };
      },
    },
    {
      id: 'recent', group: 'Perfil', label: 'Escuchadas recientemente (GET /me/player/recently-played)', expect: 'available',
      run: async () => {
        const r = await get('/me/player/recently-played', { limit: 50 });
        return { r, note: r.ok ? `${r.data?.items?.length ?? 0} reproducciones devueltas (máximo pedido: 50)` : '' };
      },
    },
    {
      id: 'saved', group: 'Perfil', label: 'Canciones guardadas (GET /me/tracks)', expect: 'available',
      run: async () => {
        const r = await get('/me/tracks', { limit: 20 });
        return { r, note: r.ok ? `Total en tu biblioteca: ${r.data?.total ?? '?'}` : '' };
      },
    },
    {
      id: 'playlists', group: 'Perfil', label: 'Tus playlists (GET /me/playlists)', expect: 'available',
      run: async () => {
        const r = await get('/me/playlists', { limit: 50 });
        const items = r.data?.items ?? [];
        const own = items.filter((p) => p?.owner?.id === ctx.userId);
        const foreign = items.filter((p) => p?.owner?.id && p.owner.id !== ctx.userId);
        ctx.ownPlaylistId = own[0]?.id;
        ctx.foreignPlaylistId = foreign[0]?.id;
        return { r, note: r.ok ? `${items.length} playlists: ${own.length} propias, ${foreign.length} de otros` : '' };
      },
    },
    {
      id: 'playlist-items-own', group: 'Perfil', label: 'Canciones de una playlist propia (GET /playlists/{id}/items)', expect: 'available',
      skip: () => (!ctx.ownPlaylistId ? 'No tienes playlists propias para probar' : null),
      run: async () => {
        const r = await get(`/playlists/${ctx.ownPlaylistId}/items`, { limit: 5 });
        return { r, note: r.ok ? `${r.data?.items?.length ?? 0} elementos devueltos` : '' };
      },
    },
    {
      id: 'playlist-items-foreign', group: 'Perfil', label: 'Canciones de una playlist ajena (se espera bloqueo)', expect: 'removed',
      skip: () => (!ctx.foreignPlaylistId ? 'No sigues playlists de otros usuarios' : null),
      run: async () => {
        const r = await get(`/playlists/${ctx.foreignPlaylistId}/items`, { limit: 5 });
        const count = r.data?.items?.length;
        // La guía dice que devuelve metadatos sin items; lo tratamos como "bloqueado" si no hay items.
        if (r.ok && !count) return { r, note: 'Respondió sin canciones, como indica la documentación', forceVerdict: 'blocked' };
        return { r, note: r.ok ? `Devolvió ${count} elementos` : '' };
      },
    },

    // ---------------- Catálogo ----------------
    {
      id: 'search-10', group: 'Catálogo', label: 'Búsqueda con limit=10 (GET /search)', expect: 'available',
      run: async () => {
        const r = await get('/search', { q: 'genre:indie', type: 'track', limit: 10 });
        const items = r.data?.tracks?.items ?? [];
        if (!ctx.trackIds?.length) ctx.trackIds = items.map((t) => t.id);
        return { r, note: r.ok ? `${items.length} resultados con el filtro genre:indie` : '' };
      },
    },
    {
      id: 'search-20', group: 'Catálogo', label: 'Búsqueda con limit=20 (se espera rechazo)', expect: 'invalid',
      run: async () => {
        const r = await get('/search', { q: 'indie', type: 'track', limit: 20 });
        return { r, note: r.ok ? `Aceptó limit=20 y devolvió ${r.data?.tracks?.items?.length ?? 0}` : '' };
      },
    },
    {
      id: 'search-artists', group: 'Catálogo', label: 'Búsqueda de artistas por género', expect: 'available',
      run: async () => {
        const r = await get('/search', { q: 'genre:"indie pop"', type: 'artist', limit: 10 });
        const items = r.data?.artists?.items ?? [];
        return { r, note: r.ok ? `${items.length} artistas; con géneros: ${pct(items.filter(hasGenres).length, items.length)}` : '' };
      },
    },
    {
      id: 'artist', group: 'Catálogo', label: 'Un artista (GET /artists/{id})', expect: 'available',
      skip: () => (!ctx.artistId ? 'Sin artista de referencia' : null),
      run: async () => {
        const r = await get(`/artists/${ctx.artistId}`);
        return { r, note: r.ok ? `Campos → ${fieldReport(r.data, ['genres', 'popularity', 'followers', 'images'])}` : '' };
      },
    },
    {
      id: 'artist-albums', group: 'Catálogo', label: 'Discografía (GET /artists/{id}/albums)', expect: 'available',
      skip: () => (!ctx.artistId ? 'Sin artista de referencia' : null),
      run: async () => {
        const r = await get(`/artists/${ctx.artistId}/albums`, { limit: 10, include_groups: 'album,single' });
        if (!ctx.albumId) ctx.albumId = r.data?.items?.[0]?.id;
        return { r, note: r.ok ? `${r.data?.items?.length ?? 0} lanzamientos` : '' };
      },
    },
    {
      id: 'album-tracks', group: 'Catálogo', label: 'Canciones de un álbum (GET /albums/{id}/tracks)', expect: 'available',
      skip: () => (!ctx.albumId ? 'Sin álbum de referencia' : null),
      run: async () => {
        const r = await get(`/albums/${ctx.albumId}/tracks`, { limit: 10 });
        return { r, note: r.ok ? `${r.data?.items?.length ?? 0} canciones` : '' };
      },
    },
    {
      id: 'track', group: 'Catálogo', label: 'Una canción (GET /tracks/{id})', expect: 'available',
      skip: () => (!ctx.trackIds?.length ? 'Sin canción de referencia' : null),
      run: async () => {
        const r = await get(`/tracks/${ctx.trackIds[0]}`);
        return { r, note: r.ok ? `Campos → ${fieldReport(r.data, ['popularity', 'external_ids', 'available_markets', 'duration_ms'])}` : '' };
      },
    },

    // ---------------- Reproducción ----------------
    {
      id: 'devices', group: 'Reproducción', label: 'Dispositivos (GET /me/player/devices)', expect: 'available',
      run: async () => {
        const r = await get('/me/player/devices');
        const devices = r.data?.devices ?? [];
        return { r, note: r.ok ? `${devices.length} dispositivos; tipos: ${[...new Set(devices.map((d) => d.type))].join(', ') || 'ninguno'}` : '' };
      },
    },
    {
      id: 'player', group: 'Reproducción', label: 'Estado del reproductor (GET /me/player)', expect: 'available',
      run: async () => {
        const r = await get('/me/player');
        return { r, note: r.status === 204 ? 'Nada activo ahora (204): normal si no suena nada' : r.ok ? 'Hay reproducción activa' : '' };
      },
    },
    {
      id: 'queue', group: 'Reproducción', label: 'Cola (GET /me/player/queue)', expect: 'available',
      run: async () => {
        const r = await get('/me/player/queue');
        return { r, note: r.ok ? `${r.data?.queue?.length ?? 0} canciones en cola` : '' };
      },
    },

    // ---------------- Retirados ----------------
    {
      id: 'recommendations', group: 'Retirados (se espera bloqueo)', label: 'Recommendations', expect: 'removed',
      skip: () => (!ctx.artistId ? 'Sin artista de referencia' : null),
      run: async () => ({ r: await get('/recommendations', { seed_artists: ctx.artistId, limit: 5 }) }),
    },
    {
      id: 'related', group: 'Retirados (se espera bloqueo)', label: 'Related Artists', expect: 'removed',
      skip: () => (!ctx.artistId ? 'Sin artista de referencia' : null),
      run: async () => ({ r: await get(`/artists/${ctx.artistId}/related-artists`) }),
    },
    {
      id: 'audio-features', group: 'Retirados (se espera bloqueo)', label: 'Audio Features', expect: 'removed',
      skip: () => (!ctx.trackIds?.length ? 'Sin canción de referencia' : null),
      run: async () => ({ r: await get(`/audio-features/${ctx.trackIds[0]}`) }),
    },
    {
      id: 'top-tracks-artist', group: 'Retirados (se espera bloqueo)', label: 'Top tracks de un artista', expect: 'removed',
      skip: () => (!ctx.artistId ? 'Sin artista de referencia' : null),
      run: async () => ({ r: await get(`/artists/${ctx.artistId}/top-tracks`, { market: 'from_token' }) }),
    },
    {
      id: 'tracks-batch', group: 'Retirados (se espera bloqueo)', label: 'Varias canciones en lote (GET /tracks?ids=)', expect: 'removed',
      skip: () => ((ctx.trackIds?.length ?? 0) < 2 ? 'Faltan canciones de referencia' : null),
      run: async () => ({ r: await get('/tracks', { ids: ctx.trackIds.slice(0, 2).join(',') }) }),
    },

    // ---------------- Externos ----------------
    {
      id: 'reccobeats', group: 'Servicios externos', label: 'ReccoBeats: rasgos de audio desde el navegador', expect: 'available', external: true,
      skip: () => (!ctx.trackIds?.length ? 'Sin canciones de referencia' : null),
      run: async () => runReccoBeats(ctx),
    },
    {
      id: 'reccobeats-coverage', group: 'Servicios externos', label: 'ReccoBeats: cuántas de tus 20 canciones top conoce', expect: 'available', external: true,
      skip: () => ((ctx.trackIds?.length ?? 0) < 2 ? 'Sin canciones de referencia' : null),
      run: async () => runReccoBeatsCoverage(ctx),
    },
    {
      id: 'musicbrainz', group: 'Servicios externos', label: 'MusicBrainz: géneros a partir del ISRC de tus canciones', expect: 'available', external: true,
      skip: () => (!ctx.isrcs?.length ? 'Tus canciones no traen ISRC' : null),
      run: async () => runMusicBrainz(ctx),
    },
    {
      id: 'listenbrainz', group: 'Servicios externos', label: 'ListenBrainz: artistas similares (sustituto de Related Artists)', expect: 'available', external: true,
      skip: () => (!ctx.mbArtistIds?.length ? 'MusicBrainz no devolvió artistas para probar' : null),
      run: async () => runListenBrainz(ctx),
    },
  ];
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchJson(url) {
  try {
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    return { ok: res.ok, status: res.status, body: res.ok ? await res.json().catch(() => null) : null };
  } catch {
    return { ok: false, status: 0, body: null, blocked: true };
  }
}

// Mide la cobertura real de ReccoBeats con 20 canciones y prueba si existe
// una consulta directa de rasgos por ID de Spotify.
async function runReccoBeatsCoverage(ctx) {
  const base = config.endpoints.reccobeats;
  const ids = ctx.trackIds.slice(0, 20);
  const lookup = await fetchJson(`${base}/track?ids=${ids.join(',')}`);
  if (lookup.blocked) return { r: { ok: false, status: 0 }, note: 'El navegador bloqueó la petición (CORS o red)' };
  const found = lookup.body?.content ?? lookup.body?.tracks ?? [];

  const direct = await fetchJson(`${base}/audio-features?ids=${ids.slice(0, 5).join(',')}`);
  const directCount = (direct.body?.content ?? []).length;

  return {
    r: { ok: lookup.ok, status: lookup.status },
    note: `Reconoce ${found.length} de ${ids.length} canciones. Consulta directa por ID de Spotify: HTTP ${direct.status || 'bloqueada'}, ${directCount} con rasgos.`,
  };
}

// MusicBrainz: ISRC → artista → géneros. Máximo 1 petición por segundo.
// Desde el navegador, MusicBrainz comparte una cuota global entre todos los usuarios
// de Chrome y a veces responde 503: se reintenta con espera creciente.
async function fetchMusicBrainz(url, stats) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const res = await fetchJson(url);
    stats.requests += 1;
    if (res.status !== 503) return res;
    stats.retries += 1;
    await sleep(1500 * (attempt + 1));
  }
  return { ok: false, status: 503, body: null };
}

async function runMusicBrainz(ctx) {
  const base = 'https://musicbrainz.org/ws/2';
  const isrcs = ctx.isrcs.slice(0, 5);
  const stats = { requests: 0, retries: 0 };
  let recordingsFound = 0;
  const artistIds = new Set();
  let lastStatus = 0;

  for (const isrc of isrcs) {
    const res = await fetchMusicBrainz(`${base}/isrc/${encodeURIComponent(isrc)}?inc=artist-credits&fmt=json`, stats);
    lastStatus = res.status;
    if (res.blocked) return { r: { ok: false, status: 0 }, note: 'El navegador bloqueó la petición (CORS o red)' };
    const recordings = res.body?.recordings ?? [];
    if (recordings.length) recordingsFound += 1;
    const artistId = recordings[0]?.['artist-credit']?.[0]?.artist?.id;
    if (artistId) artistIds.add(artistId);
    await sleep(1100);
  }

  let artistsWithGenres = 0;
  let genreCount = 0;
  const artists = [...artistIds].slice(0, 3);
  for (const id of artists) {
    const res = await fetchMusicBrainz(`${base}/artist/${id}?inc=genres+tags&fmt=json`, stats);
    lastStatus = res.status;
    const genres = res.body?.genres ?? [];
    if (genres.length || (res.body?.tags ?? []).length) artistsWithGenres += 1;
    genreCount += genres.length;
    await sleep(1100);
  }
  ctx.mbArtistIds = artists;

  return {
    r: { ok: recordingsFound > 0, status: lastStatus },
    note: `ISRC reconocidos: ${recordingsFound} de ${isrcs.length}. Artistas con géneros: ${artistsWithGenres} de ${artists.length} (${genreCount} géneros). Peticiones: ${stats.requests}, reintentos por 503: ${stats.retries}.`,
  };
}

// ListenBrainz: artistas similares a partir del identificador de MusicBrainz (sustituye a Related Artists).
async function runListenBrainz(ctx) {
  const id = ctx.mbArtistIds?.[0];
  const algorithm = 'session_based_days_7500_session_300_contribution_5_threshold_10_limit_100_filter_True_skip_30';
  const res = await fetchJson(`https://labs.api.listenbrainz.org/similar-artists/json?artist_mbids=${id}&algorithm=${algorithm}`);
  if (res.blocked) return { r: { ok: false, status: 0 }, note: 'El navegador bloqueó la petición (CORS o red)' };
  const list = Array.isArray(res.body) ? res.body : [];
  return { r: { ok: res.ok && list.length > 0, status: res.status }, note: `${list.length} artistas similares para uno de tus artistas` };
}

// ReccoBeats: rasgos de audio de 5 canciones con la consulta directa por ID de Spotify.
async function runReccoBeats(ctx) {
  const ids = ctx.trackIds.slice(0, 5);
  const res = await fetchJson(`${config.endpoints.reccobeats}/audio-features?ids=${ids.join(',')}`);
  if (res.blocked) return { r: { ok: false, status: 0 }, note: 'El navegador bloqueó la petición (CORS o red). No se podrá usar desde la PWA sin un intermediario.' };
  const items = res.body?.content ?? [];
  const keys = items[0] ? ['energy', 'valence', 'danceability', 'tempo', 'acousticness'].filter((k) => k in items[0]) : [];
  return {
    r: { ok: res.ok, status: res.status },
    note: `${items.length} de ${ids.length} canciones con rasgos; rasgos recibidos: ${keys.join(', ') || 'ninguno'}`,
    forceVerdict: res.ok && !items.length ? 'unexpected' : undefined,
  };
}
