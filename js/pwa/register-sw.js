// Registra el Service Worker y avisa cuando hay una versión nueva de la app.
// La versión nueva no se activa sola: el usuario toca «Actualizar» para no
// cortar una sesión en curso.

import { createLogger } from '../core/logger.js';
import { emit } from '../core/event-bus.js';

const log = createLogger('pwa');

export async function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) {
    log.warn('Service Worker no disponible en este contexto');
    return null;
  }

  // Si la página ya estaba controlada, un cambio de controlador es una actualización.
  // En la primera visita (sin controlador) no hay que recargar.
  let hadController = Boolean(navigator.serviceWorker.controller);

  let registration;
  try {
    registration = await navigator.serviceWorker.register('./sw.js', { scope: './' });
  } catch (error) {
    log.error('No se pudo registrar el Service Worker', error);
    return null;
  }

  const announce = (worker) => emit('pwa:update-ready', {
    apply: () => worker.postMessage({ type: 'SKIP_WAITING' }),
  });

  // Ya había una versión esperando de una visita anterior.
  if (registration.waiting && navigator.serviceWorker.controller) announce(registration.waiting);

  registration.addEventListener('updatefound', () => {
    const worker = registration.installing;
    worker?.addEventListener('statechange', () => {
      // "installed" con un controlador activo = es una actualización, no la primera instalación.
      if (worker.state === 'installed' && navigator.serviceWorker.controller) announce(worker);
    });
  });

  // Cuando la versión nueva toma el control, se recarga una sola vez.
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) { hadController = true; return; }
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });

  // Comprueba si hay versión nueva al volver a la app.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') registration.update().catch(() => {});
  });

  return registration;
}
