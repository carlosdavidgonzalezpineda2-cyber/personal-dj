import { test, assert, assertEqual } from './runner.js';
import { mockFetch, resetState } from './helpers.js';
import { audioFeatures } from '../js/services/reccobeats.js';
import { artistGenres, artistCreditsForIsrc } from '../js/services/musicbrainz.js';
import { similarArtists } from '../js/services/listenbrainz.js';
import { createRateLimiter } from '../js/net/rate-limiter.js';
import { setState } from '../js/core/store.js';
import { ErrorCode } from '../js/core/errors.js';

test('ReccoBeats: asocia rasgos a cada ID de Spotify y recuerda las desconocidas', async () => {
  await resetState();
  const calls = mockFetch(() => ({ body: { content: [
    { href: 'https://open.spotify.com/track/AAA', energy: 0.7, valence: 0.3, tempo: 120 },
  ] } }));
  const first = await audioFeatures(['AAA', 'BBB']);
  assertEqual(first.get('AAA').energy, 0.7);
  assert(!first.has('BBB'), 'BBB no la conoce');
  const second = await audioFeatures(['AAA', 'BBB']);
  assertEqual(calls.length, 1, 'la segunda vez sale de caché:');
  assertEqual(second.size, 1);
});

test('MusicBrainz: reintenta ante 503 y ordena géneros por votos', async () => {
  await resetState();
  let n = 0;
  mockFetch(() => (++n === 1 ? { status: 503, headers: { 'Retry-After': '1' } } : { body: {
    genres: [{ name: 'Pop', count: 2 }, { name: 'Indie Pop', count: 9 }], tags: [],
  } }));
  const result = await artistGenres('mbid-1');
  assertEqual(result.genres[0].name, 'indie pop');
  assertEqual(n, 2);
});

test('MusicBrainz: un fallo pasajero no se guarda en caché', async () => {
  await resetState();
  mockFetch(() => ({ status: 503 }));
  const ids = await artistCreditsForIsrc('XX0000000001');
  assertEqual(ids.length, 0);
  const calls = mockFetch(() => ({ body: { recordings: [{ 'artist-credit': [{ artist: { id: 'mb-a', name: 'A' } }] }] } }));
  const again = await artistCreditsForIsrc('XX0000000001');
  assertEqual(again[0].id, 'mb-a');
  assertEqual(calls.length, 1);
});

test('ListenBrainz: ordena por similitud y excluye al propio artista', async () => {
  await resetState();
  mockFetch(() => ({ body: [
    { artist_mbid: 'b', name: 'B', score: 10 },
    { artist_mbid: 'self', name: 'Yo', score: 99 },
    { artist_mbid: 'c', name: 'C', score: 50 },
  ] }));
  const list = await similarArtists('self');
  assertEqual(list.map((a) => a.mbid).join(','), 'c,b');
});

test('Servicios externos: bloqueados en modo AHORRO', async () => {
  await resetState();
  const calls = mockFetch(() => ({ body: [] }));
  setState('mode', 'ahorro');
  let code = null;
  try { await similarArtists('x'); } catch (e) { code = e.code; }
  assertEqual(code, ErrorCode.MODE_BLOCKED);
  assertEqual(calls.length, 0);
});

test('Limitador: espacia las tareas al menos el intervalo pedido', async () => {
  const schedule = createRateLimiter({ minIntervalMs: 300 });
  const times = [];
  await Promise.all([1, 2, 3].map(() => schedule(async () => { times.push(Date.now()); })));
  assert(times[1] - times[0] >= 290 && times[2] - times[1] >= 290, `intervalos: ${times[1] - times[0]}, ${times[2] - times[1]}`);
});
