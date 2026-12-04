// Taxonomía musical propia. MusicBrainz devuelve géneros finos («indie pop»,
// «trap latino», «neo soul»); el DJ los agrupa en familias para comparar gustos,
// medir diversidad y entender pedidos como «algo de rock pero no metal».
//
// Una etiqueta puede pertenecer a varias familias («electropop» → pop y electrónica).
// Las familias son géneros, nunca estados de ánimo: el mood vive en moods.js.

export const FAMILIES = Object.freeze({
  pop: { label: 'pop', keywords: ['pop', 'synthpop', 'electropop', 'dance-pop', 'teen pop', 'power pop', 'bubblegum'] },
  rock: { label: 'rock', keywords: ['rock', 'grunge', 'shoegaze', 'britpop', 'post-punk', 'new wave', 'garage', 'psychedelic', 'stoner'] },
  indie: { label: 'indie / alternativo', keywords: ['indie', 'alternative', 'alt', 'bedroom pop', 'dream pop', 'jangle pop'] },
  hiphop: { label: 'hip hop / rap', keywords: ['hip hop', 'hip-hop', 'rap', 'trap', 'boom bap', 'drill', 'grime', 'conscious hip hop'] },
  rnb: { label: 'r&b / soul', keywords: ['r&b', 'rnb', 'soul', 'neo soul', 'funk', 'motown', 'quiet storm', 'contemporary r&b'] },
  electronic: { label: 'electrónica', keywords: ['electronic', 'electronica', 'house', 'techno', 'edm', 'trance', 'dubstep', 'drum and bass', 'idm', 'synthwave', 'chillwave', 'electro', 'electropop', 'synthpop', 'garage house', 'uk garage', 'breakbeat'] },
  urbano: { label: 'urbano latino', keywords: ['reggaeton', 'reggaetón', 'latin trap', 'trap latino', 'dembow', 'urbano', 'perreo'] },
  latin: { label: 'latino', keywords: ['latin', 'salsa', 'bachata', 'cumbia', 'merengue', 'bolero', 'regional mexican', 'regional mexicano', 'mariachi', 'banda', 'norteño', 'corridos', 'ranchera', 'tango', 'bossa nova', 'mpb', 'rock en español', 'latin pop'] },
  metal: { label: 'metal', keywords: ['metal', 'metalcore', 'deathcore', 'thrash', 'doom', 'djent'] },
  punk: { label: 'punk', keywords: ['punk', 'hardcore', 'emo', 'pop punk', 'ska punk'] },
  folk: { label: 'folk / acústico', keywords: ['folk', 'singer-songwriter', 'acoustic', 'americana', 'indie folk', 'cantautor'] },
  jazz: { label: 'jazz', keywords: ['jazz', 'bebop', 'swing', 'fusion', 'smooth jazz', 'bossa'] },
  classical: { label: 'clásica', keywords: ['classical', 'baroque', 'romantic era', 'opera', 'orchestral', 'chamber music', 'contemporary classical', 'piano'] },
  country: { label: 'country', keywords: ['country', 'bluegrass', 'honky tonk'] },
  blues: { label: 'blues', keywords: ['blues'] },
  ambient: { label: 'ambient / lo-fi', keywords: ['ambient', 'lo-fi', 'lofi', 'chillhop', 'downtempo', 'new age', 'drone', 'trip hop'] },
  asianpop: { label: 'k-pop / j-pop', keywords: ['k-pop', 'kpop', 'j-pop', 'jpop', 'j-rock', 'c-pop', 'city pop', 'anime'] },
  soundtrack: { label: 'bandas sonoras', keywords: ['soundtrack', 'score', 'video game music', 'musical'] },
  reggae: { label: 'reggae', keywords: ['reggae', 'dancehall', 'dub', 'ska'] },
});

// Etiquetas que en MusicBrainz no son géneros (años, países, idiomas, adjetivos).
const NOISE = /^(\d{2,4}s?|\d{4}|male vocalists?|female vocalists?|seen live|favorites?|american|british|canadian|mexican|spanish|english|usa|uk|uk\b.*|spanish-language|english-language|vocal|instrumental)$/i;

export function normalizeGenre(name) {
  return String(name ?? '').toLowerCase().normalize('NFC').replace(/\s+/g, ' ').trim();
}

export function isNoiseTag(name) {
  return NOISE.test(normalizeGenre(name));
}

const cache = new Map();
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Coincidencia por palabra completa: «emo» no debe encajar en «demo».
function matchesWord(genre, keyword) {
  return new RegExp(`(^|[\\s/-])${escape(keyword)}($|[\\s/-])`).test(genre);
}

/** @returns {string[]} familias a las que pertenece una etiqueta (puede ser vacía). */
export function familiesOf(genre) {
  const g = normalizeGenre(genre);
  if (cache.has(g)) return cache.get(g);
  const found = [];
  for (const [family, { keywords }] of Object.entries(FAMILIES)) {
    if (keywords.some((k) => matchesWord(g, k))) found.push(family);
  }
  cache.set(g, found);
  return found;
}

export function familyLabel(family) {
  return FAMILIES[family]?.label ?? family;
}

/** Similitud 0–1 entre dos familias (para transiciones y vecinos de género). */
const NEIGHBORS = {
  pop: ['indie', 'rnb', 'electronic', 'asianpop', 'latin'],
  rock: ['indie', 'punk', 'metal', 'blues', 'folk'],
  indie: ['rock', 'pop', 'folk', 'electronic'],
  hiphop: ['rnb', 'urbano', 'electronic'],
  rnb: ['hiphop', 'pop', 'jazz'],
  electronic: ['pop', 'ambient', 'hiphop', 'indie'],
  urbano: ['latin', 'hiphop', 'reggae'],
  latin: ['urbano', 'pop', 'folk'],
  metal: ['rock', 'punk'],
  punk: ['rock', 'metal', 'indie'],
  folk: ['indie', 'country', 'rock'],
  jazz: ['blues', 'rnb', 'classical'],
  classical: ['soundtrack', 'jazz', 'ambient'],
  country: ['folk', 'rock', 'blues'],
  blues: ['jazz', 'rock', 'country'],
  ambient: ['electronic', 'classical', 'soundtrack'],
  asianpop: ['pop', 'electronic'],
  soundtrack: ['classical', 'ambient'],
  reggae: ['urbano', 'latin'],
};

export function familySimilarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (NEIGHBORS[a]?.includes(b) || NEIGHBORS[b]?.includes(a)) return 0.5;
  return 0;
}
