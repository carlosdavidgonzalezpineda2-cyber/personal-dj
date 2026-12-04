// Comprueba que el Web Playback SDK puede crear un dispositivo con tu cuenta.
// No reproduce audio: conecta, espera "ready" o un error y se desconecta.

import { config } from '../config.js';
import { getAccessToken } from '../auth/auth.js';

const TIMEOUT_MS = 15_000;

function loadSdk() {
  if (window.Spotify?.Player) return Promise.resolve();
  return new Promise((resolve, reject) => {
    window.onSpotifyWebPlaybackSDKReady = () => resolve();
    const script = document.createElement('script');
    script.src = config.endpoints.sdk;
    script.async = true;
    script.onerror = () => reject(new Error('No se pudo descargar el SDK de sdk.scdn.co'));
    document.head.append(script);
  });
}

export async function checkPlaybackSdk() {
  const started = performance.now();
  try {
    await loadSdk();
  } catch (error) {
    return { verdict: 'error', status: 0, note: error.message };
  }

  const player = new window.Spotify.Player({
    name: 'Personal DJ (diagnóstico)',
    getOAuthToken: (cb) => { getAccessToken().then(cb).catch(() => cb('')); },
    volume: 0.5,
  });

  const outcome = await new Promise((resolve) => {
    const finish = (value) => { clearTimeout(timer); resolve(value); };
    const timer = setTimeout(() => finish({ verdict: 'error', note: `Sin respuesta en ${TIMEOUT_MS / 1000} s` }), TIMEOUT_MS);

    player.addListener('ready', () => finish({
      verdict: 'ok',
      note: `Dispositivo creado en ${Math.round(performance.now() - started)} ms. Tu cuenta es Premium compatible con el SDK.`,
    }));
    player.addListener('account_error', ({ message }) => finish({ verdict: 'unexpected', note: `account_error: ${message}. Suele indicar que la cuenta no es Premium completo.` }));
    player.addListener('authentication_error', ({ message }) => finish({ verdict: 'error', note: `authentication_error: ${message}` }));
    player.addListener('initialization_error', ({ message }) => finish({ verdict: 'error', note: `initialization_error: ${message}. Revisa que el navegador tenga activado el contenido protegido (DRM).` }));

    player.connect().then((accepted) => {
      if (!accepted) finish({ verdict: 'error', note: 'El SDK rechazó la conexión' });
    });
  });

  player.disconnect();
  return { status: outcome.verdict === 'ok' ? 200 : 0, ...outcome };
}
