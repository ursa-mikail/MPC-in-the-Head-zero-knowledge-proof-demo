#!/usr/bin/env bash
# Rebuilds liboqs (MQOM2 signature scheme only) and vendors the shared
# library + headers into backend/liboqs-lib and backend/liboqs-include.
# Run this if you're on a different OS/arch than the prebuilt .so shipped
# in this repo, or if you want to update to a newer liboqs.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT

echo "==> Cloning liboqs into $WORK_DIR"
git clone --depth 1 https://github.com/open-quantum-safe/liboqs.git "$WORK_DIR/liboqs"

echo "==> Configuring (MQOM2 signature algorithms only)"
cmake -S "$WORK_DIR/liboqs" -B "$WORK_DIR/liboqs/build" -GNinja \
  -DCMAKE_BUILD_TYPE=Release \
  -DBUILD_SHARED_LIBS=ON \
  -DOQS_BUILD_ONLY_LIB=ON \
  -DOQS_MINIMAL_BUILD="SIG_mqom_mqom2_cat1_gf16_fast_r3;SIG_mqom_mqom2_cat1_gf16_short_r3;SIG_mqom_mqom2_cat3_gf16_fast_r3;SIG_mqom_mqom2_cat5_gf16_fast_r3"

echo "==> Building"
ninja -C "$WORK_DIR/liboqs/build"

echo "==> Vendoring headers + shared library into backend/"
rm -rf "$ROOT_DIR/backend/liboqs-include" "$ROOT_DIR/backend/liboqs-lib"
mkdir -p "$ROOT_DIR/backend/liboqs-include" "$ROOT_DIR/backend/liboqs-lib"
cp -r "$WORK_DIR/liboqs/build/include/oqs" "$ROOT_DIR/backend/liboqs-include/"
cp -a "$WORK_DIR/liboqs/build/lib/liboqs.so"* "$ROOT_DIR/backend/liboqs-lib/"

echo "==> Done. Build the backend with: cd backend && CGO_ENABLED=1 go build -o mqom-backend ."
