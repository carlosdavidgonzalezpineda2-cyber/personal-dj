// Estado de la conexión. navigator.onLine solo sabe si hay red local, no si hay internet;
// la fase 9 lo combinará con los fallos reales de las peticiones para decidir el modo.

import { setState } from '../core/store.js';
import { emit } from '../core/event-bus.js';

export function initNetworkStatus() {
  const update = (announce) => {
    const network = navigator.onLine ? 'online' : 'offline';
    setState('network', network);
    if (announce) emit('network:changed', { network });
  };
  window.addEventListener('online', () => update(true));
  window.addEventListener('offline', () => update(true));
  update(false); // estado inicial sin aviso
}
