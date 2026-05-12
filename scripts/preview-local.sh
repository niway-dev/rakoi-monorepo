#!/usr/bin/env bash
set -e
set -m  # job control: background processes get their own process group

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

cleanup() {
  echo ""
  echo "Stopping rakoi-api..."
  # kill the entire process group (wrangler + all its children)
  kill -- -"$API_PID" 2>/dev/null
  wait "$API_PID" 2>/dev/null
  exit
}
trap cleanup INT TERM

echo "==> Starting rakoi-api..."
bun run --cwd "$ROOT_DIR/apps/rakoi-api" dev &
API_PID=$!

echo "==> Building @rakoi/web-ui..."
bun run --cwd "$ROOT_DIR/packages/web-ui" build

echo "==> Building rakoi-web..."
bun run --cwd "$ROOT_DIR/apps/rakoi-web" build

echo "==> Serving rakoi-web (pre-prod)..."
bun run --cwd "$ROOT_DIR/apps/rakoi-web" serve

cleanup
