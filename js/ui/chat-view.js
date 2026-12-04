// Conversación: pinta los mensajes del estado, el indicador «pensando»
// y gestiona la caja de texto (Enter envía, Mayús+Enter salta de línea).

import { getState, setState, subscribe } from '../core/store.js';
import { emit } from '../core/event-bus.js';
import { renderMessage, renderThinking } from './message-renderer.js';

let counter = 0;
export function pushMessage(message) {
  const full = { id: `m${Date.now().toString(36)}${(counter += 1)}`, ...message };
  setState('messages', [...getState().messages, full]);
  return full.id;
}

export function initChatView() {
  const log = document.getElementById('chat-log');
  const form = document.getElementById('composer');
  const input = document.getElementById('composer-input');
  const send = document.getElementById('composer-send');
  const rendered = new Set();

  const scrollToEnd = () => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    log.lastElementChild?.scrollIntoView({ block: 'end', behavior: reduce ? 'auto' : 'smooth' });
  };

  const submitText = (text) => {
    const clean = text.trim();
    if (!clean) return;
    emit('chat:submit', { text: clean });
    input.value = '';
    autosize();
  };

  const onChip = (chip) => submitText(chip);

  subscribe('messages', (messages) => {
    const thinking = log.querySelector('[data-id="thinking"]');
    for (const message of messages) {
      if (rendered.has(message.id)) continue;
      rendered.add(message.id);
      const node = renderMessage(message, { onChip });
      if (thinking) log.insertBefore(node, thinking); else log.append(node);
    }
    scrollToEnd();
  });

  subscribe('dj', (dj) => {
    log.querySelector('[data-id="thinking"]')?.remove();
    if (dj.status && dj.status !== 'idle') {
      log.append(renderThinking(dj.status));
      scrollToEnd();
    }
  });

  function autosize() {
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 160)}px`;
    send.disabled = input.value.trim().length === 0;
  }

  input.addEventListener('input', autosize);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      submitText(input.value);
    }
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submitText(input.value);
  });

  autosize();
}
