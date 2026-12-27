#!/usr/bin/env bash
# Run the suite against a local backend with a throwaway database and the mock LLM.
# Needs a frontend build in frontend/out. Arguments go to Playwright, e.g. ./run-host.sh chat
set -euo pipefail
cd "$(dirname "$0")"

port="${PORT:-8010}"
static_dir="$(cd .. && pwd)/frontend/out"

if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null; then
  echo "Port $port is in use. Choose another: PORT=8011 $0" >&2
  exit 1
fi
if [[ ! -f "$static_dir/index.html" ]]; then
  echo "No frontend build. Run: (cd frontend && npm ci && npm run build)" >&2
  exit 1
fi

work_dir="$(mktemp -d)"
log="$work_dir/backend.log"

# Empty keys win over .env, so no real service is called.
(cd ../backend && exec env DB_PATH="$work_dir/finally.db" STATIC_DIR="$static_dir" \
  LLM_MOCK=true OPENROUTER_API_KEY= MASSIVE_API_KEY= \
  uv run uvicorn app.main:app --port "$port") >"$log" 2>&1 &
server=$!

stop() {
  kill "$server" 2>/dev/null || true
  wait "$server" 2>/dev/null || true
  cp "$log" backend.log
  rm -rf "$work_dir"
}
trap stop EXIT

if ! curl --silent --fail --output /dev/null --retry 60 --retry-delay 1 --retry-connrefused \
  "http://localhost:$port/api/health"; then
  echo "The backend did not start:" >&2
  cat "$log" >&2
  exit 1
fi

BASE_URL="http://localhost:$port" npx playwright test "$@"
