#!/usr/bin/env bash
# TASK-021 matched three-run benchmark matrix (AC-20).
#
# Baseline: branch-cut build (e6c3285) served at 127.0.0.1:4199.
# After:    the TASK-021 build served at 127.0.0.1:4189.
#
# Each run writes a tier-qualified file, so no tier can overwrite another:
#   $OUT/$kind-$tier-intel-run$run.json
#
# Baseline/after pairs are interleaved inside each run and the side order
# alternates (baseline first on odd runs, after first on even runs) so slow
# machine drift cannot look like a per-tier regression.
#
# Usage:
#   TIERS="low medium high ultra" RUNS=3 ./run-matrix.sh
set -u
cd "$(dirname "$0")/../../.." || exit 1
OUT=docs/reviews/TASK-021/benchmarks
mkdir -p "$OUT"
TIERS=${TIERS:-"low medium high ultra"}
RUNS=${RUNS:-3}

for url in http://127.0.0.1:4199/ http://127.0.0.1:4189/; do
  code=$(curl -s -o /dev/null -w "%{http_code}" "$url")
  echo "preflight $url -> $code"
  if [ "$code" != "200" ]; then
    echo "preflight failed: $url did not return 200"
    exit 1
  fi
done

for tier in $TIERS; do
  for run in $(seq 1 "$RUNS"); do
    if [ $((run % 2)) -eq 1 ]; then
      ORDER="baseline after"
    else
      ORDER="after baseline"
    fi
    for kind in $ORDER; do
      if [ "$kind" = baseline ]; then URL=http://127.0.0.1:4199/; else URL=http://127.0.0.1:4189/; fi
      echo "=== $kind $tier run$run $(date -Is) ==="
      pnpm bench:fps --url "$URL" --tier "$tier" --dpr 2 --adapter integrated --require-hardware \
        --out "$OUT/$kind-$tier-intel-run$run.json" 2>&1 | tail -3
    done
  done
done
echo "MATRIX DONE $(date -Is)"
