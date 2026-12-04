#!/usr/bin/env python3
"""Servidor local de desarrollo para PERSONAL DJ.

Sirve la carpeta del proyecto en http://127.0.0.1:8888 usando solo la
biblioteca estándar de Python. Atiende /callback (el Redirect URI
registrado en Spotify) entregando callback/index.html sin redirigir,
para que el parámetro ?code=... llegue intacto.

Uso:
    python server.py            # puerto 8888
    python server.py 9000       # otro puerto (recuerda cambiar el Redirect URI)
"""

import http.server
import mimetypes
import os
import socketserver
import sys
from urllib.parse import urlsplit

HOST = "127.0.0.1"
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8888
ROOT = os.path.dirname(os.path.abspath(__file__))

# Tipos MIME que algunas instalaciones de Python no conocen.
mimetypes.add_type("application/manifest+json", ".webmanifest")
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("text/javascript", ".mjs")
mimetypes.add_type("font/woff2", ".woff2")
mimetypes.add_type("image/svg+xml", ".svg")


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path in ("/callback", "/callback/"):
            query = urlsplit(self.path).query
            self.path = "/callback/index.html" + (("?" + query) if query else "")
        return super().do_GET()

    def end_headers(self):
        path = urlsplit(self.path).path
        # El Service Worker y las páginas HTML nunca deben quedarse viejos en desarrollo.
        if path.endswith(".html") or path.endswith("sw.js") or path == "/":
            self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        super().end_headers()

    def log_message(self, fmt, *args):
        # Nunca escribir en consola la query string: puede contener el code de OAuth.
        def strip_query(value):
            if isinstance(value, str) and "?" in value:
                return value.split("?", 1)[0] + "?[oculto]" + (" " + value.rsplit(" ", 1)[1] if value.count(" ") >= 2 else "")
            return value
        safe = tuple(strip_query(arg) for arg in args)
        sys.stderr.write("[%s] %s\n" % (self.log_date_time_string(), fmt % safe))


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


if __name__ == "__main__":
    with Server((HOST, PORT), Handler) as httpd:
        print(f"PERSONAL DJ en http://{HOST}:{PORT}")
        print(f"Diagnóstico en http://{HOST}:{PORT}/diagnostico.html")
        print("Ctrl+C para detener.")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nServidor detenido.")
