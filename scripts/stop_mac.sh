#!/usr/bin/env bash
# Stop FinAlly (macOS/Linux). The finally-data volume is kept.
set -euo pipefail

if ! docker info >/dev/null 2>&1; then
  echo "Error: Docker is not running." >&2
  exit 1
fi

if docker container inspect finally >/dev/null 2>&1; then
  docker stop finally >/dev/null
  docker rm finally >/dev/null
  echo "FinAlly stopped. Your data is kept in the finally-data volume."
else
  echo "FinAlly is not running."
fi
