#!/usr/bin/env bash
# Builds and starts the MQOM stack (backend + frontend) via Docker Compose.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
source scripts/lib.sh
detect_compose

BACKEND_PORT="${BACKEND_PORT:-8080}"
FRONTEND_PORT="${FRONTEND_PORT:-5173}"

for p in "$BACKEND_PORT" "$FRONTEND_PORT"; do
  if port_in_use "$p"; then
    echo "⚠ Port ${p} is already in use."
    echo "  If that's a leftover MQOM container: ./down.sh or ./clean.sh"
    echo "  If it's something else: BACKEND_PORT=... FRONTEND_PORT=... ./up.sh"
    exit 1
  fi
done

echo "==> building and starting containers (this can take a few minutes the first time — liboqs compiles from source)"
BACKEND_PORT="$BACKEND_PORT" FRONTEND_PORT="$FRONTEND_PORT" $COMPOSE up -d --build

echo
echo "MQOM is up:"
echo "  frontend → http://localhost:${FRONTEND_PORT}"
echo "  backend  → http://localhost:${BACKEND_PORT}/api/health"
echo
echo "Logs:          ./logs.sh"
echo "Stop:          ./down.sh"
echo "Full cleanup:  ./clean.sh"
