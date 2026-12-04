// Web Playback SDK: convierte este navegador en el dispositivo «Personal DJ».
// Requiere Premium completo y DRM (Widevine). En móvil, el primer sonido debe
// empezar con un toque del usuario: por eso existe activate().

import { config } from '../config.js';
import { getAccessToken } from '../auth/auth.js';
import { createLogger } from '../core/logger.js';

const log = createLogger('sdk');
const DEVICE_NAME = 'Personal DJ';
const CONNECT_TIMEOUT_MS = 15_000;

let sdkLoading = null;

function loadSdk() {
  if (window.Spotify?.Player) return Promise.resolve();
  if (sdkLoading) return sdkLoading;
  sdkLoading = new Promise((resolve, reject) => {
    window.onSpotifyWebPlaybackSDKReady = () => resolve();
    const script = document.createElement('script');
    script.src = config.endpoints.sdk;
    script.async = true;
    script.onerror = () => { sdkLoading = null; reject(new Error('No se pudo descargar el reproductor de Spotify')); };
    document.head.append(script);
  });
  return sdkLoading;
}

/**
 * @param {object} handlers
 * @param {(deviceId:string)=>void} handlers.onReady
 * @param {()=>void} handlers.onNotReady
 * @param {(state:object|null)=>void} handlers.onState   Estado crudo del SDK (null si la reproducción pasó a otro dispositivo)
 * @param {(kind:string, message:string)=>void} handlers.onError  kind: account | authentication | initialization | playback | autoplay
 */
export function createSdkPlayer(handlers) {
  let player = null;
  let deviceId = null;

  return {
    get deviceId() { return deviceId; },

    async connect({ volume = 0.6 } = {}) {
      await loadSdk();
      player = new window.Spotify.Player({
        name: DEVICE_NAME,
        getOAuthToken: (cb) => { getAccessToken().then(cb).catch(() => cb('')); },
        volume,
      });

      player.addListener('ready', ({ device_id: id }) => { deviceId = id; handlers.onReady?.(id); });
      player.addListener('not_ready', () => { deviceId = null; handlers.onNotReady?.(); });
      player.addListener('player_state_changed', (state) => handlers.onState?.(state));
      player.addListener('account_error', ({ message }) => handlers.onError?.('account', message));
      player.addListener('authentication_error', ({ message }) => handlers.onError?.('authentication', message));
      player.addListener('initialization_error', ({ message }) => handlers.onError?.('initialization', message));
      player.addListener('playback_error', ({ message }) => handlers.onError?.('playback', message));
      player.addListener('autoplay_failed', () => handlers.onError?.('autoplay', 'El navegador bloqueó el inicio automático'));

      const accepted = await player.connect();
      if (!accepted) throw new Error('El reproductor de Spotify rechazó la conexión');

      // Espera el evento ready para tener el device_id.
      if (!deviceId) {
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('El reproductor no respondió a tiempo')), CONNECT_TIMEOUT_MS);
          const done = () => { clearTimeout(timer); resolve(); };
          player.addListener('ready', done);
          player.addListener('account_error', () => { clearTimeout(timer); reject(new Error('account_error')); });
        });
      }
      log.info('Dispositivo del navegador listo');
      return deviceId;
    },

    /** Llamar dentro de un toque del usuario (requisito de los navegadores móviles). */
    activate() {
      try { player?.activateElement?.(); } catch { /* no disponible en escritorio antiguo */ }
    },

    resume: () => player?.resume(),
    pause: () => player?.pause(),
    next: () => player?.nextTrack(),
    previous: () => player?.previousTrack(),
    seek: (ms) => player?.seek(Math.max(0, Math.round(ms))),
    setVolume: (value) => player?.setVolume(Math.max(0, Math.min(1, value))),
    getState: () => player?.getCurrentState() ?? Promise.resolve(null),

    disconnect() {
      player?.disconnect();
      player = null;
      deviceId = null;
    },
  };
}
