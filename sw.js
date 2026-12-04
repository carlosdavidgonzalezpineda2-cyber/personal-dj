// Service Worker de PERSONAL DJ.
//
// Qué guarda y qué no:
//   - Guarda la INTERFAZ (HTML, CSS, JS, fuente, iconos) para que la app abra sin red.
//   - NUNCA guarda nada de Spotify, MusicBrainz, ListenBrainz ni ReccoBeats:
//     solo atiende peticiones del mismo origen; las demás pasan directo a la red.
//   - La música no se guarda aquí: la reproducción siempre depende de Spotify.
//
// VERSION y ASSETS los escribe tools/build-sw.py a partir del contenido de los
// archivos: cualquier cambio produce una versión nueva y el navegador la detecta.

// <build:start>
const VERSION = 'cc867635f5';
const ASSETS = [
  "./",
  "./index.html",
  "./diagnostico.html",
  "./manifest.webmanifest",
  "./css/base.css",
  "./css/callback.css",
  "./css/components.css",
  "./css/diagnostico.css",
  "./css/layout.css",
  "./css/tokens.css",
  "./js/auth/auth.js",
  "./js/auth/callback-page.js",
  "./js/auth/pkce.js",
  "./js/auth/token-store.js",
  "./js/config.js",
  "./js/core/errors.js",
  "./js/core/event-bus.js",
  "./js/core/logger.js",
  "./js/core/store.js",
  "./js/core/text.js",
  "./js/diagnostico/checks.js",
  "./js/diagnostico/main.js",
  "./js/diagnostico/sdk-check.js",
  "./js/engine/candidates.js",
  "./js/engine/diversity.js",
  "./js/engine/dj.js",
  "./js/engine/features.js",
  "./js/engine/listening.js",
  "./js/engine/scorer.js",
  "./js/engine/sequencer.js",
  "./js/engine/weights.js",
  "./js/main.js",
  "./js/modes/mode-manager.js",
  "./js/music/features/feature-provider.js",
  "./js/music/features/heuristic-features.js",
  "./js/music/taxonomy.js",
  "./js/net/http.js",
  "./js/net/rate-limiter.js",
  "./js/nlu/context-merger.js",
  "./js/nlu/intent-schema.js",
  "./js/nlu/interpreter.js",
  "./js/nlu/lexicon.es.js",
  "./js/nlu/normalizer.js",
  "./js/nlu/responses.es.js",
  "./js/player/player-adapter.js",
  "./js/player/queue-manager.js",
  "./js/player/sdk-player.js",
  "./js/player/track.js",
  "./js/profile/artist-graph.js",
  "./js/profile/genre-enricher.js",
  "./js/profile/history.js",
  "./js/profile/profile-model.js",
  "./js/profile/profile-service.js",
  "./js/profile/profile-sync.js",
  "./js/pwa/install-prompt.js",
  "./js/pwa/network-status.js",
  "./js/pwa/register-sw.js",
  "./js/services/listenbrainz.js",
  "./js/services/musicbrainz.js",
  "./js/services/reccobeats.js",
  "./js/spotify/api-client.js",
  "./js/spotify/endpoints.js",
  "./js/spotify/quota.js",
  "./js/storage/cache.js",
  "./js/storage/db.js",
  "./js/storage/settings.js",
  "./js/ui/chat-view.js",
  "./js/ui/demo-data.js",
  "./js/ui/format.js",
  "./js/ui/message-renderer.js",
  "./js/ui/mode-badge.js",
  "./js/ui/player-bar.js",
  "./js/ui/profile-summary.js",
  "./js/ui/settings-panel.js",
  "./js/ui/status-indicator.js",
  "./js/ui/toast.js",
  "./assets/fonts/big-shoulders-display-latin-wght-normal.woff2",
  "./assets/fonts/bricolage-grotesque-latin-wght-normal.woff2",
  "./assets/icons/apple-touch-icon.png",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/icon-maskable-512.png",
  "./assets/icons/icon.svg"
];
// <build:end>

const CACHE = `personal-dj-${VERSION}`;
const NETWORK_ONLY = [/\/callback\/?(index\.html)?$/]; // el retorno de Spotify nunca se sirve de caché
const NAV_TIMEOUT_MS = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // cache: 'reload' evita que la caché HTTP de GitHub Pages entregue archivos viejos.
    await cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' })));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith('personal-dj-') && name !== CACHE)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

// La página pide activar la versión nueva cuando el usuario acepta actualizar.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // Spotify y demás: directo a la red
  if (NETWORK_ONLY.some((pattern) => pattern.test(url.pathname))) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }
  event.respondWith(cacheFirst(request));
});

// Páginas: primero la red (para ver cambios), con límite de espera; sin red, la copia guardada.
async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await withTimeout(fetch(request), NAV_TIMEOUT_MS);
    if (response.ok) cache.put(stripSearch(request), response.clone());
    return response;
  } catch {
    return (await cache.match(stripSearch(request)))
      ?? (await cache.match('./'))
      ?? new Response('Sin conexión y sin copia guardada de esta página.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
  }
}

// Archivos estáticos: la copia de esta versión; si no está, la red.
async function cacheFirst(request) {
  const cached = await caches.match(request, { ignoreSearch: true });
  if (cached) return cached;
  return fetch(request);
}

function stripSearch(request) {
  const url = new URL(request.url);
  url.search = '';
  return url.href;
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then((value) => { clearTimeout(timer); resolve(value); }, (error) => { clearTimeout(timer); reject(error); });
  });
}
