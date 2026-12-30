#!/usr/bin/env bash
# Fetches the hand model and libraries on first run, then serves the app locally.
set -euo pipefail
cd "$(dirname "$0")"

PORT="${PORT:-8126}"

./setup.sh

echo "Handfeuerwerk: http://localhost:$PORT  (Beenden mit Ctrl+C)"
# "python3 -m http.server" resets connections when the browser opens several at once.
exec python3 -c '
import http.server, sys
http.server.ThreadingHTTPServer.request_queue_size = 64
server = http.server.ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), http.server.SimpleHTTPRequestHandler)
try:
    server.serve_forever()
except KeyboardInterrupt:
    pass
' "$PORT"
