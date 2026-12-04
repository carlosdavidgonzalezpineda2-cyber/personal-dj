// El DJ: une intérprete, contexto, motor, modos y reproductor.
//   mensaje → interpret() → mergeIntent() → candidatas → rasgos → puntuación
//   → selección diversa → orden con transiciones suaves → cola → respuesta explicada.

import { getState, setState } from '../core/store.js';
import { emit } from '../core/event-bus.js';
import { userMessage, ErrorCode } from '../core/errors.js';
import { createLogger } from '../core/logger.js';
import { interpret } from '../nlu/interpreter.js';
import { mergeIntent } from '../nlu/context-merger.js';
import { emptyIntent } from '../nlu/intent-schema.js';
import { sessionIntro, HELP } from '../nlu/responses.es.js';
import { gatherCandidates, resolveArtist, findSong } from './candidates.js';
import { candidateFeatures, familiesOfCandidate } from './features.js';
import { scoreCandidate, isExcluded } from './scorer.js';
import { selectDiverse } from './diversity.js';
import { sequence, mixShuffle, groupByArtistOrder } from './sequencer.js';
import { listenScores, pickMostListened } from './listening.js';
import { getWeights } from './weights.js';
import { fetchMissingFeatures } from '../music/features/feature-provider.js';
import { loadProfileData, refreshProfile, saveEnrichment } from '../profile/profile-service.js';
import { readHistory, recentTrackSets, recordFeedback } from '../profile/history.js';
import { setMode, downloadedTrackIds, preferredDevice } from '../modes/mode-manager.js';
import * as player from '../player/player-adapter.js';
import { startSession, replaceSelection, plannedTracks } from '../player/queue-manager.js';
import * as ep from '../spotify/endpoints.js';
import { pushMessage } from '../ui/chat-view.js';
import { profileMessage } from '../ui/profile-summary.js';
import { settings } from '../storage/settings.js';
import { simplifyName } from '../core/text.js';

const log = createLogger('dj');
const DEFAULT_COUNT = 15;
const AVG_TRACK_MIN = 3.5;

let session = null;                 // intención acumulada
const sessionTracks = new Set();    // canciones que el DJ ya usó en esta sesión

const status = (s) => setState('dj', { status: s });
const SESSION_TTL_MS = 6 * 3_600_000;

/** Recupera la última sesión (si tiene menos de 6 h) para que «más tranquilo» funcione tras recargar. */
export function initDj() {
  const saved = settings.get('lastSession');
  if (saved?.at && Date.now() - saved.at < SESSION_TTL_MS) session = saved.session;
}

function persistSession() {
  settings.set('lastSession', { at: Date.now(), session });
}

function knownArtistsFor(raw, snapshot) {
  const byId = new Map();
  for (const a of snapshot?.artists ?? []) byId.set(a.id, { id: a.id, name: a.name });
  for (const a of Object.values(raw?.artists ?? {})) if (!byId.has(a.id)) byId.set(a.id, { id: a.id, name: a.name });
  return [...byId.values()];
}

// ---------- entrada principal ----------

export async function handleMessage(text) {
  const { raw, snapshot } = await loadProfileData();
  const intent = interpret(text, { knownArtists: knownArtistsFor(raw, snapshot), hasSession: Boolean(session) });
  log.debug('Intención', { op: intent.operacion, cmd: intent.comando, reconocido: intent.reconocido });

  if (intent.modo) changeMode(intent.modo);

  if (intent.operacion === 'comando') return runCommand(intent.comando);

  if (intent.operacion === 'aclarar') {
    pushMessage({
      role: 'dj',
      text: 'No te entendí del todo. ¿Qué se te antoja?',
      chips: ['Algo tranqui', 'Sorpréndeme', 'Algo para bailar', 'Ayuda'],
    });
    return null;
  }

  // «No repitas» sin nada más: es un ajuste de la sesión.
  if (intent.evitarRepetidas && !intent.reconocido.filter((r) => r !== 'sin repetir').length && session) {
    session.evitarRepetidas = true;
    pushMessage({ role: 'dj', text: 'Anotado: no repito nada de lo que sonó en las últimas horas.' });
    return replan({ modified: true, quiet: true });
  }

  const modified = intent.operacion === 'modificar' && Boolean(session);
  session = mergeIntent(session, intent, snapshot);
  if (!modified) sessionTracks.clear();
  return replan({ modified });
}

// ---------- planificar y reproducir ----------

async function replan({ modified = false, quiet = false } = {}) {
  if (getState().auth.status !== 'signed-in') {
    pushMessage({ role: 'dj', text: 'Primero conecta tu cuenta de Spotify con el botón de arriba.' });
    return null;
  }
  const mode = getState().mode;
  status('thinking');
  try {
    const { raw, enrichment, snapshot } = await loadProfileData();
    if (!raw) {
      pushMessage({ role: 'dj', text: 'Todavía estoy leyendo tu biblioteca. Dame un momento y vuelve a pedírmelo.' });
      refreshProfile();
      return null;
    }

    const downloaded = mode === 'ahorro' ? downloadedTrackIds(raw) : null;
    if (mode === 'ahorro' && !downloaded) {
      pushMessage({
        role: 'dj',
        text: [
          'Estoy en SOLO DESCARGADAS, pero no sé qué tienes descargado: Spotify no se lo dice a las apps.',
          'Marca tus playlists descargadas y las uso sin buscar nada nuevo.',
        ],
        actions: [{ label: 'Marcar mis descargadas', event: 'ui:open-settings', payload: { section: 'descargas' }, primary: true }],
      });
      return null;
    }

    // 0. Artistas pedidos: encontrarlos de verdad antes de elegir nada.
    status('searching');
    // Un tentativo sin género dentro («pon Sin Bandera») cuenta como artista pedido.
    const askedArtists = session.artistasReferencia.filter((a) => !a.tentativo || !a.generos?.length).length;
    const { unresolved, songs } = await resolveReferences(session, raw, mode);
    const missingSongs = await resolveSongs(session, raw, mode, songs);
    if (!songs.length && (askedArtists || missingSongs.length) && !session.artistasReferencia.length && !session.generosIncluidos.length) {
      const msg = notFoundMessage(unresolved, mode);
      for (const title of missingSongs) msg.text.push(`No encontré la canción «${title}». ¿Está bien escrita?`);
      pushMessage(msg);
      return null;
    }
    // Una canción pedida sin más: después siguen canciones parecidas a ella.
    if (songs.length && !session.artistasReferencia.length && !session.generosIncluidos.length && !session.moods.length) {
      const first = songs[0];
      session.artistasReferencia.push({ name: first.artist.split(',')[0].trim(), id: first.artistIds?.[0], relacion: 'similar' });
    }

    // 1. Candidatas.
    const noveltyTarget = session.sorpresa ? 0.6
      : session.novedad ?? Math.min(0.7, 0.3 + (snapshot?.diversity?.noveltyNeed ?? 0) * 0.35);
    // Cuántas canciones: las que pediste (hasta 100), o según el tiempo, o 15.
    const requested = session.cantidad ?? (session.duracionMin ? Math.max(5, Math.round(session.duracionMin / AVG_TRACK_MIN)) : DEFAULT_COUNT);
    const candidates = await gatherCandidates(session, {
      raw, enrichment, profile: snapshot, mode, downloadedTrackIds: downloaded, target: requested,
      wantDiscovery: noveltyTarget >= 0.25 || session.artistasReferencia.length > 0 || session.generosIncluidos.length > 0,
    });

    // 2. Rasgos (ReccoBeats solo en BUSCADOR; si no, estimación por género).
    status('preparing');
    if (mode !== 'ahorro') {
      const missing = candidates.filter((c) => !(c.id in enrichment.features)).map((c) => c.id).slice(0, 200);
      if (missing.length) {
        await fetchMissingFeatures(missing, enrichment.features);
        saveEnrichment(enrichment);
      }
    }
    for (const c of candidates) {
      c.families = familiesOfCandidate(c, snapshot);
      c.features = candidateFeatures(c, snapshot, enrichment.features);
    }

    const exactIds = new Set(session.artistasReferencia.filter((a) => a.id && a.relacion !== 'similar').map((a) => a.id));
    const similarRefs = session.artistasReferencia.filter((a) => a.id && a.relacion === 'similar');

    // Pediste artistas concretos y no hay canciones suyas: decirlo, nunca poner otra cosa.
    if (exactIds.size && !candidates.some((c) => c.artistIds?.some((id) => exactIds.has(id)))) {
      const names = session.artistasReferencia.filter((a) => exactIds.has(a.id)).map((a) => a.name).join(' ni de ');
      pushMessage({ role: 'dj', text: mode === 'ahorro'
        ? `En tus playlists descargadas no hay canciones de ${names}. Cambia a BUSCADOR («ya tengo wifi») para buscarlas.`
        : `Spotify no me devolvió canciones de ${names}. Inténtalo de nuevo en un momento.` });
      return null;
    }
    if (!songs.length && similarRefs.length && mode !== 'ahorro' && !candidates.some((c) => c.origin === 'reference' || c.origin === 'similar')) {
      pushMessage({
        role: 'dj',
        text: `No encontré canciones de ${similarRefs.map((a) => a.name).join(' ni ')} ni de artistas parecidos. Si quieres, pídeme un género o un ánimo.`,
        chips: ['Sorpréndeme', 'Algo tranqui'],
      });
      return null;
    }

    // Para puntuar, un artista de referencia aporta sus géneros (sin cambiar lo que pediste).
    const scoringSession = { ...session };
    if (!session.generosIncluidos.length && similarRefs.length) {
      const refFamilies = new Map();
      for (const ref of similarRefs) {
        const fams = snapshot?.familiesByArtist?.[ref.id]
          ?? candidates.find((c) => c.origin === 'similar')?.familiesHint ?? [];
        for (const f of fams) refFamilies.set(f.family, Math.max(refFamilies.get(f.family) ?? 0, f.weight));
      }
      scoringSession.generosIncluidos = [...refFamilies.keys()].map((family) => ({ family, query: null, label: family }));
    }

    // 3. Puntuación.
    const history = await readHistory();
    const { played2h, played24h } = recentTrackSets(history);
    const ctx = {
      session: scoringSession,
      profile: snapshot,
      weights: getWeights(),
      noveltyTarget,
      knownTracks: new Set(Object.keys(raw.tracks ?? {})),
      knownArtists: new Set(Object.keys(raw.artists ?? {})),
      playedSession: sessionTracks,
      played2h,
      played24h,
      echoArtistId: snapshot?.diversity?.echoChamber && snapshot.diversity.reason === 'artista' ? snapshot.diversity.topArtistId : null,
    };
    const scored = candidates
      .filter((c) => !isExcluded(c, session, c.families))
      .map((c) => ({ ...c, score: scoreCandidate(c, ctx) }))
      .map((c) => ({ ...c, noveltyValue: c.score.noveltyValue }));

    // Que «cuando suena X» no se repita la que ya está sonando ni lo ya encolado.
    const current = getState().player.playing;
    const queuedIds = new Set(modified ? plannedTracks().map((t) => t.id) : []);
    const songIds = new Set(songs.map((t) => t.id));
    let pool = scored.filter((c) => c.id !== current?.id && !songIds.has(c.id) && !(modified && sessionTracks.has(c.id)) && !queuedIds.has(c.id));

    // Si pediste un género (o un artista), lo que no encaja queda fuera mientras haya suficiente.
    const count = Math.max(0, requested - songs.length);
    if (exactIds.size) {
      // «Música de X y Y»: únicamente canciones de esos artistas.
      pool = pool.filter((c) => c.artistIds?.some((id) => exactIds.has(id)));
    } else if (session.epoca) {
      const fromEra = pool.filter((c) => c.eraMatch);
      if (fromEra.length >= Math.min(count, 8)) pool = fromEra;
    }
    if (!exactIds.size && scoringSession.generosIncluidos.length) {
      const fitting = pool.filter((c) => c.score.parts.genero >= 0.45);
      if (fitting.length >= Math.min(count, 8)) pool = fitting;
    }

    if (!pool.length && !songs.length) {
      pushMessage({ role: 'dj', text: mode === 'ahorro'
        ? 'En tus descargadas no encontré nada que encaje con eso. Prueba con algo más general o marca más playlists.'
        : 'No encontré canciones que encajen con eso. ¿Lo intentamos más general?',
      chips: ['Sorpréndeme', 'Algo tranqui'] });
      return null;
    }

    // 4. Selección diversa y orden.
    const referenceIds = new Set(session.artistasReferencia.map((a) => a.id).filter(Boolean));
    // Cuánta música nueva cabe según lo pedido: «para estudiar» = sobre todo conocida.
    // Si pediste artistas concretos, todas pueden ser suyas y no hay tope de canciones nuevas.
    const maxNew = exactIds.size ? count : noveltyTarget <= 0.3 ? Math.ceil(count * 0.3) : noveltyTarget < 0.6 ? Math.ceil(count * 0.6) : count;
    const exactOrder = session.artistasReferencia.filter((a) => exactIds.has(a.id)).map((a) => a.id);
    // Varios artistas pedidos: se reparten parejo; si a uno le faltan canciones, los demás completan.
    const maxPerArtist = Math.max(2, Math.ceil(count / 15));
    const mostListened = exactIds.size > 0 && session.preferencia === 'conocida';
    let chosen = mostListened ? pickMostListened(pool, exactOrder, count, listenScores(raw, history)) : selectDiverse(pool, count, {
      maxPerArtist,
      referenceArtistIds: exactIds.size ? exactIds : referenceIds,
      maxPerReference: exactIds.size ? Math.ceil(count / exactIds.size) : Math.max(3, maxPerArtist),
      maxNew,
    });
    if (!mostListened && exactIds.size > 1 && chosen.length < count) {
      const taken = new Set(chosen.map((c) => c.id));
      chosen = [...chosen, ...selectDiverse(pool.filter((c) => !taken.has(c.id)), count - chosen.length, { maxPerArtist, referenceArtistIds: exactIds, maxPerReference: count, maxNew })];
    }
    const startTrack = modified && current ? pool.find((c) => c.id === current.id) ?? { features: candidateFeatures({ id: current.id, artistIds: current.artistIds }, snapshot, enrichment.features), families: [] } : null;
    // Orden: revuelto si lo pediste (o si pediste varios artistas: nunca en bloques), por artista si dijiste
    // «primero X y luego Y», y si no, con transiciones suaves.
    let sequenced;
    if (!chosen.length) sequenced = { ordered: [], maxJump: 0 };
    else if (session.orden === 'aleatorio' || (exactIds.size > 1 && session.orden !== 'secuencial')) sequenced = { ordered: mixShuffle(chosen), maxJump: null };
    else if (session.orden === 'secuencial' && exactIds.size > 1) sequenced = { ordered: groupByArtistOrder(sequence(chosen).ordered, exactOrder), maxJump: null };
    else sequenced = sequence(chosen, { start: startTrack });
    // Las canciones que pediste por nombre van primero.
    const ordered = [...songs.map((t) => ({ ...t, why: t.reason })), ...sequenced.ordered];
    const { maxJump } = sequenced;
    ordered.forEach((t) => sessionTracks.add(t.id));
    persistSession();

    // 5. Reproducir.
    let deviceId;
    if (mode === 'ahorro') {
      const devices = await player.listDevices().catch(() => []);
      deviceId = preferredDevice(devices)?.id;
      if (!deviceId) {
        pushMessage({ role: 'dj', text: 'Abre la app de Spotify en tu teléfono: tus descargas viven ahí. Si suena en el navegador, sí gasta datos.' });
      }
    }
    const isPlaying = Boolean(getState().player.playing);
    if (modified && isPlaying) await replaceSelection(ordered);
    else if (!(await startSession(ordered, { deviceId }))) return null;

    // 6. Explicar.
    if (!quiet) {
      const newArtists = [...new Set(ordered.filter((t) => t.noveltyValue === 1).map((t) => t.artist.split(',')[0]))];
      const knownCount = ordered.filter((t) => t.noveltyValue === 0).length;
      const text = songs.length
        ? [`Va «${songs[0].title}» de ${songs[0].artist}${songs.length > 1 ? ` y ${songs.length - 1} más que pediste` : ''}.`, ...(ordered.length > songs.length ? [`Luego siguen ${ordered.length - songs.length} en esa onda.`] : [])]
        : sessionIntro(session, { modified, newArtists, knownCount, total: ordered.length, mode, exact: exactIds.size > 0 });
      for (const title of missingSongs) text.push(`No encontré la canción «${title}».`);
      if (session.cantidad && ordered.length < session.cantidad) {
        text.push(`Pediste ${session.cantidad} y encontré ${ordered.length} que encajan${mode === 'ahorro' ? ' en tus descargadas' : ''}.`);
      }
      // Si algún artista no apareció, se dice (con sugerencias de nombre si las hay).
      if (unresolved.length) text.push(...notFoundMessage(unresolved, mode).text);
      pushMessage({
        role: 'dj',
        text,
        tracks: ordered.slice(0, 5).map((t) => ({ ...t, why: t.reason })),
        note: session.reconocido?.length ? `Entendí: ${session.reconocido.join(', ')}.` : null,
        chips: unresolved.flatMap((u) => u.alternatives.map((alt) => `Pon música de ${alt}`)).slice(0, 3),
      });
    }
    log.info(`Sesión: ${ordered.length} canciones, salto máximo ${maxJump}`);
    return ordered;
  } catch (error) {
    log.warn('No se pudo preparar la sesión', error);
    pushMessage({ role: 'dj', kind: 'error', text: userMessage(error) });
    return null;
  } finally {
    status('idle');
  }
}

// ---------- artistas pedidos ----------

/**
 * Busca cada artista pedido (por nombre) y le pone su ID de Spotify.
 * «Jesse y Joy» se prueba primero como un solo nombre antes de separarlo.
 * @returns {Promise<{name:string, status:string, alternatives:string[]}[]>} los que no se encontraron
 */
async function resolveReferences(s, raw, mode) {
  const allowSearch = mode !== 'ahorro';
  const original = [...s.artistasReferencia];
  const refs = [];
  const groups = new Map();
  for (const ref of s.artistasReferencia) {
    if (ref.grupo) {
      if (!groups.has(ref.grupo)) groups.set(ref.grupo, []);
      groups.get(ref.grupo).push(ref);
    } else refs.push(ref);
  }
  for (const [group, members] of groups) {
    const whole = await resolveArtist(group.replace(/ Y /g, ' y ').replace(/ E /g, ' e '), raw, { allowSearch });
    if (whole.status === 'ok') refs.push({ ...members[0], name: whole.artist.name, id: whole.artist.id, grupo: undefined, from: members[0].name });
    else refs.push(...members.map((m) => ({ ...m, grupo: undefined })));
  }

  const unresolved = [];
  const kept = [];
  const songs = [];
  for (const ref of refs) {
    if (ref.id) { kept.push(ref); continue; }
    let result = await resolveArtist(ref.name, raw, { allowSearch });
    let viaResidue = false;
    // «José José boleros»: si el nombre completo no existe, se prueba sin el género.
    if (result.status !== 'ok' && ref.residuo) {
      const alt = await resolveArtist(ref.residuo, raw, { allowSearch });
      if (alt.status === 'ok') { result = alt; viaResidue = true; }
    }
    if (result.status === 'ok') {
      kept.push({ name: result.artist.name, id: result.artist.id, relacion: ref.relacion, from: ref.name });
      // «Daft Punk», «Banda MS»: era un artista, no un género.
      if (ref.tentativo && !viaResidue) {
        s.generosIncluidos = s.generosIncluidos.filter((g) => !(ref.generos ?? []).includes(g.query));
        const inside = simplifyName(ref.name);
        s.reconocido = (s.reconocido ?? []).filter((r) => r === ref.name || !inside.includes(simplifyName(r)));
      }
      continue;
    }
    if (ref.tentativo && ref.generos?.length) continue; // no era un artista: se queda el género que tenía dentro
    // «pon Despacito», «pon Amor Eterno de Rocío Dúrcal»: quizá era una canción.
    if (ref.relacion !== 'similar') {
      const song = (ref.posibleCancion && await findSong(ref.posibleCancion.titulo, ref.posibleCancion.artista, raw, { allowSearch }))
        || await findSong(ref.name, null, raw, { allowSearch });
      if (song) { songs.push(song); continue; }
    }
    unresolved.push({ name: ref.name, status: result.status, alternatives: result.alternatives });
  }
  // Solo se quedan los que existen: el resto se pregunta, no se adivina. En el orden en que los pediste.
  const position = (name) => { const i = original.findIndex((r) => r.name === name || r.grupo === name); return i < 0 ? original.length : i; };
  s.artistasReferencia = kept.map((k, i) => ({ k, i, p: position(k.from ?? k.name) })).sort((a, b) => a.p - b.p || a.i - b.i).map(({ k }) => { const rest = { ...k }; delete rest.from; return rest; });
  return { unresolved, songs };
}

/** Canciones pedidas por nombre («la canción Payaso de Rodeo»). Se añaden a songs; devuelve los títulos que no aparecieron. */
async function resolveSongs(s, raw, mode, songs) {
  const allowSearch = mode !== 'ahorro';
  const missing = [];
  for (const req of s.cancionesPedidas ?? []) {
    const found = await findSong(req.titulo, req.artista ?? null, raw, { allowSearch })
      ?? (req.alternativa ? await findSong(req.alternativa.titulo, req.alternativa.artista, raw, { allowSearch }) : null);
    if (found && !songs.some((t) => t.id === found.id)) songs.push(found);
    else if (!found) missing.push(req.titulo);
  }
  s.cancionesPedidas = []; // solo suenan una vez: «más tranquilo» no las repite
  return missing;
}

function notFoundMessage(unresolved, mode) {
  const text = [];
  for (const u of unresolved) {
    if (u.alternatives.length) text.push(`No encontré a «${u.name}». ¿Quisiste decir ${u.alternatives.map((a) => `«${a}»`).join(', ').replace(/, ([^,]*)$/, ' o $1')}?`);
    else if (mode === 'ahorro') text.push(`No encontré a «${u.name}» en tu biblioteca, y en SOLO DESCARGADAS no busco en Spotify.`);
    else text.push(`No encontré a «${u.name}» en Spotify. ¿Está bien escrito?`);
  }
  return {
    role: 'dj',
    text,
    chips: unresolved.flatMap((u) => u.alternatives.map((alt) => `Pon música de ${alt}`)).slice(0, 3),
  };
}

// ---------- órdenes ----------

function changeMode(mode) {
  const changed = setMode(mode, 'chat');
  if (!changed) return;
  pushMessage({
    role: 'dj',
    text: mode === 'ahorro'
      ? ['Modo SOLO DESCARGADAS activado.', 'No busco música nueva, no cargo portadas y solo uso tus playlists marcadas como descargadas, en la app de Spotify de tu teléfono.']
      : ['Modo BUSCADOR activado.', 'Ya puedo buscar y descubrir música nueva para ti.'],
  });
}

async function runCommand(command) {
  const { player: p } = getState();
  switch (command) {
    case 'next': return player.command('next');
    case 'previous': return player.command('previous');
    case 'repeat':
      if (!p.playing) { pushMessage({ role: 'dj', text: 'Ahorita no suena nada que repetir.' }); return null; }
      return player.command('seek', 0);
    case 'pause': return player.command('pause');
    case 'resume': return player.command('resume');
    case 'volumeUp': return player.command('volume', Math.min(1, (p.volume ?? 0.6) + 0.1));
    case 'volumeDown': return player.command('volume', Math.max(0, (p.volume ?? 0.6) - 0.1));
    case 'modeAhorro': return null; // el cambio ya se hizo y se anunció
    case 'modeBuscador': return null;
    case 'help': pushMessage({ role: 'dj', text: HELP }); return null;
    case 'profile': pushMessage(profileMessage(getState().profile)); return null;
    case 'refreshProfile':
      pushMessage({ role: 'dj', text: 'Releo tu biblioteca completa. Tarda un poco; arriba te digo cómo voy.' });
      await refreshProfile({ force: true });
      pushMessage(profileMessage(getState().profile));
      return null;
    case 'favorites':
      session = mergeIntent(null, { ...emptyIntent(), novedad: 0, preferencia: 'conocida', reconocido: ['tus favoritas'] });
      sessionTracks.clear();
      return replan();
    case 'downloads':
    case 'settings':
      emit('ui:open-settings', { section: command === 'downloads' ? 'descargas' : 'pesos' });
      return null;
    case 'nowPlaying':
      pushMessage({ role: 'dj', text: p.playing ? `Suena «${p.playing.title}» de ${p.playing.artist}.` : 'Ahorita no suena nada.' });
      return null;
    case 'like': return feedback(1);
    case 'dislike': return feedback(-1);
    case 'savePlaylist': return saveSessionAsPlaylist();
    case 'moreLikeThis':
    case 'moreFromArtist': {
      const t = p.playing;
      if (!t?.artistIds?.length) {
        pushMessage({ role: 'dj', text: 'Ahorita no suena nada. Pídeme un artista o un género y armo la sesión.' });
        return null;
      }
      const artist = t.artist.split(',')[0].trim();
      const similar = command === 'moreLikeThis';
      session = mergeIntent(null, {
        ...emptyIntent(),
        artistasReferencia: [{ name: artist, id: t.artistIds[0], relacion: similar ? 'similar' : 'exacto' }],
        generosExcluidos: session?.generosExcluidos ?? [],
        artistasExcluidos: session?.artistasExcluidos ?? [],
        reconocido: [similar ? `parecidas a «${t.title}»` : `más de ${artist}`],
      });
      sessionTracks.clear();
      sessionTracks.add(t.id);
      return replan({ modified: true });
    }
    default: return null;
  }
}

async function feedback(value) {
  const track = getState().player.playing;
  if (!track) {
    pushMessage({ role: 'dj', text: 'Ahorita no suena nada que pueda valorar.' });
    return null;
  }
  await recordFeedback(track.id, track.artistIds ?? [], value);
  if (value > 0) {
    try {
      await ep.saveToLibrary([track.uri]);
      pushMessage({ role: 'dj', text: `Anotado: te gusta «${track.title}». También la guardé en tu biblioteca.` });
    } catch {
      pushMessage({ role: 'dj', text: `Anotado: te gusta «${track.title}». (Spotify no me dejó guardarla en tu biblioteca.)` });
    }
  } else {
    await player.command('next');
    pushMessage({ role: 'dj', text: `La quito. Anoté que «${track.title}» no te late; pesará menos en lo que elija.` });
  }
  return null;
}

async function saveSessionAsPlaylist() {
  const tracks = [...(getState().player.playing ? [getState().player.playing] : []), ...plannedTracks()];
  const uris = [...new Set(tracks.map((t) => t.uri).filter(Boolean))];
  if (!uris.length) {
    pushMessage({ role: 'dj', text: 'Todavía no hay sesión que guardar. Pídeme música primero.' });
    return null;
  }
  const date = new Date().toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
  try {
    const playlist = await ep.createPlaylist(`Personal DJ · ${date}`, 'Sesión armada por Personal DJ');
    await ep.addItemsToPlaylist(playlist.id, uris);
    pushMessage({ role: 'dj', text: [`Guardé ${uris.length} canciones en la playlist «Personal DJ · ${date}».`, 'Si la descargas en la app de Spotify, podrás usarla en el modo SOLO DESCARGADAS.'] });
  } catch (error) {
    pushMessage({
      role: 'dj',
      kind: 'error',
      text: error.code === ErrorCode.FORBIDDEN
        ? 'Spotify no deja a esta app crear playlists (pasa con algunas apps en Development Mode).'
        : userMessage(error),
    });
  }
  return null;
}

/** Para pruebas. */
export function _session() { return session; }
export function _resetSession() { session = null; sessionTracks.clear(); settings.set('lastSession', null); }
