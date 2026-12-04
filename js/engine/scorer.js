// Puntuación ponderada de cada candidata (fórmula del encargo):
//   Score = afinidad + contexto + energía + género + novedad − repetición − exclusión
// La transición entre canciones se resuelve después, en sequencer.js.
// Cada parte vale entre 0 y 1; los pesos (weights.js) deciden su importancia.

import { familySimilarity } from '../music/taxonomy.js';
import { simplifyName } from '../core/text.js';
import { familiesOfCandidate } from './features.js';

/** 1 dentro del rango; baja linealmente hasta 0 a una distancia de `tolerance` fuera de él. */
export function rangeFit(value, range, tolerance = 0.3) {
  if (!range || value == null) return null;
  const lo = range.min ?? -Infinity;
  const hi = range.max ?? Infinity;
  if (value >= lo && value <= hi) return 1;
  const distance = value < lo ? lo - value : value - hi;
  return Math.max(0, 1 - distance / tolerance);
}

const avg = (values) => {
  const v = values.filter((x) => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

// Un rasgo estimado es menos fiable: su ajuste se acerca a «neutro» (0.5).
const soften = (fit, estimated) => (fit == null ? null : estimated ? 0.5 + (fit - 0.5) * 0.6 : fit);

/**
 * @param {object} c    candidata con features ya calculados (c.features)
 * @param {object} ctx  { session, profile, weights, noveltyTarget, knownTracks:Set, knownArtists:Set,
 *                        playedSession:Set, played2h:Set, played24h:Set, echoArtistId }
 */
export function scoreCandidate(c, ctx) {
  const { session, profile, weights } = ctx;
  const f = c.features;
  const estimated = f?.source === 'estimado';
  const families = familiesOfCandidate(c, profile);

  // Afinidad: lo cerca que está de tus gustos.
  const artistAffinity = Math.max(0, ...(c.artistIds ?? []).map((id) => profile?.affinity?.artists?.[id] ?? 0));
  let afinidad = artistAffinity;
  if (!afinidad) {
    afinidad = c.origin === 'similar' || c.origin === 'reference' ? 0.25 + 0.5 * (c.refSimilarity ?? 0.5)
      : c.origin === 'suggested' ? 0.4
        : 0.2;
  }

  // Contexto: ánimo, bailabilidad, acústica y tempo pedidos.
  const contexto = avg([
    soften(rangeFit(f?.valence, session.valencia), estimated),
    soften(rangeFit(f?.danceability, session.bailabilidad), estimated),
    soften(rangeFit(f?.acousticness, session.acustica), estimated),
    soften(rangeFit(f?.tempo, session.tempo, 30), estimated),
    session.instrumental && f?.instrumentalness != null ? f.instrumentalness : null,
  ]) ?? 0.5;

  // Energía.
  const energia = soften(rangeFit(f?.energy, session.energia), estimated)
    ?? (f?.energy != null && profile?.features?.energy?.mean != null ? 1 - Math.abs(f.energy - profile.features.energy.mean) : 0.5);

  // Género: lo pedido o, si no se pidió, tus familias de siempre.
  let genero;
  if (session.generosIncluidos.length) {
    if (c.genreQuery && session.generosIncluidos.some((g) => g.query === c.genreQuery)) genero = 1;
    else if (!families.length) genero = 0.35;
    else {
      genero = 0;
      for (const { family, weight } of families) {
        for (const wanted of session.generosIncluidos) genero = Math.max(genero, familySimilarity(family, wanted.family) * Math.min(1, weight * 1.5));
      }
    }
  } else {
    const fam = profile?.affinity?.families ?? {};
    const top = Math.max(0.0001, ...Object.values(fam));
    genero = families.length
      ? Math.min(1, families.reduce((s, { family, weight }) => s + (fam[family] ?? 0) * weight, 0) / top)
      : 0.4;
  }

  // Novedad: qué tan nueva es frente a lo que se pidió.
  const trackKnown = ctx.knownTracks.has(c.id);
  const artistKnown = (c.artistIds ?? []).some((id) => ctx.knownArtists.has(id));
  const noveltyValue = trackKnown ? 0 : artistKnown ? 0.5 : 1;
  const novedad = 1 - Math.abs(noveltyValue - ctx.noveltyTarget);

  // Repetición.
  let repeticion = 0;
  if (ctx.playedSession.has(c.id)) repeticion = 1;
  else if (ctx.played2h.has(c.id)) repeticion = session.evitarRepetidas ? 1 : 0.7;
  else if (ctx.played24h.has(c.id)) repeticion = session.evitarRepetidas ? 0.6 : 0.3;
  if (ctx.echoArtistId && c.artistIds?.[0] === ctx.echoArtistId) repeticion = Math.min(1, repeticion + 0.4);

  // Exclusión.
  const exclusion = isExcluded(c, session, families) ? 1 : 0;

  const parts = { afinidad, contexto, energia, genero, novedad, repeticion, exclusion };
  const total = weights.afinidad * afinidad
    + weights.contexto * contexto
    + weights.energia * energia
    + weights.genero * genero
    + weights.novedad * novedad
    - weights.repeticion * repeticion
    - weights.exclusion * exclusion;
  return { total: Math.round(total * 1000) / 1000, parts, noveltyValue };
}

export function isExcluded(c, session, families) {
  const excludedFamilies = new Set(session.generosExcluidos.map((g) => g.family));
  if (c.genreQuery && session.generosExcluidos.some((g) => g.query === c.genreQuery)) return true;
  if ((families ?? []).some((f) => excludedFamilies.has(f.family) && f.weight >= 0.34)) return true;
  const excludedArtists = new Set(session.artistasExcluidos.map((a) => simplifyName(a.name)));
  const names = String(c.artist ?? '').split(',').map((n) => simplifyName(n));
  return names.some((n) => excludedArtists.has(n));
}
