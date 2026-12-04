import { test, assert, assertEqual } from './runner.js';
import {
  codeChallengeFromVerifier,
  generateCodeVerifier,
  generateState,
  isValidCodeVerifier,
  base64UrlEncode,
} from '../js/auth/pkce.js';

// Vector oficial del RFC 7636, apéndice B.
test('PKCE: el challenge coincide con el vector del RFC 7636', async () => {
  const challenge = await codeChallengeFromVerifier('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk');
  assertEqual(challenge, 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
});

test('PKCE: el verifier generado es válido y tiene 86 caracteres', () => {
  const verifier = generateCodeVerifier();
  assert(isValidCodeVerifier(verifier), 'verifier con caracteres o longitud no permitidos');
  assertEqual(verifier.length, 86);
});

test('PKCE: dos verifiers seguidos son distintos', () => {
  assert(generateCodeVerifier() !== generateCodeVerifier(), 'se repitió el verifier');
});

test('PKCE: rechaza un verifier demasiado corto', async () => {
  let threw = false;
  try { await codeChallengeFromVerifier('corto'); } catch { threw = true; }
  assert(threw, 'debió rechazar el verifier');
});

test('PKCE: base64url sin +, / ni =', () => {
  const encoded = base64UrlEncode(new Uint8Array([251, 255, 191, 0, 1]));
  assert(!/[+/=]/.test(encoded), `contiene caracteres no permitidos: ${encoded}`);
});

test('PKCE: el state tiene 22 caracteres base64url', () => {
  const state = generateState();
  assertEqual(state.length, 22);
  assert(/^[A-Za-z0-9_-]+$/.test(state));
});
