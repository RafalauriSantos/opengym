#!/usr/bin/env bash
# Starts the built app and checks the answers a signed-out visitor gets. No database is reached:
# without a cookie or a challenge id every route stops before a query, so the URL below is a placeholder.
set -euo pipefail
cd "$(dirname "$0")"
export SESSION_SECRET=ci-smoke-placeholder-not-a-real-secret
export DATABASE_URL=postgresql://smoke:smoke@localhost:5432/smoke
PORT=${PORT:-3123}
export RP_ID=localhost
export ORIGIN="http://localhost:$PORT"
npx next start -p "$PORT" >smoke.log 2>&1 &
server=$!
trap 'kill $server 2>/dev/null || true; rm -f smoke.log' EXIT

base="http://localhost:$PORT"
for _ in $(seq 60); do curl -s -o /dev/null "$base/api/health" && break; sleep 1; done

expect() { # path status [curl options]
  path=$1 want=$2
  shift 2
  got=$(curl -s -o /dev/null -w '%{http_code}' "$@" "$base$path") || true
  echo "$path -> $got"
  if [ "$got" != "$want" ]; then echo "expected $want"; cat smoke.log; exit 1; fi
}
post=(-H 'content-type: application/json' -H 'sec-fetch-site: same-origin' -d '{}')
expect / 200
expect /api/health 200
expect /api/me 401
# An empty verify loads the passkey library and stops at the missing challenge id.
expect /api/login/verify 400 "${post[@]}"
expect /api/logout 200 "${post[@]}"
expect /api/logout/all 401 "${post[@]}"
expect /api/logout 403 -H 'content-type: application/json' -H 'sec-fetch-site: cross-site' -d '{}'
curl -sI "$base/" | grep -qi "frame-ancestors 'none'" || { echo "security header missing"; exit 1; }
echo "smoke ok"
