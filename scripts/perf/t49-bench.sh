#!/usr/bin/env bash
# TASK-049 matched benchmark: baseline (main ca4ff79, :4181) vs after (:4182),
# interleaved per round; every run writes bench-<phase>-<adapter>-<map>-<tier>-r<n>.json.
set -u
REPO="/home/raultorraco/Documents/Projects/The Simsis"
B=/tmp/simsis-ev/t49/bench
run() { # phase adapter map tier round
  local phase=$1 adapter=$2 map=$3 tier=$4 r=$5 port
  [ "$phase" = base ] && port=4181 || port=4182
  local name="bench-$phase-$adapter-$map-$tier-r$r"
  echo "=== $name start $(date +%T)"
  node "$REPO/scripts/benchmark-fps.mjs" --url "http://127.0.0.1:$port/?adaptive=0" --map "$map" \
    --tier "$tier" --dpr 2 --adapter "$adapter" --require-hardware --no-blur --sample-seconds 20 \
    --screenshot "$B/png/$name.png" --out "$B/json/$name.json" 2>&1 | grep -E "avgFps=|Error|failed"
  echo "=== $name exit ${PIPESTATUS[0]} $(date +%T)"
}
for r in 1 2 3; do
  for adapter in integrated discrete; do
    if [ $adapter = integrated ]; then tiers="low medium high ultra"; else tiers="high ultra"; fi
    for map in plaza mall; do
      for tier in $tiers; do
        if [ $((r % 2)) = 1 ]; then order="base after"; else order="after base"; fi
        for phase in $order; do run $phase $adapter $map $tier $r; done
      done
    done
  done
done
echo "=== ALL DONE $(date +%T)"
