#!/usr/bin/env bash
# Launch a built Glint.app on a temporary HOME and check that it starts,
# applies every migration, and keeps running. It does not drive the UI.
set -euo pipefail

cd "$(dirname "$0")/.."

bundle="${1:?usage: $0 path/to/Glint.app}"
binary="$bundle/Contents/MacOS/Glint"
startup_timeout=30
stay_alive=10

home="$(mktemp -d)"
log="$home/glint.log"
db="$home/Library/Application Support/Glint/library.sqlite3"
pid=
cleanup() {
  if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  fi
  rm -rf "$home"
}
trap cleanup EXIT

fail() {
  echo "Smoke test failed: $1" >&2
  echo "--- app log ---" >&2
  cat "$log" >&2 || true
  exit 1
}

HOME="$home" "$binary" >"$log" 2>&1 &
pid=$!

for ((i = 0; i < startup_timeout; i++)); do
  kill -0 "$pid" 2>/dev/null || fail "the app exited during startup"
  [[ -f "$db" ]] && break
  sleep 1
done
[[ -f "$db" ]] || fail "the library database was not created within ${startup_timeout}s"

# Keep it running for a while to catch crashes while the window and webview start.
sleep "$stay_alive"
kill -0 "$pid" 2>/dev/null || fail "the app exited after startup"

kill "$pid"
wait "$pid" 2>/dev/null || true
pid=

latest="$(find migrations -name '[0-9]*.sql' -exec basename {} \; | sort | tail -n 1)"
want=$((10#${latest%%_*}))
got="$(sqlite3 "$db" 'SELECT MAX(version_id) FROM goose_db_version')"
[[ "$got" == "$want" ]] || fail "the database is at migration $got, want $want"

echo "Smoke test passed: the app started, applied migration $want, and kept running for ${stay_alive}s."
