// Cabina de reproducción. Pinta SOLO lo que dice el estado del reproductor:
// el disco gira y el botón muestra «pausa» únicamente si Spotify confirma que suena.
// Los botones emiten "player:command"; el módulo de reproductor (fase 5) los ejecuta.

import { subscribe, getState } from '../core/store.js';
import { emit } from '../core/event-bus.js';
import { formatTime, generatedCover, el } from './format.js';
import { trackRow } from './message-renderer.js';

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

  subscribe('player', (player, all) => {
    const controllable = player.connection === 'ready' || all.demo;
    const track = player.playing;

    for (const button of [prev, play, next]) button.disabled = !controllable;
    volume.disabled = !controllable;
    volume.value = String(Math.round((player.volume ?? 0) * 100));

    const isPlaying = Boolean(track) && !player.paused;
    disc.dataset.spinning = String(isPlaying);
    play.dataset.playing = String(isPlaying);
    play.setAttribute('aria-label', isPlaying ? 'Pausar' : 'Reproducir');

    if (!track) {
      state.textContent = player.connection === 'ready' ? 'Listo para sonar' : 'Nada sonando';
      title.textContent = 'Aún no hay sesión';
      artist.textContent = '';
    } else {
      state.textContent = isPlaying
        ? `Sonando en ${player.device?.name ?? 'Spotify'}`
        : 'En pausa';
      title.textContent = track.title;
      artist.textContent = track.artist;
    }

    const coverKey = track ? `${track.id}|${track.cover ?? ''}` : null;
    if (coverKey !== lastCoverKey) {
      lastCoverKey = coverKey;
      discLabel.replaceChildren();
      discLabel.style.removeProperty('--cover-bg');
      if (track?.cover) {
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
      ? `Dispositivo: ${player.device.name}${player.device.isThisApp ? ' (este navegador)' : ''}`
      : 'Sin dispositivo de Spotify';
  });

  subscribe('queue', (queue) => {
    const items = [
      ...queue.queued.map((t) => ({ ...t, status: 'queued' })),
      ...queue.selected.map((t) => ({ ...t, status: 'selected' })),
    ];
    upnext.replaceChildren(...items.map(trackRow));
    upnextEmpty.hidden = items.length > 0;
  });
}
