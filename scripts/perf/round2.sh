#!/usr/bin/env bash
set -u
REPO="/home/raultorraco/Documents/Projects/The Simsis"
B=/tmp/simsis-ev/matched
P='window.__simsisAdaptiveQuality?.()'
run() { local name=$1 url=$2 map=$3 tier=$4; shift 4
  echo "=== $name $(date +%T)"
  node "$REPO/scripts/benchmark-fps.mjs" --url "$url" --map "$map" --tier "$tier" --dpr 2 \
    --adapter integrated --require-hardware --no-blur --probe "$P" \
    --out "$B/json/$name.json" "$@" 2>&1 | grep -E "avgFps=|Error|failed"
  echo "EXIT $name ${PIPESTATUS[0]}"; }
for map in plaza mall; do for tier in medium high ultra; do
  run "adaptive2-$map-$tier" "http://127.0.0.1:4173/?adaptive=1" $map $tier --sample-seconds 45
done; done
run "r2-mall-ultra-main" "http://127.0.0.1:4174/" mall ultra --repeat 2
run "r2-mall-ultra-branch" "http://127.0.0.1:4173/?adaptive=0" mall ultra --repeat 2
run "r2-plaza-high-branch" "http://127.0.0.1:4173/?adaptive=0" plaza high --repeat 2
run "r2-ab-plaza-high-vignette-off" "http://127.0.0.1:4173/?gfxOps=vignette-off" plaza high --repeat 2
run "r2-ab-plaza-high-ssao-off" "http://127.0.0.1:4173/?gfxOps=ssao-off" plaza high --repeat 2
echo ALLDONE
