import { test, assert, assertEqual } from './runner.js';
import { mockFetch, resetState, fakeSession, isApi } from './helpers.js';
import { familiesOf } from '../js/music/taxonomy.js';
import { estimateFromFamilies } from '../js/music/features/heuristic-features.js';
import { computeProfile } from '../js/profile/profile-model.js';
import { buildArtistGraph } from '../js/profile/artist-graph.js';
import { findMbid, enrichArtists, simplifyName } from '../js/profile/genre-enricher.js';
import { fullSync } from '../js/profile/profile-sync.js';
import { importSpotifyPlays, readHistory } from '../js/profile/history.js';
import { db } from '../js/storage/db.js';
import { setState } from '../js/core/store.js';

const NOW = Date.parse('2026-12-04T12:00:00Z');
const DAY = 86_400_000;

function fixture() {
  const t = (id, title, artistIds, isrc) => ({ id, uri: `spotify:track:${id}`, title, artist: artistIds.join(', '), artistIds, isrc });
  const raw = {
    tracks: {
      a1: t('a1', 'Indie uno', ['A']), a2: t('a2', 'Indie dos', ['A']),
      b1: t('b1', 'Rock uno', ['B']), c1: t('c1', 'Perreo', ['C']), c2: t('c2', 'Perreo 2', ['C', 'A']),
      s1: t('s1', 'Guardada olvidada', ['A']),
    },
    artists: { A: { id: 'A', name: 'Artista Indie' }, B: { id: 'B', name: 'Banda Rock' }, C: { id: 'C', name: 'Cantante Urbano' } },
    top: {
      short_term: { artists: ['C', 'A'], tracks: ['c1', 'a1'] },
      medium_term: { artists: ['A', 'C'], tracks: ['a1'] },
      long_term: { artists: ['B', 'A'], tracks: ['b1', 'a2'] },
    },
    saved: [{ id: 's1', addedAt: NOW - 100 * DAY }, { id: 'a1', addedAt: NOW - 10 * DAY }],
    playlists: [{ id: 'p1', name: 'Mezcla', trackIds: ['a1', 'b1', 'c1'] }],
  };
  const enrichment = {
    artists: {
      A: { mbid: 'mA', genres: [{ name: 'indie pop', count: 10 }, { name: 'dream pop', count: 4 }] },
      B: { mbid: 'mB', genres: [{ name: 'rock', count: 8 }] },
      C: { mbid: 'mC', genres: [{ name: 'reggaeton', count: 12 }] },
    },
    features: { a1: { energy: 0.4, valence: 0.3, danceability: 0.5, acousticness: 0.4, tempo: 110 } },
    similar: {
      A: [{ mbid: 'x', name: 'Nuevo Indie', score: 100 }, { mbid: 'mB', name: 'Banda Rock', score: 90 }],
      C: [{ mbid: 'y', name: 'Nuevo Urbano', score: 50 }],
    },
  };
  const history = [];
  for (let i = 0; i < 6; i += 1) history.push({ kind: 'play', trackId: 'c1', artistIds: ['C'], at: NOW - i * 3_600_000 });
  for (let i = 0; i < 4; i += 1) history.push({ kind: 'play', trackId: 'a1', artistIds: ['A'], at: NOW - (i + 7) * 3_600_000 });
  history.push({ kind: 'play', trackId: 'b1', artistIds: ['B'], at: NOW - DAY });
  history.push({ kind: 'play', trackId: 'a2', artistIds: ['A'], at: NOW - 2 * DAY });
  history.push({ kind: 'skip', trackId: 'b1', artistIds: ['B'], at: NOW - DAY });
  return { raw, enrichment, history };
}

test('Taxonomía: agrupa géneros finos en familias sin falsos positivos', () => {
  assertEqual(familiesOf('indie pop').join(','), 'pop,indie');
  assertEqual(familiesOf('trap latino').join(','), 'hiphop,urbano');
  assertEqual(familiesOf('demo').length, 0, '«demo» no es «emo»:');
});

test('Rasgos estimados: promedian las familias con su peso', () => {
  const f = estimateFromFamilies([{ family: 'metal', weight: 1 }, { family: 'ambient', weight: 1 }]);
  assert(Math.abs(f.energy - (0.92 + 0.25) / 2) < 1e-9, `energía ${f.energy}`);
  assertEqual(f.source, 'estimado');
  assertEqual(estimateFromFamilies([]), null);
});

test('Perfil: géneros predominantes, artistas recurrentes y tendencias', () => {
  const { raw, enrichment, history } = fixture();
  const p = computeProfile(raw, enrichment, history, NOW);
  const primary = p.genres.primary.map((g) => g.name);
  assert(primary.includes('indie pop') && primary.includes('reggaeton'), `primarios: ${primary}`);
  assertEqual(p.artists[0].id, 'A', 'el artista más constante:');
  assert(p.trends.risingFamilies.includes('urbano'), `suben: ${p.trends.risingFamilies}`);
  assert(p.trends.fallingFamilies.includes('rock'), `bajan: ${p.trends.fallingFamilies}`);
  assertEqual(p.genres.coverage, 1);
});

test('Perfil: detecta la cámara de eco (un artista con el 50 % de la semana)', () => {
  const { raw, enrichment, history } = fixture();
  const p = computeProfile(raw, enrichment, history, NOW);
  assert(p.diversity.echoChamber, 'debió detectar cámara de eco');
  assertEqual(p.diversity.reason, 'artista');
  assertEqual(p.diversity.topArtist, 'Cantante Urbano');
  assert(p.diversity.noveltyNeed > 0.5, `necesidad de novedad ${p.diversity.noveltyNeed}`);
});

test('Perfil: canciones repetidas y guardadas que casi no suenan', () => {
  const { raw, enrichment, history } = fixture();
  const p = computeProfile(raw, enrichment, history, NOW);
  assertEqual(p.repeats[0].id, 'c1');
  assertEqual(p.repeats[0].count, 6);
  assertEqual(p.occasional.map((o) => o.id).join(','), 's1');
});

test('Perfil: sugiere artistas nuevos y nunca los que ya escuchas', () => {
  const { raw, enrichment, history } = fixture();
  const p = computeProfile(raw, enrichment, history, NOW);
  const names = p.suggestedArtists.map((a) => a.name);
  assert(names.includes('Nuevo Indie') && names.includes('Nuevo Urbano'), names.join(','));
  assert(!names.includes('Banda Rock'), 'Banda Rock ya está en tu biblioteca');
  assertEqual(p.suggestedArtists[0].because[0], 'Artista Indie');
});

test('Perfil: rasgos preferidos con parte medida y parte estimada', () => {
  const { raw, enrichment, history } = fixture();
  const p = computeProfile(raw, enrichment, history, NOW);
  assert(p.features.energy.mean > 0 && p.features.energy.mean < 1, `energía ${p.features.energy.mean}`);
  assert(p.features.measuredShare > 0 && p.features.measuredShare < 1, `medido ${p.features.measuredShare}`);
});

test('Grafo: conecta colaboraciones y artistas que juntas en playlists', () => {
  const { raw } = fixture();
  const g = buildArtistGraph(raw);
  const neighborsOfC = g.C.map((n) => n.id);
  assert(neighborsOfC.includes('A'), 'C y A colaboran en c2');
  assert(neighborsOfC.includes('B'), 'C y B comparten playlist');
});

test('Géneros: encuentra el artista en MusicBrainz por ISRC y por nombre', async () => {
  await resetState();
  const raw = {
    artists: { S1: { name: 'Beyoncé' }, S2: { name: 'Sin ISRC' } },
    tracks: { t: { isrc: 'US123', artistIds: ['S1', 'S9'] } },
  };
  mockFetch((url) => {
    if (url.pathname.includes('/isrc/')) return { body: { recordings: [{ 'artist-credit': [{ artist: { id: 'mb-jay', name: 'JAY-Z' } }, { artist: { id: 'mb-bey', name: 'Beyonce' } }] }] } };
    if (url.pathname.endsWith('/artist')) return { body: { artists: [{ id: 'mb-sin', name: 'Sin ISRC', score: 100 }] } };
    return { status: 404 };
  });
  assertEqual(await findMbid('S1', raw), 'mb-bey', 'coincidencia sin acentos:');
  assertEqual(await findMbid('S2', raw), 'mb-sin', 'búsqueda por nombre:');
  assertEqual(simplifyName('The Beatles'), 'beatles');
});

test('Géneros: en modo AHORRO el enriquecimiento se detiene sin errores', async () => {
  await resetState();
  setState('mode', 'ahorro');
  const enrichment = {};
  const result = await enrichArtists({ raw: { artists: { A: { name: 'X' } }, tracks: {} }, enrichment, order: ['A'] });
  assertEqual(result.processed, 0);
  assertEqual(result.stoppedBy, 'mode_blocked');
});

test('Sincronización: lee top, guardadas paginadas y solo tus playlists (formato item o track)', async () => {
  await resetState(); await fakeSession();
  const tr = (id, artist) => ({ id, uri: `spotify:track:${id}`, name: id, type: 'track', artists: [{ id: artist, name: `Art ${artist}` }], album: { images: [] }, external_ids: { isrc: `I${id}` } });
  mockFetch((url) => {
    const offset = Number(url.searchParams.get('offset') ?? 0);
    if (isApi(url, '/me')) return { body: { id: 'yo' } };
    if (isApi(url, '/me/top/artists')) return { body: { items: [{ id: 'A1', name: 'Art A1' }] } };
    if (isApi(url, '/me/top/tracks')) return { body: { items: [tr('t1', 'A1')] } };
    if (isApi(url, '/me/tracks')) {
      const items = offset === 0 ? Array.from({ length: 50 }, (_, i) => ({ added_at: '2026-01-01T00:00:00Z', track: tr(`s${i}`, 'A2') })) : [{ added_at: '2026-01-01T00:00:00Z', track: tr('s50', 'A2') }];
      return { body: { items, total: 51, next: offset === 0 ? 'more' : null } };
    }
    if (isApi(url, '/me/playlists')) return { body: { items: [{ id: 'mia', name: 'Mía', owner: { id: 'yo' } }, { id: 'ajena', name: 'Ajena', owner: { id: 'otro' } }], total: 2, next: null } };
    if (isApi(url, '/playlists/mia/items')) return { body: { items: [{ item: tr('p1', 'A3') }, { track: tr('p2', 'A3') }], total: 2, next: null } };
    if (isApi(url, '/me/player/recently-played')) return { body: { items: [{ played_at: '2026-12-01T10:00:00Z', track: tr('r1', 'A1') }] } };
    return { status: 404, body: {} };
  });
  const raw = await fullSync();
  assertEqual(raw.saved.length, 51, 'guardadas:');
  assertEqual(raw.playlists.length, 1, 'solo playlists propias:');
  assertEqual(raw.playlists[0].trackIds.join(','), 'p1,p2');
  assertEqual(raw.top.short_term.artists[0], 'A1');
  assert(raw.tracks.r1, 'la reciente se guarda como canción conocida');
});

test('Historial: no duplica reproducciones de Spotify ya importadas', async () => {
  await resetState();
  await db.clear('history');
  const items = [{ played_at: '2026-12-01T10:00:00Z', track: { id: 'x', artists: [{ id: 'A' }] } }];
  assertEqual(await importSpotifyPlays(items), 1);
  assertEqual(await importSpotifyPlays(items), 0);
  assertEqual((await readHistory()).length, 1);
});
