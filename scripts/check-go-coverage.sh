#!/usr/bin/env bash
# Fail when Go coverage is below 100%, as the octocov check in CI does.
set -euo pipefail

cd "$(dirname "$0")/.."

dir="$(mktemp -d)"
trap 'rm -rf "$dir"' EXIT

# Match the go-test job in .github/workflows/test.yaml.
CGO_ENABLED=0 go test -tags server -coverpkg=./... -coverprofile="$dir/coverage.out" ./... >/dev/null

# Match the exclude list in .octocov.yml.
grep -v '/internal/library/librarydb/' "$dir/coverage.out" >"$dir/filtered.out"

total="$(go tool cover -func="$dir/filtered.out" | awk '/^total:/ { print $NF }')"
if [[ "$total" != "100.0%" ]]; then
  echo "Go coverage is $total; 100% is required. Uncovered blocks:" >&2
  # Each test binary writes every block, so a block is uncovered only when
  # no binary ran it.
  awk 'NR > 1 { if ($3 > max[$1]) max[$1] = $3; else if (!($1 in max)) max[$1] = 0 }
    END { for (b in max) if (max[b] == 0) print "  " b }' "$dir/filtered.out" | sort >&2
  exit 1
fi
echo "Go coverage: $total"
