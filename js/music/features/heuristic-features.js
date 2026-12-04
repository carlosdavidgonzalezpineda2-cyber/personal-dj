// Estimación de rasgos de audio a partir de las familias de género.
// Se usa solo cuando ReccoBeats no conoce la canción. Son valores típicos de cada
// familia, no medidas: el resultado lleva source: 'estimado' para que el motor
// le dé menos peso que a un dato medido.

const PRIORS = {
  pop:        { energy: 0.65, valence: 0.55, danceability: 0.65, acousticness: 0.20, tempo: 118 },
  rock:       { energy: 0.75, valence: 0.45, danceability: 0.45, acousticness: 0.15, tempo: 125 },
  indie:      { energy: 0.55, valence: 0.40, danceability: 0.50, acousticness: 0.30, tempo: 118 },
  hiphop:     { energy: 0.65, valence: 0.45, danceability: 0.75, acousticness: 0.12, tempo: 100 },
  rnb:        { energy: 0.50, valence: 0.50, danceability: 0.65, acousticness: 0.25, tempo: 95 },
  electronic: { energy: 0.80, valence: 0.45, danceability: 0.70, acousticness: 0.05, tempo: 124 },
  urbano:     { energy: 0.75, valence: 0.65, danceability: 0.80, acousticness: 0.12, tempo: 95 },
  latin:      { energy: 0.70, valence: 0.70, danceability: 0.70, acousticness: 0.25, tempo: 110 },
  metal:      { energy: 0.92, valence: 0.30, danceability: 0.40, acousticness: 0.03, tempo: 130 },
  punk:       { energy: 0.90, valence: 0.45, danceability: 0.45, acousticness: 0.05, tempo: 160 },
  folk:       { energy: 0.35, valence: 0.45, danceability: 0.45, acousticness: 0.70, tempo: 110 },
  jazz:       { energy: 0.40, valence: 0.50, danceability: 0.55, acousticness: 0.60, tempo: 110 },
  classical:  { energy: 0.20, valence: 0.30, danceability: 0.25, acousticness: 0.95, tempo: 100 },
  country:    { energy: 0.60, valence: 0.55, danceability: 0.55, acousticness: 0.30, tempo: 115 },
  blues:      { energy: 0.50, valence: 0.45, danceability: 0.50, acousticness: 0.40, tempo: 105 },
  ambient:    { energy: 0.25, valence: 0.30, danceability: 0.35, acousticness: 0.60, tempo: 90 },
  asianpop:   { energy: 0.75, valence: 0.60, danceability: 0.70, acousticness: 0.15, tempo: 120 },
  soundtrack: { energy: 0.40, valence: 0.30, danceability: 0.30, acousticness: 0.50, tempo: 105 },
  reggae:     { energy: 0.55, valence: 0.70, danceability: 0.75, acousticness: 0.25, tempo: 90 },
};

export const FEATURE_KEYS = ['energy', 'valence', 'danceability', 'acousticness', 'tempo'];

/**
 * @param {{family:string, weight:number}[]} families  familias del artista con su peso
 * @returns {object|null} rasgos estimados o null si no hay familias conocidas
 */
export function estimateFromFamilies(families) {
  const known = (families ?? []).filter((f) => PRIORS[f.family] && f.weight > 0);
  const total = known.reduce((sum, f) => sum + f.weight, 0);
  if (!total) return null;
  const out = { source: 'estimado' };
  for (const key of FEATURE_KEYS) {
    out[key] = known.reduce((sum, f) => sum + PRIORS[f.family][key] * f.weight, 0) / total;
  }
  return out;
}
