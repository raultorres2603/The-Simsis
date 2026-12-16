#!/usr/bin/env bash
# Matched benchmark batch for TASK-045/046. Every run writes its own JSON.
set -u
REPO="/home/raultorraco/Documents/Projects/The Simsis"
B=/tmp/simsis-ev/matched
mkdir -p "$B/json" "$B/png"
run() { # name url map tier [extra...]
  local name=$1 url=$2 map=$3 tier=$4; shift 4
  echo "=== $name $(date +%T)"
  node "$REPO/scripts/benchmark-fps.mjs" --url "$url" --map "$map" --tier "$tier" --dpr 2 \
    --adapter integrated --require-hardware --no-blur \
    --screenshot "$B/png/$name.png" --out "$B/json/$name.json" "$@" 2>&1 | grep -E "^tier=|avgFps=|Error|failed"
  echo "EXIT $name ${PIPESTATUS[0]}"
}
for map in plaza mall; do
  for tier in low medium high ultra; do
    run "fixed-$map-$tier-main" "http://127.0.0.1:4174/" $map $tier
    run "fixed-$map-$tier-branch" "http://127.0.0.1:4173/?adaptive=0" $map $tier
  done
done
for map in plaza mall; do
  for op in ssao-off bloom-off vignette-off hdri-off shadow-half dpr-1 post-off; do
    run "ab-$map-high-$op" "http://127.0.0.1:4173/?gfxOps=$op" $map high
  done
  run "ladder-$map-high-floor" "http://127.0.0.1:4173/?gfxLevel=6" $map high
done
for map in plaza mall; do
  for tier in medium high ultra; do
    run "adaptive-$map-$tier" "http://127.0.0.1:4173/?adaptive=1" $map $tier
  done
done
echo ALLDONE
