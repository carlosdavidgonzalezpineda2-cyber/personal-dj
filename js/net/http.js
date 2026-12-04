// Petición HTTP genérica con límite de tiempo y reintentos.
// La usan los servicios externos (MusicBrainz, ListenBrainz, ReccoBeats).
// El cliente de Spotify tiene su propia lógica porque maneja tokens y cuota.

import { AppError, ErrorCode } from '../core/errors.js';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * @param {string} url
 * @param {object} [options]
 * @param {number} [options.timeoutMs=10000]
 * @param {number} [options.retries=0]          Reintentos ante red caída, 429 o 5xx.
 * @param {number} [options.backoffMs=1000]     Espera base; crece con cada intento.
 * @param {object} [options.headers]
 * @returns {Promise<{ok:boolean,status:number,data:any,headers:Headers|null}>}
 */
export async function fetchJson(url, options = {}) {
  const { timeoutMs = 10_000, retries = 0, backoffMs = 1000, headers = {} } = options;
  let lastError = null;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        headers: { Accept: 'application/json', ...headers },
        signal: controller.signal,
      });
      clearTimeout(timer);
      const retryable = response.status === 429 || response.status >= 500;
      if (retryable && attempt < retries) {
        const retryAfter = Number(response.headers.get('Retry-After'));
        await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : backoffMs * (attempt + 1));
        continue;
      }
      const text = await response.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch { data = null; }
      return { ok: response.ok, status: response.status, data, headers: response.headers };
    } catch (cause) {
      clearTimeout(timer);
      lastError = cause;
      if (attempt < retries) {
        await sleep(backoffMs * (attempt + 1));
        continue;
      }
    }
  }

  const timedOut = lastError?.name === 'AbortError';
  throw new AppError(timedOut ? ErrorCode.TIMEOUT : ErrorCode.NETWORK,
    timedOut ? `Sin respuesta a tiempo de ${new URL(url).host}` : `Sin conexión con ${new URL(url).host}`,
    { cause: lastError });
}
