#!/usr/bin/env bash
# Usage: ./scripts/bisect-commit-test.sh <commit> [BASE_PORT]
set -euo pipefail
COMMIT="${1:?commit}"
PORT="${2:-3099}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

git checkout --detach "$COMMIT" 2>/dev/null || git checkout "$COMMIT"

cd frontend
npm run build --silent >/tmp/bisect-build.log 2>&1 || { echo "BUILD_FAIL $COMMIT"; exit 125; }

pkill -f "next start -p $PORT" 2>/dev/null || true
sleep 1
npm run start -- -p "$PORT" >/tmp/bisect-serve.log 2>&1 &
SRV=$!
sleep 4

export BASE_URL="http://127.0.0.1:$PORT"
export RUNS=1 CYCLES=1 RTT_MS=150
if node scripts/rapid-nav-test.mjs >/tmp/bisect-nav.log 2>&1; then
  kill "$SRV" 2>/dev/null || true
  echo "PASS $COMMIT"
  exit 0
fi
kill "$SRV" 2>/dev/null || true
echo "FAIL $COMMIT"
tail -5 /tmp/bisect-nav.log
exit 1