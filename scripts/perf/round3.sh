#!/usr/bin/env bash
set -u
REPO="/home/raultorraco/Documents/Projects/The Simsis"
B=/tmp/simsis-ev/matched
for map in plaza mall; do for lvl in 5 6; do
  name="r3-$map-high-level$lvl"; echo "=== $name"
  node "$REPO/scripts/benchmark-fps.mjs" --url "http://127.0.0.1:4173/?gfxLevel=$lvl" --map $map --tier high --dpr 2 \
    --adapter integrated --require-hardware --no-blur --repeat 2 --screenshot "$B/png/$name.png" \
    --out "$B/json/$name.json" 2>&1 | grep -E "avgFps=|Error|failed"
  echo "EXIT $name ${PIPESTATUS[0]}"
done; done
echo ALLDONE
