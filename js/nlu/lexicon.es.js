// Vocabulario del DJ en español (de México y general), ya sin acentos.
// Separa tres dimensiones que el encargo pide no confundir:
//   GÉNERO (qué tipo de música) · MOOD (cómo se siente) · CONTEXTO (para qué)
// Cada entrada traduce palabras a parámetros musicales.

// ---------- Géneros: familia de la taxonomía + término para buscar en Spotify ----------
export const GENRES = [
  { family: 'indie', query: 'indie', patterns: ['indie', 'alternativo', 'alternativa', 'alternative', 'indie rock', 'indie pop'] },
  { family: 'indie', query: 'dream pop', patterns: ['dream pop', 'shoegaze'] },
  { family: 'pop', query: 'pop', patterns: ['pop', 'poperas', 'pop en ingles', 'pop en espanol'] },
  { family: 'rock', query: 'rock', patterns: ['rock', 'rockcito', 'rock clasico', 'rock en espanol', 'rock en tu idioma', 'grunge'] },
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
  { family: 'metal', query: 'metal', patterns: ['metal', 'metalcore', 'heavy metal', 'rock pesado'] },
  { family: 'punk', query: 'punk', patterns: ['punk', 'pop punk', 'emo', 'hardcore'] },
  { family: 'folk', query: 'folk', patterns: ['folk', 'cantautor', 'cantautores', 'trova'] },
  { family: 'jazz', query: 'jazz', patterns: ['jazz', 'bossa nova', 'bossa'] },
  { family: 'classical', query: 'classical', patterns: ['clasica', 'musica clasica', 'orquesta', 'orquestal', 'opera'] },
  { family: 'country', query: 'country', patterns: ['country'] },
  { family: 'blues', query: 'blues', patterns: ['blues'] },
  { family: 'reggae', query: 'reggae', patterns: ['reggae', 'ska', 'dancehall'] },
  { family: 'ambient', query: 'lo-fi', patterns: ['lofi', 'chillhop', 'lo fi beats'] },
  { family: 'ambient', query: 'ambient', patterns: ['ambient', 'ambiental', 'downtempo', 'trip hop'] },
  { family: 'asianpop', query: 'k-pop', patterns: ['kpop', 'jpop', 'pop coreano', 'pop japones', 'anime', 'musica de anime'] },
  { family: 'pop', query: 'christmas', patterns: ['navidena', 'navidenas', 'navideno', 'navidenos', 'villancicos', 'villancico', 'de navidad', 'navidad', 'christmas', 'decembrina', 'decembrinas'] },
  { family: 'soundtrack', query: 'soundtrack', patterns: ['soundtrack', 'banda sonora', 'bandas sonoras', 'musica de peliculas', 'musica de videojuegos'] },
];

// ---------- Mood: cómo se siente (no es un género) ----------
// Rangos 0–1 para energy, valence, danceability, acousticness; tempo en BPM.
export const MOODS = [
  { key: 'relajado', label: 'tranquilo', patterns: ['tranquilo', 'tranquila', 'tranquilas', 'tranquilos', 'relajado', 'relajada', 'relajante', 'calmado', 'calmada', 'suave', 'suaves', 'chill', 'relax', 'en calma', 'calmadito', 'tranquilito'], set: { energy: { max: 0.45 } } },
  { key: 'melancolico', label: 'melancólico', patterns: ['triste', 'tristes', 'melancolico', 'melancolica', 'melancolia', 'nostalgico', 'nostalgica', 'nostalgia', 'para llorar', 'sad', 'despecho', 'cortavenas', 'corta venas', 'llegadora', 'llegadoras', 'sentimental', 'sentimentales', 'corazon roto', 'ardido', 'ardida'], set: { valence: { max: 0.4 } } },
  { key: 'bonito', label: 'bonito', patterns: ['bonito', 'bonita', 'bonitas', 'hermoso', 'hermosa', 'bello', 'bella', 'precioso', 'preciosa'], set: { energy: { max: 0.7 }, acousticness: { min: 0.15 } } },
  { key: 'alegre', label: 'alegre', patterns: ['feliz', 'alegre', 'alegres', 'happy', 'contento', 'contenta', 'buena vibra', 'buena onda', 'positivo', 'positiva', 'optimista'], set: { valence: { min: 0.6 } } },
  { key: 'energetico', label: 'con energía', patterns: ['energetico', 'energetica', 'energia', 'energica', 'con energia', 'prendido', 'prendida', 'intenso', 'intensa', 'potente', 'con todo', 'movido', 'movida', 'movidos', 'movidas', 'movidita', 'movidito', 'movidones', 'prendidas', 'con ritmo', 'power', 'acelerado'], set: { energy: { min: 0.65 } } },
  { key: 'bailable', label: 'bailable', patterns: ['bailar', 'bailable', 'bailables', 'para bailar', 'bailongo', 'perrear', 'para perrear'], set: { danceability: { min: 0.65 }, energy: { min: 0.5 } } },
  { key: 'romantico', label: 'romántico', patterns: ['romantico', 'romantica', 'romanticas', 'para enamorarse', 'enamorado', 'enamorada', 'de amor', 'para dedicar'], set: { energy: { max: 0.6 }, valence: { min: 0.3, max: 0.85 } } },
  { key: 'oscuro', label: 'oscuro', patterns: ['oscuro', 'oscura', 'dark', 'sombrio', 'sombria', 'inquietante'], set: { valence: { max: 0.35 } } },
  { key: 'epico', label: 'épico', patterns: ['epico', 'epica', 'epicas', 'heroico', 'motivador', 'motivadora', 'motivacion'], set: { energy: { min: 0.6 } } },
  { key: 'acustico', label: 'acústico', patterns: ['acustico', 'acustica', 'acusticas', 'guitarra acustica', 'unplugged', 'desconectado'], set: { acousticness: { min: 0.55 } } },
  { key: 'instrumental', label: 'instrumental', patterns: ['instrumental', 'instrumentales', 'sin letra', 'sin voz'], set: { instrumental: true } },
];

// ---------- Contexto: para qué es la música ----------
export const CONTEXTS = [
  { key: 'estudio', label: 'para estudiar', patterns: ['estudiar', 'estudiando', 'trabajando', 'leyendo', 'programando', 'chambeando', 'estudio', 'concentrarme', 'concentrarse', 'concentracion', 'leer', 'trabajar', 'chambear', 'hacer tarea', 'tarea', 'programar', 'focus'], set: { energy: { min: 0.15, max: 0.55 }, novelty: 0.2, continuity: 'suave' } },
  { key: 'noche_manejando', label: 'para manejar de noche', patterns: ['manejar de noche', 'manejando de noche', 'carretera de noche', 'noche en carretera'], set: { energy: { min: 0.35, max: 0.7 }, valence: { max: 0.6 } } },
  { key: 'manejar', label: 'para manejar', patterns: ['manejar', 'manejando', 'carretera', 'roadtrip', 'road trip', 'viaje en carro', 'en el carro', 'en el coche', 'viaje', 'de viaje'], set: { energy: { min: 0.45, max: 0.8 } } },
  { key: 'trayecto', label: 'para el camino', patterns: ['trafico', 'camion', 'metro', 'transporte', 'camino', 'de camino', 'combi', 'pesero', 'en el bus', 'trayecto', 'uber'], set: { energy: { min: 0.4, max: 0.8 } } },
  { key: 'noche', label: 'de noche', patterns: ['de noche', 'nocturno', 'nocturna', 'madrugada', 'medianoche'], set: { energy: { max: 0.7 } } },
  { key: 'ejercicio', label: 'para hacer ejercicio', patterns: ['ejercicio', 'hacer ejercicio', 'gym', 'gimnasio', 'correr', 'corriendo', 'entrenar', 'entrenando', 'entreno', 'cardio', 'pesas', 'workout'], set: { energy: { min: 0.7 }, tempo: { min: 115 }, danceability: { min: 0.5 } } },
  { key: 'dormir', label: 'para dormir', patterns: ['dormir', 'para dormir', 'siesta', 'antes de dormir'], set: { energy: { max: 0.3 }, acousticness: { min: 0.3 } } },
  { key: 'fiesta', label: 'de fiesta', patterns: ['fiesta', 'peda', 'pre', 'carrete', 'reventon', 'antro', 'party', 'pachanga', 'posada', 'posadas', 'carne asada', 'reunion', 'convivio', 'desmadre', 'echar desmadre', 'cotorreo', 'pistear', 'pisteando', 'chupe', 'fiestas'], set: { energy: { min: 0.65 }, danceability: { min: 0.65 }, valence: { min: 0.45 }, novelty: 0.25 } },
  { key: 'casa', label: 'para la casa', patterns: ['cocinar', 'cocinando', 'limpiar', 'limpiando', 'lavando', 'banandome', 'quehaceres', 'hacer limpieza', 'lavar', 'banarme', 'banar', 'regadera', 'en la regadera', 'ducha', 'arreglarme', 'alistarme'], set: { energy: { min: 0.5, max: 0.85 }, valence: { min: 0.5 } } },
  { key: 'manana', label: 'para la mañana', patterns: ['despertar', 'en la manana', 'por la manana', 'desayunar', 'desayuno', 'con el cafe'], set: { energy: { min: 0.35, max: 0.7 }, valence: { min: 0.5 } } },
  { key: 'cena', label: 'para la cena', patterns: ['cenar', 'cena', 'cenando', 'sobremesa', 'para comer', 'comiendo'], set: { energy: { max: 0.6 } } },
  { key: 'calma', label: 'para relajarte', patterns: ['meditar', 'meditacion', 'yoga', 'relajarme', 'descansar', 'respirar', 'desestresarme', 'desestresar'], set: { energy: { max: 0.35 }, acousticness: { min: 0.3 } } },
  { key: 'lluvia', label: 'para un día de lluvia', patterns: ['lluvia', 'lluvioso', 'dia gris', 'esta lloviendo', 'llueve', 'cuando llueve', 'lloviendo'], set: { energy: { max: 0.55 }, valence: { max: 0.55 } } },
];

// ---------- Tempo ----------
export const TEMPO = [
  { key: 'lento', patterns: ['lento', 'lenta', 'lentas', 'lentos', 'lentita', 'lentitas', 'lentito', 'despacio'], set: { tempo: { max: 100 }, energy: { max: 0.5 } } },
  { key: 'rapido', patterns: ['rapido', 'rapida', 'rapidas', 'rapidos', 'rapidito', 'rapidita', 'rapiditas', 'veloz'], set: { tempo: { min: 120 }, energy: { min: 0.6 } } },
];
// «sin ser (tan / demasiado) lento», «pero no lento»: no es pedir lo contrario, es poner un mínimo.
export const NOT_TOO_SLOW = /\b(sin ser|pero no|no tan|que no sea|no muy|no demasiado|ni tan)( (tan|muy|demasiado))? (lento|lenta|lentas|lentos)\b/;
export const NOT_TOO_FAST = /\b(sin ser|pero no|no tan|que no sea|no muy|no demasiado|ni tan)( (tan|muy|demasiado))? (rapido|rapida|rapidas|acelerado|intenso|intensa|movido|movida)\b/;

// ---------- Novedad ----------
export const DISCOVER = ['descubrir', 'algo nuevo', 'musica nueva', 'cosas nuevas', 'artistas nuevos', 'canciones nuevas', 'nuevos artistas', 'que no conozca', 'que no conozco', 'no conozca', 'desconocido', 'desconocidos', 'explorar', 'explora', 'busca algo', 'algo diferente', 'otra cosa', 'novedades', 'fuera de lo comun'];
export const KNOWN = ['las que mas escucho', 'que mas escucho', 'lo que mas escucho', 'las que mas oigo', 'las que mas pongo', 'mis mas escuchadas', 'las mas escuchadas', 'mas escuchadas', 'que mas he escuchado', 'las que mas me gustan', 'las de siempre', 'conocidas', 'que conozca', 'que me sepa', 'mis favoritas', 'de siempre', 'lo de siempre', 'clasicos', 'ya conozco', 'que ya conozco'];
export const SURPRISE = ['sorprendeme', 'sorpresa', 'lo que sea', 'tu elige', 'lo que quieras', 'random', 'aleatorio', 'cualquier cosa', 'lo que tu quieras'];

// ---------- Cambio de modo ----------
export const MODE_AHORRO = ['pocos datos', 'tengo pocos datos', 'sin datos', 'solo descargadas', 'solo las descargadas', 'modo ahorro', 'ahorra datos', 'ahorrar datos', 'sin internet', 'no busques nada nuevo', 'no busques', 'modo offline', 'sin wifi', 'no tengo wifi', 'no hay wifi', 'se fue el wifi', 'datos moviles', 'con datos', 'estoy con datos', 'en datos', 'se me acaban los datos', 'no tengo datos', 'ya no tengo datos', 'me quede sin datos', 'se me acabaron los datos', 'me quedan pocos datos', 'casi no tengo datos', 'sin megas', 'pocos megas'];
export const MODE_BUSCADOR = ['ya tengo wifi', 'tengo wifi', 'ya hay wifi', 'modo buscador', 'busca musica nueva', 'ya puedes buscar', 'sal del modo ahorro', 'quita el modo ahorro', 'ya tengo internet', 'ya tengo datos', 'me conecte al wifi', 'conectado al wifi', 'conectada al wifi', 'ya estoy en wifi', 'ya hay internet', 'ya agarro el wifi', 'ya agarre wifi'];

// ---------- Exclusiones ----------
// Después de estas palabras, un género o artista se EXCLUYE.
export const EXCLUDE_MARKERS = ['no me gusta', 'no me gustan', 'odio', 'no soporto', 'no me laten', 'no quiero oir', 'no quiero escuchar', 'sin', 'nada de', 'no quiero', 'ya no quiero', 'que no sea', 'excepto', 'menos', 'pero no', 'cero', 'no me pongas', 'no pongas', 'ya no pongas', 'evita', 'nada que sea', 'quita', 'quita a', 'quitale', 'saca', 'saca a', 'no'];
// Después de estas, un NOMBRE desconocido se toma como artista a evitar («menos Peso Pluma»).
export const EXCLUDE_NAME_MARKERS = ['no quiero oir a', 'no quiero escuchar a', 'ya no quiero oir a', 'ya no quiero escuchar a', 'no quiero oir', 'no quiero escuchar', 'odio a', 'no soporto a', 'no me gusta', 'no me gustan', 'sin', 'nada de', 'no quiero', 'ya no quiero', 'excepto', 'menos', 'pero no', 'cero', 'no me pongas', 'no pongas', 'ya no pongas', 'evita', 'quita a', 'quitale a', 'saca a', 'quita', 'saca'];

// ---------- Referencias a artistas ----------
// «música DE X» pide canciones de X (exacto); «algo COMO X» pide música parecida (similar).
export const EXACT_MARKERS = ['tambien', 'y tambien', 'agregale', 'agrega', 'metele', 'mete', 'incluye', 'sumale', 'poner a', 'pones a', 'ponerme a', 'tocar a', 'mete a', 'metele a', 'agrega a', 'agregale a', 'incluye a', 'pon tambien a', 'tambien a', 'musica de', 'canciones de', 'la cancion de', 'las canciones de', 'puro', 'puros', 'pura', 'puras', 'puro de', 'puros de', 'pura de', 'puras de', 'disco de', 'album de', 'lo nuevo de', 'lo ultimo de', 'lo mas nuevo de', 'una de', 'unas de', 'otra de', 'alguna de', 'algunas de', 'cancion de', 'rolas de', 'temas de', 'exitos de', 'lo mejor de', 'algo de', 'un poco de', 'pon a', 'ponme a', 'pon de', 'ponme de', 'pon algo de', 'ponme algo de', 'pon musica de', 'escuchar a', 'oir a', 'quiero escuchar', 'quiero oir'];
export const SIMILAR_MARKERS = ['me gusta', 'me gusta mucho', 'me gustan', 'me encanta', 'me encantan', 'soy fan de', 'fan de', 'onda de', 'en la onda de', 'la onda de', 'parecido a', 'parecida a', 'parecidas a', 'parecidos a', 'similar a', 'similares a', 'al estilo de', 'estilo', 'tipo', 'onda', 'como', 'algo como'];
export const REFERENCE_MARKERS = [...EXACT_MARKERS, ...SIMILAR_MARKERS];
// Verbos de pedir música: «pon José José», «ponme Los Bukis», «reproduce Bad Bunny».
export const PLAY_VERB = /^((me )?(puedes|podrias|pudieras) (poner|ponerme|tocar|reproducir)|me pones|me pondrias|pon|ponme|ponle|pongan|poner|reproduce|reproduceme|toca|tocame|quiero escuchar|quiero oir|escuchemos|pongamos|pon a|ponme a)( (por favor|porfa))? /;
// Palabras que cortan el nombre de un artista («como Frank Ocean PERO más tranquilo»).
// «y» no corta: «Los Bukis y José José» es una lista de artistas.
export const STOP_WORDS = new Set(['ponlo', 'ponlos', 'ponla', 'ponlas', 'pongas', 'pongan', 'ponerlas', 'ponerlos', 'pero', 'para', 'sin', 'que', 'con', 'mas', 'menos', 'aunque', 'tambien', 'pon', 'ponme', 'ponle', 'quiero', 'reproduce', 'toca', 'tocame', 'dale', 'mejor', 'asi', 'por', 'porque', 'en', 'algo', 'cuando', 'mientras', 'favor', 'ahora', 'porfa', 'plis']);
export const LIST_JOINERS = new Set(['y', 'e', 'o', 'u', 'ni', 'luego', 'despues', 'ademas']);
// En un título de canción solo cortan estas («la que dice no me queda más» es todo el título).
export const SONG_STOP = new Set(['pero', 'porfa', 'plis', 'aunque', 'mientras']);
// Frases que empiezan como un nombre pero no lo son: «lo de siempre», «la de antes», «eso».
export const NOT_A_NAME = /^((los|las) siguientes|siguientes|(estos|estas|varios|varias|unos|unas|mis|los|las) (artistas|grupos|bandas|cantantes)|artistas|grupos|bandas|cantantes|un|una|unas|unos|uno|otra|otro|otras|otros|lo|el nuevo|el ultimo|la nueva|la ultima|nuevo|nueva|ultimo|ultima|disco|album|esto|eso|esta|este|estas|estos|esa|ese|esas|esos|antes|siempre|ayer|hace|hoy|ahorita|ella|el de|la de|las de|los de|el que|la que|las que|los que|mi (playlist|lista|musica|top|biblioteca|cancion|canciones|favorita|favoritas|rola)|mis|tu|tus|su|sus|nada|todo|todos|algo|musica|canciones|cancion|rolas|playlist|lista|favoritas)\b/;

// ---------- Orden de la lista ----------
// «ponlas en aleatorio», «revueltas», «no por partes»: mezclar sin bloques por artista.
export const ORDER_SHUFFLE = ['aleatorio', 'en aleatorio', 'aleatoria', 'aleatorias', 'al azar', 'revuelto', 'revueltos', 'revuelta', 'revueltas',
  'revuelvelas', 'revuelvelos', 'mezclado', 'mezclados', 'mezclada', 'mezcladas', 'mezclalas', 'mezclalos', 'en desorden', 'desordenado',
  'desordenados', 'desordenadas', 'intercalado', 'intercalados', 'intercaladas', 'intercalalas', 'intercalalos', 'alternado', 'alternadas',
  'alternados', 'combinadas', 'combinados', 'no por partes', 'no en orden', 'sin orden', 'shuffle', 'modo aleatorio', 'random'];
// «primero José José y luego Los Bukis»: por artista, en el orden en que los dijiste.
export const ORDER_SEQUENTIAL = /\bprimero\b.*\b(luego|despues|al final)\b|\bpor partes\b|\ben orden\b|\bpor artista\b/;
// Palabras de orden al principio de un nombre («primero a José José»): no son parte del nombre.
export const ORDINAL_LEAD = /^((primero|primera|despues|luego|antes|al principio|al final|al ultimo|de ultimo|tambien) )+/;

// ---------- Canciones concretas ----------
// «pon la canción Payaso de Rodeo», «ponme la de El Triste»
export const SONG_MARKERS = ['la cancion', 'el tema', 'la de', 'esa de', 'la que dice', 'la que se llama', 'una que se llama', 'una que dice'];
export const NOT_A_SONG = /^(de|antes|siempre|ayer|hace|esta|este|eso|esa|ese|ahorita|hoy|mi|mis|tu|la|el|las|los|un|una|que|siguiente|anterior)( |$)/;

// Palabras que no forman parte de un nombre de artista (se ignoran al decidir si hay un nombre).
export const FILLER_WORDS = new Set(('de del la el los las lo y e a en un una unos unas con mi mis tu tus algo musica canciones cancion '
  + 'puras puros puro pura ser tan muy demasiado tanto nada que sea mas menos poco otra otro otras otros ya modo ahorro buscador '
  + 'wifi datos internet repetir repitas repetidas mismas mismo misma vez veces esta este esto eso esa favor por para todo todas '
  + 'todos cosas cosa tipo estilo onda letra voz groserias anuncios nuevo nueva nuevos nuevas viejito viejita viejitos viejitas '
  + 'actual actuales moda momento antes ahora siempre ingles espanol mexicano mexicana mexicanos mexicanas vivo exitos exito '
  + 'hits mejores mejor bueno buena buenos buenas chido chida chidos chidas rifada rifadas sus su solo solamente '
  + 'favoritas favoritos pegadas pegaditas famosas conocidas siguientes artistas grupos bandas cantantes').split(' '));
// Adjetivos que pueden ser parte de un nombre («Axolotes Mexicanos»): no cortan una lista de nombres.
export const NAME_SAFE_WORDS = new Set(['mexicano', 'mexicana', 'mexicanos', 'mexicanas', 'nuevo', 'nuevos', 'nueva', 'nuevas', 'retro']);
// Adjetivos y frases que acompañan a un género o artista sin ser parte del nombre.
export const VOCAB_EXTRA = ['en vivo', 'en espanol', 'en ingles', 'de antes', 'de moda', 'del momento', 'viejito', 'viejitos', 'viejita', 'viejitas', 'old school', 'retro', 'mexicano', 'mexicana', 'mexicanos', 'mexicanas', 'nuevo', 'nuevos', 'nueva', 'nuevas', 'de siempre', 'sin letra', 'de fondo', 'fondo', 'ambiente', 'de ambiente', 'para ambientar', 'ambientar'];

// Números escritos con letra («diez canciones»).
export const NUMBER_WORDS = {
  tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14,
  quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veinticinco: 25, treinta: 30,
  cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100,
};

// Mensajes que no son nombres aunque no tengan nada más («hola», «estoy aburrido»).
export const CHITCHAT = /^((ja|je|ji|ha|jsj|xd)+|hola|holi|buenas|buenos dias|buenas tardes|buenas noches|gracias|muchas gracias|ok|okay|va|sale|vale|si|no|nel|simon|bien|nada|adios|bye|que onda|como estas|quien eres|que eres|estoy .*|ando .*|me .*|tengo .*|soy .*|eres .*|que .*|como .*|por que .*|porque .*|no .*|ya .*|oye.*|bueno|perfecto|excelente|genial|chido|super|wow|ah|eh|mmm|hmm)$/;

// Relleno al principio o al final que no cambia la orden («oye dj siguiente por favor»).
export const LEAD_FILLERS = /^((oye|oie|hey|ey|dj|va|sale|bueno|ok|okay|orale|ya|ahorita|a ver|haber|por favor|mira) )+/;
export const TRAIL_FILLERS = /( (por favor|dj|va|pues|gracias|we|ya|ahora|ahorita))+$/;

// Añadir a lo que suena en vez de empezar de nuevo («agrégale reggaetón», «también pon salsa»).
export const ADD_STARTERS = ['agregale', 'agrega', 'agregar', 'anadele', 'anade', 'metele', 'mete', 'incluye', 'tambien', 'y tambien', 'suma', 'sumale', 'combinalo con', 'mezclalo con'];

// ---------- Épocas ----------
export const ERAS = [
  { from: 1950, to: 1959, patterns: ['de los 50', '50s', 'cincuentas', 'los 50s', 'anos 50', 'cincuentera', 'cincuentero', 'cincuenteros', 'cincuenteras'] },
  { from: 1960, to: 1969, patterns: ['de los 60', '60s', 'sesentas', 'los 60s', 'anos 60', 'sesentera', 'sesentero', 'sesenteros', 'sesenteras'] },
  { from: 1970, to: 1979, patterns: ['de los 70', '70s', 'setentas', 'los 70s', 'anos 70', 'setentera', 'setentero', 'setenteros', 'setenteras'] },
  { from: 1980, to: 1989, patterns: ['de los 80', '80s', 'ochentas', 'los 80s', 'de los 80s', 'anos 80', 'ochentera', 'ochentero', 'ochenteros', 'ochenteras', 'ochenteros'] },
  { from: 1990, to: 1999, patterns: ['de los 90', '90s', 'noventas', 'los 90s', 'de los 90s', 'anos 90', 'noventera', 'noventero', 'noventeros', 'noventeras', 'noventeros'] },
  { from: 2000, to: 2009, patterns: ['de los 2000', 'del 2000', '2000s', 'dosmiles', 'los 2000s', 'dosmilera', 'dosmilero', 'dosmileros', 'dosmileras', 'anos 2000'] },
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
export const LESS = ['menos', 'un poco menos', 'algo menos', 'no tan', 'ya no tan', 'no muy', 'no tanto'];
export const MODIFY_STARTERS = ['pero', 'mas', 'menos', 'ahora', 'mejor', 'y', 'ya no', 'tambien', 'aunque', 'otra vez'];

// ---------- Órdenes directas ----------
export const COMMANDS = [
  { command: 'moreLikeThis', regex: /^(pon |ponme |quiero )?((otra|otras|mas|algo|una|unas)( cancion| canciones)? (parecida|parecidas|parecido|similar|similares|igual|iguales|asi|como esta|como esa|de este estilo|de ese estilo|en esta onda|en la misma onda)( (a|como) (esta|esa))?|mas (como|asi como) esta|algo como (esta|esto|lo que suena)|(otra|otras|una|unas|mas) de (esas|esa|este estilo|ese estilo)|(pon )?mas asi|otra asi)$/ },
  { command: 'moreFromArtist', regex: /^(pon |ponme |quiero )?(mas|otra|otras|mas canciones|otra cancion|otras canciones) (de este artista|de esta artista|de este grupo|de esta banda|de el|de ella|del mismo artista|del mismo|de este|de esta)$/ },
  { command: 'next', regex: /^(siguiente|la siguiente|siguiente cancion|otra|otra cancion|salta|saltala|salta esta|saltate esta|skip|skipea|pasala|pasa|pasale|pasa la cancion|pasa esta|cambiala|cambiale|cambia|cambia de cancion|cambia esta|la que sigue|next|adelante|otra por favor|ya otra)$/ },
  { command: 'repeat', regex: /^(repite|repitela|repitemela|repite (la|esta|esa)( cancion)?|ponla otra vez|ponla de nuevo|otra vez (esta|esa|la misma)|desde el principio|empiezala de nuevo|reiniciala|la misma otra vez)$/ },
  { command: 'previous', regex: /^(anterior|la anterior|cancion anterior|regresa|regresala|regresale|la de antes|pon la de antes|pon de nuevo la anterior|de nuevo la anterior|otra vez la anterior|regresa a la anterior|atras|pon la anterior|vuelve a la anterior)$/ },
  { command: 'pause', regex: /^(pausa|pausala|pausale|pausar|pausa la musica|pausa la cancion|para|parala|parale|para la musica|deten|detente|detenla|stop|callate|silencio|quita la musica|apagala|apaga la musica)$/ },
  { command: 'resume', regex: /^(play|reanuda|reanudala|reanudar|continua|continuala|dale play|sigue sonando|pon play|dale|sigue|quita la pausa|quitale la pausa)$/ },
  { command: 'like', regex: /^(me gusta|me gusta esta|me gusta esta cancion|me encanta|me encanta esta|esta si|esta esta buena|buena cancion|que buena|like|guardala|guarda esta|guarda esta cancion|guardala en (mis )?favoritas|agregala a (mis )?favoritas|esta me gusta|buenisima|me late|me late esta|esta me late|que chida|que chida esta|que chida esta cancion|esta chida|esta esta chida|esta rifada|esta esta rifada|que rifada|esta buena|me prende|esta me prende)$/ },
  { command: 'dislike', regex: /^(no me gusta|no me gusta esta|no me gusta esta cancion|esta no me gusta|esta no|quitala|quita esta|quita esa|que fea|esta fea|esta horrible|horrible|no me late|esta no me late|no me gusto|esa no|esa no me gusta|que hueva|que flojera|no la pongas|no pongas esta|no vuelvas a poner esta)$/ },
  { command: 'nowPlaying', regex: /^(que (cancion )?(suena|es esta|esta sonando|es)|como se llama( esta| esa)?( cancion)?|quien canta( esto| esta| esa)?|de quien es (esta|esa)( cancion)?|que estoy escuchando)$/ },
  { command: 'noRepeat', regex: /(no repitas|sin repetir|no me repitas|ya las escuche|no pongas (las|lo) mism[ao]s?)/ },
  { command: 'savePlaylist', regex: /(guarda(la|r)? (esta |la |como )?(sesion|lista|seleccion|playlist)|haz(me)? una playlist|crea(me)? una playlist|guardar como playlist)/ },
  { command: 'profile', regex: /(que sabes de mi|mi perfil|mis gustos|que (musica )?escucho|conoceme)/ },
  { command: 'refreshProfile', regex: /actualiza(r)? (mi )?perfil/ },
  { command: 'favorites', regex: /^(pon|ponme|reproduce|quiero)? ?(mis favoritas|mis canciones favoritas|mi top|lo que mas escucho)$/ },
  { command: 'downloads', regex: /(mis descargadas|mis descargas|tengo descargad[ao]s?|que (musica )?tengo descargada|marcar descargadas|playlists descargadas|que tengo descargado|cuales tengo descargadas)/ },
  { command: 'settings', regex: /^(ajustes|configuracion|pesos|preferencias|ajusta los pesos)$/ },
  { command: 'help', regex: /^(ayuda|help|que puedes hacer|que sabes hacer|como funcionas|como te uso)$/ },
  { command: 'volumeUp', regex: /(sube|subele)( el| al)? volumen|mas volumen|mas fuerte$|^subele( un poco)?$/ },
  { command: 'volumeDown', regex: /(baja|bajale)( el| al)? volumen|menos volumen|mas bajito$|^bajale( un poco)?$/ },
];

// ---------- Cantidad ----------
export const COUNT = /\b(\d{1,3}) (canciones|temas|rolas|cancion)\b|\b(?:lista|playlist|sesion|mix) de (\d{1,3})\b/;
export const MAX_COUNT = 100;
export const DURATION = /\b(\d{1,3}) minutos\b|\b(una|1|media) hora\b|\b(\d) horas\b/;
