#!/usr/bin/env bash
# Starts the built app and checks the answers a signed-out visitor gets. No database is reached:
# without a cookie the session check stops before any query, so the URL below is a placeholder.
set -euo pipefail
cd "$(dirname "$0")"
export SESSION_SECRET=ci-smoke-placeholder-not-a-real-secret
export DATABASE_URL=postgresql://smoke:smoke@localhost:5432/smoke
PORT=${PORT:-3123}
npx next start -p "$PORT" >smoke.log 2>&1 &
server=$!
trap 'kill $server 2>/dev/null || true; rm -f smoke.log' EXIT

base="http://localhost:$PORT"
for _ in $(seq 60); do curl -s -o /dev/null "$base/api/health" && break; sleep 1; done

expect() { # path status
  got=$(curl -s -o /dev/null -w '%{http_code}' "$base$1") || true
  echo "$1 -> $got"
  if [ "$got" != "$2" ]; then echo "expected $2"; cat smoke.log; exit 1; fi
}
expect / 200
expect /api/health 200
expect /api/me 401
curl -sI "$base/" | grep -qi "frame-ancestors 'none'" || { echo "security header missing"; exit 1; }
echo "smoke ok"
