// Utilidades de texto compartidas.

/** Nombre simplificado para comparar artistas: sin acentos, sin «the», solo letras y números. */
export const simplifyName = (name) => String(name ?? '')
  .toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/^the\s+/, '')
  .replace(/[^a-z0-9]+/g, '');

/** Distancia de edición (Levenshtein) entre dos textos. */
export function editDistance(a, b) {
  const x = String(a);
  const y = String(b);
  const prev = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i += 1) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= y.length; j += 1) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (x[i - 1] === y[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[y.length];
}

/** Parecido 0–1 entre dos nombres de artista (1 = iguales tras simplificar). */
export function nameSimilarity(a, b) {
  const x = simplifyName(a);
  const y = simplifyName(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  // «Banda MS» frente a «Banda MS de Sergio Lizárraga»: el nombre completo es el corto + «de …», «y su …».
  // («Despacito» frente a «Despacito Kids Band» no cuenta: es otro artista.)
  const words = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9&]+/).filter(Boolean);
  const [sw, lw] = words(a).length <= words(b).length ? [words(a), words(b)] : [words(b), words(a)];
  if (sw.length && sw.join('').length >= 5 && sw.every((w, i) => lw[i] === w) && ['de', 'del', 'y', 'con', '&', 'feat'].includes(lw[sw.length])) return 0.86;
  return 1 - editDistance(x, y) / Math.max(x.length, y.length);
}

/** Título de canción sin «- Remastered», «(En Vivo)», «feat.»… para compararlo. */
export function songTitleSimilarity(a, b) {
  const clean = (t) => String(t ?? '').split(/ - |\(|\[| feat\.| ft\./i)[0];
  const x = simplifyName(clean(a));
  const y = simplifyName(clean(b));
  if (!x || !y) return 0;
  if (x === y) return 1;
  return 1 - editDistance(x, y) / Math.max(x.length, y.length);
}
