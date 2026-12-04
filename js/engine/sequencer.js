// Ordena la selección para que la sesión tenga sentido: sin pasar de una
// acústica tranquila a una electrónica a tope. Busca, canción a canción, la
// siguiente con menor «costo de transición» (energía, ánimo, tempo y género).

import { familySimilarity } from '../music/taxonomy.js';

/**
 * Revuelve sin bloques: orden al azar, pero sin tres seguidas del mismo artista
 * mientras queden otras. «José José y Los Vaguens revueltos» → JJ, LV, LV, JJ, LV, JJ…
 * @param {object[]} tracks
 * @param {() => number} [rand]
 */
export function mixShuffle(tracks, rand = Math.random) {
  const artistOf = (t) => t?.artistIds?.[0] ?? t?.artist;
  // Canciones de cada artista, ya revueltas.
  const groups = new Map();
  for (const t of [...tracks].sort(() => rand() - 0.5)) {
    const a = artistOf(t);
    if (!groups.has(a)) groups.set(a, []);
    groups.get(a).push(t);
  }
  const out = [];
  while (out.length < tracks.length) {
    const last = artistOf(out.at(-1));
    const runOfTwo = out.length >= 2 && artistOf(out.at(-2)) === last;
    let options = [...groups.entries()].filter(([, list]) => list.length);
    // Si a un artista le quedan tantas que después no se podrían repartir, le toca a él.
    const remaining = tracks.length - out.length;
    const [topArtist, topList] = options.reduce((m, o) => (o[1].length > m[1].length ? o : m));
    const mustTop = topList.length > 2 * (remaining - topList.length) && !(runOfTwo && topArtist === last);
    if (mustTop) options = [[topArtist, topList]];
    // Nunca tres seguidas del mismo mientras haya otro; dos seguidas, a veces.
    else if (last != null && options.length > 1 && (runOfTwo || rand() < 0.45)) options = options.filter(([a]) => a !== last);
    // Al azar, pero pesa más quien tiene más canciones pendientes: así no se amontonan al final.
    const weights = options.map(([, list]) => list.length ** 2);
    let r = rand() * weights.reduce((a, b) => a + b, 0);
    let chosen = options[0];
    for (let i = 0; i < options.length; i += 1) { r -= weights[i]; if (r <= 0) { chosen = options[i]; break; } }
    out.push(chosen[1].shift());
  }
  return out;
}

/** Por artista, en el orden en que los pediste («primero José José y luego Los Bukis»). */
export function groupByArtistOrder(tracks, artistIds) {
  const order = [...artistIds];
  const rank = (t) => {
    const i = order.findIndex((id) => t.artistIds?.includes(id));
    return i < 0 ? order.length : i;
  };
  return [...tracks].map((t, i) => ({ t, i })).sort((a, b) => rank(a.t) - rank(b.t) || a.i - b.i).map(({ t }) => t);
}

export function transitionCost(a, b) {
  const fa = a.features ?? {};
  const fb = b.features ?? {};
  const dE = fa.energy != null && fb.energy != null ? Math.abs(fa.energy - fb.energy) : 0.2;
  const dV = fa.valence != null && fb.valence != null ? Math.abs(fa.valence - fb.valence) : 0.15;
  const dT = fa.tempo && fb.tempo ? Math.min(1, Math.abs(fa.tempo - fb.tempo) / 80) : 0.15;
  let famSim = 0;
  for (const x of a.families ?? []) for (const y of b.families ?? []) famSim = Math.max(famSim, familySimilarity(x.family, y.family));
  if (!(a.families?.length && b.families?.length)) famSim = 0.5;
  return dE + 0.5 * dV + 0.5 * dT + 0.6 * (1 - famSim);
}

/**
 * @param {object[]} tracks  selección (con .features, .families y .score)
 * @param {{ start?: object, weight?: number }} [options]  start: la canción que suena ahora (para empalmar)
 * @returns {{ ordered: object[], maxJump: number }}
 */
export function sequence(tracks, { start = null, weight = 0.7 } = {}) {
  if (tracks.length <= 2) return { ordered: [...tracks], maxJump: 0 };
  const rest = [...tracks];
  const ordered = [];

  // Primera: la que mejor empalma con lo que suena; si no suena nada, la mejor
  // puntuada entre las conocidas (abrir con algo familiar engancha).
  let current;
  if (start) {
    rest.sort((a, b) => transitionCost(start, a) - transitionCost(start, b));
    current = rest.shift();
  } else {
    const known = rest.filter((t) => t.noveltyValue === 0);
    const opener = (known.length ? known : rest).sort((a, b) => b.score.total - a.score.total)[0];
    current = rest.splice(rest.indexOf(opener), 1)[0];
  }
  ordered.push(current);

  let maxJump = 0;
  while (rest.length) {
    let best = 0;
    let bestValue = Infinity;
    rest.forEach((t, i) => {
      // Equilibrio entre empalmar bien y no dejar lo mejor para el final.
      const value = weight * transitionCost(current, t) - 0.3 * t.score.total;
      if (value < bestValue) { bestValue = value; best = i; }
    });
    const next = rest.splice(best, 1)[0];
    maxJump = Math.max(maxJump, transitionCost(current, next));
    ordered.push(next);
    current = next;
  }
  return { ordered, maxJump: Math.round(maxJump * 100) / 100 };
}
