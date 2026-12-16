#!/usr/bin/env bash
set -u
REPO="/home/raultorraco/Documents/Projects/The Simsis"
B=/tmp/simsis-ev/matched
P='window.__simsisAdaptiveQuality?.()'
for spec in "plaza ultra" "mall high"; do set -- $spec
  name="r4-adaptive-$1-$2"; echo "=== $name"
  node "$REPO/scripts/benchmark-fps.mjs" --url "http://127.0.0.1:4173/?adaptive=1" --map $1 --tier $2 --dpr 2 \
    --adapter integrated --require-hardware --no-blur --probe "$P" --sample-seconds 45 \
    --screenshot "$B/png/$name.png" --out "$B/json/$name.json" 2>&1 | grep -E "avgFps=|Error|failed"
  echo "EXIT $name ${PIPESTATUS[0]}"
done
for map in plaza mall; do
  name="counters-$map"; echo "=== $name"
  node "$REPO/scripts/benchmark-fps.mjs" --url "http://127.0.0.1:5174/?debugFps=1&adaptive=0" --map $map --tier all --dpr 2 \
    --adapter integrated --require-hardware --no-blur --counters --sample-seconds 6 \
    --out "$B/json/$name.json" 2>&1 | grep -E "avgFps=|Error|failed"
  echo "EXIT $name ${PIPESTATUS[0]}"
done
echo ALLDONE
