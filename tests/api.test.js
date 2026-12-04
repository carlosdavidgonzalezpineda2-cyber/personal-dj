import { test, assert, assertEqual } from './runner.js';
import { mockFetch, resetState, fakeSession, isApi, isTokenUrl } from './helpers.js';
import { api } from '../js/spotify/api-client.js';
import { search, getTopArtists, getDevices, collectAll } from '../js/spotify/endpoints.js';
import { quota } from '../js/spotify/quota.js';
import { setState } from '../js/core/store.js';
import { ErrorCode } from '../js/core/errors.js';

test('API: añade el token Bearer y devuelve los datos', async () => {
  await resetState(); await fakeSession('AT-x');
  const calls = mockFetch(() => ({ body: { id: 'u1' } }));
  const r = await api.get('/me', null, { category: 'library' });
  assertEqual(r.data.id, 'u1');
  assertEqual(calls[0].init.headers.Authorization, 'Bearer AT-x');
});

test('API: una respuesta en caché no vuelve a pedirse', async () => {
  await resetState(); await fakeSession();
  const calls = mockFetch(() => ({ body: { items: [1] } }));
  await getTopArtists({ limit: 5 });
  const second = await getTopArtists({ limit: 5 });
  assertEqual(calls.length, 1, 'peticiones:');
  assertEqual(second.items.length, 1);
});

test('API: dos peticiones idénticas a la vez se hacen una sola vez', async () => {
  await resetState(); await fakeSession();
  const calls = mockFetch(async () => { await new Promise((r) => setTimeout(r, 50)); return { body: { ok: 1 } }; });
  await Promise.all([api.get('/me/player/devices', null, { category: 'player' }), api.get('/me/player/devices', null, { category: 'player' })]);
  assertEqual(calls.length, 1, 'peticiones:');
});

test('API: ante 401 renueva el token y reintenta', async () => {
  await resetState(); await fakeSession('AT-viejo', 'RT-1');
  const calls = mockFetch((url, init) => {
    if (isTokenUrl(url)) return { body: { access_token: 'AT-nuevo', expires_in: 3600 } };
    return init.headers.Authorization === 'Bearer AT-nuevo' ? { body: { id: 'u1' } } : { status: 401, body: {} };
  });
  const r = await api.get('/me', null, { category: 'library' });
  assertEqual(r.data.id, 'u1');
  assertEqual(calls.filter((c) => isTokenUrl(c.url)).length, 1, 'renovaciones:');
});

test('API: 429 por velocidad espera y reintenta', async () => {
  await resetState(); await fakeSession();
  let n = 0;
  mockFetch(() => (++n === 1 ? { status: 429, headers: { 'Retry-After': '1' }, body: {} } : { body: { ok: true } }));
  const r = await api.get('/me/player', null, { category: 'player' });
  assert(r.ok, 'debió reintentar');
  assertEqual(n, 2);
});

test('API: 429 con QUOTA_EXCEEDED detiene la biblioteca pero no el reproductor', async () => {
  await resetState(); await fakeSession();
  mockFetch((url) => (isApi(url, '/me/top/artists')
    ? { status: 429, headers: { 'Retry-After': '120' }, body: { reason: 'QUOTA_EXCEEDED' } }
    : { body: { devices: [{ id: 'd1' }] } }));
  let code = null;
  try { await getTopArtists(); } catch (e) { code = e.code; }
  assertEqual(code, ErrorCode.QUOTA_EXCEEDED);
  assert(quota.blockedUntil() > Date.now(), 'debió quedar bloqueado');
  let code2 = null;
  try { await api.get('/me/tracks', null, { category: 'library' }); } catch (e) { code2 = e.code; }
  assertEqual(code2, ErrorCode.QUOTA_EXCEEDED, 'biblioteca:');
  const devices = await getDevices();
  assertEqual(devices.length, 1, 'el reproductor debe seguir funcionando');
});

test('API: en modo AHORRO la búsqueda no sale a la red', async () => {
  await resetState(); await fakeSession();
  const calls = mockFetch(() => ({ body: { tracks: { items: [] } } }));
  setState('mode', 'ahorro');
  let code = null;
  try { await search('indie'); } catch (e) { code = e.code; }
  assertEqual(code, ErrorCode.MODE_BLOCKED);
  assertEqual(calls.length, 0, 'peticiones:');
});

test('API: en modo AHORRO se usa una búsqueda ya guardada aunque haya caducado', async () => {
  await resetState(); await fakeSession();
  mockFetch(() => ({ body: { tracks: { items: [{ id: 't1' }] } } }));
  await search('indie');
  setState('mode', 'ahorro');
  const r = await search('indie');
  assertEqual(r.tracks.items[0].id, 't1');
});

test('API: la búsqueda nunca pide más de 10 resultados', async () => {
  await resetState(); await fakeSession();
  const calls = mockFetch(() => ({ body: { tracks: { items: [] } } }));
  await search('rock', { limit: 50 });
  assertEqual(calls[0].url.searchParams.get('limit'), '10');
});

test('API: collectAll recorre todas las páginas', async () => {
  const pages = [[1, 2], [3, 4], [5]];
  const all = await collectAll(async ({ offset }) => {
    const index = offset / 2;
    return { items: pages[index] ?? [], total: 5, next: index < 2 ? 'sí' : null };
  }, { pageSize: 2 });
  assertEqual(all.join(','), '1,2,3,4,5');
});
