// Frases del DJ. Cortas, en español de México, explicando qué entendió y por qué eligió.

import { describeRange } from './intent-schema.js';
import { familyLabel } from '../music/taxonomy.js';

const pick = (list, seed = Date.now()) => list[Math.abs(Math.floor(seed)) % list.length];

export const ACK = ['Va.', 'Sale.', 'Órale, va.', 'Listo.', 'Hecho.', 'Ahí te va.'];

const ENERGY = { low: 'tranquilo', mid: 'con energía media', high: 'con energía' };
const VALENCE = { low: 'melancólico', mid: 'ni alegre ni triste', high: 'alegre' };

const CONTEXT_LABEL = {
  estudio: 'para estudiar',
  noche_manejando: 'para manejar de noche',
  manejar: 'para manejar',
  noche: 'de noche',
  ejercicio: 'para hacer ejercicio',
  dormir: 'para dormir',
  fiesta: 'de fiesta',
  casa: 'para hacer cosas en casa',
  manana: 'para la mañana',
  lluvia: 'para un día de lluvia',
  trayecto: 'para el camino',
  cena: 'para la cena',
  calma: 'para relajarte',
};

// Etiquetas con acentos para mostrar (el intérprete trabaja sin acentos).
const PRETTY = {
  reggaeton: 'reggaetón', electronica: 'electrónica', electronic: 'electrónica', clasica: 'clásica', 'musica clasica': 'música clásica',
  classical: 'clásica', norteno: 'norteño', rnb: 'R&B', 'r&b': 'R&B', 'hip hop': 'hip hop', kpop: 'k-pop', lofi: 'lo-fi', 'lo-fi': 'lo-fi',
  'musica urbana': 'música urbana', 'regional mexicano': 'regional mexicano', 'rock en espanol': 'rock en español', 'musica latina': 'música latina',
};
export const prettyGenre = (g) => PRETTY[g?.label] ?? PRETTY[g?.query] ?? g?.label ?? g?.query ?? '';

const joinWords = (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items.at(-1)}`);

/** «indie melancólico, con energía media, sin reggaetón» */
export function describeSession(s) {
  const parts = [];
  const exact = s.artistasReferencia.filter((a) => a.relacion !== 'similar');
  const similar = s.artistasReferencia.filter((a) => a.relacion === 'similar');
  if (exact.length) parts.push(`música de ${joinWords(exact.map((a) => a.name))}`);
  if (similar.length) parts.push(`en la onda de ${joinWords(similar.map((a) => a.name))}`);
  if (s.epoca) parts.push(`de los ${String(s.epoca.from).slice(2)}`);
  if (s.generosIncluidos.length) parts.push(joinWords(s.generosIncluidos.map(prettyGenre)));
  const energy = describeRange(s.energia, ENERGY);
  const mood = describeRange(s.valencia, VALENCE);
  if (mood) parts.push(mood);
  if (energy) parts.push(energy);
  if (s.contexto) parts.push(CONTEXT_LABEL[s.contexto] ?? s.contexto);
  if (s.tempo?.min && !s.tempo?.max) parts.push('sin ser lento');
  if (s.generosExcluidos.length) parts.push(`sin ${joinWords(s.generosExcluidos.map(prettyGenre))}`);
  if (s.artistasExcluidos.length) parts.push(`sin ${joinWords(s.artistasExcluidos.map((a) => a.name))}`);
  if (s.novedad != null && s.novedad >= 0.7) parts.push('con mucho descubrimiento');
  else if (s.novedad != null && s.novedad <= 0.15) parts.push(exact.length ? 'las que más escuchas' : 'solo cosas que conoces');
  if (s.orden === 'aleatorio') parts.push('revueltas');
  else if (s.orden === 'secuencial' && exact.length > 1) parts.push(`primero ${joinWords(exact.map((a) => a.name)).replace(/ y ([^,]*)$/, ' y luego $1')}`);
  return parts.join(', ');
}

export function sessionIntro(session, { modified, newArtists, knownCount, total, mode, exact = false }) {
  const what = describeSession(session) || 'algo a tu medida';
  const lines = [];
  lines.push(modified ? `${pick(ACK)} Ajusto: ${what}.` : `${pick(ACK)} ${capitalize(what)}.`);
  const mix = [];
  if (knownCount) mix.push(`${knownCount} que ya conoces`);
  if (newArtists.length) mix.push(`${newArtists.length === 1 ? 'un artista nuevo' : `${newArtists.length} artistas nuevos`} (${joinWords(newArtists.slice(0, 3))})`);
  if (exact) lines.push(`Son ${total} canciones.`);
  else if (mix.length) lines.push(`Son ${total} canciones: ${joinWords(mix)}.`);
  if (mode === 'ahorro') lines.push('Modo SOLO DESCARGADAS: solo uso tus playlists marcadas, sin buscar nada nuevo.');
  return lines;
}

export const capitalize = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export function familyNames(families) {
  return joinWords(families.map(familyLabel));
}

export const HELP = [
  'Pídeme música como a un amigo. Por ejemplo:',
  '«Pon música de José José y Los Bukis», «algo como Tyler, The Creator pero más tranquilo», «pop para estudiar sin reggaetón», «sorpréndeme», «música para correr».',
  'Mientras suena: «más tranquilo», «menos triste», «otra parecida a esta», «más de este artista», «siguiente», «repite», «me gusta», «esta no», «no repitas».',
  'Canciones: «pon la canción Payaso de Rodeo» o «pon Despacito».',
  'Listas: «40 canciones de José José y Los Bukis en aleatorio» (hasta 100).',
  'Modos: «tengo pocos datos» (solo descargadas) y «ya tengo wifi» (buscar música nueva).',
  'También: «¿qué sabes de mí?», «mis descargadas», «guarda esta sesión», «ajustes».',
];
