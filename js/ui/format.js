// Utilidades de presentación.

import { getState } from '../core/store.js';

export function formatTime(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '0:00';
  const total = Math.floor(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = String(total % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

// Portada generada cuando no hay imagen (modo ahorro, demostración o sin red):
// dos tonos derivados del texto, siempre iguales para la misma canción.
export function generatedCover(seed = '') {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  const hueA = hash % 360;
  const hueB = (hueA + 40 + (hash % 80)) % 360;
  return `linear-gradient(135deg, hsl(${hueA} 55% 58%), hsl(${hueB} 50% 34%))`;
}

export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

// Imagen de portada o, si no hay URL, un bloque con degradado generado.
// En modo SOLO DESCARGADAS no se descargan portadas: se usa el degradado generado.
export function coverElement(track, className = 'cover') {
  if (track?.cover && getState().mode !== 'ahorro') {
    const img = el('img', className);
    img.src = track.cover;
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    return img;
  }
  const block = el('span', `${className} cover--generated`);
  block.style.setProperty('--cover-bg', generatedCover(`${track?.title}${track?.artist}`));
  block.setAttribute('aria-hidden', 'true');
  return block;
}
