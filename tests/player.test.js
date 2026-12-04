import { test, assert, assertEqual } from './runner.js';
import { mockFetch, resetState, fakeSession, isApi } from './helpers.js';
import { setState, getState } from '../js/core/store.js';
import { emit } from '../js/core/event-bus.js';
import { normalizeTrack } from '../js/player/track.js';
import { initPlayer, stopPlayer, command } from '../js/player/player-adapter.js';
import { startSession, replaceSelection, clearSession, _debugState } from '../js/player/queue-manager.js';

const T = (n) => ({ id: `t${n}`, uri: `spotify:track:t${n}`, title: `Canción ${n}`, artist: 'X' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectSetup() {
  await resetState(); await fakeSession();
  clearSession();
  setState('auth', { status: 'signed-out', user: null }); // evita el sondeo real durante la prueba
  setState('player', { connection: 'ready', device: { id: 'phone', name: 'Teléfono', isThisApp: false }, playing: null, paused: true });
}

test('Canción: normaliza y elige la portada más pequeña de al menos 300 px', () => {
  const t = normalizeTrack({
    id: 'a1', uri: 'spotify:track:a1', name: 'Hola', duration_ms: 1000,
    artists: [{ id: 'x', name: 'Uno' }, { id: 'y', name: 'Dos' }],
    album: { id: 'al', images: [{ url: 'big', width: 640 }, { url: 'mid', width: 300 }, { url: 'tiny', width: 64 }] },
  });
  assertEqual(t.artist, 'Uno, Dos');
  assertEqual(t.cover, 'mid');
  assertEqual(t.artistIds.join(','), 'x,y');
});

test('Cola: la primera suena, 2 van a la cola de Spotify y el resto queda elegido', async () => {
  await connectSetup();
  const calls = mockFetch(() => ({ status: 204 }));
  await startSession([T(1), T(2), T(3), T(4), T(5)]);
  const playCall = calls.find((c) => isApi(c.url, '/me/player/play'));
  assertEqual(JSON.parse(playCall.init.body).uris[0], 'spotify:track:t1');
  assertEqual(playCall.url.searchParams.get('device_id'), 'phone');
  const queuedUris = calls.filter((c) => isApi(c.url, '/me/player/queue')).map((c) => c.url.searchParams.get('uri'));
  assertEqual(queuedUris.join(','), 'spotify:track:t2,spotify:track:t3');
  const { selected, queued } = _debugState();
  assertEqual(queued.length, 2);
  assertEqual(selected.map((t) => t.id).join(','), 't4,t5');
  assertEqual(getState().queue.queued.length, 2, 'la interfaz debe verlo');
});

test('Cola: cuando suena una encolada, sale de la cola y entra otra', async () => {
  await connectSetup();
  const calls = mockFetch(() => ({ status: 204 }));
  await startSession([T(1), T(2), T(3), T(4)]);
  const before = calls.filter((c) => isApi(c.url, '/me/player/queue')).length;
  emit('player:track-changed', { track: T(2) });
  await wait(50);
  const after = calls.filter((c) => isApi(c.url, '/me/player/queue')).length;
  assertEqual(after - before, 1, 'nuevas encoladas:');
  assertEqual(_debugState().queued.map((t) => t.id).join(','), 't3,t4');
});

test('Cola: cambiar la selección no toca lo ya enviado a Spotify', async () => {
  await connectSetup();
  mockFetch(() => ({ status: 204 }));
  await startSession([T(1), T(2), T(3), T(4), T(5)]);
  await replaceSelection([T(3), T(8), T(9)]);
  const { queued, selected } = _debugState();
  assertEqual(queued.map((t) => t.id).join(','), 't2,t3');
  assertEqual(selected.map((t) => t.id).join(','), 't8,t9', 't3 ya estaba en cola:');
});

test('Cola: si Spotify rechaza encolar, la canción sigue elegida', async () => {
  await connectSetup();
  mockFetch((url) => (isApi(url, '/me/player/queue') ? { status: 403, body: { error: { status: 403 } } } : { status: 204 }));
  await startSession([T(1), T(2), T(3)]);
  const { queued, selected } = _debugState();
  assertEqual(queued.length, 0);
  assertEqual(selected.length, 2);
});

test('Reproductor: con la app del teléfono, «siguiente» va por la Web API a ese dispositivo', async () => {
  await connectSetup();
  const calls = mockFetch(() => ({ status: 204 }));
  await command('next');
  const call = calls.find((c) => isApi(c.url, '/me/player/next'));
  assert(call, 'debió llamar a /me/player/next');
  assertEqual(call.init.method, 'POST');
  assertEqual(call.url.searchParams.get('device_id'), 'phone');
});

test('Reproductor: sin dispositivo activo avisa en vez de fallar en silencio', async () => {
  await connectSetup();
  setState('player', { connection: 'ready', device: null });
  mockFetch(() => ({ status: 404, body: { error: { status: 404, reason: 'NO_ACTIVE_DEVICE' } } }));
  let message = null;
  const { on } = await import('../js/core/event-bus.js');
  const off = on('player:error', (e) => { message = e.message; });
  await command('pause');
  off();
  assert(message && message.includes('dispositivo'), `mensaje: ${message}`);
});

test('Reproductor: con el SDK, el estado viene de sus eventos y los botones no gastan llamadas', async () => {
  await resetState(); await fakeSession();
  setState('auth', { status: 'signed-out', user: null });
  stopPlayer();
  const sdkCalls = [];
  let handlers = null;
  const fakeSdk = (h) => {
    handlers = h;
    return {
      get deviceId() { return 'sdk-1'; },
      async connect() { h.onReady('sdk-1'); return 'sdk-1'; },
      activate() {}, disconnect() {},
      resume: () => sdkCalls.push('resume'), pause: () => sdkCalls.push('pause'),
      next: () => sdkCalls.push('next'), previous: () => sdkCalls.push('previous'),
      seek: (ms) => sdkCalls.push(`seek:${ms}`), setVolume: (v) => sdkCalls.push(`vol:${v}`),
    };
  };
  const calls = mockFetch(() => ({ status: 204 }));
  await initPlayer({ createSdk: fakeSdk });
  handlers.onState({
    paused: false, position: 1000, duration: 200000,
    track_window: { current_track: { id: 'z', uri: 'spotify:track:z', name: 'Zeta', artists: [{ name: 'A' }], album: { images: [] }, duration_ms: 200000 }, next_tracks: [] },
  });
  const p = getState().player;
  assertEqual(p.playing.title, 'Zeta');
  assert(p.device.isThisApp, 'debe ser este navegador');
  assertEqual(p.paused, false);
  const apiBefore = calls.length;
  await command('pause');
  await command('seek', 5000);
  assertEqual(sdkCalls.join(','), 'pause,seek:5000');
  assertEqual(calls.length, apiBefore, 'sin llamadas a la Web API');
  stopPlayer();
});
