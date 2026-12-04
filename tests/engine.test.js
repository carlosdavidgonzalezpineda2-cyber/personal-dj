import { test, assert, assertEqual } from './runner.js';
import { rangeFit, scoreCandidate, isExcluded } from '../js/engine/scorer.js';
import { selectDiverse } from '../js/engine/diversity.js';
import { sequence, transitionCost } from '../js/engine/sequencer.js';
import { libraryCandidates } from '../js/engine/candidates.js';
import { emptyIntent } from '../js/nlu/intent-schema.js';
import { config } from '../js/config.js';
import { downloadedTrackIds, setPlaylistDownloaded, setSavedDownloaded, preferredDevice } from '../js/modes/mode-manager.js';
import { settings } from '../js/storage/settings.js';
import { setState } from '../js/core/store.js';

const F = (energy, valence = 0.5, tempo = 110) => ({ energy, valence, danceability: 0.5, acousticness: 0.3, tempo, source: 'medido' });
const C = (id, artist, families, features, extra = {}) => ({
  id, uri: `spotify:track:${id}`, title: id, artist, artistIds: [artist], albumId: `al-${artist}`,
  families: families.map((f) => ({ family: f, weight: 1 })), features, ...extra,
});
const ctx = (session, extra = {}) => ({
  session,
  profile: { affinity: { artists: { A: 1, B: 0.5 }, families: { indie: 0.6, pop: 0.4 } }, features: { energy: { mean: 0.5 } } },
  weights: config.defaultWeights,
  noveltyTarget: 0.3,
  knownTracks: new Set(['k1']),
  knownArtists: new Set(['A', 'B']),
  playedSession: new Set(),
  played2h: new Set(),
  played24h: new Set(),
  echoArtistId: null,
  ...extra,
});

test('Motor: rangeFit es 1 dentro del rango y baja fuera', () => {
  assertEqual(rangeFit(0.3, { max: 0.45 }), 1);
  assert(rangeFit(0.6, { max: 0.45 }) < 0.6, 'fuera del rango');
  assertEqual(rangeFit(0.9, { max: 0.45 }), 0);
});

test('Motor: «tranquilo» puntúa más a la canción tranquila', () => {
  const s = { ...emptyIntent(), energia: { max: 0.45 } };
  const calm = scoreCandidate(C('x', 'A', ['indie'], F(0.3)), ctx(s));
  const loud = scoreCandidate(C('y', 'A', ['indie'], F(0.9)), ctx(s));
  assert(calm.total > loud.total, `${calm.total} vs ${loud.total}`);
});

test('Motor: la exclusión descarta reggaetón aunque sea de un artista favorito', () => {
  const s = { ...emptyIntent(), generosExcluidos: [{ family: 'urbano', query: 'reggaeton' }] };
  const c = C('r', 'A', ['urbano'], F(0.8));
  assert(isExcluded(c, s, c.families), 'debe excluirse');
  const ok = C('i', 'A', ['indie'], F(0.5));
  assert(!isExcluded(ok, s, ok.families), 'indie no se excluye');
});

test('Motor: lo sonado en esta sesión se castiga', () => {
  const s = emptyIntent();
  const fresh = scoreCandidate(C('a1', 'A', ['indie'], F(0.5)), ctx(s));
  const played = scoreCandidate(C('a1', 'A', ['indie'], F(0.5)), ctx(s, { playedSession: new Set(['a1']) }));
  assert(fresh.total - played.total >= config.defaultWeights.repeticion * 0.99, 'castigo completo');
});

test('Motor: con ganas de descubrir, gana el artista nuevo', () => {
  const s = { ...emptyIntent(), novedad: 0.9 };
  const known = scoreCandidate(C('k1', 'A', ['indie'], F(0.5)), ctx(s, { noveltyTarget: 0.9 }));
  const fresh = scoreCandidate(C('n1', 'Z', ['indie'], F(0.5), { origin: 'similar', refSimilarity: 0.9 }), ctx(s, { noveltyTarget: 0.9 }));
  assert(fresh.parts.novedad > known.parts.novedad, 'novedad');
});

test('Diversidad: como mucho 2 canciones por artista', () => {
  const pool = [];
  for (let i = 0; i < 6; i += 1) pool.push({ ...C(`a${i}`, 'A', ['indie'], F(0.5)), score: { total: 3 - i * 0.01 } });
  for (let i = 0; i < 4; i += 1) pool.push({ ...C(`b${i}`, `B${i}`, ['pop'], F(0.5)), score: { total: 2 } });
  const chosen = selectDiverse(pool, 6);
  assertEqual(chosen.filter((c) => c.artistIds[0] === 'A').length, 2);
  assertEqual(chosen.length, 6);
});

test('Transiciones: el orden evita saltos bruscos de energía', () => {
  const tracks = [F(0.2), F(0.9), F(0.4), F(0.7), F(0.3), F(0.8)].map((f, i) => ({ ...C(`t${i}`, `X${i}`, ['indie'], f), score: { total: 1 }, noveltyValue: 0 }));
  const { ordered, maxJump } = sequence(tracks);
  const naiveMax = Math.max(...tracks.slice(1).map((t, i) => transitionCost(tracks[i], t)));
  assert(maxJump < naiveMax, `salto máximo ${maxJump} vs sin ordenar ${naiveMax}`);
  assertEqual(ordered.length, tracks.length);
});

test('Biblioteca: explica de dónde sale cada canción', () => {
  const raw = {
    tracks: { a: { id: 'a', uri: 'u:a' }, b: { id: 'b', uri: 'u:b' } },
    top: { short_term: { tracks: ['a'] } },
    saved: [{ id: 'b' }],
    playlists: [],
  };
  const list = libraryCandidates(raw, { occasional: [{ id: 'b' }] });
  assertEqual(list.find((c) => c.id === 'a').reason, 'De lo que más escuchas este mes');
  assertEqual(list.find((c) => c.id === 'b').reason, 'Guardada que casi no pones');
});

test('Modo ahorro: solo canciones de lo que marcaste como descargado', () => {
  settings.clear();
  const raw = { playlists: [{ id: 'p1', trackIds: ['x', 'y'] }, { id: 'p2', trackIds: ['z'] }], saved: [{ id: 's' }] };
  assertEqual(downloadedTrackIds(raw), null, 'sin marcar nada');
  setPlaylistDownloaded('p1', true);
  assertEqual([...downloadedTrackIds(raw)].sort().join(','), 'x,y');
  setSavedDownloaded(true);
  assertEqual([...downloadedTrackIds(raw)].sort().join(','), 's,x,y');
  settings.clear();
});

test('Modo ahorro: prefiere la app de Spotify del teléfono', () => {
  setState('mode', 'ahorro');
  const d = preferredDevice([{ id: 'web', isThisApp: true, type: 'Computer' }, { id: 'tel', isThisApp: false, type: 'Smartphone' }]);
  assertEqual(d.id, 'tel');
  setState('mode', 'buscador');
  assertEqual(preferredDevice([{ id: 'tel', type: 'Smartphone' }]), null);
});

// ---------- Artistas pedidos ----------
import { mockFetch, resetState, fakeSession, isApi } from './helpers.js';
import { resolveArtist, gatherCandidates } from '../js/engine/candidates.js';
import { nameSimilarity } from '../js/core/text.js';

const artistSearch = (items) => ({ body: { artists: { items } } });

test('Nombres: el parecido tolera acentos y mayúsculas, no nombres distintos', () => {
  assertEqual(nameSimilarity('José José', 'jose jose'), 1);
  assert(nameSimilarity('Los Vaguens', 'Los Bukis') < 0.85, 'distintos');
});

test('Artistas: si Spotify devuelve otro nombre, se pregunta en vez de adivinar', async () => {
  await resetState(); await fakeSession();
  mockFetch((url) => (isApi(url, '/search') ? artistSearch([{ id: 'x1', name: 'Los Vagos' }, { id: 'x2', name: 'Los Bukis' }]) : { body: {} }));
  const r = await resolveArtist('Los Vaguens', { artists: {} });
  assertEqual(r.status, 'fuzzy');
  assertEqual(r.alternatives.join(','), 'Los Vagos,Los Bukis');
});

test('Artistas: el nombre exacto se resuelve a su ID', async () => {
  await resetState(); await fakeSession();
  mockFetch((url) => (isApi(url, '/search') ? artistSearch([{ id: 'jj', name: 'José José' }]) : { body: {} }));
  const r = await resolveArtist('Jose Jose', { artists: {} });
  assertEqual(r.status, 'ok');
  assertEqual(r.artist.id, 'jj');
});

test('Artistas: «música de X» solo junta canciones de X (por ID, no por nombre)', async () => {
  await resetState(); await fakeSession();
  const T = (id, artistId) => ({ id, uri: `spotify:track:${id}`, name: id, duration_ms: 200000, artists: [{ id: artistId, name: artistId }], album: { id: 'al', images: [] } });
  mockFetch((url) => {
    if (isApi(url, '/search')) return { body: { tracks: { items: [T('t1', 'jj'), T('t2', 'otro'), T('t3', 'jj')] } } };
    if (url.pathname.includes('/albums')) return { body: { items: [] } };
    return { body: {} };
  });
  const session = { ...emptyIntent(), artistasReferencia: [{ name: 'José José', id: 'jj', relacion: 'exacto' }] };
  const raw = { tracks: { lib: { id: 'lib', uri: 'spotify:track:lib', title: 'lib', artist: 'Otro', artistIds: ['otro'] } }, artists: {} };
  const out = await gatherCandidates(session, { raw, enrichment: {}, profile: {}, mode: 'buscador' });
  assert(out.length >= 2, 'hay canciones');
  assert(out.every((t) => t.artistIds.includes('jj')), 'todas de José José');
});

test('Canciones: «Amor Eterno» encuentra la versión de esa artista, no un cover', async () => {
  await resetState(); await fakeSession();
  const { findSong } = await import('../js/engine/candidates.js');
  const T = (id, name, artist, popularity) => ({ id, uri: `spotify:track:${id}`, name, popularity, duration_ms: 1, artists: [{ id: artist, name: artist }], album: { id: 'a', images: [] } });
  mockFetch((url) => (isApi(url, '/search')
    ? { body: { tracks: { items: [T('c', 'Amor Eterno', 'Imitador', 90), T('r', 'Amor Eterno - En Vivo', 'Rocío Dúrcal', 60), T('x', 'Amor Prohibido', 'Selena', 99)] } } }
    : { body: {} }));
  const song = await findSong('Amor Eterno', 'Rocio Durcal', { tracks: {} });
  assertEqual(song.id, 'r');
  const any = await findSong('Amor Eterno', null, { tracks: {} });
  assertEqual(any.id, 'c', 'sin artista: la más popular con ese título');
});

test('Nombres: «Banda MS» reconoce «Banda MS de Sergio Lizárraga», pero «Selena» prefiere a Selena', () => {
  assert(nameSimilarity('Banda MS', 'Banda MS de Sergio Lizárraga') >= 0.85, 'prefijo');
  assert(nameSimilarity('Los Vaguens', 'Los Vaguens y de José José') < 0.85, 'una lista no es un nombre');
  assert(nameSimilarity('Selena', 'Selena') > nameSimilarity('Selena', 'Selena Gomez'), 'exacto primero');
});

// ---------- Orden de la lista ----------
import { mixShuffle, groupByArtistOrder } from '../js/engine/sequencer.js';

const seeded = (s) => { let seed = (s * 7919 + 13) % 2147483647; const next = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; next(); next(); return next; };
const tracksOf = (artist, n) => Array.from({ length: n }, (_, i) => ({ id: `${artist}${i}`, artistIds: [artist] }));

test('Revuelto: dos artistas se mezclan, sin tres seguidas del mismo ni bloques', () => {
  for (let seed = 1; seed <= 25; seed += 1) {
    const out = mixShuffle([...tracksOf('JJ', 15), ...tracksOf('LV', 15)], seeded(seed));
    assertEqual(out.length, 30);
    const seq = out.map((t) => t.artistIds[0]);
    for (let i = 2; i < seq.length; i += 1) assert(!(seq[i] === seq[i - 1] && seq[i] === seq[i - 2]), `3 seguidas (semilla ${seed}): ${seq.join(' ')}`);
    const firstHalf = new Set(seq.slice(0, 15));
    assert(firstHalf.size === 2, 'la primera mitad tiene de los dos');
  }
});

test('Revuelto: no siempre empieza por el mismo artista', () => {
  const firsts = new Set(Array.from({ length: 20 }, (_, s) => mixShuffle([...tracksOf('JJ', 5), ...tracksOf('LV', 5)], seeded(s + 1))[0].artistIds[0]));
  assertEqual(firsts.size, 2);
});

test('Por artista: «primero José José y luego Los Bukis» respeta ese orden', () => {
  const mixed = [...tracksOf('BK', 3), ...tracksOf('JJ', 3)].sort(() => 0.5 - Math.random());
  const out = groupByArtistOrder(mixed, ['JJ', 'BK']).map((t) => t.artistIds[0]).join('');
  assertEqual(out, 'JJJJJJBKBKBK');
});

// ---------- «Las que más escucho» ----------
import { listenScores, pickMostListened } from '../js/engine/listening.js';

test('Más escuchadas: elige las tuyas de cada artista, repartidas parejo', () => {
  const raw = { top: { short_term: { tracks: ['a3'] }, medium_term: { tracks: ['b2'] }, long_term: { tracks: ['a1'] } }, saved: [{ id: 'b5' }] };
  const history = [{ kind: 'play', trackId: 'a1' }, { kind: 'feedback', trackId: 'a2', value: -1 }];
  const scores = listenScores(raw, history);
  const pool = [...['a0', 'a1', 'a2', 'a3', 'a4'].map((id) => ({ id, artistIds: ['A'] })), ...['b0', 'b1', 'b2', 'b5'].map((id) => ({ id, artistIds: ['B'] }))];
  const picked = pickMostListened(pool, ['A', 'B'], 4, scores).map((t) => t.id);
  assertEqual(picked.sort().join(), ['a1', 'a3', 'b2', 'b5'].sort().join());
  assert(!pickMostListened(pool, ['A'], 5, scores).slice(0, 4).some((t) => t.id === 'a2'), 'la marcada con «esta no» va al final');
});

test('Más escuchadas: si un artista tiene pocas, los otros completan', () => {
  const pool = [{ id: 'a0', artistIds: ['A'] }, ...['b0', 'b1', 'b2', 'b3', 'b4'].map((id) => ({ id, artistIds: ['B'] }))];
  assertEqual(pickMostListened(pool, ['A', 'B'], 5, new Map()).length, 5);
});
