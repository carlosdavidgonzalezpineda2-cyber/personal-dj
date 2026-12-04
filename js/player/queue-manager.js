// Cola propia del DJ. Distingue tres estados, como pide el diseño:
//   selected → elegidas por el DJ, todavía no enviadas a Spotify (se pueden cambiar)
//   queued   → ya entregadas a la cola real de Spotify (Spotify no deja quitarlas)
//   playing  → la que Spotify confirma que está sonando
//
// Para poder corregir el rumbo («más tranquilo») sin dejar basura en la cola de
// Spotify, solo se envían AHEAD canciones por delante de la que suena.

import { getState, setState } from '../core/store.js';
import { on } from '../core/event-bus.js';
import { sameTrack } from './track.js';
import * as player from './player-adapter.js';

export const AHEAD = 2;

let selected = [];
let queued = [];
let busy = Promise.resolve();

function publish() {
  setState('queue', { selected: [...selected], queued: [...queued] });
}

// Las operaciones se encadenan para que dos pedidos seguidos no se pisen.
function serial(task) {
  busy = busy.then(task, task);
  return busy;
}

async function topUp() {
  while (queued.length < AHEAD && selected.length) {
    const track = selected[0];
    const ok = await player.addToQueue(track.uri);
    if (ok === null) break; // Spotify lo rechazó: se queda en «elegidas» y se reintenta luego
    selected.shift();
    queued.push(track);
    publish();
  }
}

/** Empieza una sesión nueva: suena la primera y se encolan las siguientes. */
export function startSession(tracks, { deviceId } = {}) {
  return serial(async () => {
    const playable = tracks.filter((t) => t?.uri);
    if (!playable.length) return false;
    const [first, ...rest] = playable;
    queued = [];
    selected = rest;
    publish();
    const ok = await player.playUris([first.uri], { deviceId });
    if (ok === null) return false;
    await topUp();
    return true;
  });
}

/** Cambia las elegidas sin tocar lo que ya está en la cola de Spotify. */
export function replaceSelection(tracks) {
  return serial(async () => {
    const queuedUris = new Set(queued.map((t) => t.uri));
    selected = tracks.filter((t) => t?.uri && !queuedUris.has(t.uri));
    publish();
    await topUp();
  });
}

/** Lo que el DJ ya usó o tiene planeado (para no repetir). */
export function plannedTracks() {
  return [...queued, ...selected];
}

export function clearSession() {
  selected = [];
  queued = [];
  publish();
}

// Cuando suena una canción que estaba en la cola, sale de «en cola» y se repone.
on('player:track-changed', ({ track }) => {
  serial(async () => {
    const index = queued.findIndex((t) => sameTrack(t, track));
    if (index >= 0) {
      queued = queued.slice(index + 1);
      publish();
    }
    if (getState().player.connection === 'ready') await topUp();
  });
});

/** Solo para pruebas. */
export function _debugState() {
  return { selected: [...selected], queued: [...queued] };
}
