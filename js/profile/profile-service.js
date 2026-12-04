// Orquesta el perfil: carga lo guardado, sincroniza con Spotify, calcula el
// retrato y enriquece géneros en segundo plano. Publica en store.profile:
//   { status: 'empty'|'syncing'|'enriching'|'ready'|'error', progress, snapshot }

import { db } from '../storage/db.js';
import { getState, setState } from '../core/store.js';
import { on, emit } from '../core/event-bus.js';
import { createLogger } from '../core/logger.js';
import { fullSync, quickSync } from './profile-sync.js';
import { computeProfile } from './profile-model.js';
import { enrichArtists } from './genre-enricher.js';
import { readHistory } from './history.js';
import { fetchMissingFeatures } from '../music/features/feature-provider.js';

const log = createLogger('perfil');
const FULL_SYNC_EVERY_MS = 12 * 3_600_000;
const QUICK_SYNC_EVERY_MS = 10 * 60_000;
const MAX_FEATURE_TRACKS = 400;

let running = null;
let enriching = false;
let recomputeTimer = null;

const emptyEnrichment = () => ({ artists: {}, features: {}, similar: {} });

function publish(patch) {
  setState('profile', { ...getState().profile, ...patch });
}

async function load(key, fallback) {
  try { return (await db.get('profile', key)) ?? fallback; } catch { return fallback; }
}
async function save(key, value) {
  try { await db.set('profile', key, value); } catch (error) { log.warn('No se pudo guardar el perfil', error); }
}

async function recompute(raw, enrichment) {
  const snapshot = computeProfile(raw, enrichment, await readHistory());
  await save('snapshot', snapshot);
  publish({ snapshot });
  emit('profile:updated', { snapshot });
  return snapshot;
}

/** Muestra el perfil guardado al arrancar, sin red. */
export async function initProfile() {
  const snapshot = await load('snapshot', null);
  publish({ status: snapshot ? 'ready' : 'empty', snapshot, progress: null });

  // Lo que suena y tus valoraciones cambian el perfil: se recalcula sin red, como mucho cada 30 s.
  on('history:changed', () => {
    clearTimeout(recomputeTimer);
    recomputeTimer = setTimeout(async () => {
      const raw = await load('raw', null);
      if (raw) await recompute(raw, await load('enrichment', emptyEnrichment()));
    }, 30_000);
  });
}

/**
 * Sincroniza y recalcula. Una sola ejecución a la vez.
 * @param {{ force?: boolean }} [options]  force = sincronización completa aunque no toque
 */
export function refreshProfile({ force = false } = {}) {
  if (!running) running = doRefresh(force).finally(() => { running = null; });
  return running;
}

async function doRefresh(force) {
  if (getState().auth.status !== 'signed-in' || getState().network === 'offline') return getState().profile.snapshot;
  const ahorro = getState().mode === 'ahorro';
  let raw = await load('raw', null);
  const enrichment = await load('enrichment', emptyEnrichment());

  try {
    const stale = !raw || Date.now() - raw.syncedAt > FULL_SYNC_EVERY_MS;
    // En modo AHORRO solo se hace la sincronización completa si no hay ningún perfil.
    if (force || (stale && (!ahorro || !raw))) {
      publish({ status: 'syncing', progress: { label: 'Leyendo tu biblioteca', done: 0, total: 5 } });
      raw = await fullSync((progress) => publish({ status: 'syncing', progress }));
      await save('raw', raw);
    } else if (Date.now() - (raw.quickSyncedAt ?? 0) > QUICK_SYNC_EVERY_MS) {
      raw = await quickSync(raw);
      await save('raw', raw);
    }

    const weighted = [
      ...Object.values(raw.top ?? {}).flatMap((r) => r.tracks ?? []),
      ...raw.saved.map((s) => s.id),
    ];
    await fetchMissingFeatures([...new Set(weighted)].slice(0, MAX_FEATURE_TRACKS), enrichment.features);
    await save('enrichment', enrichment);

    const snapshot = await recompute(raw, enrichment);
    publish({ status: 'ready', progress: null });

    if (!ahorro) enrichInBackground(raw, enrichment, snapshot);
    return snapshot;
  } catch (error) {
    log.warn('No se pudo actualizar el perfil', error);
    publish({ status: getState().profile.snapshot ? 'ready' : 'error', progress: null, error: error.code ?? 'unknown' });
    return getState().profile.snapshot;
  }
}

function enrichInBackground(raw, enrichment, snapshot) {
  if (enriching) return;
  enriching = true;
  const order = snapshot.artists.map((a) => a.id)
    .concat(Object.keys(snapshot.affinity.artists).sort((a, b) => snapshot.affinity.artists[b] - snapshot.affinity.artists[a]))
    .filter((id, i, list) => list.indexOf(id) === i);

  enrichArtists({
    raw,
    enrichment,
    order,
    maxArtists: 60,
    shouldStop: () => getState().mode === 'ahorro' || getState().network === 'offline' || getState().auth.status !== 'signed-in',
    onProgress: async (done, total) => {
      publish({ status: 'enriching', progress: { label: 'Aprendiendo los géneros de tus artistas', done, total } });
      if (done % 10 === 0 || done === total) {
        await save('enrichment', enrichment);
        await recompute(raw, enrichment);
      }
    },
  })
    .then(async ({ processed }) => {
      await save('enrichment', enrichment);
      if (processed || Object.keys(enrichment.similar).length) await recompute(raw, enrichment);
    })
    .catch((error) => log.warn('Enriquecimiento detenido', error))
    .finally(() => {
      enriching = false;
      publish({ status: 'ready', progress: null });
    });
}

/** Borra el perfil guardado (lo hace también cerrar sesión). */
export async function resetProfile() {
  publish({ status: 'empty', snapshot: null, progress: null });
}

/** Datos completos para el motor: biblioteca, enriquecimiento y retrato. */
export async function loadProfileData() {
  return {
    raw: await load('raw', null),
    enrichment: await load('enrichment', emptyEnrichment()),
    snapshot: getState().profile.snapshot ?? await load('snapshot', null),
  };
}

/** Guarda rasgos nuevos que el motor obtuvo para canciones descubiertas. */
export async function saveEnrichment(enrichment) {
  await save('enrichment', enrichment);
}
