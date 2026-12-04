// Mantiene el hilo de la conversación musical.
// «Ponme indie» y luego «pero más tranquilo» → sigue siendo indie, con menos energía.
// La sesión es la intención acumulada que usa el motor.

import { emptyIntent, mergeRange, shiftRange } from './intent-schema.js';

const RANGE_KEYS = { energy: 'energia', valence: 'valencia', danceability: 'bailabilidad', acousticness: 'acustica' };

function uniqueBy(list, key) {
  const seen = new Set();
  return list.filter((item) => {
    const k = key(item);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * @param {object|null} session  intención acumulada actual (null si no hay sesión)
 * @param {object} intent        lo que se entendió del último mensaje
 * @param {object} [profile]     perfil (para centrar «más tranquilo» si no había rango)
 * @returns {object} nueva sesión
 */
export function mergeIntent(session, intent, profile = null) {
  if (intent.operacion !== 'modificar' || !session) {
    return { ...emptyIntent(), ...intent, operacion: 'nueva' };
  }

  const next = structuredClone(session);
  next.texto = intent.texto;
  next.operacion = 'modificar';
  next.reconocido = intent.reconocido;

  // Cambios relativos: «más tranquilo», «menos triste», «más cosas nuevas».
  for (const [feature, delta] of Object.entries(intent.deltas ?? {})) {
    if (feature === 'novelty') {
      next.novedad = Math.min(1, Math.max(0, (next.novedad ?? 0.35) + delta));
      continue;
    }
    const key = RANGE_KEYS[feature];
    if (!key) continue;
    const center = profile?.features?.[feature]?.mean ?? 0.5;
    next[key] = shiftRange(next[key], delta, center);
  }

  // Rangos absolutos nuevos se combinan con los de la sesión.
  for (const key of ['energia', 'valencia', 'bailabilidad', 'acustica']) {
    if (intent[key]) next[key] = mergeRange(next[key], intent[key]);
  }
  if (intent.tempo) next.tempo = mergeRange(next.tempo, intent.tempo, 250);

  // Géneros: los nuevos sustituyen; las exclusiones se acumulan.
  // «Agrégale reggaetón»: se suma a lo que había; si no, lo nuevo sustituye.
  if (intent.generosIncluidos.length) {
    next.generosIncluidos = intent.agregar ? uniqueBy([...next.generosIncluidos, ...intent.generosIncluidos], (g) => g.query) : intent.generosIncluidos;
  }
  next.generosExcluidos = uniqueBy([...next.generosExcluidos, ...intent.generosExcluidos], (g) => g.query);
  const excludedQueries = new Set(next.generosExcluidos.map((g) => g.query));
  next.generosIncluidos = next.generosIncluidos.filter((g) => !excludedQueries.has(g.query));

  if (intent.artistasReferencia.length) {
    next.artistasReferencia = intent.agregar
      ? uniqueBy([...next.artistasReferencia, ...intent.artistasReferencia], (a) => a.name.toLowerCase())
      : intent.artistasReferencia;
  }
  next.cancionesPedidas = intent.cancionesPedidas ?? [];
  next.artistasExcluidos = uniqueBy([...next.artistasExcluidos, ...intent.artistasExcluidos], (a) => a.name.toLowerCase());

  next.moods = [...new Set([...next.moods, ...intent.moods])];
  if (intent.contexto) next.contexto = intent.contexto;
  if (intent.epoca) next.epoca = intent.epoca;
  if (intent.orden) next.orden = intent.orden;
  if (intent.novedad != null) next.novedad = intent.novedad;
  if (intent.evitarRepetidas) next.evitarRepetidas = true;
  if (intent.cantidad) next.cantidad = intent.cantidad;
  return next;
}
