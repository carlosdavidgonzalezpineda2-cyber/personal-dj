// Panel de ajustes: modo, playlists descargadas, pesos del motor y datos.
// Se abre con el botón de la cabecera o pidiéndoselo al DJ («ajustes», «mis descargadas»).

import { on } from '../core/event-bus.js';
import { getState, subscribe } from '../core/store.js';
import { el } from './format.js';
import { showToast } from './toast.js';
import { setMode, downloadedPlaylistIds, setPlaylistDownloaded, savedTracksDownloaded, setSavedDownloaded } from '../modes/mode-manager.js';
import { getWeights, setWeight, resetWeights, WEIGHT_INFO } from '../engine/weights.js';
import { loadProfileData, refreshProfile } from '../profile/profile-service.js';
import { db } from '../storage/db.js';

const WEIGHT_LABEL = {
  afinidad: 'Afinidad',
  contexto: 'Contexto y ánimo',
  energia: 'Energía',
  genero: 'Género',
  novedad: 'Novedad',
  repeticion: 'Repetición',
  exclusion: 'Exclusiones',
  transicion: 'Transiciones',
};

function section(id, title, lead) {
  const s = el('section', 'settings__section');
  s.id = `ajustes-${id}`;
  s.append(el('h3', 'settings__title', title));
  if (lead) s.append(el('p', 'settings__lead', lead));
  return s;
}

function modeSection() {
  const s = section('modo', 'Modo', 'También puedes cambiarlo escribiendo «tengo pocos datos» o «ya tengo wifi».');
  const group = el('div', 'segmented');
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', 'Modo del DJ');
  for (const [value, label, hint] of [
    ['buscador', 'Buscador', 'Descubre música nueva'],
    ['ahorro', 'Solo descargadas', 'Sin búsquedas ni portadas'],
  ]) {
    const button = el('button', 'segmented__option');
    button.type = 'button';
    button.setAttribute('role', 'radio');
    button.dataset.value = value;
    button.append(el('span', 'segmented__label', label), el('span', 'segmented__hint', hint));
    button.addEventListener('click', () => setMode(value, 'ajustes'));
    group.append(button);
  }
  const sync = () => group.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.value === getState().mode)));
  subscribe('mode', sync);
  s.append(group);
  return s;
}

async function downloadsSection() {
  const s = section('descargas', 'Playlists descargadas',
    'Spotify no le dice a ninguna app qué tienes descargado. Marca aquí lo que descargaste en la app de Spotify: en modo Solo descargadas el DJ solo elegirá de ahí.');
  const list = el('ul', 'checklist');
  const { raw } = await loadProfileData();
  const marked = new Set(downloadedPlaylistIds());

  const row = (id, label, count, checked, onChange) => {
    const li = el('li');
    const input = el('input');
    input.type = 'checkbox';
    input.id = `dl-${id}`;
    input.checked = checked;
    input.addEventListener('change', () => onChange(input.checked));
    const lab = el('label', null);
    lab.htmlFor = input.id;
    lab.append(el('span', 'checklist__name', label), el('span', 'checklist__count', `${count} canciones`));
    li.append(input, lab);
    return li;
  };

  if (!raw) {
    s.append(el('p', 'settings__empty', 'Todavía no leo tu biblioteca. Conecta Spotify y espera a que termine.'));
    return s;
  }
  list.append(row('saved', 'Canciones que te gustan', raw.saved?.length ?? 0, savedTracksDownloaded(), setSavedDownloaded));
  for (const p of raw.playlists ?? []) {
    list.append(row(p.id, p.name, p.trackIds?.length ?? 0, marked.has(p.id), (on) => setPlaylistDownloaded(p.id, on)));
  }
  s.append(list);
  return s;
}

function weightsSection() {
  const s = section('pesos', 'Cómo elige el DJ',
    'Cada canción recibe una puntuación. Sube un peso para que ese criterio importe más; bájalo para que importe menos.');
  const grid = el('div', 'weights');
  const weights = getWeights();
  for (const key of Object.keys(WEIGHT_LABEL)) {
    const id = `peso-${key}`;
    const wrap = el('div', 'weight');
    const label = el('label', 'weight__label', WEIGHT_LABEL[key]);
    label.htmlFor = id;
    const value = el('output', 'weight__value', weights[key].toFixed(1));
    value.htmlFor = id;
    const input = el('input', 'range');
    input.type = 'range';
    input.id = id;
    input.min = '0';
    input.max = key === 'exclusion' ? '10' : '3';
    input.step = '0.1';
    input.value = String(weights[key]);
    input.addEventListener('input', () => { value.textContent = Number(input.value).toFixed(1); });
    input.addEventListener('change', () => setWeight(key, input.value));
    wrap.append(label, value, input, el('p', 'weight__hint', WEIGHT_INFO[key]));
    grid.append(wrap);
  }
  const reset = el('button', 'button button--small button--ghost', 'Volver a los valores de fábrica');
  reset.type = 'button';
  reset.addEventListener('click', () => { resetWeights(); render('pesos'); showToast('Pesos restablecidos'); });
  s.append(grid, reset);
  return s;
}

function dataSection() {
  const s = section('datos', 'Tus datos', 'Todo se guarda solo en este dispositivo.');
  const actions = el('div', 'settings__actions');
  const refresh = el('button', 'button button--small', 'Releer mi biblioteca');
  refresh.type = 'button';
  refresh.addEventListener('click', () => { refreshProfile({ force: true }); showToast('Releyendo tu biblioteca…'); close(); });
  const clearHistory = el('button', 'button button--small button--ghost', 'Borrar historial de la app');
  clearHistory.type = 'button';
  clearHistory.addEventListener('click', async () => { await db.clear('history'); showToast('Historial borrado'); });
  actions.append(refresh, clearHistory);
  s.append(actions);
  return s;
}

let dialog;
let body;

async function render(focusSection) {
  body.replaceChildren(el('p', 'settings__empty', 'Cargando…'));
  const sections = [modeSection(), await downloadsSection(), weightsSection(), dataSection()];
  body.replaceChildren(...sections);
  if (focusSection) body.querySelector(`#ajustes-${focusSection}`)?.scrollIntoView({ block: 'start' });
}

function close() {
  dialog?.close();
}

export function initSettingsPanel() {
  dialog = document.getElementById('settings');
  body = document.getElementById('settings-body');
  if (!dialog) return;
  document.getElementById('settings-btn')?.addEventListener('click', () => open());
  document.getElementById('settings-close')?.addEventListener('click', close);
  dialog.addEventListener('click', (event) => { if (event.target === dialog) close(); });
  on('ui:open-settings', ({ section: s } = {}) => open(s));
}

export async function open(focusSection) {
  if (getState().demo) { showToast('Los ajustes no están disponibles en la demostración.'); return; }
  if (!dialog.open) dialog.showModal();
  await render(focusSection);
}
