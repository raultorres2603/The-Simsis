#!/usr/bin/env bash
# TASK-047 interleaved A/B on one build (:4186): off (?ktx2=0) vs on (?ktx2=1). Plaza, 4 tiers, 3 repeats, iGPU, dpr 2.
set -u
REPO="/home/raultorraco/Documents/Projects/The Simsis"
B=/tmp/simsis-ev/t47
run() { local phase=$1 tier=$2 r=$3 k
  case $phase in off) k=0;; on) k=1;; esac
  local name="bench-$phase-integrated-plaza-$tier-r$r"
  echo "=== $name start $(date +%T)"
  node "$REPO/scripts/benchmark-fps.mjs" --url "http://127.0.0.1:4186/?adaptive=0&ktx2=$k" --map plaza --tier $tier --dpr 2 --adapter integrated \
    --require-hardware --no-blur --sample-seconds 20 --out "$B/json/$name.json" 2>&1 | grep -E "avgFps=|Error|failed"
  echo "=== $name exit ${PIPESTATUS[0]} $(date +%T)"
}
for r in 1 2 3; do
  for tier in low medium high ultra; do
    if [ $((r % 2)) -eq 1 ]; then o="off on"; else o="on off"; fi
    for p in $o; do run $p $tier $r; done
  done
done
echo "=== ALL DONE $(date +%T)"
