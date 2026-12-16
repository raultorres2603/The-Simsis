#!/usr/bin/env bash
# TASK-050 interleaved A/B: base (:4181, 43f1e51) vs after (:4182, half-res SSAO).
# Maps plaza + mall, tiers medium/high/ultra (ultra = unchanged control), 3 repeats, iGPU, dpr 2.
set -u
REPO="/home/raultorraco/Documents/Projects/The Simsis"
B=/tmp/simsis-ev/t50
run() { local phase=$1 map=$2 tier=$3 r=$4 url
  case $phase in base) url="http://127.0.0.1:4181/?adaptive=0";; after) url="http://127.0.0.1:4182/?adaptive=0";; esac
  local name="bench-$phase-integrated-$map-$tier-r$r"
  echo "=== $name start $(date +%T)"
  node "$REPO/scripts/benchmark-fps.mjs" --url "$url" --map $map --tier $tier --dpr 2 --adapter integrated \
    --require-hardware --no-blur --sample-seconds 20 --out "$B/json/$name.json" 2>&1 | grep -E "avgFps=|Error|failed"
  echo "=== $name exit ${PIPESTATUS[0]} $(date +%T)"
}
for r in 1 2 3; do
  for map in plaza mall; do
    for tier in medium high ultra; do
      if [ $((r % 2)) -eq 1 ]; then o="base after"; else o="after base"; fi
      for p in $o; do run $p $map $tier $r; done
    done
  done
done
echo "=== ALL DONE $(date +%T)"
