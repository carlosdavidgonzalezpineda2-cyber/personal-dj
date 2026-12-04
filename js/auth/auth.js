// Authorization Code Flow with PKCE para Spotify. Sin Client Secret.
//
// 1. login(): crea code_verifier + state, los guarda en sessionStorage y
//    redirige a accounts.spotify.com/authorize con el code_challenge (S256).
// 2. handleCallback(): en /callback valida el state, canjea el code por tokens
//    enviando el code_verifier y borra los datos temporales.
// 3. getAccessToken(): devuelve un token válido; si caducó, lo renueva con el
//    refresh token (una sola renovación en vuelo aunque la pidan varios módulos).

import { config } from '../config.js';
import { generateCodeVerifier, codeChallengeFromVerifier, generateState } from './pkce.js';
import { tokenStore } from './token-store.js';
import { AppError, ErrorCode } from '../core/errors.js';
import { createLogger } from '../core/logger.js';
import { emit } from '../core/event-bus.js';

const log = createLogger('auth');
const PENDING_KEY = 'pdj_pkce_pending';
const PENDING_MAX_AGE_MS = 10 * 60 * 1000; // un intento de login caduca a los 10 minutos

let refreshInFlight = null;

export async function login({ returnTo = '/' } = {}) {
  const verifier = generateCodeVerifier();
  const challenge = await codeChallengeFromVerifier(verifier);
  const state = generateState();

  sessionStorage.setItem(PENDING_KEY, JSON.stringify({
    verifier,
    state,
    returnTo: sanitizeReturnTo(returnTo),
    createdAt: Date.now(),
  }));

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: config.clientId,
    scope: config.scopes.join(' '),
    redirect_uri: config.redirectUri,
    code_challenge_method: 'S256',
    code_challenge: challenge,
    state,
  });
  window.location.assign(`${config.endpoints.authorize}?${params}`);
}

export async function handleCallback(url = window.location.href) {
  const params = new URL(url).searchParams;
  const pending = readPending();
  sessionStorage.removeItem(PENDING_KEY); // un solo uso, pase lo que pase

  if (params.get('error')) {
    throw new AppError(ErrorCode.AUTH_DENIED, `Spotify devolvió: ${params.get('error')}`);
  }
  const code = params.get('code');
  const state = params.get('state');
  if (!code || !pending || !state || state !== pending.state) {
    throw new AppError(ErrorCode.AUTH_STATE_MISMATCH, 'El state no coincide o falta el code');
  }
  if (Date.now() - pending.createdAt > PENDING_MAX_AGE_MS) {
    throw new AppError(ErrorCode.AUTH_STATE_MISMATCH, 'El intento de inicio de sesión caducó');
  }

  const tokens = await tokenRequest({
    grant_type: 'authorization_code',
    code,
    redirect_uri: config.redirectUri,
    client_id: config.clientId,
    code_verifier: pending.verifier,
  }, ErrorCode.AUTH_EXCHANGE_FAILED);

  await saveTokens(tokens);
  log.info('Sesión iniciada');
  emit('auth:changed', { signedIn: true });
  return pending.returnTo;
}

export async function getAccessToken() {
  const current = tokenStore.getAccessToken(config.tokenRefreshMarginMs);
  if (current) return current;
  return refreshAccessToken();
}

export function refreshAccessToken() {
  if (!refreshInFlight) {
    refreshInFlight = doRefresh().finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}

async function doRefresh() {
  const refreshToken = await tokenStore.getRefreshToken();
  if (!refreshToken) throw new AppError(ErrorCode.AUTH_REQUIRED, 'No hay sesión guardada');
  try {
    const tokens = await tokenRequest({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: config.clientId,
    }, ErrorCode.AUTH_REFRESH_FAILED);
    await saveTokens(tokens, refreshToken);
    return tokens.access_token;
  } catch (error) {
    // invalid_grant = el refresh token ya no sirve: se borra la sesión.
    if (error.code === ErrorCode.AUTH_REFRESH_FAILED && error.detail === 'invalid_grant') {
      await tokenStore.clearAll();
      emit('auth:changed', { signedIn: false, reason: 'expired' });
    }
    throw error;
  }
}

export async function restoreSession() {
  try {
    await getAccessToken();
    return true;
  } catch (error) {
    if (error.code !== ErrorCode.AUTH_REQUIRED) log.warn('No se pudo restaurar la sesión', error);
    return false;
  }
}

export async function hasStoredSession() {
  return Boolean(tokenStore.getAccessToken() || await tokenStore.getRefreshToken());
}

export async function logout() {
  await tokenStore.clearAll();
  emit('auth:changed', { signedIn: false, reason: 'logout' });
}

export function grantedScopes() {
  return tokenStore.getGrantedScopes();
}

// ---------- internos ----------

async function tokenRequest(body, failureCode) {
  let response;
  try {
    response = await fetch(config.endpoints.token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(body),
    });
  } catch (cause) {
    throw new AppError(ErrorCode.NETWORK, 'Sin conexión con accounts.spotify.com', { cause });
  }
  let json = null;
  try { json = await response.json(); } catch { /* cuerpo vacío */ }
  if (!response.ok || !json?.access_token) {
    // Solo el código de error de OAuth; nunca el cuerpo completo.
    throw new AppError(failureCode, `Spotify rechazó la petición de token (${response.status})`, {
      status: response.status,
      detail: json?.error ?? null,
    });
  }
  return json;
}

async function saveTokens(tokens, previousRefreshToken = null) {
  tokenStore.setAccessToken(tokens.access_token, Number(tokens.expires_in) || 3600);
  // Spotify puede rotar el refresh token; si no envía uno nuevo, se conserva el anterior.
  const refresh = tokens.refresh_token ?? previousRefreshToken;
  if (refresh) await tokenStore.setRefreshToken(refresh);
  if (tokens.scope) await tokenStore.setGrantedScopes(tokens.scope);
}

function readPending() {
  try {
    return JSON.parse(sessionStorage.getItem(PENDING_KEY));
  } catch {
    return null;
  }
}

// Solo rutas relativas del mismo sitio: evita redirecciones abiertas.
function sanitizeReturnTo(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '/';
  return value;
}
