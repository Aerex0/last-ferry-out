#!/bin/sh
# Publishes the committed game. usage: scripts/publish.sh [preview name]
set -e
cd "$(dirname "$0")/.."

site=$(mktemp -d)
trap 'rm -rf "$site"' EXIT
git archive HEAD _headers index.html styles.css share.jpg src assets | tar -x -C "$site"

WRANGLER_SEND_METRICS=false npx --yes wrangler@4.177.0 pages deploy "$site" \
  --project-name=last-ferry-out --branch="${1:-main}" --commit-dirty=true
