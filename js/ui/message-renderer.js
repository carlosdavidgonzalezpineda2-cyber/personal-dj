// Convierte un mensaje del estado en un elemento de la conversación.
// Forma de un mensaje:
// { id, role: 'dj' | 'user', kind?: 'text' | 'error', text: string | string[],
//   note?: string, tracks?: Track[], chips?: string[],
//   actions?: { label: string, event: string, payload?: object, primary?: boolean }[] }
// Los chips envían su texto al DJ; las acciones emiten un evento (p. ej. instalar la app).
// Track: { id, title, artist, why?, cover?, status?: 'playing' | 'queued' | 'selected' }
// Todo el texto se inserta con textContent: nunca HTML venido de datos.

import { el, coverElement } from './format.js';
import { emit } from '../core/event-bus.js';

export const STATUS_LABEL = {
  playing: 'Sonando',
  queued: 'En cola de Spotify',
  selected: 'Elegida por el DJ',
};

export function trackRow(track) {
  const li = el('li', 'track');
  li.append(coverElement(track));

  const meta = el('div', 'track__meta');
  meta.append(el('p', 'track__title', track.title));
  meta.append(el('p', 'track__artist', track.artist));
  if (track.why) meta.append(el('p', 'track__why', track.why));
  li.append(meta);

  if (track.status && STATUS_LABEL[track.status]) {
    li.append(el('span', `status status--${track.status}`, STATUS_LABEL[track.status]));
  }
  return li;
}

export function renderMessage(message, { onChip } = {}) {
  const li = el('li', `msg msg--${message.role}${message.kind === 'error' ? ' msg--error' : ''}`);
  li.dataset.id = message.id;

  const paragraphs = Array.isArray(message.text) ? message.text : [message.text];
  for (const paragraph of paragraphs.filter(Boolean)) li.append(el('p', 'msg__text', paragraph));

  if (message.tracks?.length) {
    const list = el('ol', 'tracks');
    list.setAttribute('aria-label', 'Canciones elegidas');
    for (const track of message.tracks) list.append(trackRow(track));
    li.append(list);
  }

  if (message.chips?.length) {
    const chips = el('div', 'chips');
    for (const chip of message.chips) {
      const button = el('button', 'chip', chip);
      button.type = 'button';
      button.addEventListener('click', () => onChip?.(chip));
      chips.append(button);
    }
    li.append(chips);
  }

  if (message.actions?.length) {
    const actions = el('div', 'chips');
    for (const action of message.actions) {
      const button = el('button', `button button--small${action.primary ? ' button--primary' : ''}`, action.label);
      button.type = 'button';
      button.addEventListener('click', () => {
        actions.querySelectorAll('button').forEach((b) => { b.disabled = true; });
        emit(action.event, { ...(action.payload ?? {}), messageId: message.id });
      });
      actions.append(button);
    }
    li.append(actions);
  }

  if (message.note) li.append(el('p', 'msg__note', message.note));
  return li;
}

const THINKING_TEXT = {
  thinking: 'Analizando lo que pediste',
  searching: 'Buscando música',
  preparing: 'Preparando la selección',
};

export function renderThinking(status) {
  const li = el('li', 'msg msg--dj msg--thinking');
  li.dataset.id = 'thinking';
  const text = el('p', 'msg__text');
  const eq = el('span', 'eq');
  eq.setAttribute('aria-hidden', 'true');
  eq.append(el('span'), el('span'), el('span'));
  text.append(eq, document.createTextNode(`${THINKING_TEXT[status] ?? 'Trabajando'}…`));
  li.append(text);
  return li;
}
