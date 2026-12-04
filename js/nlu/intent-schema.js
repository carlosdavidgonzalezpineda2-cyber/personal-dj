// Forma de una intención: lo que el DJ entendió de un mensaje.
// Los rangos son { min?, max? } en escala 0–1 (tempo en BPM). null = sin preferencia.

export function emptyIntent() {
  return {
    operacion: 'nueva',            // nueva | modificar | comando | consulta | aclarar
    comando: null,                 // next, pause, like, profile, modeAhorro, ...
    generosIncluidos: [],          // [{ family, query, label }]
    generosExcluidos: [],          // [{ family, query, label }]
    artistasReferencia: [],        // [{ name, id?, relacion: 'exacto' | 'similar', grupo? }]
    artistasExcluidos: [],         // [{ name, id? }]
    cancionesPedidas: [],          // [{ titulo, artista?, alternativa? }] («la canción X»)
    moods: [],                     // ['relajado', 'melancolico', ...]
    contexto: null,                // 'estudio', 'ejercicio', ...
    epoca: null,                   // { from: 1980, to: 1989 }
    orden: null,                   // aleatorio (revuelta, sin bloques) | secuencial (por artista)
    energia: null,
    valencia: null,
    bailabilidad: null,
    acustica: null,
    tempo: null,
    instrumental: false,
    novedad: null,                 // 0 = solo conocida … 1 = solo nueva
    preferencia: null,             // conocida | desconocida | mixta
    sorpresa: false,
    modo: null,                    // ahorro | buscador (si el mensaje pide cambiarlo)
    cantidad: null,                // número de canciones
    duracionMin: null,
    evitarRepetidas: false,
    continuidad: 'suave',
    deltas: {},                    // cambios relativos: { energy: -0.2, ... }
    confianza: 0,
    reconocido: [],                // trozos entendidos, para explicar la respuesta
    texto: '',
  };
}

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** Intersección de rangos: «tranquilo» + «para estudiar» → el más estrecho. */
export function mergeRange(a, b, hi = 1) {
  if (!a) return b ? { ...b } : null;
  if (!b) return { ...a };
  const min = Math.max(a.min ?? 0, b.min ?? 0);
  const max = Math.min(a.max ?? hi, b.max ?? hi);
  // Si se contradicen («tranquilo» y «para fiesta»), gana el último pedido.
  if (min > max) return { ...b };
  const out = {};
  if (a.min != null || b.min != null) out.min = min;
  if (a.max != null || b.max != null) out.max = max;
  return out;
}

/** Desplaza un rango («más tranquilo» = -0.2). Sin rango previo, crea uno alrededor del perfil. */
export function shiftRange(range, delta, center = 0.5, hi = 1) {
  const base = range ?? { min: clamp(center - 0.2, 0, hi), max: clamp(center + 0.2, 0, hi) };
  const scaled = delta * hi;
  const min = base.min != null ? clamp(base.min + scaled, 0, hi) : (scaled < 0 ? undefined : clamp(center + scaled - 0.2, 0, hi));
  const max = base.max != null ? clamp(base.max + scaled, 0, hi) : (scaled > 0 ? undefined : clamp(center + scaled + 0.2, 0, hi));
  const out = {};
  if (min != null) out.min = Math.round(min * 100) / 100;
  if (max != null) out.max = Math.round(max * 100) / 100;
  if (out.min != null && out.max != null && out.min > out.max) out.min = out.max;
  return out;
}

export function describeRange(range, words) {
  if (!range) return null;
  const mid = ((range.min ?? 0) + (range.max ?? 1)) / 2;
  if (range.max != null && range.max <= 0.45) return words.low;
  if (range.min != null && range.min >= 0.6) return words.high;
  if (mid > 0.4 && mid < 0.7) return words.mid;
  return null;
}
