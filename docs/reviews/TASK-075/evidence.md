# TASK-075 evidence — 30 FPS cap

Date: 2026-12-23.

## Live measurements

Local stack (development build), signed-in account, headless Chromium through the Playwright MCP on a 120 Hz screen. A
frame counts when WebGL draws, not when the browser refreshes.

| State                                      | FPS   | Gap between frames, p50 / p95 / max (ms) |
| ------------------------------------------ | ----- | ---------------------------------------- |
| Plaza, Low, 1440 × 900                     | 30.0  | 33.3 / 34.4 / 37.5                       |
| Mall, Low, walking with the keyboard       | 30.0  | 33.3 / 33.5 / 34.4                       |
| Character creator                          | 30.5  | 33.3 / 33.5 / 34.5                       |
| Plaza after closing the character creator  | 30.0  | 33.3 / 34.4 / 34.5                       |
| Plaza, Low, 390 × 844                      | 30.0  | 33.3 / 34.3 / 34.4                       |
| Plaza, High                                | 30.0  | 33.3 / 34.4 / 34.5                       |
| Plaza, Ultra                               | 30.0  | 33.3 / 33.4 / 45.8                       |
| Plaza, Low, after losing the WebGL context | 30.0  | 33.3 / 33.8 / 34.4                       |
| Plaza, Low, `?fpsCap=0`                    | 122.7 | 8.3 / 12.5 / 21.0                        |

- Adaptive quality stayed at level 0 in all of them.
- Position messages while walking in the mall: 29 gaps, all between 97 and 102 ms.
- The canvas was hidden when the WebGL context was lost and shown again after it came back.
- The console shows the "synchronously unmount a root" messages recorded since TASK-006 and no new error.

Screenshots inspected, no visual defects found: [Ultra](screenshots/ultra.png), [mall](screenshots/mall.png),
[character creator](screenshots/creator.png), [mobile](screenshots/mobile.png).

## Not checked

- No matched benchmark was run. The one change that costs more per frame is the water reflection of High, now on every
  frame instead of every second one; on a machine that does not reach 30 FPS on High it may lower the frame rate.
- Real screens at other refresh rates (only simulated in the unit tests), power use, WebGPU, and other browsers.
