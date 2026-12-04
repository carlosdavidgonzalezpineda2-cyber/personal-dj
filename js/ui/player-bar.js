// Cabina de reproducción. Pinta SOLO lo que dice el estado del reproductor:
// el disco gira y el botón muestra «pausa» únicamente si Spotify confirma que suena.
// Los botones emiten "player:command"; el módulo de reproductor (fase 5) los ejecuta.

import { subscribe, getState } from '../core/store.js';
import { emit } from '../core/event-bus.js';
import { formatTime, generatedCover, el } from './format.js';
import { trackRow } from './message-renderer.js';
import { listDevices, transferTo } from '../player/player-adapter.js';
import { showToast } from './toast.js';

export function initPlayerBar() {
  const $ = (id) => document.getElementById(id);
  const deck = $('deck');
  const handle = $('deck-handle');
  const disc = $('disc');
  const discLabel = $('disc-label');
  const state = $('deck-state');
  const title = $('deck-title');
  const artist = $('deck-artist');
  const elapsed = $('deck-elapsed');
  const duration = $('deck-duration');
  const progress = $('deck-progress');
  const progressFill = $('deck-progress-fill');
  const lineFill = $('deck-line-fill');
  const device = $('deck-device');
  const deviceList = $('device-list');
  const volume = $('deck-volume');
  const upnext = $('upnext-list');
  const upnextEmpty = $('upnext-empty');
  const prev = $('ctl-prev');
  const play = $('ctl-play');
  const next = $('ctl-next');

  let lastCoverKey = null;

  const setExpanded = (expanded) => {
    deck.dataset.expanded = String(expanded);
    handle.setAttribute('aria-expanded', String(expanded));
    handle.querySelector('.visually-hidden').textContent = expanded
      ? 'Ocultar reproducción completa'
      : 'Mostrar reproducción completa';
  };

  handle.addEventListener('click', () => setExpanded(deck.dataset.expanded !== 'true'));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && deck.dataset.expanded === 'true') setExpanded(false);
  });

  prev.addEventListener('click', () => emit('player:command', { type: 'previous' }));
  next.addEventListener('click', () => emit('player:command', { type: 'next' }));
  play.addEventListener('click', () => emit('player:command', {
    type: getState().player.paused ? 'resume' : 'pause',
  }));
  volume.addEventListener('change', () => emit('player:command', { type: 'volume', value: Number(volume.value) / 100 }));

  // Tocar la barra de progreso salta a ese punto de la canción.
  progress.addEventListener('click', (event) => {
    const { player } = getState();
    if (!player.playing || !player.durationMs || progress.getAttribute('aria-disabled') === 'true') return;
    const rect = progress.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    emit('player:command', { type: 'seek', value: ratio * player.durationMs });
  });

  // Selector de dispositivo: este navegador, la app de tu teléfono, etc.
  const closeDevices = () => { deviceList.hidden = true; device.setAttribute('aria-expanded', 'false'); };
  device.addEventListener('click', async () => {
    if (!deviceList.hidden) { closeDevices(); return; }
    if (getState().demo) { showToast('Demostración: aquí verás tus dispositivos de Spotify.'); return; }
    device.setAttribute('aria-expanded', 'true');
    deviceList.hidden = false;
    deviceList.replaceChildren(el('li', 'device-list__empty', 'Buscando dispositivos…'));
    let devices = [];
    try { devices = await listDevices(); } catch { /* se muestra vacío */ }
    const currentId = getState().player.device?.id;
    deviceList.replaceChildren();
    if (!devices.length) {
      deviceList.append(el('li', 'device-list__empty', 'No hay dispositivos. Abre la app de Spotify en tu teléfono o computadora.'));
      return;
    }
    for (const d of devices) {
      const li = el('li');
      const button = el('button', null, d.isThisApp ? 'Este navegador (Personal DJ)' : `${d.name} · ${d.type}`);
      button.type = 'button';
      button.setAttribute('aria-current', String(d.id === currentId));
      button.addEventListener('click', async () => {
        closeDevices();
        if (d.id !== currentId) {
          showToast(`Pasando la música a ${d.isThisApp ? 'este navegador' : d.name}…`);
          await transferTo(d.id);
        }
      });
      li.append(button);
      deviceList.append(li);
    }
  });

  const renderPlayer = (player, all) => {
    const controllable = player.connection === 'ready' || all.demo;
    const track = player.playing;

    for (const button of [prev, play, next]) button.disabled = !controllable;
    volume.disabled = !controllable || player.device?.supportsVolume === false;
    device.disabled = !(all.demo || player.connection === 'ready');
    progress.setAttribute('aria-disabled', String(!controllable || !track));
    volume.value = String(Math.round((player.volume ?? 0) * 100));

    const isPlaying = Boolean(track) && !player.paused;
    disc.dataset.spinning = String(isPlaying);
    play.dataset.playing = String(isPlaying);
    play.setAttribute('aria-label', isPlaying ? 'Pausar' : 'Reproducir');

    if (!track) {
      state.textContent = player.connection === 'ready' ? 'Listo para sonar' : 'Nada sonando';
      title.textContent = 'Sin sesión';
      artist.textContent = '';
    } else {
      state.textContent = isPlaying
        ? `Sonando en ${player.device?.name ?? 'Spotify'}`
        : 'En pausa';
      if (title.textContent !== track.title) {
        title.textContent = track.title;
        // Cambio de canción: el letrero del título entra de abajo (respuesta a un cambio real).
        title.classList.remove('is-changing');
        void title.offsetWidth;
        title.classList.add('is-changing');
      }
      artist.textContent = track.artist;
    }

    const coverKey = track ? `${track.id}|${track.cover ?? ''}|${all.mode}` : null;
    if (coverKey !== lastCoverKey) {
      lastCoverKey = coverKey;
      discLabel.replaceChildren();
      discLabel.style.removeProperty('--cover-bg');
      if (track?.cover && all.mode !== 'ahorro') {
        const img = el('img');
        img.src = track.cover;
        img.alt = '';
        discLabel.append(img);
      } else if (track) {
        discLabel.style.setProperty('--cover-bg', generatedCover(`${track.title}${track.artist}`));
      }
    }

    const ratio = player.durationMs > 0 ? Math.min(1, player.positionMs / player.durationMs) : 0;
    const percent = `${(ratio * 100).toFixed(1)}%`;
    progressFill.style.width = percent;
    lineFill.style.width = percent;
    progress.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
    elapsed.textContent = formatTime(player.positionMs);
    duration.textContent = formatTime(player.durationMs);

    device.textContent = player.device
      ? `Dispositivo: ${player.device.isThisApp ? 'este navegador' : player.device.name}`
      : (player.connection === 'ready' ? 'Elegir dispositivo' : 'Sin dispositivo de Spotify');
  };

  subscribe('player', renderPlayer);
  subscribe('mode', (_, all) => renderPlayer(all.player, all));

  subscribe('queue', (queue) => {
    const items = [
      ...queue.queued.map((t) => ({ ...t, status: 'queued' })),
      ...queue.selected.map((t) => ({ ...t, status: 'selected' })),
    ];
    const VISIBLE = 6;
    const rows = items.slice(0, VISIBLE).map(trackRow);
    if (items.length > VISIBLE) rows.push(el('li', 'upnext__more', `y ${items.length - VISIBLE} más elegidas por el DJ`));
    upnext.replaceChildren(...rows);
    upnextEmpty.hidden = items.length > 0;
  });
}
