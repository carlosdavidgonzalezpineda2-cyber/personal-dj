// Estado del DJ (línea bajo el nombre) y de la conexión con Spotify.

import { subscribe, getState } from '../core/store.js';

const DJ_TEXT = {
  idle: 'Listo',
  thinking: 'Analizando tu pedido…',
  searching: 'Buscando música…',
  preparing: 'Preparando la selección…',
};

export function initStatusIndicator() {
  const djStatus = document.getElementById('dj-status');
  const connection = document.getElementById('connection');
  const connectionText = document.getElementById('connection-text');
  const connectBtn = document.getElementById('connect-btn');
  const disconnectBtn = document.getElementById('disconnect-btn');

  const render = () => {
    const { auth, network, dj, demo } = getState();

    const { profile } = getState();
    if (network === 'offline') {
      djStatus.textContent = 'Sin conexión a internet';
    } else if (dj.status === 'idle' && profile.progress && (profile.status === 'syncing' || profile.status === 'enriching')) {
      const { label, done, total } = profile.progress;
      djStatus.textContent = total ? `${label} (${done}/${total})` : label;
    } else {
      djStatus.textContent = DJ_TEXT[dj.status] ?? DJ_TEXT.idle;
    }

    connection.dataset.state = demo ? 'signed-out' : auth.status;
    if (demo) {
      connectionText.textContent = 'Demostración: Spotify sin conectar';
    } else if (auth.status === 'signed-in') {
      connectionText.textContent = auth.user?.name ? `Spotify: ${auth.user.name}` : 'Spotify conectado';
    } else if (auth.status === 'signing-in') {
      connectionText.textContent = 'Conectando con Spotify…';
    } else if (auth.status === 'error') {
      connectionText.textContent = 'Error con Spotify';
    } else {
      connectionText.textContent = 'Spotify sin conectar';
    }

    connectBtn.hidden = demo || auth.status === 'signed-in';
    connectBtn.disabled = auth.status === 'signing-in' || network === 'offline';
    disconnectBtn.hidden = demo || auth.status !== 'signed-in';
  };

  subscribe('auth', render);
  subscribe('network', render);
  subscribe('dj', render);
  subscribe('profile', render);
}
