#!/usr/bin/env bash
# Low-tier A/B/C: base (:4181), after (:4182), after without static merge (:4183 ?nomerge).
set -u
REPO="/home/raultorraco/Documents/Projects/The Simsis"
B=/tmp/simsis-ev/t49/bench5
run() { local phase=$1 r=$2 url
  case $phase in base) url="http://127.0.0.1:4181/?adaptive=0";; after) url="http://127.0.0.1:4182/?adaptive=0";; nomerge) url="http://127.0.0.1:4183/?adaptive=0&nomerge=1";; esac
  local name="bench-$phase-integrated-plaza-$TIER-r$r"
  echo "=== $name start $(date +%T)"
  node "$REPO/scripts/benchmark-fps.mjs" --url "$url" --map plaza --tier $TIER --dpr 2 --adapter integrated \
    --require-hardware --no-blur --sample-seconds 20 --out "$B/json/$name.json" 2>&1 | grep -E "avgFps=|Error|failed"
  echo "=== $name exit ${PIPESTATUS[0]} $(date +%T)"
}
for r in 1 2 3 4; do
  case $((r % 3)) in 1) o="base after nomerge";; 2) o="nomerge base after";; 0) o="after nomerge base";; esac
  for p in ${o/nomerge/}; do run $p $r; done
done
echo "=== ALL DONE $(date +%T)"
