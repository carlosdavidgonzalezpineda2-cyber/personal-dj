// Reproductor unificado. Dos formas de sonar, una sola interfaz:
//   - SDK: este navegador es el dispositivo «Personal DJ» (eventos en tiempo real).
//   - Connect: la app oficial de Spotify u otro dispositivo, controlado por la Web API
//     (estado por sondeo, más espaciado si la pantalla está oculta).
//
// El estado que pinta la interfaz (store.player) solo cambia con lo que Spotify
// confirma: un botón pulsado no marca «sonando» hasta que Spotify lo reporta.

import * as ep from '../spotify/endpoints.js';
import { createSdkPlayer } from './sdk-player.js';
import { normalizeTrack, sameTrack } from './track.js';
import { getState, setState } from '../core/store.js';
import { emit } from '../core/event-bus.js';
import { ErrorCode } from '../core/errors.js';
import { createLogger } from '../core/logger.js';

const log = createLogger('player');

const POLL = { playing: 5_000, paused: 15_000, thisApp: 20_000, hidden: 30_000, idle: 20_000 };
const TICK_MS = 500;

let sdk = null;
let pollTimer = null;
let tickTimer = null;
let basePositionMs = 0;
let baseAt = 0;
let lastTrack = null;
let started = false;

// ---------- estado ----------

function publish(patch) {
  const prev = getState().player;
  const next = { ...prev, ...patch };
  setState('player', next);

  if ('positionMs' in patch) { basePositionMs = patch.positionMs; baseAt = Date.now(); }

  if (next.playing && !sameTrack(next.playing, lastTrack)) {
    lastTrack = next.playing;
    emit('player:track-changed', { track: next.playing });
    updateMediaSession(next);
  }
}

function deviceFromApi(device) {
  if (!device) return null;
  return {
    id: device.id,
    name: device.name,
    type: device.type,
    isThisApp: Boolean(sdk?.deviceId) && device.id === sdk.deviceId,
    supportsVolume: device.supports_volume !== false,
  };
}

function thisAppDevice() {
  return { id: sdk.deviceId, name: 'Personal DJ', type: 'Computer', isThisApp: true, supportsVolume: true };
}

function onSdkState(state) {
  if (!state) {
    // La reproducción se fue a otro dispositivo: se consulta quién la tiene.
    refresh();
    return;
  }
  const current = normalizeTrack(state.track_window?.current_track);
  publish({
    connection: 'ready',
    device: thisAppDevice(),
    playing: current,
    paused: state.paused,
    positionMs: state.position ?? 0,
    durationMs: state.duration ?? current?.durationMs ?? 0,
    upcoming: (state.track_window?.next_tracks ?? []).map(normalizeTrack).filter(Boolean),
  });
}

function onSdkError(kind, message) {
  log.warn(`SDK ${kind}: ${message}`);
  if (kind === 'account') {
    publish({ sdkAvailable: false });
    emit('player:error', { code: ErrorCode.NOT_PREMIUM, message: 'El reproductor del navegador necesita Premium completo. Puedo controlar la app de Spotify de tu teléfono.' });
  } else if (kind === 'initialization') {
    publish({ sdkAvailable: false });
    emit('player:error', { message: 'Este navegador no puede reproducir Spotify (revisa que el contenido protegido esté permitido). Puedo controlar la app de Spotify.' });
  } else if (kind === 'autoplay') {
    emit('player:error', { message: 'El navegador pidió un toque para empezar: pulsa ▶.' });
  } else if (kind === 'playback') {
    emit('player:error', { message: 'Spotify no pudo reproducir esa canción. Paso a la siguiente si puedo.' });
  }
}

// ---------- sondeo de la Web API ----------

export async function refresh() {
  if (getState().auth.status !== 'signed-in' || getState().network === 'offline') return;
  try {
    const state = await ep.getPlaybackState();
    if (!state) {
      publish({ device: null, playing: null, paused: true, positionMs: 0, durationMs: 0 });
      return;
    }
    const device = deviceFromApi(state.device);
    // Si suena en este navegador, el SDK ya informa con más precisión.
    if (device?.isThisApp && getState().player.device?.isThisApp) return;
    const track = normalizeTrack(state.item);
    publish({
      connection: 'ready',
      device,
      playing: track,
      paused: !state.is_playing,
      positionMs: state.progress_ms ?? 0,
      durationMs: track?.durationMs ?? 0,
      volume: device?.supportsVolume && Number.isFinite(state.device?.volume_percent)
        ? state.device.volume_percent / 100 : getState().player.volume,
    });
  } catch (error) {
    if (error.code !== ErrorCode.NETWORK) log.warn('No se pudo leer el estado del reproductor', error);
  }
}

function schedulePoll() {
  clearTimeout(pollTimer);
  const { player } = getState();
  let wait = POLL.idle;
  if (document.hidden) wait = POLL.hidden;
  else if (player.device?.isThisApp) wait = POLL.thisApp;
  else if (player.playing && !player.paused) wait = POLL.playing;
  else if (player.playing) wait = POLL.paused;
  if (getState().mode === 'ahorro') wait *= 2; // menos consultas = menos datos
  pollTimer = setTimeout(async () => { await refresh(); schedulePoll(); }, wait);
}

function startTicker() {
  clearInterval(tickTimer);
  tickTimer = setInterval(() => {
    const { player } = getState();
    if (!player.playing || player.paused || !player.durationMs) return;
    const position = Math.min(player.durationMs, basePositionMs + (Date.now() - baseAt));
    setState('player', { ...player, positionMs: position });
  }, TICK_MS);
}

// ---------- Media Session (controles en la pantalla de bloqueo) ----------

function updateMediaSession(player) {
  if (!('mediaSession' in navigator) || !player.device?.isThisApp || !player.playing) return;
  try {
    navigator.mediaSession.metadata = new window.MediaMetadata({
      title: player.playing.title,
      artist: player.playing.artist,
      artwork: player.playing.cover ? [{ src: player.playing.cover, sizes: '300x300', type: 'image/jpeg' }] : [],
    });
  } catch { /* algunos navegadores no lo admiten */ }
}

function registerMediaSessionHandlers() {
  if (!('mediaSession' in navigator)) return;
  const handlers = {
    play: () => command('resume'),
    pause: () => command('pause'),
    nexttrack: () => command('next'),
    previoustrack: () => command('previous'),
  };
  for (const [action, handler] of Object.entries(handlers)) {
    try { navigator.mediaSession.setActionHandler(action, handler); } catch { /* acción no admitida */ }
  }
}

// ---------- API pública ----------

/**
 * Arranca el reproductor tras iniciar sesión. Intenta crear el dispositivo del navegador;
 * si no puede (no Premium, sin DRM), sigue funcionando como control remoto.
 * @param {{ createSdk?: Function }} [options]  createSdk permite sustituir el SDK en pruebas.
 */
export async function initPlayer({ createSdk = createSdkPlayer } = {}) {
  if (started) return;
  started = true;
  publish({ connection: 'connecting', sdkAvailable: null });
  registerMediaSessionHandlers();
  startTicker();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh().then(schedulePoll); });

  sdk = createSdk({
    onReady: () => { publish({ sdkAvailable: true }); emit('player:sdk-ready'); },
    onNotReady: () => publish({ sdkAvailable: false }),
    onState: onSdkState,
    onError: onSdkError,
  });

  try {
    await sdk.connect({ volume: getState().player.volume ?? 0.6 });
  } catch (error) {
    log.warn('El reproductor del navegador no está disponible', error);
    publish({ sdkAvailable: false });
  }

  await refresh();
  if (getState().player.connection === 'connecting') publish({ connection: 'ready' });
  schedulePoll();
}

export function stopPlayer() {
  clearTimeout(pollTimer);
  clearInterval(tickTimer);
  sdk?.disconnect();
  sdk = null;
  started = false;
  lastTrack = null;
  setState('player', {
    connection: 'disconnected', device: null, playing: null, paused: true,
    positionMs: 0, durationMs: 0, upcoming: [], sdkAvailable: null,
  });
}

/** Llamar de forma síncrona dentro del manejador de un toque. */
export function activateFromGesture() {
  sdk?.activate();
}

/** Dispositivo donde se ejecutan las órdenes: el activo o, si no hay, este navegador. */
function targetDeviceId() {
  return getState().player.device?.id ?? sdk?.deviceId ?? null;
}

const onThisApp = () => Boolean(sdk?.deviceId) && getState().player.device?.isThisApp;

async function guard(action) {
  try {
    return await action();
  } catch (error) {
    if (error.status === 404) {
      emit('player:error', { code: 'no_device', message: 'No hay ningún dispositivo de Spotify activo. Abre la app de Spotify o elige «Este navegador» en Dispositivo.' });
    } else if (error.status === 403) {
      emit('player:error', { message: 'Spotify no permite esa acción ahora mismo.' });
    } else {
      emit('player:error', { error });
    }
    return null;
  } finally {
    setTimeout(() => refresh().then(schedulePoll), 600); // confirma con Spotify lo que pasó
  }
}

/** Reproduce una lista de canciones desde la primera. */
export function playUris(uris, { deviceId } = {}) {
  return guard(async () => {
    const target = deviceId ?? targetDeviceId();
    if (!target) throw Object.assign(new Error('sin dispositivo'), { status: 404 });
    await ep.play({ deviceId: target, uris });
  });
}

export function addToQueue(uri) {
  return guard(() => ep.addToQueue(uri, { deviceId: targetDeviceId() }));
}

/** Órdenes de los botones: resume | pause | next | previous | seek | volume */
export function command(type, value) {
  if (onThisApp()) {
    const run = {
      resume: () => sdk.resume(),
      pause: () => sdk.pause(),
      next: () => sdk.next(),
      previous: () => sdk.previous(),
      seek: () => sdk.seek(value),
      volume: () => sdk.setVolume(value),
    }[type];
    if (type === 'volume') setState('player', { ...getState().player, volume: value });
    return run ? Promise.resolve(run()).catch((error) => emit('player:error', { error })) : Promise.resolve();
  }

  const deviceId = targetDeviceId();
  const run = {
    resume: () => ep.play({ deviceId }),
    pause: () => ep.pause({ deviceId }),
    next: () => ep.next({ deviceId }),
    previous: () => ep.previous({ deviceId }),
    seek: () => ep.seek(value, { deviceId }),
    volume: () => ep.setVolume(value * 100, { deviceId }),
  }[type];
  return run ? guard(run) : Promise.resolve();
}

/** Lista de dispositivos, con este navegador incluido aunque Spotify aún no lo muestre. */
export async function listDevices() {
  const devices = (await ep.getDevices()).map(deviceFromApi);
  if (sdk?.deviceId && !devices.some((d) => d.isThisApp)) devices.unshift(thisAppDevice());
  return devices;
}

export function transferTo(deviceId) {
  const wasPlaying = Boolean(getState().player.playing) && !getState().player.paused;
  return guard(() => ep.transferPlayback(deviceId, { play: wasPlaying }));
}

export const sdkDeviceId = () => sdk?.deviceId ?? null;
