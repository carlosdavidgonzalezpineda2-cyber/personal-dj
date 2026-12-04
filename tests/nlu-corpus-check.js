// Compara lo que entiende el intérprete con lo esperado en nlu-corpus.js.
// checkCase(texto, esperado) → lista de diferencias (vacía si todo cuadra).

import { interpret } from '../js/nlu/interpreter.js';
import { simplifyName } from '../js/core/text.js';
import { CORPUS, KNOWN_ARTISTS } from './nlu-corpus.js';

const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

export function checkCase(text, exp) {
  const i = interpret(text, { knownArtists: exp.known ? KNOWN_ARTISTS : [], hasSession: Boolean(exp.ses) });
  const diffs = [];
  const want = (label, ok, got) => { if (!ok) diffs.push(`${label}: ${JSON.stringify(got)}`); };

  if ('op' in exp) want('op', i.operacion === exp.op, i.operacion);
  if ('cmd' in exp) want('cmd', i.comando === exp.cmd, i.comando);
  if ('inc' in exp) want('inc', same(i.generosIncluidos.map((g) => g.query), exp.inc), i.generosIncluidos.map((g) => g.query));
  if ('exc' in exp) want('exc', same(i.generosExcluidos.map((g) => g.query), exp.exc), i.generosExcluidos.map((g) => g.query));
  const arts = i.artistasReferencia.map((a) => `${simplifyName(a.name)}|${a.relacion}${a.tentativo ? '?' : ''}`);
  const expArts = (exp.art ?? []).map((a) => { const [n, r] = a.split('|'); return `${simplifyName(n)}|${r}`; });
  want('art', same(arts, expArts), arts);
  if ('aexc' in exp) want('aexc', same(i.artistasExcluidos.map((a) => simplifyName(a.name)), exp.aexc.map(simplifyName)), i.artistasExcluidos.map((a) => a.name));
  if ('moods' in exp) want('moods', same(i.moods, exp.moods), i.moods);
  if ('ctx' in exp) want('ctx', i.contexto === exp.ctx, i.contexto);
  if ('era' in exp) want('era', i.epoca?.from === exp.era, i.epoca);
  if ('modo' in exp) want('modo', i.modo === exp.modo, i.modo);
  if ('nov' in exp) want('nov', exp.nov === 'alta' ? i.novedad >= 0.6 : i.novedad != null && i.novedad <= 0.2, i.novedad);
  if ('n' in exp) want('n', i.cantidad === exp.n, i.cantidad);
  if ('orden' in exp) want('orden', i.orden === exp.orden, i.orden);
  if ('dur' in exp) want('dur', i.duracionMin === exp.dur, i.duracionMin);
  if ('sorp' in exp) want('sorp', i.sorpresa === exp.sorp, i.sorpresa);
  if ('noRep' in exp) want('noRep', i.evitarRepetidas === exp.noRep, i.evitarRepetidas);
  if ('E' in exp) want('E', exp.E === 'baja' ? i.energia?.max <= 0.5 : i.energia?.min >= 0.6, i.energia);
  if ('song' in exp) want('song', same((i.cancionesPedidas ?? []).map((s) => simplifyName(s.titulo)), exp.song.map(simplifyName)), i.cancionesPedidas);
  if ('d' in exp) {
    for (const [k, sign] of Object.entries(exp.d)) want(`delta.${k}`, Math.sign(i.deltas[k] ?? 0) === sign, i.deltas);
  }
  return diffs;
}

export function runCorpus() {
  return CORPUS.map(([text, exp]) => ({ text, diffs: checkCase(text, exp) }));
}
