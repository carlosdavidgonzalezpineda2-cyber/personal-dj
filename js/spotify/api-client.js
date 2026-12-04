// Cliente HTTP de la Spotify Web API.
// - Añade el token y renueva una vez ante 401.
// - 429: si el cuerpo dice QUOTA_EXCEEDED se detiene; si es límite de velocidad,
//   espera Retry-After (máx. 10 s) y reintenta hasta 2 veces.
// - 5xx: un reintento con espera corta.
// - Nunca registra cabeceras ni cuerpos con tokens.
// En la fase 4 se añadirán caché y presupuesto de llamadas (quota.js).

import { config } from '../config.js';
import { getAccessToken, refreshAccessToken } from '../auth/auth.js';
import { AppError, ErrorCode, errorFromStatus } from '../core/errors.js';
import { createLogger } from '../core/logger.js';

const log = createLogger('api');
const MAX_RETRY_AFTER_S = 10;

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
 * @param {object} [options.body]          Se envía como JSON.
 * @param {boolean} [options.throwOnError=true]  Si es false devuelve { ok:false, status, data } en vez de lanzar.
 * @returns {Promise<{ok:boolean,status:number,data:any,headers:Headers}>}
 */
export async function spotifyRequest(path, options = {}) {
  const { method = 'GET', query, body, throwOnError = true } = options;
  const url = buildUrl(path, query);
  let authRetried = false;
  let rateRetries = 0;
  let serverRetries = 0;

  for (;;) {
    const token = await getAccessToken();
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
      return { ok: false, status: 0, data: null, headers: new Headers(), error };
    }

    const data = await parseBody(response);

    if (response.status === 401 && !authRetried) {
      authRetried = true;
      await refreshAccessToken();
      continue;
    }

    if (response.status === 429) {
      const reason = data?.reason ?? data?.error?.reason;
      const retryAfter = Number(response.headers.get('Retry-After')) || 1;
      if (reason !== 'QUOTA_EXCEEDED' && rateRetries < 2 && retryAfter <= MAX_RETRY_AFTER_S) {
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
      return { ok: false, status: response.status, data, headers: response.headers, error };
    }

    return { ok: true, status: response.status, data, headers: response.headers };
  }
}

export const api = {
  get: (path, query, opts) => spotifyRequest(path, { ...opts, method: 'GET', query }),
  put: (path, body, opts) => spotifyRequest(path, { ...opts, method: 'PUT', body }),
  post: (path, body, opts) => spotifyRequest(path, { ...opts, method: 'POST', body }),
  del: (path, body, opts) => spotifyRequest(path, { ...opts, method: 'DELETE', body }),
};
