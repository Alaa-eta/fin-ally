#!/usr/bin/env bash
# Start FinAlly in Docker (macOS/Linux).
# Usage: [PORT=8000] scripts/start_mac.sh [--build] [--open]
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

NAME=finally
PORT="${PORT:-8000}"
BUILD=false
OPEN=false

fail() {
  echo "Error: $1" >&2
  exit 1
}

for arg in "$@"; do
  case "$arg" in
    --build) BUILD=true ;;
    --open) OPEN=true ;;
    *) fail "unknown option $arg. Usage: [PORT=8000] $0 [--build] [--open]" ;;
  esac
done

is_running() {
  [ "$(docker container inspect -f '{{.State.Running}}' "$NAME" 2>/dev/null)" = true ]
}

port_in_use() {
  (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null
}

start_container() {
  docker rm -f "$NAME" >/dev/null 2>&1 || true
  if port_in_use; then
    fail "port $PORT is already in use. Choose another one: PORT=8080 $0"
  fi
  docker run -d --name "$NAME" -p "127.0.0.1:$PORT:8000" \
    -v finally-data:/app/db --env-file .env "$NAME" >/dev/null
}

wait_until_healthy() {
  for _ in $(seq 60); do
    is_running || break
    [ "$(docker inspect -f '{{.State.Health.Status}}' "$NAME")" = healthy ] && return
    sleep 1
  done
  docker logs --tail 30 "$NAME" >&2
  fail "FinAlly did not become healthy. See the log above."
}

docker info >/dev/null 2>&1 || fail "Docker is not running. Start Docker and try again."
[ -f .env ] || fail ".env is missing. Run: cp .env.example .env, then add your OpenRouter API key."

if $BUILD || ! docker image inspect "$NAME" >/dev/null 2>&1; then
  docker build -t "$NAME" .
fi

if is_running && ! $BUILD; then
  echo "Already running. To apply .env or port changes, run stop_mac.sh first."
else
  start_container
fi
wait_until_healthy

URL="http://$(docker port "$NAME" 8000/tcp | head -n 1)"
URL="${URL/127.0.0.1/localhost}"
echo "FinAlly is running at $URL"

if $OPEN; then
  if command -v open >/dev/null; then open "$URL"; else xdg-open "$URL"; fi
fi
