# Personal DJ

Un DJ personal sobre Spotify con el que hablas como por WhatsApp. Es una PWA hecha con HTML, CSS y JavaScript sin frameworks.

Publicada en https://carlosdavidgonzalezpineda2-cyber.github.io/personal-dj/

## Estado: fases 0 a 11 (completo)

| Qué | Estado |
| --- | --- |
| Fase 0: diagnóstico contra tu cuenta real | Ejecutado el 4 dic 2026 en Android |
| Fase 1: interfaz completa (móvil y escritorio) | Lista |
| Fase 2: PWA instalable con interfaz disponible sin conexión | Lista y probada en Android |
| Fase 3: sesión PKCE (renovación segura entre pestañas, permisos faltantes, Premium) | Lista |
| Fase 4: cliente de Spotify con caché, cuota y modo ahorro; MusicBrainz, ListenBrainz y ReccoBeats | Lista |
| Fase 5: reproductor (navegador o app de Spotify), cola propia del DJ, selector de dispositivo | Probada en tu teléfono |
| Fase 6: perfil musical (géneros, artistas, tendencias, rasgos, repetidas, olvidadas, diversidad) | Probada con tu biblioteca |
| Fase 7: intérprete de lenguaje natural en español (reglas, sin red) | Lista |
| Fase 8: motor de recomendación propio (puntuación ponderada, diversidad, transiciones) | Lista |
| Fase 9: modos BUSCADOR y SOLO DESCARGADAS | Lista |
| Fase 10: ajustes, valoraciones, guardar sesión como playlist, sesión recuperable | Lista |
| Fase 11: integración y pruebas (78 automáticas + recorridos de punta a punta) | Lista |
| Identidad visual «sonidero de bolsillo» | Lista |

## Requisitos

- Spotify Premium completo (Lite y Mini no sirven para el reproductor del navegador).
- Python 3.10 o superior. En Windows se ejecuta con `py`.
- Chrome o Edge actualizado.
- No hay que instalar paquetes.

## 1. Configurar la app en Spotify (una sola vez)

1. Entra a https://developer.spotify.com/dashboard y abre tu app.
2. En **Settings → Redirect URIs** añade exactamente `http://127.0.0.1:8888/callback`, sin barra final, y guarda.
3. En **APIs used** marca **Web API** y **Web Playback SDK**.
4. Si al conectar Spotify te dice que el usuario no está registrado, ve a **User Management** y añade tu correo de Spotify.

## 2. Arrancar el servidor local

Abre una terminal en esta carpeta:

```bash
python server.py        # macOS / Linux
py server.py            # Windows
```

Luego abre **http://127.0.0.1:8888**. Escribe `127.0.0.1`: con `localhost` Spotify rechaza el inicio de sesión.

El servidor atiende `/callback` y nunca escribe en la consola el `code` de Spotify. Para detenerlo pulsa Ctrl+C.

## 3. Ejecutar el diagnóstico (fase 0)

1. Abre http://127.0.0.1:8888/diagnostico.html
2. Pulsa **Conectar Spotify** y acepta los permisos.
3. Pulsa **Ejecutar diagnóstico**. Son unas 24 comprobaciones.
4. Pulsa **Probar el reproductor del navegador**. No suena nada: solo comprueba que tu cuenta puede crear el dispositivo.
5. Pulsa **Copiar informe** y pégalo en el chat. El informe no lleva tokens, nombres de artistas ni datos personales.

Cómo se lee cada resultado:

- **Funciona**: el endpoint responde.
- **Bloqueado, como se esperaba**: la función está retirada para tu app y la documentación lo dice.
- **Distinto de lo esperado**: hay que ajustar el diseño. Es justo lo que busca el diagnóstico.

## 4. Comprobar que PKCE funciona

1. Abre las herramientas de desarrollo (F12), pestaña **Network**, y conecta Spotify.
2. La petición a `accounts.spotify.com/authorize` debe llevar `code_challenge_method=S256` y un `code_challenge`.
3. La petición a `accounts.spotify.com/api/token` debe llevar `code_verifier` y **ningún** `client_secret`.
4. Recarga la página: la sesión se restaura sola con el refresh token, que se guarda en IndexedDB.
5. Las pruebas automáticas de PKCE están en http://127.0.0.1:8888/tests/test.html y deben marcar **11 de 11**.

## 5. Revisar la interfaz

- http://127.0.0.1:8888/?demo : conversación y reproductor con datos de ejemplo.
- http://127.0.0.1:8888/?demo&modo=ahorro : la misma vista en modo SOLO DESCARGADAS (acento ámbar).
- Para ver la versión móvil en la laptop: F12 → icono de dispositivo móvil → 375 × 812. En móvil, toca la canción de abajo para desplegar la cabina.

En la demostración nada viene de Spotify, y una banda arriba lo avisa.

## Archivos de esta entrega

```text
personal-dj/
├── index.html, diagnostico.html, server.py, README.md
├── manifest.webmanifest, sw.js    PWA: instalación y caché de la interfaz
├── tools/build-sw.py              Versión y lista de archivos del Service Worker
├── callback/index.html            Destino del Redirect URI
├── assets/fonts/                  Big Shoulders Display y Bricolage Grotesque (licencias OFL incluidas)
├── assets/icons/                  Iconos de la app (normal, enmascarable, Apple)
├── css/                           tokens, base, layout, components, diagnostico, callback
├── js/
│   ├── main.js, config.js
│   ├── core/                      event-bus, store, logger (oculta secretos), errors
│   ├── auth/                      pkce, auth, token-store, callback-page
│   ├── spotify/                   api-client (caché, cuota, reintentos), endpoints, quota
│   ├── services/                  musicbrainz, listenbrainz, reccobeats
│   ├── player/                    sdk-player, player-adapter (SDK + Connect), queue-manager, track
│   ├── profile/                   profile-sync, profile-model, genre-enricher, artist-graph, history, profile-service
│   ├── music/                     taxonomy (familias de géneros), features (estimación y proveedor)
│   ├── nlu/                       normalizer, lexicon.es, interpreter, intent-schema, context-merger, responses.es
│   ├── engine/                    candidates, scorer, weights, diversity, sequencer, features, dj (orquestador)
│   ├── modes/                     mode-manager (BUSCADOR / SOLO DESCARGADAS)
│   ├── net/                       http con reintentos, limitador de ritmo
│   ├── storage/                   db (IndexedDB), cache (con caducidad), settings (localStorage)
│   ├── diagnostico/               checks, sdk-check, main (fase 0)
│   ├── pwa/                       register-sw, install-prompt, network-status (fase 2)
│   └── ui/                        chat, mensajes, cabina, insignia de modo, estado, avisos, demo
└── tests/                         test.html + pruebas de PKCE, sesión, API, caché, cuota y servicios
```

Respecto al árbol aprobado se añaden `diagnostico.html` y `js/diagnostico/`, `js/auth/callback-page.js`, `js/ui/format.js`, `js/ui/toast.js`, `js/ui/demo-data.js` y dos hojas de estilo pequeñas.

## 6. La app instalada (fase 2)

**Instalar en Android:** abre la dirección publicada en Chrome. El DJ te ofrecerá «Instalar Personal DJ» en el chat. Si no aparece, usa el menú ⋮ → **Instalar app** (o **Añadir a pantalla de inicio**).

**Qué funciona sin conexión y qué no:**

| Qué | Sin conexión |
| --- | --- |
| Abrir la app y ver la interfaz | Sí: el Service Worker guarda HTML, CSS, JS, fuente e iconos |
| Datos ya guardados (sesión, perfil, historial) | Sí, en IndexedDB del teléfono |
| Reproducir música en el navegador | No: el reproductor de Spotify siempre transmite por internet |
| Reproducir tus descargas | Solo la app oficial de Spotify, nunca esta PWA |

El Service Worker solo guarda archivos de la propia app. Nunca guarda respuestas de Spotify, MusicBrainz, ListenBrainz ni ReccoBeats.

**Actualizaciones:** cuando publico una versión nueva, aparece arriba «Hay una versión nueva» con el botón **Actualizar**. No se aplica sola para no cortar una sesión.

**Antes de cada publicación** hay que regenerar la lista de archivos del Service Worker:

```bash
python tools/build-sw.py          # reescribe la versión y la lista en sw.js
python tools/build-sw.py --check  # comprueba que esté al día
```

## 7. Cómo habla la app con Spotify y los demás servicios (fases 3 y 4)

- **Una función por endpoint verificado** en `js/spotify/endpoints.js`. Los retirados (Recommendations, Related Artists, Audio Features, top tracks de artista, lecturas en lote) no existen en el código.
- **Caché** en memoria e IndexedDB: catálogo 7 días, biblioteca 30 min a 6 h, géneros y rasgos 30 a 90 días. El reproductor y la cola nunca se guardan.
- **Cuota por categoría** (`js/spotify/quota.js`): en modo SOLO DESCARGADAS se bloquean la búsqueda y los servicios externos antes de salir a la red. Si Spotify responde «cuota agotada», se pausa todo menos el reproductor hasta la hora que indique.
- **Sesión:** si dos pestañas renuevan el token a la vez, un bloqueo compartido evita que una cierre la sesión de la otra. Si faltan permisos, el DJ pide reconectar. Desconectar borra los datos de música guardados.
- **Servicios externos**, todos gratis y sin clave:
  - MusicBrainz para géneros (1 petición por segundo, reintentos ante 503).
  - ListenBrainz para artistas parecidos.
  - ReccoBeats para energía, ánimo y tempo cuando conoce la canción.

## 8. El reproductor (fase 5)

**Dos formas de sonar:**
- **Este navegador:** el Web Playback SDK crea el dispositivo «Personal DJ». Spotify avisa al instante de cada cambio, y los botones no gastan llamadas a la API.
- **La app de Spotify (u otro dispositivo):** el DJ la controla a distancia por la Web API y pregunta el estado cada 5 s si suena, cada 15 s en pausa y cada 30 s con la pantalla oculta.

En **Dispositivo** de la cabina eliges dónde suena. Si no hay ninguno activo, el DJ usa este navegador.

**Qué ves en la cabina:**
- **Sonando:** la canción que Spotify confirma. El disco gira y el botón muestra pausa solo cuando Spotify lo reporta, no cuando pulsas.
- **En cola de Spotify:** solo 2 canciones por delante, para poder cambiar el rumbo sin dejar canciones sobrantes en tu cola.
- **Elegida por el DJ:** las siguientes, que todavía puede cambiar.

**Para probarlo ahora:** escribe «pon mis favoritas». Es la única orden hasta la fase 7.

En móvil, el primer sonido debe empezar con un toque (regla de los navegadores). Si el navegador lo bloquea, el DJ te pide pulsar ▶. Con el SDK sonando, la pantalla de bloqueo muestra título, artista y los controles (Media Session).

## 9. El perfil musical (fase 6)

Escribe **«¿Qué sabes de mí?»** para ver tu perfil, o **«Actualizar mi perfil»** para releer tu biblioteca completa.

**De dónde salen los datos:**

| Dato | Fuente | Cada cuánto |
| --- | --- | --- |
| Top de artistas y canciones (último mes, 6 meses, siempre) | Spotify | Cada 12 h |
| Canciones guardadas y tus playlists (hasta 25, 200 canciones cada una) | Spotify | Cada 12 h; lo último guardado, cada sesión |
| Escuchas recientes | Spotify (últimas 50) + historial propio de la app | Cada sesión |
| Saltadas (menos de 30 s escuchadas) | Historial propio | Al momento |
| Géneros de cada artista | MusicBrainz, en segundo plano | Una vez; se revisa al mes |
| Artistas parecidos | ListenBrainz, para tus 6 artistas principales | Una vez cada 2 semanas |
| Energía, ánimo, tempo | ReccoBeats si conoce la canción; si no, estimado por género | Una vez |

**Qué calcula** (`js/profile/profile-model.js`, sin red, así que se recalcula al instante):
1. Géneros predominantes (≥ 8 %) y secundarios (2–8 %), agrupados en 19 familias propias.
2. Artistas recurrentes, ponderados por top, guardadas, playlists, escuchas recientes, saltadas y valoraciones.
3. Artistas que podrían gustarte: los parecidos a tus favoritos que todavía no escuchas.
4. Rasgos preferidos (media y rango). Un dato medido pesa el doble que uno estimado.
5. Tendencias: familias que suben o bajan comparando el último mes con siempre; artistas nuevos y olvidados.
6. Canciones que repites (3 o más veces en 30 días) y guardadas que casi no pones.
7. Diversidad y **cámara de eco**: un artista con ≥ 30 % de tus escuchas de la semana, o una familia con ≥ 60 %. Cuando la detecta, el motor (fase 8) sube el peso de la novedad.

En modo SOLO DESCARGADAS no se hace la lectura completa (salvo que no haya perfil) ni se consultan MusicBrainz, ListenBrainz o ReccoBeats.

## 10. Hablar con el DJ (fases 7 y 8)

**Ejemplos que entiende:**
- Artistas concretos: «pon música de José José y Los Bukis», «ponme La Arrolladora», «una de Bad Bunny». Suenan **solo** canciones de esos artistas (se comprueba por su ID de Spotify, no por el nombre).
- Música parecida: «algo como Mon Laferte», «parecido a Frank Ocean», «al estilo de…».
- Canciones: «pon la canción Payaso de Rodeo», «ponme la de El Triste», «pon Despacito». Suena primero la que pediste (la original, no un cover) y luego otras en esa onda.
- Sobre lo que suena: «otra parecida a esta», «más de este artista», «repite la canción».
- Épocas: «música de los 80», «rock noventero».
- Listas largas de artistas: «pon música de los siguientes artistas: The Handsome Devil, Cometa a la Deriva, Los Vaguens…» (hasta 10 artistas por pedido, repartidos parejo y revueltos).
- «Las que más escucho»: de cada artista elige tus más escuchadas (tus tops de Spotify, lo que has puesto, tus guardadas y tus «me gusta»); si no alcanzan, completa con sus más populares.
- Cuántas: «29 canciones de cumbia», «una lista de 100», «treinta y cinco rolas tranquilas» (hasta 100). Para listas grandes busca más páginas y más discos; si no alcanza, dice cuántas encontró.
- Orden: «en aleatorio», «revueltas», «en desorden», «no por partes» → mezcladas sin bloques (nunca tres seguidas del mismo artista mientras haya otro). Si pides varios artistas, se mezclan aunque no lo digas. «Primero José José y luego Los Bukis» → por artista, en ese orden.
- Pedidos: «algo como Tyler, The Creator pero más tranquilo», «indie melancólico sin ser demasiado lento», «pop para estudiar sin reggaetón», «música para correr», «sorpréndeme», «20 canciones para manejar de noche».
- Ajustes sobre lo que suena: «más tranquilo», «menos triste», «más cosas nuevas», «sin electrónica», «sin Peso Pluma», «agrégale salsa», «y también Juan Gabriel», «no repitas».
- Órdenes: «siguiente», «pausa», «me gusta» (la guarda en tu biblioteca), «esta no» (la salta y la anota), «¿qué suena?», «guarda esta sesión», «ajustes», «ayuda».

**Cómo decide** (`js/engine/`):
1. El intérprete separa **género**, **ánimo** y **contexto**, y los traduce a rangos de energía, valencia, bailabilidad, acústica y tempo. Si el mensaje modifica la sesión, lo combina con lo que ya sonaba.
2. Reúne candidatas:
   - de tu biblioteca;
   - en BUSCADOR, también del artista de referencia y su discografía, de artistas parecidos (ListenBrainz), de la búsqueda por género y de los artistas que podrían gustarte.
3. Puntúa cada una con `afinidad + contexto + energía + género + novedad − repetición − exclusión`. Los pesos se ajustan en **Ajustes**.
4. Elige con diversidad: máximo 2 canciones por artista, y un tope de música nueva según lo que pediste («para estudiar» = sobre todo conocida).
5. Ordena para que no haya saltos bruscos de energía, tempo o género.
6. Explica qué entendió y de dónde sale cada canción. Si un artista no da resultados, lo dice en vez de poner cualquier cosa.

**Banco de frases:** `tests/nlu-corpus.js` reúne más de 370 pedidos reales (jerga, faltas de ortografía, listas con comas, mayúsculas, emojis, órdenes) con lo que el DJ debe entender de cada uno. Corre con el resto de pruebas; si cambias el vocabulario, ahí se ve qué se rompe.

**Nombres con un género dentro** («Daft Punk», «Banda MS»): se guardan como tentativos y Spotify decide; si el artista existe, suena él; si no, queda el género.

**Artistas pedidos:** «música de X» o «pon X» pide canciones de X; «como X» pide música parecida. Antes de elegir nada, cada nombre se busca en tu biblioteca y en Spotify. Si el nombre no coincide (por ejemplo, está mal escrito), el DJ responde «¿Quisiste decir…?» con botones para elegir, y no pone otra cosa en su lugar. En SOLO DESCARGADAS solo busca entre tus playlists descargadas.

## 11. Modos (fase 9)

| | BUSCADOR | SOLO DESCARGADAS |
| --- | --- | --- |
| Se activa con | «ya tengo wifi», «busca música nueva», Ajustes | «tengo pocos datos», «modo ahorro», «sin internet», Ajustes |
| De dónde elige | Tu biblioteca + descubrimiento | Solo playlists que marcaste como descargadas en **Ajustes** |
| Búsquedas y servicios externos | Sí | Bloqueados antes de salir a la red |
| Portadas | Sí | No se descargan |
| Dónde suena | Donde elijas | La app de Spotify de tu teléfono (tiene las descargas) |

**Límite real:** ninguna app puede saber qué tienes descargado ni reproducir esos archivos. El modo SOLO DESCARGADAS no gasta datos en búsquedas ni portadas, y pone a sonar tus descargas en la app oficial. Los comandos al reproductor sí usan un poco de datos (son mensajes de pocos KB).

## 12. Identidad visual

Concepto **«sonidero de bolsillo»**: carteles de baile sonidero y letreros pintados a mano.
- Colores: noche verde de selva (`#0F2A27`), rosa mexicano (`#FF2D8D`) en BUSCADOR y cempasúchil (`#FFB01F`) en SOLO DESCARGADAS.
- Tipografía: Big Shoulders Display (cartel) y Bricolage Grotesque (lectura), ambas con licencia OFL e incluidas en la app.
- Detalles: el letrero del modo va inclinado; las canciones se muestran como setlist numerado; tus mensajes van en burbujas color cal; la cabina lleva una rejilla de bocina.

## Comprobaciones antes de publicar

1. `python tools/build-sw.py`
2. http://127.0.0.1:8888/tests/test.html : deben pasar todas (78 de 78). Las pruebas usan una base de datos aparte y no tocan tu sesión.

## Seguridad

- No hay Client Secret en ningún sitio.
- El access token vive solo en memoria. El refresh token se guarda en IndexedDB, porque decidiste no tener que iniciar sesión cada vez.
- El `code` y el `state` se borran de la barra de direcciones en cuanto llega `/callback`.
- La política CSP de cada página solo permite conexiones a Spotify, MusicBrainz, ListenBrainz y ReccoBeats.

## Problemas frecuentes

| Síntoma | Causa y solución |
| --- | --- |
| `INVALID_CLIENT: Invalid redirect URI` | El URI del Dashboard no es exactamente `http://127.0.0.1:8888/callback` |
| «Abre la app desde http://127.0.0.1:8888 o por HTTPS» | Abriste el archivo con doble clic o por la IP de la red local |
| `Address already in use` | El puerto 8888 está ocupado: cierra el otro servidor |
| El reproductor da `account_error` | La cuenta no es Premium completo |
| `initialization_error` | Activa en el navegador la reproducción de contenido protegido (DRM) |
