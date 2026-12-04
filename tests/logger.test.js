import { test, assert, assertEqual } from './runner.js';
import { redact } from '../js/core/logger.js';
import { errorFromStatus, ErrorCode } from '../js/core/errors.js';

test('Registro: oculta cabeceras Bearer', () => {
  const out = redact('Authorization: Bearer BQDabc.def-123');
  assert(!out.includes('BQDabc'), out);
  assert(out.includes('Bearer [oculto]'), out);
});

test('Registro: oculta code y state en URLs', () => {
  const out = redact('http://127.0.0.1:8888/callback?code=AQBxyz&state=abc123');
  assert(!out.includes('AQBxyz') && !out.includes('abc123'), out);
});

test('Registro: oculta claves sensibles en objetos', () => {
  const out = redact({ access_token: 'x', refresh_token: 'y', nombre: 'ok' });
  assertEqual(out.access_token, '[oculto]');
  assertEqual(out.refresh_token, '[oculto]');
  assertEqual(out.nombre, 'ok');
});

test('Errores: 429 con QUOTA_EXCEEDED se distingue del límite de velocidad', () => {
  assertEqual(errorFromStatus(429, { reason: 'QUOTA_EXCEEDED' }).code, ErrorCode.QUOTA_EXCEEDED);
  assertEqual(errorFromStatus(429, {}).code, ErrorCode.RATE_LIMITED);
});

test('Errores: 403 se traduce a función no permitida', () => {
  assertEqual(errorFromStatus(403, {}).code, ErrorCode.FORBIDDEN);
});
