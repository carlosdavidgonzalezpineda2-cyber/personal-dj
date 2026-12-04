// Estado observable de la app. Un único objeto, actualizaciones parciales
// y notificación a quien se suscriba a una clave concreta o a todo.

const state = {
  auth: { status: 'signed-out', user: null },   // signed-out | signing-in | signed-in | error
  mode: 'buscador',                               // buscador | ahorro
  network: navigator.onLine ? 'online' : 'offline',
  dj: { status: 'idle' },                         // idle | thinking | searching | preparing
  player: {
    connection: 'disconnected',                   // disconnected | connecting | ready | error
    device: null,                                 // { id, name, type, isThisApp }
    playing: null,                                // pista que REALMENTE suena (según Spotify)
    paused: true,
    positionMs: 0,
    durationMs: 0,
    volume: 0.6,
  },
  queue: {
    selected: [],   // elegidas por el DJ, aún no enviadas a Spotify
    queued: [],     // ya entregadas a la cola real de Spotify
  },
  profile: { status: 'empty', progress: null, snapshot: null },
  messages: [],
  demo: false,
};

const subscribers = new Map(); // clave -> Set(fn); '*' para todo

export function getState() {
  return state;
}

export function setState(key, patch) {
  const current = state[key];
  state[key] = current && typeof current === 'object' && !Array.isArray(current)
    ? { ...current, ...patch }
    : patch;
  notify(key);
}

export function subscribe(key, fn) {
  if (!subscribers.has(key)) subscribers.set(key, new Set());
  subscribers.get(key).add(fn);
  fn(state[key], state);
  return () => subscribers.get(key)?.delete(fn);
}

function notify(key) {
  for (const fn of subscribers.get(key) ?? []) fn(state[key], state);
  for (const fn of subscribers.get('*') ?? []) fn(state[key], state);
}
