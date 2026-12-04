import { test, assert, assertEqual } from './runner.js';
import { interpret } from '../js/nlu/interpreter.js';
import { mergeIntent } from '../js/nlu/context-merger.js';
import { normalize } from '../js/nlu/normalizer.js';
import { describeSession } from '../js/nlu/responses.es.js';

const known = [{ id: 'tyler', name: 'Tyler, The Creator' }, { id: 'frank', name: 'Frank Ocean' }, { id: 'bb', name: 'Bad Bunny' }];
const I = (text, opts = {}) => interpret(text, { knownArtists: known, ...opts });
const q = (list) => list.map((g) => g.query).join(',');

test('Normalizador: jerga, acentos y signos', () => {
  assertEqual(normalize('¡Ponme algo TRANQUI x fa, sin reguetón!!').text, 'ponme algo tranquilo por fa sin reggaeton');
  assertEqual(normalize('R&B y hip-hop').text, 'rnb y hip hop');
});

test('Encargo: «Algo como Tyler, The Creator, pero más tranquilo»', () => {
  const i = I('Quiero algo como Tyler, The Creator, pero más tranquilo');
  assertEqual(i.artistasReferencia[0].id, 'tyler');
  assert(i.energia?.max <= 0.45, `energía ${JSON.stringify(i.energia)}`);
  assertEqual(i.moods.join(), 'relajado');
});

test('Encargo: «indie melancólico, sin ser demasiado lento» separa género y mood', () => {
  const i = I('Ponme algo de indie, pero que tenga una vibra melancólica, sin ser demasiado lento');
  assertEqual(q(i.generosIncluidos), 'indie');
  assert(i.valencia?.max <= 0.4, 'valencia baja');
  assert(i.energia?.min >= 0.45, 'energía mínima por «sin ser lento»');
  assert(!i.moods.includes('relajado'), '«lento» negado no es tranquilo');
});

test('Encargo: «pop para estudiar, pero sin reggaetón»', () => {
  const i = I('Quiero pop para estudiar, pero sin reggaetón');
  assertEqual(q(i.generosIncluidos), 'pop');
  assertEqual(q(i.generosExcluidos), 'reggaeton');
  assertEqual(i.contexto, 'estudio');
  assert(i.energia.max <= 0.55 && i.novedad <= 0.2, 'energía moderada y música conocida');
});

test('Encargo: el resto de frases de ejemplo', () => {
  assertEqual(I('Ponme algo tranqui').moods.join(), 'relajado');
  assertEqual(I('Algo parecido a Frank Ocean').artistasReferencia[0].id, 'frank');
  assertEqual(I('Pon algo para manejar de noche').contexto, 'noche_manejando');
  assert(I('Quiero descubrir artistas nuevos').novedad >= 0.8, 'novedad alta');
  const e = I('Algo energético, pero no electrónica');
  assert(e.energia.min >= 0.65 && q(e.generosExcluidos) === 'electronic', 'energético sin electrónica');
  assert(I('Sorpréndeme').sorpresa, 'sorpresa');
  const sad = I('Ponme algo triste, pero bonito');
  assert(sad.moods.includes('melancolico') && sad.moods.includes('bonito'), sad.moods.join());
  const gym = I('Quiero música para hacer ejercicio');
  assert(gym.energia.min >= 0.7 && gym.tempo.min >= 115, 'ejercicio');
  assert(I('No repitas canciones de hace rato').evitarRepetidas, 'no repetir');
});

test('Modos: frases de cambio de modo', () => {
  for (const t of ['Tengo pocos datos', 'Solo descargadas', 'Modo ahorro', 'Sin internet', 'No busques nada nuevo']) {
    assertEqual(I(t).modo, 'ahorro', `«${t}»:`);
  }
  const back = I('Ahora sí, tengo Wi-Fi. Busca música nueva');
  assertEqual(back.modo, 'buscador');
  assert(back.novedad >= 0.8, 'y además pide descubrir');
});

test('Órdenes directas', () => {
  assertEqual(I('siguiente').comando, 'next');
  assertEqual(I('Me encanta esta').comando, 'like');
  assertEqual(I('esta no').comando, 'dislike');
  assertEqual(I('¿Qué sabes de mí?').comando, 'profile');
  assertEqual(I('guarda esta sesión').comando, 'savePlaylist');
});

test('Artista desconocido por frase: «algo como Mon Laferte»', () => {
  const i = I('algo como Mon Laferte pero más alegre');
  assertEqual(i.artistasReferencia[0].name, 'Mon Laferte');
  assert(i.valencia?.min >= 0.6, 'más alegre');
});

test('Contexto: «Ponme indie» y luego «pero más tranquilo» modifica, no reinicia', () => {
  const s1 = mergeIntent(null, I('Ponme indie'));
  const i2 = I('pero más tranquilo', { hasSession: true });
  assertEqual(i2.operacion, 'modificar');
  const s2 = mergeIntent(s1, i2, { features: { energy: { mean: 0.6 } } });
  assertEqual(q(s2.generosIncluidos), 'indie', 'sigue siendo indie');
  assert(s2.energia.max < 0.7, `energía ${JSON.stringify(s2.energia)}`);
});

test('Contexto: «sin reggaetón» a mitad de sesión acumula la exclusión', () => {
  const s1 = mergeIntent(null, I('ponme pop'));
  const s2 = mergeIntent(s1, I('sin reggaeton', { hasSession: true }));
  assertEqual(q(s2.generosIncluidos), 'pop');
  assertEqual(q(s2.generosExcluidos), 'reggaeton');
});

test('Respuesta: describe la sesión en lenguaje llano', () => {
  const d = describeSession(mergeIntent(null, I('Quiero pop para estudiar, pero sin reggaetón')));
  assert(d.includes('pop') && d.includes('para estudiar') && d.includes('sin reggaet'), d);
});

test('Saludos sin pedido piden aclaración', () => {
  assertEqual(I('hola').operacion, 'aclarar');
});

// ---------- Pedidos de artistas concretos ----------
const refs = (text, opts) => interpret(text, opts).artistasReferencia.map((a) => `${a.name}|${a.relacion}`);

test('Artistas: «música de los vaguens y José José» son dos artistas exactos', () => {
  assertEqual(refs('pon música de los vaguens y José José').join(','), 'Los Vaguens|exacto,Jose Jose|exacto');
});

test('Artistas: los nombres con artículo no se descartan', () => {
  assertEqual(refs('ponme Los Bukis').join(','), 'Los Bukis|exacto');
  assertEqual(refs('canciones de La Arrolladora y El Tri').join(','), 'La Arrolladora|exacto,El Tri|exacto');
});

test('Artistas: «pon X» sin más pide ese artista', () => {
  assertEqual(refs('pon José José').join(','), 'Jose Jose|exacto');
  assertEqual(refs('ponme una de Bad Bunny').join(','), 'Bad Bunny|exacto');
});

test('Artistas: «como X» pide música parecida, no del mismo artista', () => {
  assertEqual(refs('algo como Mon Laferte').join(','), 'Mon Laferte|similar');
  assertEqual(refs('algo parecido a Frank Ocean').join(','), 'Frank Ocean|similar');
});

test('Artistas: vocabulario y frases hechas no se toman por nombres', () => {
  for (const t of ['pon algo tranqui', 'ponme reggaeton', 'pon lo de siempre', 'música de los 80', 'pon musica para estudiar']) {
    assertEqual(refs(t).length, 0, t);
  }
});

test('Épocas: «música de los 80» y «rock noventero»', () => {
  assertEqual(interpret('música de los 80').epoca.from, 1980);
  const i = interpret('pon rock noventero');
  assertEqual(i.epoca.from, 1990);
  assertEqual(i.generosIncluidos[0].family, 'rock');
});

// ---------- Banco de frases (tests/nlu-corpus.js) ----------
import { runCorpus } from './nlu-corpus-check.js';

test('Banco de frases: el intérprete entiende cada pedido como se espera', () => {
  const failures = runCorpus().filter((r) => r.diffs.length);
  assert(!failures.length, `${failures.length} frases mal entendidas:\n${failures.slice(0, 8).map((f) => `«${f.text}» → ${f.diffs.join('; ')}`).join('\n')}`);
});

// ---------- Conversaciones de varios mensajes ----------
const convo = (msgs) => {
  let s = null;
  for (const m of msgs) s = mergeIntent(s, interpret(m, { hasSession: Boolean(s) }));
  return s;
};

test('Conversación: «José José» y luego «más tranquilo» sigue siendo José José', () => {
  const s = convo(['pon música de José José', 'pero más tranquilo']);
  assertEqual(s.artistasReferencia.map((a) => a.name).join(), 'Jose Jose');
  assert(s.energia?.max <= 0.5, 'más tranquilo');
});

test('Conversación: «y también Juan Gabriel» suma, «ahora Luis Miguel» cambia', () => {
  assertEqual(convo(['pon José José', 'y también Juan Gabriel']).artistasReferencia.map((a) => a.name).join(), 'Jose Jose,Juan Gabriel');
  assertEqual(convo(['pon José José', 'ahora pon a Luis Miguel']).artistasReferencia.map((a) => a.name).join(), 'Luis Miguel');
});

test('Conversación: cumbias + «agrégale salsa» + «sin reggaetón» acumula', () => {
  const s = convo(['pon cumbias', 'agrégale salsa', 'sin reggaetón']);
  assertEqual(s.generosIncluidos.map((g) => g.query).join(), 'cumbia,salsa');
  assertEqual(s.generosExcluidos.map((g) => g.query).join(), 'reggaeton');
});

test('Artistas: uno de tu perfil en una lista no borra a los demás, y se respeta el orden', () => {
  const known = [{ id: 'LV', name: 'Los Vaguens' }];
  const i = interpret('pon primero a José José y luego a Los Vaguens', { knownArtists: known });
  assertEqual(i.artistasReferencia.map((a) => a.name).join(), 'Jose Jose,Los Vaguens');
  assertEqual(i.artistasReferencia[1].id, 'LV', 'el de tu perfil ya trae su ID');
});

test('Conversación: una canción pedida no se repite al ajustar', () => {
  const s = convo(['pon la canción Tusa', 'más tranquilo']);
  assertEqual(s.cancionesPedidas.length, 0);
});
