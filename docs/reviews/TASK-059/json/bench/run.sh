#!/usr/bin/env bash
set -u
REPO="${REPO:-$(git rev-parse --show-toplevel)}"
B=/tmp/task059-bench
run() { local phase=$1 tier=$2 r=$3 url
  case $phase in before) url="http://127.0.0.1:4191/?adaptive=0";; after) url="http://127.0.0.1:4192/?adaptive=0";; esac
  local name="bench-$phase-$tier-r$r"
  echo "=== $name start $(date +%T)"
  node "$REPO/scripts/benchmark-fps.mjs" --url "$url" --map plaza --tier $tier --dpr 2 --adapter integrated \
    --require-hardware --no-blur --sample-seconds 20 --out "$B/json/$name.json" 2>&1 | grep -E "avgFps=|Error|failed"
  echo "=== $name exit ${PIPESTATUS[0]} $(date +%T)"
}
for r in 1 2 3; do
  for tier in low medium high ultra; do
    if [ $((r % 2)) -eq 1 ]; then o="before after"; else o="after before"; fi
    for p in $o; do run $p $tier $r; done
  done
done
echo "=== ALL DONE $(date +%T)"
