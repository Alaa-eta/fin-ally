#!/usr/bin/env bash
# Build the production image and run the suite against it from the Playwright container.
set -euo pipefail
cd "$(dirname "$0")"

compose=(docker compose -f docker-compose.test.yml)
trap '"${compose[@]}" down --volumes' EXIT
"${compose[@]}" build finally-app

if ! "${compose[@]}" up --detach --wait finally-app; then
  "${compose[@]}" logs finally-app >&2
  exit 1
fi
"${compose[@]}" run --rm playwright npm run test:ci -- "$@"
