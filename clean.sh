#!/usr/bin/env bash
# Full cleanup: containers, networks, volumes, the images this project
# built, and — the thing that actually bites you — any stray *host*
# process (e.g. a `go run` or `vite` left running outside Docker) still
# bound to 8080/5173. Safe to run even if nothing is currently up.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
source scripts/lib.sh
detect_compose

BACKEND_PORT="${BACKEND_PORT:-8080}"
FRONTEND_PORT="${FRONTEND_PORT:-5173}"

echo "==> stopping + removing containers, networks, volumes"
$COMPOSE down -v --remove-orphans || true

echo "==> removing images built by this project"
PROJECT="$(basename "$(pwd)" | tr '[:upper:]' '[:lower:]' | tr -c 'a-z0-9' '-')"
for img in "${PROJECT}-backend" "${PROJECT}-frontend" "mqom-app-backend" "mqom-app-frontend"; do
  docker rmi -f "$img" >/dev/null 2>&1 || true
done

echo "==> checking for stray host processes still holding ${BACKEND_PORT} / ${FRONTEND_PORT}"
for p in "$BACKEND_PORT" "$FRONTEND_PORT"; do
  if port_in_use "$p"; then
    kill_stray_port_process "$p"
  fi
done

echo "==> pruning dangling images left behind by the multi-stage builds"
docker image prune -f >/dev/null 2>&1 || true

echo
for p in "$BACKEND_PORT" "$FRONTEND_PORT"; do
  if port_in_use "$p"; then
    echo "⚠ port ${p} is still in use by something clean.sh couldn't identify — check manually with: lsof -i :${p}"
  else
    echo "✓ port ${p} is free"
  fi
done
echo "clean."
