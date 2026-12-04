// Insignia del modo activo. Tiñe toda la interfaz con el acento del modo.

import { subscribe } from '../core/store.js';

const LABELS = {
  buscador: { short: 'BUSCADOR', long: 'Buscador: puede buscar y descubrir música nueva' },
  ahorro: { short: 'SOLO DESCARGADAS', long: 'Solo descargadas, ahorro de datos: no busca música nueva' },
};

export function initModeBadge() {
  const badge = document.getElementById('mode-badge');
  const label = document.getElementById('mode-label');

  subscribe('mode', (mode) => {
    const info = LABELS[mode] ?? LABELS.buscador;
    document.body.dataset.mode = mode;
    label.textContent = info.short;
    badge.setAttribute('aria-label', `Modo activo: ${info.long}`);
    badge.title = info.long;
  });
}
