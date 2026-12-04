// Cliente HTTP de la Spotify Web API.
//
// Antes de pedir:
//   1. Comprueba la cuota y el modo (quota.check).
//   2. Si la petición es GET con cacheTtl, mira la caché.
//   3. Si ya hay una petición idéntica en vuelo, comparte su resultado.
// Al pedir:
//   - Añade el token y renueva una vez ante 401.
//   - 429 por velocidad: espera Retry-After (máx. 10 s), hasta 2 reintentos.
//   - 429 con QUOTA_EXCEEDED: bloquea las categorías no esenciales hasta la hora indicada.
//   - 5xx: un reintento con espera corta.
// Nunca registra cabeceras ni cuerpos con tokens.

import { config } from '../config.js';
import { getAccessToken, refreshAccessToken } from '../auth/auth.js';
import { AppError, ErrorCode, errorFromStatus } from '../core/errors.js';
import { createLogger } from '../core/logger.js';
import { cache } from '../storage/cache.js';
import { quota } from './quota.js';

const log = createLogger('api');
const MAX_RETRY_AFTER_S = 10;
const inFlight = new Map(); // url -> Promise

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function buildUrl(path, query) {
  const url = new URL(path.startsWith('http') ? path : `${config.endpoints.api}${path}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, value);
  }
  return url;
}

async function parseBody(response) {
  if (response.status === 204) return null;
  const text = await response.text();
  if (!text) return null;
  try { return JSON.parse(text); } catch { return text; }
}

/**
 * @param {string} path  Ruta relativa a /v1 (p. ej. "/me/top/artists") o URL absoluta de Spotify.
 * @param {object} [options]
 * @param {string} [options.method='GET']
 * @param {object} [options.query]
 * @param {object} [options.body]              Se envía como JSON.
 * @param {string} [options.category='catalog'] Categoría de cuota (ver quota.js).
 * @param {number} [options.cacheTtl]          Solo GET: milisegundos que vale la respuesta en caché.
 * @param {boolean} [options.throwOnError=true] Si es false devuelve { ok:false, status, data, error }.
 * @returns {Promise<{ok:boolean,status:number,data:any,fromCache?:boolean}>}
 */
export async function spotifyRequest(path, options = {}) {
  const { method = 'GET', query, body, category = 'catalog', cacheTtl, throwOnError = true } = options;
  const url = buildUrl(path, query);
  const cacheKey = `spotify:${url.pathname}${url.search}`;
  const cacheable = method === 'GET' && cacheTtl > 0;

  try {
    quota.check(category);
  } catch (error) {
    // Sin permiso para llamar, una copia caducada es mejor que nada.
    if (cacheable) {
      const stale = await cache.get(cacheKey, { allowStale: true });
      if (stale !== undefined) return { ok: true, status: 200, data: stale, fromCache: true, stale: true };
    }
    if (throwOnError) throw error;
    return { ok: false, status: 0, data: null, error };
  }

  if (cacheable) {
    const hit = await cache.get(cacheKey);
    if (hit !== undefined) return { ok: true, status: 200, data: hit, fromCache: true };
  }

  if (method === 'GET' && inFlight.has(url.href)) return inFlight.get(url.href);

  const promise = send(url, { method, body, category, throwOnError }).then(async (result) => {
    if (cacheable && result.ok) await cache.set(cacheKey, result.data, cacheTtl);
    return result;
  });

  if (method === 'GET') {
    inFlight.set(url.href, promise);
    promise.finally(() => inFlight.delete(url.href)).catch(() => {});
  }
  return promise;
}

async function send(url, { method, body, category, throwOnError }) {
  let authRetried = false;
  let rateRetries = 0;
  let serverRetries = 0;

  for (;;) {
    const token = await getAccessToken();
    quota.record(category);
    let response;
    try {
      response = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (cause) {
      const error = new AppError(ErrorCode.NETWORK, `Sin conexión (${method} ${url.pathname})`, { cause });
      if (throwOnError) throw error;
      return { ok: false, status: 0, data: null, error };
    }

    const data = await parseBody(response);

    if (response.status === 401 && !authRetried) {
      authRetried = true;
      await refreshAccessToken({ force: true });
      continue;
    }

    if (response.status === 429) {
      const reason = data?.reason ?? data?.error?.reason;
      const retryAfter = Number(response.headers.get('Retry-After')) || 1;
      if (reason === 'QUOTA_EXCEEDED') {
        await quota.markExceeded(retryAfter);
        log.warn(`Cuota de Spotify agotada; pausa de ${retryAfter}s`);
      } else if (rateRetries < 2 && retryAfter <= MAX_RETRY_AFTER_S) {
        rateRetries += 1;
        log.warn(`429 en ${url.pathname}; reintento en ${retryAfter}s`);
        await sleep(retryAfter * 1000);
        continue;
      }
    }

    if (response.status >= 500 && serverRetries < 1) {
      serverRetries += 1;
      await sleep(800);
      continue;
    }

    if (!response.ok) {
      const error = errorFromStatus(response.status, data);
      if (throwOnError) throw error;
      return { ok: false, status: response.status, data, error };
    }

    return { ok: true, status: response.status, data };
  }
}

/** Para pruebas y para cerrar sesión. */
export function clearInFlight() {
  inFlight.clear();
}

export const api = {
  get: (path, query, opts) => spotifyRequest(path, { ...opts, method: 'GET', query }),
  put: (path, body, opts) => spotifyRequest(path, { ...opts, method: 'PUT', body }),
  post: (path, body, opts) => spotifyRequest(path, { ...opts, method: 'POST', body }),
  del: (path, body, opts) => spotifyRequest(path, { ...opts, method: 'DELETE', body }),
};
