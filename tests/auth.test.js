import { test, assert, assertEqual } from './runner.js';
import { mockFetch, resetState, isTokenUrl } from './helpers.js';
import { handleCallback, getAccessToken, missingScopes, logout } from '../js/auth/auth.js';
import { tokenStore } from '../js/auth/token-store.js';
import { cache } from '../js/storage/cache.js';
import { ErrorCode } from '../js/core/errors.js';
import { config } from '../js/config.js';

const PENDING = 'pdj_pkce_pending';
const pending = (state, extra = {}) => sessionStorage.setItem(PENDING, JSON.stringify({
  verifier: 'v'.repeat(64), state, returnTo: '/', createdAt: Date.now(), ...extra,
}));

test('Sesión: rechaza un callback con state distinto', async () => {
  await resetState();
  pending('correcto');
  let code = null;
  try { await handleCallback('http://127.0.0.1:8888/callback?code=abc&state=otro'); } catch (e) { code = e.code; }
  assertEqual(code, ErrorCode.AUTH_STATE_MISMATCH);
  assertEqual(sessionStorage.getItem(PENDING), null, 'el intento debe borrarse');
});

test('Sesión: rechaza un intento de inicio de sesión caducado', async () => {
  await resetState();
  pending('s1', { createdAt: Date.now() - 11 * 60 * 1000 });
  let code = null;
  try { await handleCallback('http://127.0.0.1:8888/callback?code=abc&state=s1'); } catch (e) { code = e.code; }
  assertEqual(code, ErrorCode.AUTH_STATE_MISMATCH);
});

test('Sesión: el canje envía code_verifier y nunca client_secret', async () => {
  await resetState();
  pending('s2', { returnTo: '//malicioso.com' });
  let body = null;
  mockFetch((url, init) => {
    if (isTokenUrl(url)) { body = new URLSearchParams(init.body); return { body: { access_token: 'AT', refresh_token: 'RT', expires_in: 3600, scope: 'streaming' } }; }
    return { status: 404 };
  });
  const returnTo = await handleCallback('http://127.0.0.1:8888/callback?code=abc&state=s2');
  assertEqual(body.get('grant_type'), 'authorization_code');
  assertEqual(body.get('code_verifier'), 'v'.repeat(64));
  assert(!body.has('client_secret'), 'no debe haber client_secret');
  assertEqual(returnTo, '/', 'returnTo externo debe descartarse:');
  assertEqual(await tokenStore.getRefreshToken(), 'RT');
});

test('Sesión: varias peticiones simultáneas provocan una sola renovación', async () => {
  await resetState();
  await tokenStore.setRefreshToken('RT-1');
  const calls = mockFetch(async () => { await new Promise((r) => setTimeout(r, 40)); return { body: { access_token: 'AT-2', expires_in: 3600 } }; });
  const tokens = await Promise.all([getAccessToken(), getAccessToken(), getAccessToken()]);
  assertEqual(new Set(tokens).size, 1);
  assertEqual(calls.length, 1, 'renovaciones:');
});

test('Sesión: conserva el refresh token anterior si Spotify no envía uno nuevo', async () => {
  await resetState();
  await tokenStore.setRefreshToken('RT-1');
  mockFetch(() => ({ body: { access_token: 'AT-2', expires_in: 3600 } }));
  await getAccessToken();
  assertEqual(await tokenStore.getRefreshToken(), 'RT-1');
});

test('Sesión: invalid_grant cierra la sesión', async () => {
  await resetState();
  await tokenStore.setRefreshToken('RT-gastado');
  mockFetch(() => ({ status: 400, body: { error: 'invalid_grant' } }));
  let code = null;
  try { await getAccessToken(); } catch (e) { code = e.code; }
  assertEqual(code, ErrorCode.AUTH_REFRESH_FAILED);
  assertEqual(await tokenStore.getRefreshToken(), null, 'la sesión debió borrarse');
});

test('Sesión: si otra pestaña ya rotó el token, se reintenta con el nuevo', async () => {
  await resetState();
  await tokenStore.setRefreshToken('RT-viejo');
  mockFetch(async (url, init) => {
    const used = new URLSearchParams(init.body).get('refresh_token');
    if (used === 'RT-viejo') {
      await tokenStore.setRefreshToken('RT-nuevo'); // simula a la otra pestaña
      return { status: 400, body: { error: 'invalid_grant' } };
    }
    return { body: { access_token: 'AT-ok', expires_in: 3600 } };
  });
  assertEqual(await getAccessToken(), 'AT-ok');
  assertEqual(await tokenStore.getRefreshToken(), 'RT-nuevo');
});

test('Sesión: detecta permisos que Spotify no concedió', async () => {
  await resetState();
  await tokenStore.setGrantedScopes(config.scopes.filter((s) => s !== 'user-library-modify').join(' '));
  const missing = await missingScopes();
  assertEqual(missing.join(','), 'user-library-modify');
});

test('Sesión: cerrar sesión borra tokens y datos guardados', async () => {
  await resetState();
  await tokenStore.setRefreshToken('RT');
  await cache.set('spotify:/v1/me', { id: 'u1' }, 60_000);
  await logout();
  assertEqual(await tokenStore.getRefreshToken(), null);
  assertEqual(await cache.get('spotify:/v1/me'), undefined);
});
