// Intérprete: convierte un mensaje en una intención (ver intent-schema.js).
// Funciona por reglas y vocabulario en español, sin red ni modelos externos.
// interpret(texto, { knownArtists, hasSession }) → intención
//
// Puerto para el futuro: si algún día se conecta un modelo de IA, basta con
// sustituir interpret() por uno que devuelva la misma estructura.

import { normalize, hasPhrase, findPhrase } from './normalizer.js';
import * as L from './lexicon.es.js';
import { emptyIntent, mergeRange } from './intent-schema.js';
import { simplifyName, editDistance } from '../core/text.js';

const byLength = (list) => [...list].sort((a, b) => b.length - a.length);
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const EXCLUDE_MARKERS = byLength(L.EXCLUDE_MARKERS);
const SIMILAR_SET = new Set(L.SIMILAR_MARKERS);
const MARKERS = byLength([...L.EXACT_MARKERS, ...L.SIMILAR_MARKERS, ...L.EXCLUDE_NAME_MARKERS])
  .filter((m, i, all) => all.indexOf(m) === i)
  .map((m) => ({ m, relation: L.EXCLUDE_NAME_MARKERS.includes(m) ? 'excluir' : SIMILAR_SET.has(m) ? 'similar' : 'exacto' }));

const GENRE_PATTERNS = L.GENRES.flatMap((g) => g.patterns.map((p) => ({ p, g }))).sort((a, b) => b.p.length - a.p.length);

// Frases que describen música (no nombres): ánimo, contexto, época, tempo, novedad, adjetivos.
const DESCRIPTIVE = byLength([
  ...L.MOODS.flatMap((m) => m.patterns), ...L.CONTEXTS.flatMap((c) => c.patterns), ...L.ERAS.flatMap((e) => e.patterns),
  ...L.TEMPO.flatMap((t) => t.patterns), ...L.DISCOVER, ...L.KNOWN, ...L.SURPRISE, ...L.VOCAB_EXTRA, ...L.ORDER_SHUFFLE,
]);

// Palabras del vocabulario (una sola palabra, 6+ letras) para corregir faltas de ortografía.
const VOCAB_WORDS = [...new Set([...GENRE_PATTERNS.map((x) => x.p), ...DESCRIPTIVE].filter((p) => !p.includes(' ') && p.length >= 6))];
const PROTECTING = new Set(['a', 'de', 'como', 'tipo', 'onda', 'estilo', 'pon', 'ponme', 'reproduce', 'toca', 'tocame', 'escuchar', 'oir', 'y', 'e', 'menos', 'sin', 'puro', 'puras']);

/** «tranqilo» → «tranquilo», «elecktronica» → «electronica». No toca palabras que siguen a «de», «a», «pon»… (pueden ser nombres). */
function fixTypos(text) {
  const words = text.split(' ');
  return words.map((w, i) => {
    if (w.length < 6 || /\d/.test(w) || VOCAB_WORDS.includes(w) || PROTECTING.has(words[i - 1])) return w;
    const limit = w.length >= 9 ? 2 : 1;
    let best = null;
    for (const v of VOCAB_WORDS) {
      if (Math.abs(v.length - w.length) > limit) continue;
      const d = editDistance(w, v);
      if (d <= limit && (!best || d < best.d)) best = { v, d };
    }
    return best ? best.v : w;
  }).join(' ');
}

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
    const re = new RegExp(`(^| )${escape(p)}(?= |$)`, 'g');
    let m;
    while ((m = re.exec(text))) {
      const start = m.index + m[1].length;
      const end = start + p.length;
      if (!taken.some(([s, e]) => start < e && end > s)) {
        found.push({ g, p, start, end });
        taken.push([start, end]);
      }
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

/** ¿Hay una marca de exclusión justo antes de la posición? («sin reggaeton», «nada de canciones tristes») */
function excludedAt(text, start) {
  const before = text.slice(0, start).trim().split(' ').slice(-5).join(' ');
  // «sin corridos ni reggaetón»: «ni» sigue la exclusión de antes.
  if (/(^| )ni$/.test(before)) return /(^| )(sin|nada de|no quiero|ya no quiero|menos|excepto|cero|evita|no pongas|no me pongas)( |$)/.test(text.slice(0, start));
  return EXCLUDE_MARKERS.some((m) => new RegExp(`(^| )${m}( (el|la|los|las|nada de|de|a))?( (canciones|cancion|musica|cosas|algo|nada))?$`).test(before));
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

/** ¿El texto empieza con una frase descriptiva («de los 90», «romantico», «para dormir»)? */
const startsDescriptive = (rest) => DESCRIPTIVE.some((p) => !L.NAME_SAFE_WORDS.has(p) && (rest === p || rest.startsWith(`${p} `)));

/**
 * Palabras de un nombre (o lista de nombres) desde una posición.
 * Corta en palabras como «pero» o «para», y donde empieza una descripción:
 * «Luis Miguel de los 90» → «luis miguel», «José José romántico» → «jose jose».
 */
function collectNames(words) {
  const out = [];
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    if (L.STOP_WORDS.has(w) || out.length >= 40) break;
    if (out.length && !L.LIST_JOINERS.has(out.at(-1)) && startsDescriptive(words.slice(i).join(' '))) break;
    out.push(w);
  }
  while (out.length && (L.LIST_JOINERS.has(out.at(-1)) || out.at(-1) === 'a')) out.pop();
  return out;
}

const wordIndexAt = (text, start) => (start ? text.slice(0, start).trim().split(' ').length : 0);

/** Frases tras «de», «como», «sin»… con su relación (exacto, similar, excluir). */
function markerPhrases(text) {
  const phrases = [];
  for (const { m, relation } of MARKERS) {
    const re = new RegExp(`(^| )${escape(m)} `, 'g');
    let match;
    while ((match = re.exec(text))) {
      const start = match.index + match[0].length;
      const words = collectNames(text.slice(start).split(' '));
      if (words.length) phrases.push({ start, end: start + words.join(' ').length, words, relation });
      re.lastIndex = start - 1;
    }
  }
  return phrases;
}

/** Quita frases que contienen el inicio de otra más precisa: «quiero escuchar [a juan gabriel]» ⊃ «escuchar a [juan gabriel]». */
function keepInnermost(phrases) {
  const unique = phrases.filter((p, i) => phrases.findIndex((q) => q.start === p.start) === i);
  return unique.filter((a) => !unique.some((b) => b !== a && b.start > a.start && b.start < a.end));
}

/** Separa una lista: «caifanes, mana y heroes del silencio» → tres nombres. */
function splitNames(words, firstIndex, commas) {
  const names = [];
  let current = [];
  words.forEach((w, i) => {
    if (L.LIST_JOINERS.has(w) && current.length) { names.push(current); current = []; return; }
    if (L.LIST_JOINERS.has(w)) return;
    if (w === 'a' && !current.length) return; // «y luego a Siddhartha»
    current.push(w);
    if (commas.has(firstIndex + i)) { names.push(current); current = []; }
  });
  if (current.length) names.push(current);
  // «y de José José» → «jose jose»; «primero a José José» → «jose jose».
  return names.map((n) => n.join(' ')
    .replace(/^((los|las) siguientes|estos|estas|mis|varios|unos) (artistas|grupos|bandas|cantantes) /, '')
    .replace(L.ORDINAL_LEAD, '').replace(/^(de|a) /, '')).filter(Boolean);
}

/**
 * ¿Qué es esta frase? 'vocab' (describe música), 'name' (un nombre),
 * o 'tentative' (nombre con un género dentro: «Daft Punk», «Banda MS»; Spotify decide).
 */
function classifyName(name) {
  if (L.NOT_A_NAME.test(name)) return { kind: 'vocab' };
  const words = name.split(' ');
  const covered = new Array(words.length).fill(false);
  const cover = (start, len) => {
    const first = wordIndexAt(name, start);
    for (let k = 0; k < len; k += 1) covered[first + k] = true;
  };
  const genres = findGenres(name);
  for (const g of genres) cover(g.start, g.p.split(' ').length);
  for (const p of DESCRIPTIVE) {
    const at = findPhrase(name, p);
    if (at >= 0) cover(at, p.split(' ').length);
  }
  words.forEach((w, i) => { if (L.FILLER_WORDS.has(w) || /^\d+s?$/.test(w) || w in L.NUMBER_WORDS || /^veinti/.test(w)) covered[i] = true; });
  const residueIdx = words.map((_, i) => i).filter((i) => !covered[i]);
  if (!residueIdx.length) return { kind: 'vocab' };
  if (!genres.length) return { kind: 'name' };
  // El género va al final («José José boleros»): se puede probar el nombre sin él.
  const lastGenre = genres.at(-1);
  const prefix = lastGenre.end === name.length && genres.length === 1 ? name.slice(0, lastGenre.start).trim() : null;
  return { kind: 'tentative', genres: genres.map((g) => g.g.query), residue: prefix && classifyName(prefix).kind === 'name' ? prefix : null };
}

/** Canciones pedidas: «la canción Payaso de Rodeo», «la de El Triste». */
function songPhrases(text) {
  const out = [];
  for (const m of byLength(L.SONG_MARKERS)) {
    const re = new RegExp(`(^| )${escape(m)} `, 'g');
    let match;
    while ((match = re.exec(text))) {
      const start = match.index + match[0].length;
      const rest = text.slice(start);
      if (L.NOT_A_SONG.test(rest) && !/^(el|la|los|las) \S/.test(rest)) continue;
      if (/^de /.test(rest)) continue; // «la canción de Bad Bunny» es un artista
      const words = [];
      const all = rest.split(' ');
      for (let i = 0; i < all.length; i += 1) {
        if (L.SONG_STOP.has(all[i]) || words.length >= 10) break;
        if (words.length && /^(para|por favor|de los \d)/.test(all.slice(i).join(' ')) && startsDescriptive(all.slice(i + 1).join(' '))) break;
        if (words.length && all[i] === 'por' && all[i + 1] === 'favor') break;
        words.push(all[i]);
      }
      if (!words.length || out.some((o) => o.start <= start && start < o.end)) continue;
      out.push({ start: match.index + match[1].length, end: start + words.join(' ').length, title: words.join(' ') });
    }
  }
  return out;
}

const titleCase = (s) => s.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase());

/** Quita relleno al principio y al final: «oye dj siguiente por favor» → «siguiente». */
function core(text) {
  return text.replace(L.LEAD_FILLERS, '').replace(L.TRAIL_FILLERS, '').trim();
}

/** Modo: si dos frases se pisan («no tengo wifi» contiene «tengo wifi»), gana la más larga. */
function detectMode(text) {
  const hits = [];
  for (const [mode, list] of [['ahorro', L.MODE_AHORRO], ['buscador', L.MODE_BUSCADOR]]) {
    for (const p of list) {
      const at = findPhrase(text, p);
      if (at >= 0) hits.push({ mode, start: at, end: at + p.length });
    }
  }
  const kept = hits.filter((h) => !hits.some((o) => o !== h && o.start <= h.start && o.end >= h.end && (o.end - o.start) > (h.end - h.start)));
  return kept.sort((a, b) => a.start - b.start).at(-1)?.mode ?? null;
}

/**
 * @param {string} input
 * @param {{ knownArtists?: {id:string,name:string}[], hasSession?: boolean }} [context]
 */
export function interpret(input, { knownArtists = [], hasSession = false } = {}) {
  const intent = emptyIntent();
  intent.cancionesPedidas = [];
  const norm = normalize(input);
  const { original, commas } = norm;
  intent.texto = original;
  if (!norm.text) { intent.operacion = 'aclarar'; return intent; }
  // Las faltas solo se corrigen si no cambian el número de palabras (las comas dependen de ello).
  const fixed = fixTypos(norm.text);
  const text = fixed.split(' ').length === norm.text.split(' ').length ? fixed : norm.text;
  const bare = core(text);

  // 1. Cambio de modo (puede venir junto a un pedido: «ya tengo wifi, busca música nueva»).
  intent.modo = detectMode(text);
  if (intent.modo) intent.reconocido.push(`modo ${intent.modo}`);

  // 2. Órdenes directas («siguiente», «me gusta», «qué sabes de mí»).
  for (const { command, regex } of L.COMMANDS) {
    if (regex.test(bare) || regex.test(text)) {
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

  // 4. Artistas de tu perfil mencionados por nombre.
  // (Sus posiciones no bloquean una lista: en «de Los Vaguens y de José José» José José también cuenta.)
  const takenRanges = [];
  const knownRanges = [];
  for (const hit of findKnownArtists(text, knownArtists)) {
    const before = text.slice(0, hit.start).trim().split(' ').slice(-3).join(' ');
    const relation = L.SIMILAR_MARKERS.some((m) => new RegExp(`(^| )${m}$`).test(before)) ? 'similar' : 'exacto';
    const ref = { name: hit.artist.name, id: hit.artist.id, relacion: relation };
    if (excludedAt(text, hit.start)) intent.artistasExcluidos.push({ name: ref.name, id: ref.id });
    else intent.artistasReferencia.push(ref);
    knownRanges.push([hit.start, hit.end]);
    intent.reconocido.push(hit.artist.name);
    signals += 1;
  }

  // 5. Canciones concretas.
  for (const song of songPhrases(text)) {
    if ([...takenRanges, ...knownRanges].some(([s, e]) => song.start < e && song.end > s)) continue;
    const split = song.title.lastIndexOf(' de ');
    intent.cancionesPedidas.push({
      titulo: titleCase(song.title),
      ...(split > 0 ? { alternativa: { titulo: titleCase(song.title.slice(0, split)), artista: titleCase(song.title.slice(split + 4)) } } : {}),
    });
    takenRanges.push([song.start, song.end]);
    intent.reconocido.push(`«${titleCase(song.title)}»`);
    signals += 1;
  }

  // 6. Artistas por frase: «música de X», «como X», «sin X», «cumbias de X», «pon X».
  let phrases = markerPhrases(text);
  for (const hit of genreHits) {
    if (text.slice(hit.end, hit.end + 4) !== ' de ') continue;
    const start = hit.end + 4;
    const words = collectNames(text.slice(start).split(' '));
    if (words.length) phrases.push({ start, end: start + words.join(' ').length, words, relation: excludedAt(text, hit.start) ? 'excluir' : 'exacto' });
  }
  const offset = text.length - text.replace(L.LEAD_FILLERS, '').length;
  const verb = L.PLAY_VERB.exec(text.slice(offset));
  if (verb && !phrases.some((p) => p.relation !== 'excluir') && !intent.cancionesPedidas.length) {
    const start = offset + verb[0].length;
    const words = collectNames(text.slice(start).split(' '));
    if (words.length) phrases.push({ start, end: start + words.join(' ').length, words, relation: 'exacto' });
  }
  phrases = keepInnermost(phrases);

  const addReference = (name, relation, extra) => {
    const excluded = relation === 'excluir';
    const target = excluded ? intent.artistasExcluidos : intent.artistasReferencia;
    const pretty = titleCase(name);
    if ([...intent.artistasReferencia, ...intent.artistasExcluidos].some((a) => simplifyName(a.name) === simplifyName(pretty))) return;
    target.push(excluded ? { name: pretty } : { name: pretty, relacion: relation, ...extra });
    intent.reconocido.push(excluded ? `sin ${pretty}` : pretty);
    signals += 1;
  };

  for (const phrase of phrases) {
    if (takenRanges.some(([s, e]) => phrase.start < e && phrase.end > s)) continue;
    // «no pongas primero José José y después…» describe el orden, no quita a nadie.
    if (phrase.relation === 'excluir' && L.ORDINAL_LEAD.test(`${phrase.words.join(' ')} `)) continue;
    const names = splitNames(phrase.words, wordIndexAt(text, phrase.start), commas);
    const group = names.length > 1 ? phrase.words.filter((w) => w !== 'a').join(' ') : null;
    let used = false;
    const knownNames = [...intent.artistasReferencia, ...intent.artistasExcluidos].filter((a) => a.id).map((a) => simplifyName(a.name));
    for (const name of names) {
      // Pedazo de un artista de tu perfil («Tyler» de «Tyler, The Creator»): ya está contado.
      if (knownNames.some((k) => k.includes(simplifyName(name)))) continue;
      const kind = classifyName(name);
      if (kind.kind === 'vocab') continue;
      if (kind.kind === 'tentative' && phrase.relation === 'excluir') continue;
      const extra = {};
      if (group) extra.grupo = titleCase(group);
      if (kind.kind === 'tentative') Object.assign(extra, { tentativo: true, generos: kind.genres, ...(kind.residue ? { residuo: titleCase(kind.residue) } : {}) });
      // «Amor Eterno de Rocío Dúrcal»: si no existe ese artista, puede ser una canción de otro.
      const split = name.lastIndexOf(' de ');
      if (phrase.relation === 'exacto' && kind.kind === 'name' && split > 0) {
        extra.posibleCancion = { titulo: titleCase(name.slice(0, split)), artista: titleCase(name.slice(split + 4)) };
      }
      addReference(name, phrase.relation, extra);
      used = true;
    }
    if (used) takenRanges.push([phrase.start, phrase.end]);
  }

  // Solo un nombre, sin verbo: «José José», «Los Bukis y Bronco». Spotify confirma si existe.
  if (!verb && !phrases.length && !intent.artistasReferencia.length && !intent.cancionesPedidas.length && !intent.modo
    && !genreHits.length && !L.CHITCHAT.test(bare) && bare.split(' ').length <= 8) {
    const words = collectNames(bare.split(' '));
    const names = words.length === bare.split(' ').length ? splitNames(words, offset ? wordIndexAt(text, offset) : 0, commas) : [];
    for (const name of names) {
      if (classifyName(name).kind === 'name') addReference(name, 'exacto', { tentativo: true, generos: [], ...(names.length > 1 ? { grupo: titleCase(words.join(' ')) } : {}) });
    }
  }

  // «pon Sin Bandera»: un verbo seguido de «sin» y un nombre, sin nada más que pedir, es un nombre de artista.
  if (verb && !intent.artistasReferencia.length && !intent.generosIncluidos.length && intent.artistasExcluidos.length === 1
    && text.slice(offset + verb[0].length).startsWith('sin ')) {
    const [only] = intent.artistasExcluidos.splice(0, 1);
    intent.artistasReferencia.push({ name: `Sin ${only.name}`, relacion: 'exacto', tentativo: true, generos: [] });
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

  // 7. Mood, contexto y tempo. Mood y género son dimensiones distintas: se combinan.
  const hasMore = L.MORE.some((p) => hasPhrase(text, p));
  const hasLess = L.LESS.some((p) => hasPhrase(text, p));
  const inName = (at) => [...takenRanges, ...knownRanges].some(([s, e]) => at >= s && at < e);
  for (const mood of L.MOODS) {
    const at = mood.patterns.map((p) => findPhrase(text, p)).find((i) => i >= 0);
    if (at == null || at < 0 || inName(at)) continue;
    if (excludedAt(text, at)) continue; // «sin tristeza» no pide tristeza
    intent.moods.push(mood.key);
    applySet(intent, mood.set);
    intent.reconocido.push(mood.label);
    signals += 1;
  }
  for (const ctx of L.CONTEXTS) {
    const at = ctx.patterns.map((p) => findPhrase(text, p)).find((i) => i >= 0);
    if (at == null || at < 0 || inName(at)) continue;
    // «manejar de noche» ya incluye «de noche»: no se aplica dos veces.
    if (intent.contexto && ['noche', 'manejar'].includes(ctx.key) && intent.contexto === 'noche_manejando') continue;
    if (!intent.contexto) intent.contexto = ctx.key;
    applySet(intent, ctx.set);
    intent.reconocido.push(ctx.label);
    signals += 1;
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

  // Los artistas quedan en el orden en que los escribiste (importa para «primero X y luego Y»).
  const at = (a) => { const i = ` ${text} `.indexOf(` ${normalize(a.name).text} `); return i < 0 ? Infinity : i; };
  intent.artistasReferencia.sort((a, b) => at(a) - at(b));

  // Orden de la lista: revuelta («en aleatorio», «no por partes») o por artista («primero X y luego Y»).
  const shuffle = L.ORDER_SHUFFLE.some((p) => hasPhrase(text, p));
  if (shuffle) intent.orden = 'aleatorio';
  else if (L.ORDER_SEQUENTIAL.test(text) && intent.artistasReferencia.length > 1) intent.orden = 'secuencial';
  if (intent.orden) { intent.reconocido.push(intent.orden === 'aleatorio' ? 'en orden aleatorio' : 'por artista, en ese orden'); signals += 1; }
  const asksContent = intent.artistasReferencia.length || intent.generosIncluidos.length || intent.moods.length || intent.contexto || intent.epoca;

  // 8. Novedad y sorpresa. («aleatorio» junto a un pedido es el orden, no «sorpréndeme»)
  if (L.DISCOVER.some((p) => hasPhrase(text, p))) { intent.novedad = 0.85; intent.preferencia = 'desconocida'; intent.reconocido.push('descubrir'); signals += 1; }
  if (L.KNOWN.some((p) => hasPhrase(text, p))) { intent.novedad = 0.1; intent.preferencia = 'conocida'; intent.reconocido.push('conocidas'); signals += 1; }
  if (L.SURPRISE.some((p) => hasPhrase(text, p)) && !(shuffle && asksContent)) { intent.sorpresa = true; intent.novedad ??= 0.6; intent.reconocido.push('sorpresa'); signals += 1; }

  // 9. Cantidad («10 canciones», «diez canciones») y duración.
  // «treinta y cinco» → 35; «cien» → 100.
  const withDigits = text
    .replace(/\b(veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa) y (uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\b/g,
      (m, tens, unit) => String(L.NUMBER_WORDS[tens] + ({ uno: 1, dos: 2 }[unit] ?? L.NUMBER_WORDS[unit])))
    .replace(/\bveinti(uno|dos|tres|cuatro|seis|siete|ocho|nueve)\b/g, (m, unit) => String(20 + ({ uno: 1, dos: 2 }[unit] ?? L.NUMBER_WORDS[unit])))
    .replace(/\b([a-z]+)\b(?= (canciones|cancion|temas|rolas)\b)/g, (w) => (L.NUMBER_WORDS[w] ? String(L.NUMBER_WORDS[w]) : w))
    .replace(/\b(lista|playlist|sesion|mix) de ([a-z]+)\b/g, (m, k, w) => (L.NUMBER_WORDS[w] ? `${k} de ${L.NUMBER_WORDS[w]}` : m));
  const count = L.COUNT.exec(withDigits);
  if (count) intent.cantidad = Math.max(1, Math.min(L.MAX_COUNT, Number(count[1] ?? count[3])));
  const duration = L.DURATION.exec(text);
  if (duration) intent.duracionMin = duration[1] ? Number(duration[1]) : duration[2] === 'media' ? 30 : duration[3] ? Number(duration[3]) * 60 : 60;

  // 10. ¿Modifica la sesión actual? («pero más tranquilo», «menos triste», «sin reggaetón», «agrégale salsa»)
  const startsAsModifier = L.MODIFY_STARTERS.some((p) => bare === p || bare.startsWith(`${p} `));
  const adds = L.ADD_STARTERS.some((p) => bare === p || bare.startsWith(`${p} `));
  if (hasSession && (hasMore || hasLess)) {
    for (const mod of L.MODIFIERS) {
      if (!mod.patterns.some((p) => hasPhrase(text, p))) continue;
      const sign = hasLess && !hasMore ? -1 : 1;
      for (const [k, v] of Object.entries(mod.delta)) intent.deltas[k] = (intent.deltas[k] ?? 0) + v * sign;
      signals += 1;
    }
  }
  const onlyAdjustments = !intent.generosIncluidos.length && !intent.artistasReferencia.length && !intent.contexto && !intent.cancionesPedidas.length;
  if (hasSession && adds && (intent.generosIncluidos.length || intent.artistasReferencia.length)) {
    intent.operacion = 'modificar';
    intent.agregar = true;
  } else if (hasSession && (Object.keys(intent.deltas).length || (startsAsModifier && onlyAdjustments) || (onlyAdjustments && (intent.generosExcluidos.length || intent.artistasExcluidos.length || intent.evitarRepetidas || intent.orden || intent.cantidad)))) {
    intent.operacion = 'modificar';
    // En una modificación, «más tranquilo» se expresa como delta, no como rango absoluto.
    if (Object.keys(intent.deltas).length) { intent.energia = null; intent.valencia = null; intent.bailabilidad = null; }
  }

  // 11. Confianza y preguntas.
  intent.confianza = Math.min(1, signals / 2);
  const askedForMusic = /\b(pon|ponme|ponle|reproduce|quiero|algo|musica|canciones|playlist|escuchar|toca|tocame)\b/.test(text);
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
