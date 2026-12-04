// Registro con redacción automática de secretos.
// Nunca deben aparecer tokens, códigos de autorización ni verifiers en la consola.

const SECRET_KEYS = /^(access_token|refresh_token|code|code_verifier|state|authorization|token)$/i;
const BEARER = /Bearer\s+[A-Za-z0-9._~+/=-]+/g;                                  // cabeceras Authorization
const URL_PARAMS = /([?&#](?:code|state|access_token|refresh_token|code_verifier)=)[^&#\s]+/gi; // parámetros en URLs

export function redact(value, depth = 0) {
  if (depth > 6) return '[…]';
  if (typeof value === 'string') {
    return value
      .replace(BEARER, 'Bearer [oculto]')
      .replace(URL_PARAMS, '$1[oculto]');
  }
  if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1));
  if (value && typeof value === 'object') {
    if (value instanceof Error) return `${value.name}: ${redact(value.message)}`;
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      out[key] = SECRET_KEYS.test(key) ? '[oculto]' : redact(item, depth + 1);
    }
    return out;
  }
  return value;
}

function write(level, scope, args) {
  const safe = args.map((arg) => redact(arg));
  console[level](`[${scope}]`, ...safe);
}

export function createLogger(scope) {
  return {
    info: (...args) => write('info', scope, args),
    warn: (...args) => write('warn', scope, args),
    error: (...args) => write('error', scope, args),
    debug: (...args) => write('debug', scope, args),
  };
}
