# TASK-070 evidence — realistic eating and drinking

Date: 2026-12-22. Baseline: `main` at `ab71709`. GPU: Intel Raptor Lake-S integrated (ANGLE, OpenGL ES 3.2).

## In the game

Local stack (`local:up`), two confirmed accounts in two browser contexts, ground floor of the mall, headless
Chromium through the Playwright MCP. Both screens were captured at the same moments and inspected.

| Check                                                                            | Result |
| -------------------------------------------------------------------------------- | ------ |
| Buy a salad: bowl in both hands while walking                                    | Pass   |
| Chair menu offers Sit and Eat at the table with an item in hand                  | Pass   |
| Salad at the table: serve, sit, eat; button busy 22.1 s, then the finished toast | Pass   |
| Sandwich with fork and knife on the terrace, seen by both players                | Pass   |
| Latte drunk while walking, seen by the second player; Wave disabled meanwhile    | Pass   |
| Croissant: standing up mid-meal ends it and clears the button                    | Pass   |
| Mobile 390 x 844: both menu items 56 px and on screen; orange juice at the table | Pass   |

- [Drinking on the move and dining, player (rows 1 and 2) and observer (row 3)](screenshots/game-drink-and-dine.jpg)
- [Mobile menu and drinking at the table](screenshots/game-mobile.jpg)
- [Poses in the character probe](screenshots/probe-poses.jpg): Kate with the sandwich on Low and Ultra, the
  salad on Ultra and an espresso on High; serving, carrying and biting.

Second pass after a self-review of the diff, same setup:

| Check                                                                                            | Result |
| ------------------------------------------------------------------------------------------------ | ------ |
| A player about 35 m away while another sits down to eat, then walks up: same position and height | Pass   |
| Eat pressed while the dish is being served: "busy" message, no request                           | Pass   |
| Moving during the serving cancels it and keeps the item                                          | Pass   |
| Waving with a sandwich in hand                                                                   | Pass   |

The first row was a bug until that pass: the observer lost the diner's seat once `eat` arrived.

Found and fixed during the first check: the empty bowl of the previous meal showed up in the observer's view while
the next dish was served; the mouth target was 2.7 cm too high; the food toasts used a masculine article for
"Ensalada".

`podman compose --profile test run --rm smoke`: passed.

## Frame rate

Production builds, `scripts/benchmark-fps.mjs --map mall --dpr 1 --adapter integrated --require-hardware
--no-blur --sample-seconds 15` with `?adaptive=0`, three interleaved repeats. The harness runs without a signed-in
player. Raw files: [`json/`](json/). Limits set for this change: average within 3 % and p95 within 2 ms of the
baseline in every pair.

| Tier   | Average FPS, `main` | Average FPS, branch | p95 ms, `main`     | p95 ms, branch     | Verdict |
| ------ | ------------------- | ------------------- | ------------------ | ------------------ | ------- |
| Low    | 60 / 60 / 60        | 60 / 60 / 60        | 19.1 / 19.5 / 19.4 | 19.1 / 19.1 / 19.3 | Pass    |
| Medium | 53.9 / 54.3 / 53.5  | 53.6 / 54.1 / 54.0  | 24.2 / 23.5 / 24.0 | 23.8 / 23.7 / 23.3 | Pass    |
| High   | 40.1 / 40.2 / 40.0  | 40.8 / 40.8 / 41.1  | 31.8 / 30.0 / 32.7 | 30.5 / 29.7 / 30.2 | Pass    |

Nobody eats in that scene, so the cost of eating was measured apart: nine characters in the character probe at
Medium, idle against all nine eating a salad (the item with most parts), two runs each. Both stay at the 60 FPS
display cap with a p95 of 16.8 to 16.9 ms. Draw calls go from 127 to 171, about five per salad eater.

Not measured: Ultra, other GPUs, DPR above 1, a signed-in player, and a crowded café in the live game. The
measured build predates the observer fix, which changes no rendering code.

## Not passed

`scripts/browser-interaction-check.mjs` (`check:browser`), which `docs/technical/testing.md` asks for on seat
changes, stops while its second tab loads ("Timed out waiting for the peer app shell") before it tests anything.
The web client of `main` stops at the same step on this machine (run against this branch's game server, with only
the protocol number raised), so the result says nothing about this change.
