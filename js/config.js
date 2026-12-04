// Configuración central de PERSONAL DJ.
// Aquí no hay secretos: el flujo PKCE no usa Client Secret y el Client ID es público.

const LOCAL_ORIGIN = 'http://127.0.0.1:8888';

// El Redirect URI se deriva del origen actual para que la misma build funcione
// en la laptop (127.0.0.1:8888) y en GitHub Pages (HTTPS). Cada URI debe estar
// registrado tal cual en el Spotify Developer Dashboard.
function redirectUriFor(location) {
  if (location.origin === LOCAL_ORIGIN) return `${LOCAL_ORIGIN}/callback`;
  // Publicado bajo una subcarpeta (p. ej. https://usuario.github.io/personal-dj/).
  const base = location.pathname.replace(/\/(callback\/?)?(index\.html|diagnostico\.html)?$/, '');
  return `${location.origin}${base}/callback/`;
}

export const config = Object.freeze({
  appName: 'Personal DJ',
  clientId: '4fa8ad6ca7b84d44896d3119d8c0564b',
  redirectUri: redirectUriFor(window.location),

  endpoints: Object.freeze({
    authorize: 'https://accounts.spotify.com/authorize',
    token: 'https://accounts.spotify.com/api/token',
    api: 'https://api.spotify.com/v1',
    sdk: 'https://sdk.scdn.co/spotify-player.js',
    reccobeats: 'https://api.reccobeats.com/v1',
  }),

  // Cada scope está justificado en el documento de arquitectura.
  scopes: Object.freeze([
    'streaming',                    // Web Playback SDK
    'user-read-email',              // requerido por el SDK
    'user-read-private',            // requerido por el SDK
    'user-read-playback-state',     // estado, cola y dispositivos
    'user-modify-playback-state',   // play, pausa, saltos, volumen, cola
    'user-read-currently-playing',  // canción actual
    'user-top-read',                // top artists / tracks
    'user-read-recently-played',    // historial reciente
    'user-library-read',            // canciones guardadas
    'playlist-read-private',        // tus playlists
    'playlist-read-collaborative',  // playlists colaborativas
    'playlist-modify-private',      // guardar una sesión como playlist privada
    'user-library-modify',          // "me gusta" guarda en tu biblioteca
  ]),

  // Margen antes de la expiración real para renovar el access token (ms).
  tokenRefreshMarginMs: 60_000,

  // Pesos por defecto del motor (fase 8). Ajustables desde la app.
  defaultWeights: Object.freeze({
    afinidad: 1.0,
    contexto: 1.0,
    energia: 0.8,
    genero: 0.9,
    novedad: 0.5,
    repeticion: 1.2,
    exclusion: 10.0,
    transicion: 0.7,
  }),
});
