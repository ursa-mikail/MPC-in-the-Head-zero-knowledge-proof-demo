#!/usr/bin/env bash
# Tails logs from the running containers. Pass a service name to filter,
# e.g. ./logs.sh backend
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
source scripts/lib.sh
detect_compose

$COMPOSE logs -f --tail=100 "$@"
