// Página de diagnóstico (fase 0): ejecuta las comprobaciones y arma un informe
// copiable sin tokens ni datos personales.

import { config } from '../config.js';
import { login, logout, restoreSession, grantedScopes } from '../auth/auth.js';
import { userMessage } from '../core/errors.js';
import { buildChecks } from './checks.js?v=4';
import { checkPlaybackSdk } from './sdk-check.js?v=4';
import { registerServiceWorker } from '../pwa/register-sw.js';
import { on } from '../core/event-bus.js';

// En el diagnóstico no hay sesión de música que cortar: una versión nueva se aplica sola.
on('pwa:update-ready', ({ apply }) => apply());
registerServiceWorker();

const $ = (id) => document.getElementById(id);
const els = {
  session: $('diag-session'),
  connect: $('diag-connect'),
  run: $('diag-run'),
  sdk: $('diag-sdk'),
  copy: $('diag-copy'),
  logout: $('diag-logout'),
  summary: $('diag-summary'),
  results: $('diag-results'),
  meta: $('diag-meta'),
};

const VERDICT_LABEL = {
  ok: 'Funciona',
  blocked: 'Bloqueado, como se esperaba',
  unexpected: 'Distinto de lo esperado',
  error: 'Error',
  skipped: 'Omitida',
  running: 'Probando…',
};

const report = { results: [], cspViolations: [] };

// Cualquier bloqueo de la política de seguridad queda en el informe (útil para la fase 5).
document.addEventListener('securitypolicyviolation', (event) => {
  report.cspViolations.push({ directive: event.effectiveDirective, blocked: String(event.blockedURI).split('?')[0] });
});

function verdictFor(expect, r) {
  if (!r) return 'error';
  const status = r.status;
  if (expect === 'available') return r.ok ? 'ok' : 'unexpected';
  if (expect === 'removed') return [403, 404, 410].includes(status) ? 'blocked' : r.ok ? 'unexpected' : 'error';
  if (expect === 'invalid') return status === 400 ? 'blocked' : 'unexpected';
  return 'error';
}

function rowFor(check) {
  const li = document.createElement('li');
  li.className = 'diag-row';
  li.dataset.verdict = 'running';
  const label = document.createElement('span');
  label.className = 'diag-row__label';
  label.textContent = check.label;
  const verdict = document.createElement('span');
  verdict.className = 'diag-row__verdict';
  verdict.textContent = VERDICT_LABEL.running;
  const status = document.createElement('span');
  status.className = 'diag-row__status';
  const note = document.createElement('span');
  note.className = 'diag-row__note';
  li.append(label, verdict, status, note);
  return { li, verdict, status, note };
}

function setRow(row, result) {
  row.li.dataset.verdict = result.verdict;
  row.verdict.textContent = VERDICT_LABEL[result.verdict];
  row.status.textContent = result.status ? `HTTP ${result.status}` : '';
  row.note.textContent = result.note ?? '';
}

function groupList(name) {
  let section = els.results.querySelector(`[data-group="${CSS.escape(name)}"]`);
  if (!section) {
    section = document.createElement('section');
    section.className = 'diag-group';
    section.dataset.group = name;
    const h2 = document.createElement('h2');
    h2.textContent = name;
    const ul = document.createElement('ul');
    ul.className = 'diag-list';
    section.append(h2, ul);
    els.results.append(section);
  }
  return section.querySelector('ul');
}

function renderSummary() {
  const counts = report.results.reduce((acc, r) => ({ ...acc, [r.verdict]: (acc[r.verdict] ?? 0) + 1 }), {});
  const parts = [
    `${counts.ok ?? 0} funcionan`,
    `${counts.blocked ?? 0} bloqueadas como se esperaba`,
    `${counts.unexpected ?? 0} distintas de lo esperado`,
    `${counts.error ?? 0} con error`,
  ];
  els.summary.textContent = `Resultado: ${parts.join(', ')}.`;
  els.summary.hidden = false;
}

async function runAll() {
  els.run.disabled = true;
  els.copy.disabled = true;
  els.results.replaceChildren();
  report.results = [];
  const ctx = {};

  for (const check of buildChecks(ctx)) {
    const row = rowFor(check);
    groupList(check.group).append(row.li);
    const skipReason = check.skip?.();
    let result;
    if (skipReason) {
      result = { verdict: 'skipped', status: 0, note: skipReason };
    } else {
      try {
        const { r, note, forceVerdict } = await check.run();
        result = { verdict: forceVerdict ?? verdictFor(check.expect, r), status: r?.status ?? 0, note: note ?? '' };
      } catch (error) {
        // Para errores propios de Spotify, el mensaje para el usuario; para fallos de código, el detalle técnico.
        const note = error?.code ? userMessage(error) : `Error interno: ${error?.message ?? error}`;
        result = { verdict: 'error', status: error.status ?? 0, note };
      }
    }
    setRow(row, result);
    report.results.push({ id: check.id, expect: check.expect, ...result });
  }

  renderSummary();
  els.run.disabled = false;
  els.copy.disabled = false;
}

async function runSdk() {
  els.sdk.disabled = true;
  const check = { id: 'web-playback-sdk', label: 'Web Playback SDK: crear el dispositivo «Personal DJ»' };
  const row = rowFor(check);
  groupList('Reproductor del navegador').append(row.li);
  const result = await checkPlaybackSdk();
  setRow(row, result);
  report.results = report.results.filter((r) => r.id !== check.id);
  report.results.push({ id: check.id, expect: 'available', ...result });
  renderSummary();
  els.copy.disabled = false;
  els.sdk.disabled = false;
}

async function copyReport() {
  const payload = {
    generado: new Date().toISOString(),
    redirectUri: config.redirectUri,
    navegador: navigator.userAgent,
    scopesConcedidos: await grantedScopes(),
    scopesPedidos: config.scopes,
    resultados: report.results,
    bloqueosCSP: report.cspViolations,
  };
  const text = JSON.stringify(payload, null, 2);
  try {
    await navigator.clipboard.writeText(text);
    els.copy.textContent = 'Informe copiado';
  } catch {
    // Sin permiso de portapapeles: se muestra para copiar a mano.
    const pre = document.createElement('pre');
    pre.className = 'diag-raw';
    pre.textContent = text;
    els.results.append(pre);
    els.copy.textContent = 'Informe mostrado abajo';
  }
  setTimeout(() => { els.copy.textContent = 'Copiar informe'; }, 2500);
}

function showSignedIn(signedIn) {
  els.session.textContent = signedIn ? 'Cuenta de Spotify conectada.' : 'Conecta tu cuenta para empezar.';
  els.connect.hidden = signedIn;
  els.run.hidden = !signedIn;
  els.sdk.hidden = !signedIn;
  els.copy.hidden = !signedIn;
  els.logout.hidden = !signedIn;
}

els.meta.textContent = `Redirect URI en uso: ${config.redirectUri}`;
els.connect.addEventListener('click', () => login({ returnTo: window.location.pathname }));
els.run.addEventListener('click', runAll);
els.sdk.addEventListener('click', runSdk);
els.copy.addEventListener('click', copyReport);
els.logout.addEventListener('click', async () => { await logout(); showSignedIn(false); });

if (!window.isSecureContext) {
  els.session.textContent = 'Esta página no está en un contexto seguro. Ábrela desde http://127.0.0.1:8888 o por HTTPS.';
  els.connect.disabled = true;
} else {
  showSignedIn(await restoreSession());
}
