// Rasgos de una canción: medidos (ReccoBeats) si existen; si no, estimados por género.
// El perfil y el motor piden rasgos siempre por aquí.

import { audioFeatures } from '../../services/reccobeats.js';
import { estimateFromFamilies } from './heuristic-features.js';
import { createLogger } from '../../core/logger.js';

const log = createLogger('features');

/**
 * Pide a ReccoBeats los rasgos que falten. Nunca lanza: si el servicio falla
 * o el modo ahorro lo bloquea, devuelve lo que ya se tenía.
 * @param {string[]} trackIds
 * @param {Record<string, object>} known  rasgos ya guardados (se amplía en el sitio)
 */
export async function fetchMissingFeatures(trackIds, known) {
  const missing = trackIds.filter((id) => !(id in known));
  if (!missing.length) return known;
  try {
    const found = await audioFeatures(missing);
    for (const [id, features] of found) known[id] = { ...features, source: 'medido' };
  } catch (error) {
    log.info(`Rasgos externos no disponibles ahora (${error.code ?? error.message})`);
  }
  return known;
}

/**
 * @param {string} trackId
 * @param {Record<string, object>} measured   rasgos de ReccoBeats por canción
 * @param {{family:string, weight:number}[]} families  familias de sus artistas
 */
export function featuresFor(trackId, measured, families) {
  return measured[trackId] ?? estimateFromFamilies(families);
}
