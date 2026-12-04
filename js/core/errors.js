// Tipos de error de la app y su mensaje para el usuario.
// Los mensajes dicen qué pasó y qué hacer; nunca incluyen tokens ni respuestas crudas.

export class AppError extends Error {
  constructor(code, message, { status = null, detail = null, cause } = {}) {
    super(message, { cause });
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.detail = detail;
  }
}

export const ErrorCode = Object.freeze({
  AUTH_REQUIRED: 'auth_required',
  AUTH_STATE_MISMATCH: 'auth_state_mismatch',
  AUTH_DENIED: 'auth_denied',
  AUTH_EXCHANGE_FAILED: 'auth_exchange_failed',
  AUTH_REFRESH_FAILED: 'auth_refresh_failed',
  FORBIDDEN: 'forbidden',
  NOT_FOUND: 'not_found',
  RATE_LIMITED: 'rate_limited',
  QUOTA_EXCEEDED: 'quota_exceeded',
  NETWORK: 'network',
  SPOTIFY_UNAVAILABLE: 'spotify_unavailable',
  BAD_REQUEST: 'bad_request',
  NOT_PREMIUM: 'not_premium',
  TIMEOUT: 'timeout',
  MODE_BLOCKED: 'mode_blocked',
  BUDGET_EXCEEDED: 'budget_exceeded',
  MISSING_SCOPES: 'missing_scopes',
  UNKNOWN: 'unknown',
});

const USER_MESSAGES = {
  auth_required: 'Conecta tu cuenta de Spotify para continuar.',
  auth_state_mismatch: 'El inicio de sesión no coincide con el que se pidió. Vuelve a conectar Spotify.',
  auth_denied: 'No se concedió el acceso a Spotify. Puedes intentarlo de nuevo cuando quieras.',
  auth_exchange_failed: 'Spotify no aceptó el inicio de sesión. Revisa que el Redirect URI registrado sea exactamente el de esta página.',
  auth_refresh_failed: 'La sesión de Spotify caducó. Vuelve a conectar tu cuenta.',
  forbidden: 'Spotify no permite esta función a tu app en Development Mode.',
  not_found: 'Spotify no encontró lo que se pidió.',
  rate_limited: 'Spotify pidió esperar unos segundos. El DJ lo reintentará solo.',
  quota_exceeded: 'Se agotó la cuota diaria de la app en Spotify. Las funciones de búsqueda volverán más tarde.',
  network: 'No hay conexión con Spotify. Revisa tu internet.',
  spotify_unavailable: 'Spotify no responde ahora. Inténtalo en un momento.',
  bad_request: 'Spotify rechazó la petición por un dato inválido.',
  not_premium: 'El reproductor del navegador necesita Spotify Premium completo.',
  timeout: 'El servicio tardó demasiado en responder. Inténtalo de nuevo.',
  mode_blocked: 'Estás en modo SOLO DESCARGADAS: no busco música nueva para no gastar datos.',
  budget_exceeded: 'Llegué al límite de búsquedas de esta sesión para cuidar la cuota de Spotify. Usaré lo que ya tengo.',
  missing_scopes: 'Faltan permisos de Spotify. Desconecta y vuelve a conectar tu cuenta.',
  unknown: 'Algo falló al hablar con Spotify.',
};

export function userMessage(error) {
  if (error instanceof AppError) return USER_MESSAGES[error.code] ?? USER_MESSAGES.unknown;
  return USER_MESSAGES.unknown;
}

export function errorFromStatus(status, body) {
  const reason = body?.reason ?? body?.error?.reason ?? null;
  if (status === 401) return new AppError(ErrorCode.AUTH_REQUIRED, 'Token inválido o caducado', { status });
  if (status === 403) return new AppError(ErrorCode.FORBIDDEN, 'Acceso denegado por Spotify', { status, detail: reason });
  if (status === 404) return new AppError(ErrorCode.NOT_FOUND, 'Recurso no encontrado', { status });
  if (status === 429) {
    return reason === 'QUOTA_EXCEEDED'
      ? new AppError(ErrorCode.QUOTA_EXCEEDED, 'Cuota agotada', { status, detail: reason })
      : new AppError(ErrorCode.RATE_LIMITED, 'Demasiadas peticiones', { status });
  }
  if (status === 400) return new AppError(ErrorCode.BAD_REQUEST, 'Petición inválida', { status });
  if (status >= 500) return new AppError(ErrorCode.SPOTIFY_UNAVAILABLE, 'Error del servidor de Spotify', { status });
  return new AppError(ErrorCode.UNKNOWN, `Respuesta inesperada (${status})`, { status });
}
