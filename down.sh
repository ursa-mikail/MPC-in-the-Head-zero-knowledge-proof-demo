#!/usr/bin/env bash
# Stops and removes the MQOM containers. Images and build cache are kept,
# so the next ./up.sh is fast. Use ./clean.sh for a full teardown.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
source scripts/lib.sh
detect_compose

echo "==> stopping containers"
$COMPOSE down --remove-orphans

echo "done. Ports should now be free (check with: lsof -i :8080 -i :5173)."
