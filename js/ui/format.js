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
// Siempre dentro de la paleta del sonidero: rosa, cempasúchil, verde y cal.
const COVER_PAIRS = [
  ['#ff2d8d', '#5e0f37'],
  ['#ffb01f', '#7a3d00'],
  ['#3fbf9a', '#0f3d33'],
  ['#ff6f61', '#5a1a12'],
  ['#fff6e9', '#a6c4bb'],
  ['#ff2d8d', '#ffb01f'],
  ['#2a8c7a', '#ffb01f'],
];
export function generatedCover(seed = '') {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  const [a, b] = COVER_PAIRS[hash % COVER_PAIRS.length];
  const angle = 100 + (hash % 120);
  return `linear-gradient(${angle}deg, ${a}, ${b})`;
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
