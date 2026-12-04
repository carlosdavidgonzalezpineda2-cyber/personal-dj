// Vocabulario del DJ en español (de México y general), ya sin acentos.
// Separa tres dimensiones que el encargo pide no confundir:
//   GÉNERO (qué tipo de música) · MOOD (cómo se siente) · CONTEXTO (para qué)
// Cada entrada traduce palabras a parámetros musicales.

// ---------- Géneros: familia de la taxonomía + término para buscar en Spotify ----------
export const GENRES = [
  { family: 'indie', query: 'indie', patterns: ['indie', 'alternativo', 'alternativa', 'alternative', 'indie rock', 'indie pop'] },
  { family: 'indie', query: 'dream pop', patterns: ['dream pop', 'shoegaze'] },
  { family: 'pop', query: 'pop', patterns: ['pop', 'poperas', 'pop en ingles', 'pop en espanol'] },
  { family: 'rock', query: 'rock', patterns: ['rock', 'rockcito', 'rock clasico', 'rock en espanol', 'grunge'] },
  { family: 'hiphop', query: 'hip hop', patterns: ['rap', 'hip hop', 'hiphop', 'boom bap', 'trap'] },
  { family: 'rnb', query: 'r&b', patterns: ['rnb', 'soul', 'neo soul', 'funk'] },
  { family: 'electronic', query: 'electronic', patterns: ['electronica', 'electro', 'edm', 'synthwave'] },
  { family: 'electronic', query: 'house', patterns: ['house', 'deep house'] },
  { family: 'electronic', query: 'techno', patterns: ['techno'] },
  { family: 'urbano', query: 'reggaeton', patterns: ['reggaeton', 'perreo', 'dembow', 'urbano', 'trap latino', 'musica urbana'] },
  { family: 'latin', query: 'cumbia', patterns: ['cumbia', 'cumbias', 'cumbia sonidera'] },
  { family: 'latin', query: 'salsa', patterns: ['salsa', 'salsita'] },
  { family: 'latin', query: 'bachata', patterns: ['bachata', 'bachatas'] },
  { family: 'latin', query: 'corridos', patterns: ['corridos', 'corridos tumbados', 'corridos belicos'] },
  { family: 'latin', query: 'regional mexicano', patterns: ['regional mexicano', 'regional', 'banda', 'norteno', 'nortenas', 'mariachi', 'rancheras', 'sierreno'] },
  { family: 'latin', query: 'latin', patterns: ['latino', 'latina', 'musica latina', 'boleros', 'bolero', 'merengue'] },
  { family: 'metal', query: 'metal', patterns: ['metal', 'metalcore', 'heavy metal'] },
  { family: 'punk', query: 'punk', patterns: ['punk', 'pop punk', 'emo', 'hardcore'] },
  { family: 'folk', query: 'folk', patterns: ['folk', 'cantautor', 'cantautores', 'trova'] },
  { family: 'jazz', query: 'jazz', patterns: ['jazz', 'bossa nova', 'bossa'] },
  { family: 'classical', query: 'classical', patterns: ['clasica', 'musica clasica', 'orquesta', 'orquestal', 'opera'] },
  { family: 'country', query: 'country', patterns: ['country'] },
  { family: 'blues', query: 'blues', patterns: ['blues'] },
  { family: 'reggae', query: 'reggae', patterns: ['reggae', 'ska', 'dancehall'] },
  { family: 'ambient', query: 'lo-fi', patterns: ['lofi', 'chillhop', 'lo fi beats'] },
  { family: 'ambient', query: 'ambient', patterns: ['ambient', 'ambiental', 'downtempo', 'trip hop'] },
  { family: 'asianpop', query: 'k-pop', patterns: ['kpop', 'jpop', 'anime', 'musica de anime'] },
  { family: 'soundtrack', query: 'soundtrack', patterns: ['soundtrack', 'banda sonora', 'bandas sonoras', 'musica de peliculas', 'musica de videojuegos'] },
];

// ---------- Mood: cómo se siente (no es un género) ----------
// Rangos 0–1 para energy, valence, danceability, acousticness; tempo en BPM.
export const MOODS = [
  { key: 'relajado', label: 'tranquilo', patterns: ['tranquilo', 'tranquila', 'tranquilas', 'tranquilos', 'relajado', 'relajada', 'relajante', 'calmado', 'calmada', 'suave', 'suaves', 'chill', 'relax', 'en calma', 'calmadito', 'tranquilito'], set: { energy: { max: 0.45 } } },
  { key: 'melancolico', label: 'melancólico', patterns: ['triste', 'tristes', 'melancolico', 'melancolica', 'melancolia', 'nostalgico', 'nostalgica', 'nostalgia', 'para llorar', 'sad', 'despecho', 'corazon roto', 'ardido', 'ardida'], set: { valence: { max: 0.4 } } },
  { key: 'bonito', label: 'bonito', patterns: ['bonito', 'bonita', 'bonitas', 'hermoso', 'hermosa', 'bello', 'bella', 'precioso', 'preciosa'], set: { energy: { max: 0.7 }, acousticness: { min: 0.15 } } },
  { key: 'alegre', label: 'alegre', patterns: ['feliz', 'alegre', 'alegres', 'happy', 'contento', 'contenta', 'buena vibra', 'buena onda', 'positivo', 'positiva', 'optimista'], set: { valence: { min: 0.6 } } },
  { key: 'energetico', label: 'con energía', patterns: ['energetico', 'energetica', 'energia', 'energica', 'con energia', 'prendido', 'prendida', 'intenso', 'intensa', 'potente', 'con todo', 'movido', 'movida', 'movidita', 'power', 'acelerado'], set: { energy: { min: 0.65 } } },
  { key: 'bailable', label: 'bailable', patterns: ['bailar', 'bailable', 'bailables', 'para bailar', 'bailongo', 'perrear', 'para perrear'], set: { danceability: { min: 0.65 }, energy: { min: 0.5 } } },
  { key: 'romantico', label: 'romántico', patterns: ['romantico', 'romantica', 'romanticas', 'para enamorarse', 'enamorado', 'enamorada', 'de amor', 'para dedicar'], set: { energy: { max: 0.6 }, valence: { min: 0.3, max: 0.85 } } },
  { key: 'oscuro', label: 'oscuro', patterns: ['oscuro', 'oscura', 'dark', 'sombrio', 'sombria', 'inquietante'], set: { valence: { max: 0.35 } } },
  { key: 'epico', label: 'épico', patterns: ['epico', 'epica', 'epicas', 'heroico', 'motivador', 'motivadora', 'motivacion'], set: { energy: { min: 0.6 } } },
  { key: 'acustico', label: 'acústico', patterns: ['acustico', 'acustica', 'acusticas', 'guitarra acustica', 'unplugged', 'desconectado'], set: { acousticness: { min: 0.55 } } },
  { key: 'instrumental', label: 'instrumental', patterns: ['instrumental', 'instrumentales', 'sin letra', 'sin voz'], set: { instrumental: true } },
];

// ---------- Contexto: para qué es la música ----------
export const CONTEXTS = [
  { key: 'estudio', label: 'para estudiar', patterns: ['estudiar', 'estudio', 'concentrarme', 'concentrarse', 'concentracion', 'leer', 'trabajar', 'chambear', 'hacer tarea', 'tarea', 'programar', 'focus'], set: { energy: { min: 0.15, max: 0.55 }, novelty: 0.2, continuity: 'suave' } },
  { key: 'noche_manejando', label: 'para manejar de noche', patterns: ['manejar de noche', 'manejando de noche', 'carretera de noche', 'noche en carretera'], set: { energy: { min: 0.35, max: 0.7 }, valence: { max: 0.6 } } },
  { key: 'manejar', label: 'para manejar', patterns: ['manejar', 'manejando', 'carretera', 'roadtrip', 'road trip', 'viaje en carro', 'en el carro', 'en el coche', 'en el camion'], set: { energy: { min: 0.45, max: 0.8 } } },
  { key: 'noche', label: 'de noche', patterns: ['de noche', 'nocturno', 'nocturna', 'madrugada', 'medianoche'], set: { energy: { max: 0.7 } } },
  { key: 'ejercicio', label: 'para hacer ejercicio', patterns: ['ejercicio', 'hacer ejercicio', 'gym', 'gimnasio', 'correr', 'entrenar', 'entreno', 'cardio', 'pesas', 'workout'], set: { energy: { min: 0.7 }, tempo: { min: 115 }, danceability: { min: 0.5 } } },
  { key: 'dormir', label: 'para dormir', patterns: ['dormir', 'para dormir', 'siesta', 'antes de dormir'], set: { energy: { max: 0.3 }, acousticness: { min: 0.3 } } },
  { key: 'fiesta', label: 'de fiesta', patterns: ['fiesta', 'peda', 'pre', 'carrete', 'reventon', 'antro', 'party', 'pachanga'], set: { energy: { min: 0.65 }, danceability: { min: 0.65 }, valence: { min: 0.45 }, novelty: 0.25 } },
  { key: 'casa', label: 'para la casa', patterns: ['cocinar', 'limpiar', 'quehaceres', 'hacer limpieza', 'lavar'], set: { energy: { min: 0.5, max: 0.85 }, valence: { min: 0.5 } } },
  { key: 'manana', label: 'para la mañana', patterns: ['despertar', 'en la manana', 'por la manana', 'desayunar', 'desayuno', 'con el cafe'], set: { energy: { min: 0.35, max: 0.7 }, valence: { min: 0.5 } } },
  { key: 'lluvia', label: 'para un día de lluvia', patterns: ['lluvia', 'lluvioso', 'dia gris', 'esta lloviendo'], set: { energy: { max: 0.55 }, valence: { max: 0.55 } } },
];

// ---------- Tempo ----------
export const TEMPO = [
  { key: 'lento', patterns: ['lento', 'lenta', 'lentas', 'lentos', 'lentita', 'lentitas', 'despacio'], set: { tempo: { max: 100 }, energy: { max: 0.5 } } },
  { key: 'rapido', patterns: ['rapido', 'rapida', 'rapidas', 'rapidos', 'veloz'], set: { tempo: { min: 120 }, energy: { min: 0.6 } } },
];
// «sin ser (tan / demasiado) lento», «pero no lento»: no es pedir lo contrario, es poner un mínimo.
export const NOT_TOO_SLOW = /\b(sin ser|pero no|no tan|que no sea|no muy|no demasiado|ni tan)( (tan|muy|demasiado))? (lento|lenta|lentas|lentos)\b/;
export const NOT_TOO_FAST = /\b(sin ser|pero no|no tan|que no sea|no muy|no demasiado|ni tan)( (tan|muy|demasiado))? (rapido|rapida|rapidas|acelerado|intenso|intensa|movido|movida)\b/;

// ---------- Novedad ----------
export const DISCOVER = ['descubrir', 'algo nuevo', 'musica nueva', 'cosas nuevas', 'artistas nuevos', 'canciones nuevas', 'nuevos artistas', 'que no conozca', 'que no conozco', 'no conozca', 'desconocido', 'desconocidos', 'explorar', 'explora', 'busca algo', 'algo diferente', 'otra cosa', 'novedades', 'fuera de lo comun'];
export const KNOWN = ['conocidas', 'que conozca', 'que me sepa', 'mis favoritas', 'de siempre', 'lo de siempre', 'clasicos', 'ya conozco', 'que ya conozco'];
export const SURPRISE = ['sorprendeme', 'sorpresa', 'lo que sea', 'tu elige', 'lo que quieras', 'random', 'aleatorio', 'cualquier cosa', 'lo que tu quieras'];

// ---------- Cambio de modo ----------
export const MODE_AHORRO = ['pocos datos', 'tengo pocos datos', 'sin datos', 'solo descargadas', 'solo las descargadas', 'modo ahorro', 'ahorra datos', 'ahorrar datos', 'sin internet', 'no busques nada nuevo', 'no busques', 'modo offline', 'sin wifi', 'no tengo wifi', 'datos moviles'];
export const MODE_BUSCADOR = ['ya tengo wifi', 'tengo wifi', 'ya hay wifi', 'modo buscador', 'busca musica nueva', 'ya puedes buscar', 'sal del modo ahorro', 'quita el modo ahorro', 'ya tengo internet', 'ya tengo datos'];

// ---------- Exclusiones ----------
// Después de estas palabras, un género o artista se EXCLUYE.
export const EXCLUDE_MARKERS = ['sin', 'nada de', 'no quiero', 'que no sea', 'excepto', 'menos', 'pero no', 'cero', 'no me pongas', 'no pongas', 'evita', 'nada que sea', 'no'];

// ---------- Referencias a artistas ----------
// «música DE X» pide canciones de X (exacto); «algo COMO X» pide música parecida (similar).
export const EXACT_MARKERS = ['musica de', 'canciones de', 'una de', 'unas de', 'otra de', 'alguna de', 'algunas de', 'cancion de', 'rolas de', 'temas de', 'exitos de', 'lo mejor de', 'algo de', 'un poco de', 'pon a', 'ponme a', 'pon de', 'ponme de', 'pon algo de', 'ponme algo de', 'pon musica de', 'escuchar a', 'oir a', 'quiero escuchar', 'quiero oir'];
export const SIMILAR_MARKERS = ['parecido a', 'parecida a', 'parecidas a', 'parecidos a', 'similar a', 'similares a', 'al estilo de', 'estilo', 'tipo', 'onda', 'como', 'algo como'];
export const REFERENCE_MARKERS = [...EXACT_MARKERS, ...SIMILAR_MARKERS];
// Verbos de pedir música: «pon José José», «ponme Los Bukis», «reproduce Bad Bunny».
export const PLAY_VERB = /^(pon|ponme|ponle|pongan|reproduce|reproduceme|toca|tocame|quiero escuchar|quiero oir|escuchemos|pongamos|pon a|ponme a)( (por favor|porfa))? /;
// Palabras que cortan el nombre de un artista («como Frank Ocean PERO más tranquilo»).
// «y» no corta: «Los Bukis y José José» es una lista de artistas.
export const STOP_WORDS = new Set(['pero', 'para', 'sin', 'que', 'con', 'mas', 'menos', 'aunque', 'o', 'tambien', 'por', 'porque', 'ni', 'en', 'algo', 'cuando', 'mientras', 'favor', 'ahora', 'porfa', 'plis']);
export const LIST_JOINERS = new Set(['y', 'e']);
// Frases que empiezan como un nombre pero no lo son: «lo de siempre», «la de antes», «eso».
export const NOT_A_NAME = /^(un|una|unas|uno|otra|otro|lo|esto|eso|esta|este|esa|ese|antes|siempre|ayer|hace|hoy|ahorita|ella|el de|la de|las de|los de|el que|la que|las que|los que|mi|mis|tu|tus|su|sus|nada|todo|todos|algo|musica|canciones|cancion|rolas|playlist|lista|favoritas)\b/;

// ---------- Épocas ----------
export const ERAS = [
  { from: 1950, to: 1959, patterns: ['de los 50', 'los 50s', 'anos 50', 'cincuentera', 'cincuentero', 'cincuenteros', 'cincuenteras'] },
  { from: 1960, to: 1969, patterns: ['de los 60', 'los 60s', 'anos 60', 'sesentera', 'sesentero', 'sesenteros', 'sesenteras'] },
  { from: 1970, to: 1979, patterns: ['de los 70', 'los 70s', 'anos 70', 'setentera', 'setentero', 'setenteros', 'setenteras'] },
  { from: 1980, to: 1989, patterns: ['de los 80', 'los 80s', 'de los 80s', 'anos 80', 'ochentera', 'ochentero', 'ochenteros', 'ochenteras', 'ochenteros'] },
  { from: 1990, to: 1999, patterns: ['de los 90', 'los 90s', 'de los 90s', 'anos 90', 'noventera', 'noventero', 'noventeros', 'noventeras', 'noventeros'] },
  { from: 2000, to: 2009, patterns: ['de los 2000', 'los 2000s', 'dosmilera', 'dosmilero', 'dosmileros', 'dosmileras', 'anos 2000'] },
  { from: 2010, to: 2019, patterns: ['de los 2010', 'los 2010s', 'anos 2010'] },
];

// ---------- Modificadores de la sesión actual («más tranquilo», «menos triste») ----------
// delta se suma al rango actual; con «menos» se resta.
export const MODIFIERS = [
  { key: 'energy', patterns: ['tranquilo', 'tranquila', 'relajado', 'calmado', 'suave', 'lento', 'chill'], delta: { energy: -0.2 } },
  { key: 'energy', patterns: ['energia', 'energetico', 'movido', 'prendido', 'intenso', 'rapido', 'fuerte', 'potente'], delta: { energy: 0.2 } },
  { key: 'valence', patterns: ['triste', 'melancolico', 'nostalgico', 'oscuro'], delta: { valence: -0.2 } },
  { key: 'valence', patterns: ['alegre', 'feliz', 'positivo', 'animado'], delta: { valence: 0.2 } },
  { key: 'danceability', patterns: ['bailable', 'para bailar', 'ritmico'], delta: { danceability: 0.2 } },
  { key: 'novelty', patterns: ['nuevo', 'nueva', 'nuevas', 'variedad', 'variado', 'diferente', 'desconocido'], delta: { novelty: 0.3 } },
  { key: 'novelty', patterns: ['conocido', 'conocida', 'conocidas', 'familiar'], delta: { novelty: -0.3 } },
  { key: 'acousticness', patterns: ['acustico', 'organico'], delta: { acousticness: 0.25 } },
];
export const MORE = ['mas', 'un poco mas', 'algo mas', 'mucho mas', 'super'];
export const LESS = ['menos', 'un poco menos', 'algo menos'];
export const MODIFY_STARTERS = ['pero', 'mas', 'menos', 'ahora', 'mejor', 'y', 'ya no', 'tambien', 'aunque', 'otra vez'];

// ---------- Órdenes directas ----------
export const COMMANDS = [
  { command: 'next', regex: /^(siguiente|la siguiente|otra|otra cancion|salta|saltala|skip|pasala|cambiala|cambia de cancion|la que sigue|next|adelante)$/ },
  { command: 'previous', regex: /^(anterior|la anterior|regresa|regresala|la de antes|atras|pon la anterior)$/ },
  { command: 'pause', regex: /^(pausa|pausala|pausar|para|parala|deten|detenla|stop|callate|silencio)$/ },
  { command: 'resume', regex: /^(play|reanuda|reanudar|continua|dale play|sigue sonando|pon play|dale)$/ },
  { command: 'like', regex: /^(me gusta|me gusta esta|me encanta|me encanta esta|esta si|esta esta buena|buena rola|que buena|like|guardala|esta me gusta|buenisima)$/ },
  { command: 'dislike', regex: /^(no me gusta|no me gusta esta|esta no|quitala|que fea|horrible|no la pongas|no me late|no me gusto|esa no)$/ },
  { command: 'nowPlaying', regex: /^(que (cancion )?(suena|es esta|esta sonando)|como se llama( esta)?( cancion)?|quien canta( esto| esta)?)$/ },
  { command: 'noRepeat', regex: /(no repitas|sin repetir|no me repitas|ya las escuche|no pongas (las|lo) mism[ao]s?)/ },
  { command: 'savePlaylist', regex: /(guarda(la|r)? (esta |la )?(sesion|lista|seleccion)|haz(me)? una playlist|crea(me)? una playlist|guardar como playlist)/ },
  { command: 'profile', regex: /(que sabes de mi|mi perfil|mis gustos|que (musica )?escucho|conoceme)/ },
  { command: 'refreshProfile', regex: /actualiza(r)? (mi )?perfil/ },
  { command: 'favorites', regex: /^(pon|ponme|reproduce|quiero)? ?(mis favoritas|mis canciones favoritas|mi top|lo que mas escucho)$/ },
  { command: 'downloads', regex: /(mis descargadas|marcar descargadas|playlists descargadas|que tengo descargado|cuales tengo descargadas)/ },
  { command: 'settings', regex: /^(ajustes|configuracion|pesos|preferencias|ajusta los pesos)$/ },
  { command: 'help', regex: /^(ayuda|help|que puedes hacer|que sabes hacer|como funcionas|como te uso)$/ },
  { command: 'volumeUp', regex: /(sube|subele)( el| al)? volumen|mas volumen|mas fuerte$/ },
  { command: 'volumeDown', regex: /(baja|bajale)( el| al)? volumen|menos volumen|mas bajito$/ },
];

// ---------- Cantidad ----------
export const COUNT = /\b(\d{1,3}) (canciones|temas|rolas)\b/;
export const DURATION = /\b(\d{1,3}) minutos\b|\b(una|1|media) hora\b|\b(\d) horas\b/;
