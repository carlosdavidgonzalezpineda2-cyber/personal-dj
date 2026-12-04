// Dónde viven los tokens:
//   access token  → solo en memoria (desaparece al cerrar o recargar la pestaña)
//   refresh token → IndexedDB, para no iniciar sesión cada vez (decisión de uso personal)
// Ningún token se escribe en localStorage, en la URL ni en la consola.

import { db } from '../storage/db.js';
import { createLogger } from '../core/logger.js';

const log = createLogger('token-store');
const REFRESH_KEY = 'spotify_refresh_token';
const SCOPES_KEY = 'spotify_granted_scopes';

let access = null;           // { value, expiresAt }
let refreshFallback = null;  // si IndexedDB no está disponible

export const tokenStore = {
  setAccessToken(value, expiresInSeconds) {
    access = { value, expiresAt: Date.now() + expiresInSeconds * 1000 };
  },

  getAccessToken(marginMs = 0) {
    if (!access) return null;
    if (Date.now() + marginMs >= access.expiresAt) return null;
    return access.value;
  },

  accessExpiresAt() {
    return access?.expiresAt ?? null;
  },

  clearAccessToken() {
    access = null;
  },

  async setRefreshToken(value) {
    try {
      await db.set('kv', REFRESH_KEY, value);
      refreshFallback = null;
    } catch (error) {
      log.warn('IndexedDB no disponible; la sesión durará solo mientras la pestaña esté abierta', error);
      refreshFallback = value;
    }
  },

  async getRefreshToken() {
    if (refreshFallback) return refreshFallback;
    try {
      return (await db.get('kv', REFRESH_KEY)) ?? null;
    } catch {
      return null;
    }
  },

  async setGrantedScopes(scopeString) {
    try { await db.set('kv', SCOPES_KEY, scopeString ?? ''); } catch { /* no crítico */ }
  },

  async getGrantedScopes() {
    try { return ((await db.get('kv', SCOPES_KEY)) ?? '').split(' ').filter(Boolean); } catch { return []; }
  },

  async clearAll() {
    access = null;
    refreshFallback = null;
    try {
      await db.delete('kv', REFRESH_KEY);
      await db.delete('kv', SCOPES_KEY);
    } catch { /* nada que borrar */ }
  },
};
