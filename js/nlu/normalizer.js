// Normaliza lo que escribes para que el intérprete lo entienda:
// minúsculas, sin acentos, sin signos, y jerga común convertida a palabras estándar.
// «Ponme algo tranqui x fa, sin reguetón!!» → «ponme algo tranquilo por favor sin reggaeton»

const BEFORE_STRIP = [
  [/r\s*&\s*b/g, 'rnb'],
  [/hip[\s-]?hop/g, 'hip hop'],
  [/lo[\s-]?fi/g, 'lofi'],
  [/k[\s-]?pop/g, 'kpop'],
  [/j[\s-]?pop/g, 'jpop'],
  [/(\d+)\s*min\b/g, '$1 minutos'],
];

// Jerga y abreviaturas (ya sin acentos). Solo palabras completas.
const SLANG = {
  tranqui: 'tranquilo',
  tranquis: 'tranquilas',
  pa: 'para',
  q: 'que',
  k: 'que',
  xq: 'porque',
  pq: 'porque',
  x: 'por',
  xfa: 'por favor',
  porfa: 'por favor',
  plis: 'por favor',
  pls: 'por favor',
  rolas: 'canciones',
  rola: 'cancion',
  rolitas: 'canciones',
  cancioncitas: 'canciones',
  musiquita: 'musica',
  regueton: 'reggaeton',
  reguetón: 'reggaeton',
  reggeaton: 'reggaeton',
  reggaetón: 'reggaeton',
  reggueton: 'reggaeton',
  perreito: 'perreo',
  electronico: 'electronica',
  tecno: 'techno',
  cumbiones: 'cumbias',
  sorprendeme: 'sorprendeme',
  bn: 'bien',
  tmb: 'tambien',
  tb: 'tambien',
  nmms: '',
  wey: '',
  we: '',
  bro: '',
  plox: 'por favor',
};

export function stripAccents(text) {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** @returns {{ text: string, tokens: string[], original: string }} */
export function normalize(input) {
  const original = String(input ?? '').trim();
  let text = stripAccents(original.toLowerCase());
  for (const [pattern, replacement] of BEFORE_STRIP) text = text.replace(pattern, replacement);
  text = text
    .replace(/[¿?¡!.,;:()"“”«»'’…]+/g, ' ')
    .replace(/[^a-z0-9ñ\s-]/g, ' ')
    .replace(/\s-\s|^-|-$/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const tokens = text.split(' ').map((t) => (t in SLANG ? SLANG[t] : t)).filter(Boolean);
  return { text: tokens.join(' '), tokens, original };
}

/** Coincidencia de frase completa dentro del texto normalizado. */
export function hasPhrase(text, phrase) {
  return new RegExp(`(^| )${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( |$)`).test(text);
}

/** Posición (en caracteres) de una frase completa, o -1. */
export function findPhrase(text, phrase) {
  const match = new RegExp(`(^| )(${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})( |$)`).exec(text);
  return match ? match.index + match[1].length : -1;
}
