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

The runs above are from the first version of the change. The third pass below repeats them on the reviewed one.

## Not passed

`scripts/browser-interaction-check.mjs` (`check:browser`), which `docs/technical/testing.md` asks for on seat
changes, stops while its second tab loads ("Timed out waiting for the peer app shell") before it tests anything.
The web client of `main` stops at the same step on this machine (run against this branch's game server, with only
the protocol number raised), so the result says nothing about this change.

## Third pass: independent review and wider checks

### Independent review

Two fresh-context Pi `reviewer` agents (same model as the author, read-only, nothing executed) read the change at
`cc021f6`, one for rules, protocol and state, one for poses and rendering. Both verdicts: OK with notes, no
blocking finding.

| Finding                                                                         | Outcome                                             |
| ------------------------------------------------------------------------------- | --------------------------------------------------- |
| Eat pressed on the way to the table made the meal disappear                     | Fixed, tested                                       |
| A map change or lost connection mid-meal left the hands blocked for up to 22 s  | Fixed, tested                                       |
| Seated look-around gestures turned the face away from the fork                  | Fixed                                               |
| Bread jumped towards the face at each bite                                      | Fixed, tested                                       |
| Observers saw a frozen diner while the dish was served; the docs said otherwise | Fixed: they see an empty plate until the first bite |
| Cup handles kept a compass direction and went through the palm                  | Fixed, tested                                       |
| Late joiner put a table meal in the hand; chat lost a distant diner's seat      | Fixed, tested                                       |
| Jumps between carrying, serving, eating and leaving                             | Fixed, tested frame by frame for the eleven items   |
| Cancelled serving looked like a drop into the seat to others                    | Fixed, tested                                       |
| Slow client could serve a half-eaten dish; no shadows; silent busy button; docs | Fixed                                               |
| Remote avatar can freeze if a new action replaces an unplayed `stand`           | Open, older than this change                        |
| A disconnect while the receipt is consumed can lose the need                    | Open, older than this change                        |

The fixes themselves were reviewed only by the author.

### Items

All eleven items were bought and finished in the running game, in the hand (Spanish account) and at a table
(English account): 22 of 22 completed, no page error, and the time matched the expected portions.

| Item                                      | In the hand | At the table |
| ----------------------------------------- | ----------- | ------------ |
| Espresso                                  | 7.3 s       | 7.2 s        |
| Cortado                                   | 10.2 s      | 10.2 s       |
| Cappuccino, orange juice                  | 13.2 s      | 13.2 s       |
| Latte, matcha, hot chocolate, iced coffee | 16.2 s      | 16.2 s       |
| Croissant                                 | 6.9 s       | 6.8 s        |
| Sandwich                                  | 15.3 s      | 19.2 s       |
| Salad                                     | 22.1 s      | 22.0 s       |

Plants hide that table from the game camera, so the look of each dish was inspected in the
[character probe](screenshots/items.jpg).

### Language and devices

The sign-in, café, menu, buttons and messages were inspected in English. A touch-only emulated phone (Pixel 7 size,
412 x 839, DPR 2.625, English) signed in, ordered, sat and ate by taps. **No physical phone was used.**

Turned to landscape (915 x 412) the HUD overlaps itself and the Eat button leaves the screen. This change does not
touch any stylesheet or the HUD layout; it needs its own task.

### Frame rate, signed in

Production builds of `main` (only its protocol number raised, so the room accepts it) and of this branch, same
session, mall, `?adaptive=0`, interleaved. Medians; raw files in [`json/`](json/).

| GPU, tier, DPR              | Runs each | FPS `main` / branch | p95 ms `main` / branch |
| --------------------------- | --------- | ------------------- | ---------------------- |
| Intel, Medium, 2            | 3         | 42.7 / 42.9         | 29.6 / 28.5            |
| Intel, High, 2              | 3         | 25.2 / 24.9         | 48.6 / 48.2            |
| Intel, Ultra, 1             | 7         | 27.9 / 27.4         | 45.2 / 45.2            |
| Intel, Ultra, 2             | 7         | 14.2 / 14.8         | 84.3 / 80.0            |
| NVIDIA RTX 5070 M, Ultra, 2 | 3         | 60 / 60             | 21.8 / 21.6            |

The medians show no regression. The limit set at the start (every pair within 3 % and 2 ms) is **not** met on Intel
Ultra: single pairs differ by up to 14 % at DPR 1 and 44 % at DPR 2, in both directions, with isolated stalls in
both builds.

### Full café

Eight players connected to the real room, seated at the café, first without food and then eating salads bought for
the test, seen by a signed-in ninth player. Vite dev server, Intel, no frame cap, three runs each
([raw](json/cafe-crowded.json), [view](screenshots/cafe-ultra.jpg)). Medians:

| Tier, DPR | FPS without food / eating | p50 ms without food / eating |
| --------- | ------------------------- | ---------------------------- |
| Medium, 1 | 61.0 / 62.1               | 10.5 / 10.7                  |
| High, 2   | 28.6 / 29.4               | 10.6 / 11.2                  |
| Ultra, 2  | 17.6 / 17.6               | 17.0 / 21.3                  |

The first try cost about 3 ms more per frame at Medium. Posing one character went from 0.12 to 0.02 ms and the
salad from eight meshes to one. Stalls of up to 1.2 s appear with and without food.

After these measurements the pose layer only gained an early exit for characters that hold nothing.

### Final code

On the committed version: `pnpm check`, `verify-assets.mjs` and the container smoke test pass. Also seen live: Eat
pressed on the way to the table finishes the croissant standing and never sits; restarting the game server during a
salad frees the hands at once, reconnects and gives no late message. The other review fixes are covered by tests
only, and were not looked at with a second live player.
