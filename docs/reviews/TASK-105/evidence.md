# TASK-105 — Evidence

Measured on 2027-01-01 at commit `5964cd3`, production build, real Chrome 159 window at 1440 × 900, on the reference laptop (Intel Raptor
Lake-S UHD with Mesa 26.3.2, NVIDIA RTX 5070 Max-Q). Median of three rounds, the engines in turns. `fpsCap=0`, adaptive quality off.
Times are between animation frames. `mall1` is the upper floor.

## Result: one cell fails

| Card   | Map   | Tier   | WebGL fps | WebGPU fps | Change | WebGL p95 | WebGPU p95 | Change, ms | Limit    |
| ------ | ----- | ------ | --------- | ---------- | ------ | --------- | ---------- | ---------- | -------- |
| intel  | plaza | low    | 57.5      | 57.4       | -0.2 % | 22.3      | 22.3       | +0.0       | pass     |
| intel  | plaza | medium | 57.4      | 57.7       | +0.6 % | 22.3      | 22.3       | +0.0       | pass     |
| intel  | plaza | high   | 57.6      | 57.8       | +0.3 % | 22.3      | 22.2       | -0.1       | pass     |
| intel  | plaza | ultra  | 57.6      | 57.8       | +0.2 % | 22.2      | 22.3       | +0.1       | pass     |
| intel  | mall  | low    | 56.9      | 57.2       | +0.5 % | 22.3      | 22.3       | +0.0       | pass     |
| intel  | mall  | medium | 57.3      | 57.5       | +0.4 % | 22.3      | 22.3       | +0.0       | pass     |
| intel  | mall  | high   | 57.4      | 57.6       | +0.4 % | 22.3      | 22.2       | -0.1       | pass     |
| intel  | mall  | ultra  | 52.3      | 51.7       | -1.1 % | 33.4      | 50.0       | +16.6      | **fail** |
| intel  | mall1 | low    | 57.1      | 57.2       | +0.2 % | 22.3      | 22.3       | +0.0       | pass     |
| intel  | mall1 | medium | 57.3      | 57.5       | +0.5 % | 22.3      | 22.3       | +0.0       | pass     |
| intel  | mall1 | high   | 57.3      | 57.6       | +0.5 % | 22.3      | 22.3       | +0.0       | pass     |
| intel  | mall1 | ultra  | 57.3      | 57.6       | +0.5 % | 22.3      | 22.3       | +0.0       | pass     |
| intel  | house | low    | 57.2      | 57.2       | +0.1 % | 22.3      | 22.3       | +0.0       | pass     |
| intel  | house | medium | 57.1      | 57.3       | +0.3 % | 22.3      | 22.3       | +0.0       | pass     |
| intel  | house | high   | 57.0      | 57.4       | +0.6 % | 22.3      | 22.2       | -0.1       | pass     |
| intel  | house | ultra  | 57.0      | 57.2       | +0.3 % | 22.3      | 22.3       | +0.0       | pass     |
| nvidia | plaza | low    | 58.3      | 58.3       | -0.1 % | 22.2      | 22.3       | +0.1       | pass     |
| nvidia | plaza | medium | 58.2      | 58.4       | +0.3 % | 22.3      | 22.3       | +0.0       | pass     |
| nvidia | plaza | high   | 58.3      | 58.4       | +0.1 % | 22.3      | 22.2       | -0.1       | pass     |
| nvidia | plaza | ultra  | 58.4      | 58.4       | +0.0 % | 22.3      | 22.3       | +0.0       | pass     |
| nvidia | mall  | low    | 58.2      | 58.2       | +0.1 % | 22.3      | 22.2       | -0.1       | pass     |
| nvidia | mall  | medium | 58.3      | 58.3       | +0.1 % | 22.3      | 22.3       | +0.0       | pass     |
| nvidia | mall  | high   | 58.3      | 58.4       | +0.1 % | 22.2      | 22.3       | +0.1       | pass     |
| nvidia | mall  | ultra  | 58.3      | 58.4       | +0.1 % | 22.3      | 22.3       | +0.0       | pass     |
| nvidia | mall1 | low    | 58.3      | 58.2       | -0.1 % | 22.3      | 22.2       | -0.1       | pass     |
| nvidia | mall1 | medium | 58.2      | 58.3       | +0.3 % | 22.2      | 22.3       | +0.1       | pass     |
| nvidia | mall1 | high   | 58.3      | 58.3       | +0.1 % | 22.2      | 22.2       | +0.0       | pass     |
| nvidia | mall1 | ultra  | 58.3      | 58.3       | +0.1 % | 22.3      | 22.3       | +0.0       | pass     |
| nvidia | house | low    | 58.2      | 58.3       | +0.2 % | 22.2      | 22.3       | +0.1       | pass     |
| nvidia | house | medium | 58.2      | 58.4       | +0.2 % | 22.2      | 22.3       | +0.1       | pass     |
| nvidia | house | high   | 58.2      | 58.3       | +0.1 % | 22.2      | 22.3       | +0.1       | pass     |
| nvidia | house | ultra  | 58.3      | 58.3       | +0.1 % | 22.2      | 22.2       | +0.0       | pass     |

The screen was locked and the browser window delivered about 58 fps at most in most cells. Those cells show that both engines reach that
rate, not which one has more room.

## The failing scene

- With the 30 fps cap of the game, counting only frames that draw: 30.0 fps and p95 39.0 ms on both, in three rounds of three.
- Without the cap, two rounds each (fps / p95 ms):

| Floor reflection     | WebGL            | WebGPU           |
| -------------------- | ---------------- | ---------------- |
| Every 2 frames (now) | 52.5 / 27.8–33.4 | 51.5–51.6 / 50.0 |
| Off                  | 57.3–57.4 / 22.2 | 56.0 / 44.5–50.0 |
| Every frame          | 47.7–47.8 / 38.9 | 47.3 / 22.3      |
| Every 3 frames       | 54.0–54.1 / 38.9 | 53.4 / 44.5–44.6 |

WebGPU delivers uneven frames when this card is full, also without reflections. A reflection in every frame evens them out, but costs
10 % of the frames against WebGL now, so it is not a fix.

## With the browser's own limit off

Earlier runs with `--disable-frame-rate-limit`, three rounds, Intel only. The upper floor of the mall in Low lost 6.7 % (457 against
427 fps). Mall Ultra lost 1.2 %, plaza Ultra 2.1 %, and the home in Ultra gained 4.8 %.

## The same picture

- The veil of TASK-094: pairs at the same time and angle of bath, shower and toilet. Covered in all of them. 1060 draws of the veil during
  quality changes, none missed. The failure that `coversFirst.ts` guards against was not reproduced.
- Plaza and the mall's ground floor looked at in High and Ultra, the home in High.
- All eleven home actions looked at in Low, High and Ultra, 318 pairs on contact sheets; the veil also at full size in Low and High.
  Three differences: in `build` the character is at another moment of its loop, and the plants in High had smooth leaves on WebGPU.
  Those captures were older than the fix of the leaf mat (`f76a0ee`). Taken again in High after it, the leaves are there.
  The third was found in that new pair: Lambert materials (the tape of the works, cardboard, beards) got no light from the sky on WebGPU.
  `webgpu/lambertEnvironment.ts` adds it. Median colour of the tape in High, WebGL and WebGPU: before 68,142,186 and 19,85,127 (mean);
  after 75,150,191 and 74,149,188. Cardboard and beards were not looked at again, and the speed was not measured again after this fix.
- The captures are older than the last speed changes (edges, shadow colour, merging). After those, only the mall and the plaza in Ultra
  were looked at again.

## Not done

The work stopped at the failed limit. Still open:

- The maps in Low were not looked at. The `street` map was neither captured nor measured.
- The home with a shower, the group with dresses and the edit mode were not measured.
- Time until play, hitches of the first 30 seconds, memory after ten map changes and the session of 15 minutes.
- The failure cases in a real browser. They have unit tests only.
- Any phone, Safari, Windows, macOS, AMD, and Firefox with this version.
