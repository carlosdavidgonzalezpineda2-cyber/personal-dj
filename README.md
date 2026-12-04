# Personal DJ

Un DJ personal sobre Spotify con el que hablas como por WhatsApp. Es una PWA hecha con HTML, CSS y JavaScript sin frameworks.

## Estado: fases 0 y 1

| Qué | Estado |
| --- | --- |
| Fase 0: página de diagnóstico contra tu cuenta real | Lista para que la ejecutes |
| Fase 1: interfaz completa (móvil y escritorio) | Lista |
| Inicio de sesión PKCE, renovación del token y cierre de sesión | Funcionan (adelantados: el diagnóstico los necesita) |
| Intérprete, motor, reproductor, modos | Fases 5 a 9. La interfaz dice que aún no están; no los finge |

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
├── callback/index.html            Destino del Redirect URI
├── assets/fonts/                  Bricolage Grotesque (licencia OFL incluida)
├── css/                           tokens, base, layout, components, diagnostico, callback
├── js/
│   ├── main.js, config.js
│   ├── core/                      event-bus, store, logger (oculta secretos), errors
│   ├── auth/                      pkce, auth, token-store, callback-page
│   ├── spotify/api-client.js      401 → renueva; 429 por velocidad → reintenta; 429 por cuota → se detiene
│   ├── storage/db.js              IndexedDB
│   ├── diagnostico/               checks, sdk-check, main (fase 0)
│   └── ui/                        chat, mensajes, cabina, insignia de modo, estado, avisos, demo
└── tests/                         test.html + pruebas de PKCE, registro y errores
```

Respecto al árbol aprobado se añaden `diagnostico.html` y `js/diagnostico/`, `js/auth/callback-page.js`, `js/ui/format.js`, `js/ui/toast.js`, `js/ui/demo-data.js` y dos hojas de estilo pequeñas.

## Seguridad

- No hay Client Secret en ningún sitio.
- El access token vive solo en memoria. El refresh token se guarda en IndexedDB, porque decidiste no tener que iniciar sesión cada vez.
- El `code` y el `state` se borran de la barra de direcciones en cuanto llega `/callback`.
- La política CSP de cada página solo permite conexiones a Spotify y a ReccoBeats.

## Problemas frecuentes

| Síntoma | Causa y solución |
| --- | --- |
| `INVALID_CLIENT: Invalid redirect URI` | El URI del Dashboard no es exactamente `http://127.0.0.1:8888/callback` |
| «Abre la app desde http://127.0.0.1:8888 o por HTTPS» | Abriste el archivo con doble clic o por la IP de la red local |
| `Address already in use` | El puerto 8888 está ocupado: cierra el otro servidor |
| El reproductor da `account_error` | La cuenta no es Premium completo |
| `initialization_error` | Activa en el navegador la reproducción de contenido protegido (DRM) |
