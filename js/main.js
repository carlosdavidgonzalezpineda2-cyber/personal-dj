// Arranque de PERSONAL DJ.
// Fase 1: interfaz completa + conexión real con Spotify (inicio de sesión y nombre).
// El intérprete (fase 7), el motor (fase 8) y el reproductor (fase 5) todavía no están:
// la interfaz lo dice en vez de fingir.

import { getState, setState } from './core/store.js';
import { on } from './core/event-bus.js';
import { userMessage } from './core/errors.js';
import { createLogger } from './core/logger.js';
import { login, logout, restoreSession, missingScopes } from './auth/auth.js';
import { getMe, getTopTracks } from './spotify/endpoints.js';
import { initPlayer, stopPlayer, command, activateFromGesture } from './player/player-adapter.js';
import { startSession, clearSession } from './player/queue-manager.js';
import { normalizeTrack } from './player/track.js';
import { initProfile, refreshProfile, resetProfile } from './profile/profile-service.js';
import { initHistoryRecorder } from './profile/history.js';
import { profileMessage } from './ui/profile-summary.js';
import { quota } from './spotify/quota.js';
import { cache } from './storage/cache.js';
import { initChatView, pushMessage } from './ui/chat-view.js';
import { initPlayerBar } from './ui/player-bar.js';
import { initModeBadge } from './ui/mode-badge.js';
import { initStatusIndicator } from './ui/status-indicator.js';
import { showToast } from './ui/toast.js';
import { registerServiceWorker } from './pwa/register-sw.js';
import { initInstallPrompt, promptInstall } from './pwa/install-prompt.js';
import { initNetworkStatus } from './pwa/network-status.js';

const log = createLogger('main');
const params = new URLSearchParams(window.location.search);
const isDemo = params.has('demo');

initModeBadge();
initStatusIndicator();
initPlayerBar();
initChatView();

// ---------- PWA: red, instalación y actualizaciones ----------
initNetworkStatus();
initInstallPrompt();
registerServiceWorker();

on('network:changed', ({ network }) => {
  showToast(network === 'offline'
    ? 'Sin conexión: la interfaz sigue disponible, pero la música necesita internet.'
    : 'Conexión recuperada.');
});

let installOffered = false;
on('pwa:installable', () => {
  if (installOffered || isDemo) return;
  installOffered = true;
  pushMessage({
    role: 'dj',
    text: 'Puedes instalarme como app: abro más rápido y sin la barra del navegador.',
    actions: [{ label: 'Instalar Personal DJ', event: 'pwa:install-request', primary: true }],
  });
});

on('pwa:install-request', async () => {
  const outcome = await promptInstall();
  if (outcome === 'accepted') showToast('Instalando Personal DJ…');
  else if (outcome === 'dismissed') showToast('Sin problema. Puedes instalarla después desde el menú del navegador.');
  else showToast('El navegador ya no ofrece la instalación. Usa «Instalar app» en su menú.');
});

on('pwa:installed', () => showToast('Personal DJ quedó instalada.'));

on('pwa:update-ready', ({ apply }) => {
  const bar = document.getElementById('update-bar');
  bar.hidden = false;
  document.getElementById('update-btn').onclick = () => {
    document.getElementById('update-btn').disabled = true;
    apply();
  };
});

// ---------- Demostración ----------
if (isDemo) {
  const { demoState } = await import('./ui/demo-data.js');
  document.getElementById('demo-banner').hidden = false;
  setState('demo', true);
  if (params.get('modo') === 'ahorro') setState('mode', 'ahorro');
  for (const message of demoState.messages) pushMessage(message);
  setState('player', demoState.player);
  setState('queue', demoState.queue);
}

// ---------- Sesión con Spotify ----------
async function loadUser() {
  try {
    const me = await getMe();
    // `product` volvió a aparecer en /me (diagnóstico del 4 dic 2026); si falta, no se asume nada.
    setState('auth', {
      status: 'signed-in',
      user: { id: me?.id, name: me?.display_name || me?.id, product: me?.product ?? null },
    });
    if (me?.product && me.product !== 'premium') {
      pushMessage({ role: 'dj', kind: 'error', text: 'Tu cuenta no es Premium: podré recomendarte música, pero no reproducirla desde aquí.' });
    }
  } catch (error) {
    log.warn('No se pudo leer el usuario', error);
    setState('auth', { status: 'signed-in', user: null });
  }

  const missing = await missingScopes();
  if (missing.length) {
    pushMessage({
      role: 'dj',
      kind: 'error',
      text: 'Faltan permisos de Spotify que necesito. Toca «Desconectar» y vuelve a conectar tu cuenta para concederlos.',
      note: `Permisos faltantes: ${missing.join(', ')}`,
    });
  }
}

document.getElementById('connect-btn').addEventListener('click', async () => {
  setState('auth', { status: 'signing-in' });
  try {
    await login({ returnTo: window.location.pathname });
  } catch (error) {
    setState('auth', { status: 'error' });
    showToast(error.message);
  }
});

document.getElementById('disconnect-btn').addEventListener('click', async () => {
  await logout();
  stopPlayer();
  clearSession();
  resetProfile();
  setState('auth', { status: 'signed-out', user: null });
  showToast('Spotify desconectado. Se borraron los datos de música guardados.');
});

on('auth:changed', ({ signedIn, reason }) => {
  if (!signedIn && reason === 'expired') {
    stopPlayer();
    clearSession();
    setState('auth', { status: 'signed-out', user: null });
    pushMessage({ role: 'dj', kind: 'error', text: 'La sesión de Spotify caducó. Vuelve a conectar tu cuenta.' });
  }
});

await quota.init();
cache.prune(); // limpia en segundo plano lo caducado
if (!isDemo) {
  initHistoryRecorder();
  await initProfile(); // muestra el perfil guardado sin esperar a la red
}

if (!isDemo) {
  if (!window.isSecureContext) {
    pushMessage({
      role: 'dj',
      kind: 'error',
      text: 'Abre la app desde http://127.0.0.1:8888 o por HTTPS. Con otra dirección el navegador bloquea el inicio de sesión.',
    });
  } else if (await restoreSession()) {
    await loadUser();
    initPlayer(); // en segundo plano: crea «Personal DJ» y lee qué está sonando
    refreshProfile(); // en segundo plano: lee tu biblioteca y calcula el perfil
  }

  const signedIn = getState().auth.status === 'signed-in';
  pushMessage({
    role: 'dj',
    text: [
      'Hola. Soy tu DJ. Dime qué quieres escuchar como si me escribieras por WhatsApp.',
      signedIn
        ? 'Por ahora sé poner tus favoritas y contarte qué sé de tus gustos; pronto entenderé cualquier pedido.'
        : 'Primero conecta tu cuenta de Spotify con el botón de arriba.',
    ],
    chips: signedIn ? ['Pon mis favoritas', '¿Qué sabes de mí?'] : ['Pon mis favoritas', 'Algo tranqui', 'Parecido a Frank Ocean'],
  });
}

// ---------- Conversación ----------
// Hasta la fase 7 el DJ solo entiende una orden: poner tus favoritas (sirve para probar el reproductor).
const FAVORITES = /\b(favorit[ao]s?|mis canciones|lo que m[aá]s escucho|mi top)\b/i;
const PROFILE = /(qu[eé] sabes de m[ií]|mi perfil|mis gustos|qu[eé] (m[uú]sica )?escucho|con[oó]ceme)/i;
const PROFILE_REFRESH = /actualiza(r)? (mi )?perfil/i;

function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function playFavorites() {
  setState('dj', { status: 'preparing' });
  try {
    let items = (await getTopTracks({ timeRange: 'short_term', limit: 30 }))?.items ?? [];
    if (items.length < 5) items = (await getTopTracks({ timeRange: 'medium_term', limit: 30 }))?.items ?? [];
    const tracks = shuffle(items.map(normalizeTrack).filter(Boolean)).slice(0, 15);
    if (!tracks.length) {
      pushMessage({ role: 'dj', text: 'Spotify todavía no tiene suficientes datos de lo que más escuchas.' });
      return;
    }
    const started = await startSession(tracks);
    if (!started) return; // el reproductor ya explicó el motivo
    pushMessage({
      role: 'dj',
      text: 'Va: tus más escuchadas del último mes, en orden aleatorio.',
      tracks: tracks.slice(0, 4).map((t) => ({ ...t, why: 'De tus más escuchadas' })),
      note: 'Mira la cabina para ver qué suena, qué está en la cola de Spotify y qué tengo elegido.',
    });
  } catch (error) {
    pushMessage({ role: 'dj', kind: 'error', text: userMessage(error) });
  } finally {
    setState('dj', { status: 'idle' });
  }
}

on('chat:submit', async ({ text }) => {
  // Debe ir antes de cualquier espera: los navegadores móviles solo permiten
  // empezar a sonar dentro del toque del usuario.
  activateFromGesture();
  pushMessage({ role: 'user', text });

  const { auth, demo } = getState();
  if (demo) {
    pushMessage({ role: 'dj', text: 'En la demostración todavía no entiendo pedidos. El intérprete llega en la fase 7.' });
    return;
  }
  if (auth.status !== 'signed-in') {
    pushMessage({ role: 'dj', text: 'Primero conecta tu cuenta de Spotify con el botón de arriba.' });
    return;
  }
  if (PROFILE_REFRESH.test(text)) {
    pushMessage({ role: 'dj', text: 'Releo tu biblioteca completa. Tarda un poco; te aviso arriba cómo voy.' });
    await refreshProfile({ force: true });
    pushMessage(profileMessage(getState().profile));
    return;
  }
  if (PROFILE.test(text)) {
    pushMessage(profileMessage(getState().profile));
    return;
  }
  if (FAVORITES.test(text)) {
    await playFavorites();
    return;
  }
  pushMessage({
    role: 'dj',
    text: 'Todavía no sé interpretar pedidos libres: eso llega en la fase 7. Por ahora puedo poner tus favoritas o contarte qué sé de tus gustos.',
    chips: ['Pon mis favoritas', '¿Qué sabes de mí?'],
  });
});

// ---------- Controles del reproductor ----------
on('player:command', ({ type, value }) => {
  if (getState().demo) {
    showToast('Demostración: este botón todavía no controla Spotify.');
    return;
  }
  activateFromGesture(); // síncrono, dentro del toque
  command(type, value);
});

on('player:error', ({ message, error }) => {
  showToast(message ?? userMessage(error));
});

window.addEventListener('unhandledrejection', (event) => {
  log.error('Error no controlado', event.reason);
  showToast(userMessage(event.reason));
});
