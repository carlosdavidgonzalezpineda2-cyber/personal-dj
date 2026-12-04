// Utilidades PKCE (RFC 7636) con Web Crypto. Sin dependencias.
// code_verifier: 43–128 caracteres de [A-Z a-z 0-9 - . _ ~].
// code_challenge: BASE64URL(SHA-256(ASCII(code_verifier))), sin relleno.

export function base64UrlEncode(bytes) {
  let binary = '';
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < view.length; i += 1) binary += String.fromCharCode(view[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomBytes(length) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

// 64 bytes aleatorios → 86 caracteres base64url, dentro del rango 43–128.
export function generateCodeVerifier() {
  return base64UrlEncode(randomBytes(64));
}

export function isValidCodeVerifier(verifier) {
  return typeof verifier === 'string' && /^[A-Za-z0-9\-._~]{43,128}$/.test(verifier);
}

export async function codeChallengeFromVerifier(verifier) {
  if (!isValidCodeVerifier(verifier)) {
    throw new Error('code_verifier inválido: debe tener 43–128 caracteres permitidos');
  }
  if (!crypto?.subtle) {
    throw new Error('Web Crypto no disponible: abre la app desde 127.0.0.1 o HTTPS');
  }
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return base64UrlEncode(new Uint8Array(digest));
}

export function generateState() {
  return base64UrlEncode(randomBytes(16));
}
