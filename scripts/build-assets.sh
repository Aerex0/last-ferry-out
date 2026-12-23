#!/usr/bin/env bash
# Rebuilds assets/ from the CC0 originals listed in scripts/assets/catalogue.mjs.
# usage: scripts/build-assets.sh [name...]   (no names: everything)
set -euo pipefail
cd "$(dirname "$0")/.."
exec npx --yes \
  --package=ktx2-encoder@0.6.0 \
  --package=sharp@0.35.6 \
  --package=@gltf-transform/core@4.5.1 \
  --package=@gltf-transform/extensions@4.5.1 \
  --package=@gltf-transform/functions@4.5.1 \
  --package=meshoptimizer@1.3.0 \
  -- node --import ./scripts/assets/tools.mjs scripts/assets/build.mjs "$@"
