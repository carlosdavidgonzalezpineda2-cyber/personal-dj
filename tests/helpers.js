// Utilidades de prueba: fetch simulado y limpieza de estado entre pruebas.

import { cache } from '../js/storage/cache.js';
import { quota } from '../js/spotify/quota.js';
import { tokenStore } from '../js/auth/token-store.js';
import { setState } from '../js/core/store.js';
import { clearInFlight } from '../js/spotify/api-client.js';

const realFetch = window.fetch.bind(window);

/**
 * Sustituye fetch. handler(url: URL, init) devuelve { status, body, headers } o un Promise de eso.
 * Devuelve la lista de llamadas para inspeccionarlas.
 */
export function mockFetch(handler) {
  const calls = [];
  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url ?? String(input));
    calls.push({ url, init });
    const reply = await handler(url, init, calls.length);
    if (reply instanceof Error) throw reply;
    const { status = 200, body = null, headers = {} } = reply ?? {};
    const text = body === null ? '' : typeof body === 'string' ? body : JSON.stringify(body);
    return new Response(status === 204 ? null : text, {
      status,
      headers: { 'Content-Type': 'application/json', ...headers },
    });
  };
  return calls;
}

export function restoreFetch() {
  window.fetch = realFetch;
}

export async function resetState() {
  restoreFetch();
  clearInFlight();
  await cache.clear();
  await quota.reset();
  await tokenStore.clearAll();
  sessionStorage.clear();
  setState('mode', 'buscador');
}

/** Sesión válida sin pasar por Spotify. */
export async function fakeSession(token = 'AT-1', refresh = 'RT-1') {
  tokenStore.setAccessToken(token, 3600);
  await tokenStore.setRefreshToken(refresh);
}

export const isTokenUrl = (url) => url.host === 'accounts.spotify.com' && url.pathname === '/api/token';
export const isApi = (url, path) => url.host === 'api.spotify.com' && url.pathname === `/v1${path}`;
