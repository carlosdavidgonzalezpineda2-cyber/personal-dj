// Intérprete: convierte un mensaje en una intención (ver intent-schema.js).
// Funciona por reglas y vocabulario en español, sin red ni modelos externos.
// interpret(texto, { knownArtists, hasSession }) → intención
//
// Puerto para el futuro: si algún día se conecta un modelo de IA, basta con
// sustituir interpret() por uno que devuelva la misma estructura.

import { normalize, hasPhrase, findPhrase } from './normalizer.js';
import * as L from './lexicon.es.js';
import { emptyIntent, mergeRange } from './intent-schema.js';
import { simplifyName } from '../core/text.js';

const byLength = (list) => [...list].sort((a, b) => b.length - a.length);
const EXCLUDE_MARKERS = byLength(L.EXCLUDE_MARKERS);
const REFERENCE_MARKERS = byLength(L.REFERENCE_MARKERS);

const GENRE_PATTERNS = L.GENRES.flatMap((g) => g.patterns.map((p) => ({ p, g }))).sort((a, b) => b.p.length - a.p.length);

function applySet(intent, set) {
  if (set.energy) intent.energia = mergeRange(intent.energia, set.energy);
  if (set.valence) intent.valencia = mergeRange(intent.valencia, set.valence);
  if (set.danceability) intent.bailabilidad = mergeRange(intent.bailabilidad, set.danceability);
  if (set.acousticness) intent.acustica = mergeRange(intent.acustica, set.acousticness);
  if (set.tempo) intent.tempo = mergeRange(intent.tempo, set.tempo, 250);
  if (set.instrumental) intent.instrumental = true;
  if (set.novelty != null && intent.novedad == null) intent.novedad = set.novelty;
  if (set.continuity) intent.continuidad = set.continuity;
}

/** Busca géneros en el texto; devuelve [{ g, start, end, p }] sin solaparse. */
function findGenres(text) {
  const found = [];
  const taken = [];
  for (const { p, g } of GENRE_PATTERNS) {
    let from = 0;
    while (from < text.length) {
      const re = new RegExp(`(^| )${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( |$)`, 'g');
      re.lastIndex = from;
      const m = re.exec(text);
      if (!m) break;
      const start = m.index + m[1].length;
      const end = start + p.length;
      if (!taken.some(([s, e]) => start < e && end > s)) {
        found.push({ g, p, start, end });
        taken.push([start, end]);
      }
      from = end;
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

/** ¿Hay una marca de exclusión justo antes de la posición? («sin reggaeton», «nada de electronica») */
function excludedAt(text, start) {
  const before = text.slice(0, start).trim().split(' ').slice(-4).join(' ');
  return EXCLUDE_MARKERS.some((m) => new RegExp(`(^| )${m}( (el|la|los|las|nada de|de))?$`).test(before));
}

/** Artistas conocidos (de tu perfil) mencionados por nombre. */
function findKnownArtists(text, knownArtists) {
  const simple = ` ${text} `;
  const hits = [];
  for (const artist of knownArtists ?? []) {
    const name = normalize(artist.name).text;
    if (name.length < 3) continue;
    const at = simple.indexOf(` ${name} `);
    if (at >= 0) hits.push({ artist, start: at, end: at + name.length });
  }
  // Si dos nombres se solapan, gana el más largo («Tyler, The Creator» frente a «Tyler»).
  return hits
    .sort((a, b) => (b.end - b.start) - (a.end - a.start))
    .filter((h, i, all) => !all.slice(0, i).some((o) => h.start < o.end && h.end > o.start));
}

const SIMILAR_SET = new Set(L.SIMILAR_MARKERS);

/** Palabras de un nombre o lista de nombres a partir de una posición, hasta una palabra de corte. */
function collectNames(words) {
  const out = [];
  for (const w of words) {
    if (L.STOP_WORDS.has(w) || out.length >= 10) break;
    out.push(w);
  }
  while (out.length && L.LIST_JOINERS.has(out.at(-1))) out.pop();
  return out.join(' ');
}

/** Texto después de «de», «como», «parecido a»… con su relación: exacto o similar. */
function referencePhrases(text) {
  const phrases = [];
  for (const marker of REFERENCE_MARKERS) {
    const re = new RegExp(`(^| )${marker} `, 'g');
    let m;
    while ((m = re.exec(text))) {
      const start = m.index + m[0].length;
      const phrase = collectNames(text.slice(start).split(' '));
      if (phrase) phrases.push({ phrase, start, relation: SIMILAR_SET.has(marker) ? 'similar' : 'exacto' });
    }
  }
  // Si dos marcadores capturan lo mismo («pon música de X» y «música de X»), se queda uno.
  return phrases.filter((p, i) => phrases.findIndex((q) => q.start === p.start) === i);
}

/** ¿Es vocabulario musical y no un nombre? («los 80», «algo tranquilo», «lo de siempre») */
function isVocabulary(phrase) {
  return Boolean(findGenres(phrase).length)
    || L.MOODS.some((m) => m.patterns.some((p) => hasPhrase(phrase, p)))
    || L.CONTEXTS.some((c) => c.patterns.some((p) => hasPhrase(phrase, p)))
    || L.ERAS.some((e) => e.patterns.some((p) => hasPhrase(phrase, p)))
    || [...L.DISCOVER, ...L.KNOWN, ...L.SURPRISE].some((p) => hasPhrase(phrase, p))
    || /^(los |las )?\d{2,4}s?$/.test(phrase)
    || L.NOT_A_NAME.test(phrase);
}

/** «los vaguens y jose jose» → ['los vaguens', 'jose jose'] (se guarda también la frase entera). */
function splitNames(phrase) {
  return phrase.split(/ (?:y|e) /).map((p) => p.trim()).filter(Boolean);
}

const titleCase = (s) => s.replace(/\b\p{L}/gu, (c) => c.toUpperCase());

/**
 * @param {string} input
 * @param {{ knownArtists?: {id:string,name:string}[], hasSession?: boolean }} [context]
 */
export function interpret(input, { knownArtists = [], hasSession = false } = {}) {
  const intent = emptyIntent();
  const { text, original } = normalize(input);
  intent.texto = original;
  if (!text) { intent.operacion = 'aclarar'; return intent; }

  // 1. Cambio de modo (puede venir junto a un pedido: «ya tengo wifi, busca música nueva»).
  if (L.MODE_AHORRO.some((p) => hasPhrase(text, p))) { intent.modo = 'ahorro'; intent.reconocido.push('modo ahorro'); }
  if (L.MODE_BUSCADOR.some((p) => hasPhrase(text, p))) { intent.modo = 'buscador'; intent.reconocido.push('modo buscador'); }

  // 2. Órdenes directas («siguiente», «me gusta», «qué sabes de mí»).
  for (const { command, regex } of L.COMMANDS) {
    if (regex.test(text)) {
      if (command === 'noRepeat') { intent.evitarRepetidas = true; intent.reconocido.push('sin repetir'); continue; }
      intent.operacion = 'comando';
      intent.comando = command;
      intent.confianza = 1;
      return intent;
    }
  }

  let signals = intent.modo ? 1 : 0;

  // 3. Géneros incluidos y excluidos.
  const genreHits = findGenres(text);
  for (const hit of genreHits) {
    const entry = { family: hit.g.family, query: hit.g.query, label: hit.p };
    if (excludedAt(text, hit.start)) {
      if (!intent.generosExcluidos.some((e) => e.query === entry.query)) intent.generosExcluidos.push(entry);
      intent.reconocido.push(`sin ${hit.p}`);
    } else if (!intent.generosIncluidos.some((e) => e.query === entry.query)) {
      intent.generosIncluidos.push(entry);
      intent.reconocido.push(hit.p);
    }
    signals += 1;
  }

  // 4. Artistas: primero los que ya están en tu perfil, luego frases tipo «como X».
  const takenRanges = genreHits.map((h) => [h.start, h.end]);
  for (const hit of findKnownArtists(text, knownArtists)) {
    const before = text.slice(0, hit.start).trim().split(' ').slice(-3).join(' ');
    const relation = L.SIMILAR_MARKERS.some((m) => new RegExp(`(^| )${m}$`).test(before)) ? 'similar' : 'exacto';
    const ref = { name: hit.artist.name, id: hit.artist.id, relacion: relation };
    if (excludedAt(text, hit.start)) intent.artistasExcluidos.push(ref);
    else intent.artistasReferencia.push(ref);
    takenRanges.push([hit.start, hit.end]);
    intent.reconocido.push(hit.artist.name);
    signals += 1;
  }
  const addReference = (name, relation, group, excluded) => {
    const target = excluded ? intent.artistasExcluidos : intent.artistasReferencia;
    const pretty = titleCase(name);
    if (target.some((a) => simplifyName(a.name) === simplifyName(pretty))) return;
    target.push({ name: pretty, relacion: relation, ...(group && group !== name ? { grupo: titleCase(group) } : {}) });
    intent.reconocido.push(pretty);
    signals += 1;
  };

  const phrases = referencePhrases(text);
  // «pon José José», «ponme Los Bukis»: un verbo de pedir seguido de un nombre, sin marcador.
  const verb = L.PLAY_VERB.exec(text);
  if (verb && !phrases.length) {
    const rest = collectNames(text.slice(verb[0].length).split(' '));
    if (rest) phrases.push({ phrase: rest, start: verb[0].length, relation: 'exacto' });
  }
  for (const { phrase, start, relation } of phrases) {
    const overlaps = takenRanges.some(([s, e]) => start < e && start + phrase.length > s);
    if (overlaps) continue;
    const names = splitNames(phrase).filter((n) => !isVocabulary(n));
    if (!names.length || isVocabulary(phrase) && names.length === 1 && names[0] === phrase) continue;
    const excluded = excludedAt(text, start);
    for (const name of names) addReference(name, relation, names.length > 1 ? phrase : null, excluded);
    takenRanges.push([start, start + phrase.length]);
  }

  // Épocas: «música de los 80», «rock noventero».
  for (const era of L.ERAS) {
    if (era.patterns.some((p) => hasPhrase(text, p))) {
      intent.epoca = { from: era.from, to: era.to };
      intent.reconocido.push(`años ${String(era.from).slice(2)}`);
      signals += 1;
      break;
    }
  }

  // 5. Mood, contexto y tempo. Mood y género son dimensiones distintas: se combinan.
  const hasMore = L.MORE.some((p) => hasPhrase(text, p));
  const hasLess = L.LESS.some((p) => hasPhrase(text, p));
  for (const mood of L.MOODS) {
    const at = mood.patterns.map((p) => findPhrase(text, p)).find((i) => i >= 0);
    if (at == null || at < 0) continue;
    if (excludedAt(text, at)) continue; // «sin tristeza» no pide tristeza
    intent.moods.push(mood.key);
    applySet(intent, mood.set);
    intent.reconocido.push(mood.label);
    signals += 1;
  }
  for (const ctx of L.CONTEXTS) {
    if (ctx.patterns.some((p) => hasPhrase(text, p))) {
      // «manejar de noche» ya incluye «de noche»: no se aplica dos veces.
      if (intent.contexto && ['noche', 'manejar'].includes(ctx.key) && intent.contexto === 'noche_manejando') continue;
      if (!intent.contexto) intent.contexto = ctx.key;
      applySet(intent, ctx.set);
      intent.reconocido.push(ctx.label);
      signals += 1;
    }
  }
  if (L.NOT_TOO_SLOW.test(text)) {
    intent.energia = mergeRange(intent.energia, { min: 0.45 });
    intent.tempo = mergeRange(intent.tempo, { min: 95 }, 250);
    intent.reconocido.push('sin ser lento');
    signals += 1;
  } else if (L.NOT_TOO_FAST.test(text)) {
    intent.energia = mergeRange(intent.energia, { max: 0.65 });
    intent.reconocido.push('sin ser intenso');
    signals += 1;
  } else {
    for (const t of L.TEMPO) {
      if (t.patterns.some((p) => hasPhrase(text, p)) && !(hasMore || hasLess)) {
        applySet(intent, t.set);
        intent.reconocido.push(t.key);
        signals += 1;
      }
    }
  }

  // 6. Novedad y sorpresa.
  if (L.DISCOVER.some((p) => hasPhrase(text, p))) { intent.novedad = 0.85; intent.preferencia = 'desconocida'; intent.reconocido.push('descubrir'); signals += 1; }
  if (L.KNOWN.some((p) => hasPhrase(text, p))) { intent.novedad = 0.1; intent.preferencia = 'conocida'; intent.reconocido.push('conocidas'); signals += 1; }
  if (L.SURPRISE.some((p) => hasPhrase(text, p))) { intent.sorpresa = true; intent.novedad ??= 0.6; intent.reconocido.push('sorpresa'); signals += 1; }

  // 7. Cantidad.
  const count = L.COUNT.exec(text);
  if (count) intent.cantidad = Math.min(50, Number(count[1]));
  const duration = L.DURATION.exec(text);
  if (duration) intent.duracionMin = duration[1] ? Number(duration[1]) : duration[2] === 'media' ? 30 : duration[3] ? Number(duration[3]) * 60 : 60;

  // 8. ¿Modifica la sesión actual? («pero más tranquilo», «menos triste», «sin reggaetón»)
  const startsAsModifier = L.MODIFY_STARTERS.some((p) => text === p || text.startsWith(`${p} `));
  if (hasSession && (hasMore || hasLess)) {
    for (const mod of L.MODIFIERS) {
      if (!mod.patterns.some((p) => hasPhrase(text, p))) continue;
      const sign = hasLess && !hasMore ? -1 : 1;
      for (const [k, v] of Object.entries(mod.delta)) intent.deltas[k] = (intent.deltas[k] ?? 0) + v * sign;
      signals += 1;
    }
  }
  const onlyAdjustments = !intent.generosIncluidos.length && !intent.artistasReferencia.length && !intent.contexto;
  if (hasSession && (Object.keys(intent.deltas).length || (startsAsModifier && onlyAdjustments) || (onlyAdjustments && (intent.generosExcluidos.length || intent.artistasExcluidos.length || intent.evitarRepetidas)))) {
    intent.operacion = 'modificar';
    // En una modificación, «más tranquilo» se expresa como delta, no como rango absoluto.
    if (Object.keys(intent.deltas).length) { intent.energia = null; intent.valencia = null; intent.bailabilidad = null; }
  }

  // 9. Confianza y preguntas.
  intent.confianza = Math.min(1, signals / 2);
  const askedForMusic = /\b(pon|ponme|reproduce|quiero|algo|musica|canciones|playlist|escuchar|toca|tocame)\b/.test(text);
  if (!signals && intent.operacion === 'nueva' && !intent.modo && !intent.evitarRepetidas) {
    intent.operacion = askedForMusic ? 'nueva' : 'aclarar';
    intent.confianza = askedForMusic ? 0.3 : 0;
  }
  // Un mensaje que solo cambia el modo («tengo pocos datos») es una orden, no un pedido de música.
  if (intent.modo && signals === 1 && intent.operacion === 'nueva') {
    intent.operacion = 'comando';
    intent.comando = intent.modo === 'ahorro' ? 'modeAhorro' : 'modeBuscador';
  }
  return intent;
}
