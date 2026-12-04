// Ofrece instalar la app cuando el navegador lo permite (Chrome y Edge en Android y escritorio).
// En vez de un botón fijo en la cabecera, el DJ lo propone una sola vez en el chat.

import { emit } from '../core/event-bus.js';
import { createLogger } from '../core/logger.js';

const log = createLogger('pwa');
let deferredPrompt = null;

export function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

export function initInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault(); // se muestra cuando lo propone el DJ, no en un banner del navegador
    deferredPrompt = event;
    if (!isStandalone()) emit('pwa:installable');
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    emit('pwa:installed');
  });
}

export async function promptInstall() {
  if (!deferredPrompt) return 'unavailable';
  const prompt = deferredPrompt;
  deferredPrompt = null; // cada aviso del navegador solo se puede usar una vez
  await prompt.prompt();
  const { outcome } = await prompt.userChoice;
  log.info(`Instalación: ${outcome}`);
  return outcome; // 'accepted' | 'dismissed'
}
