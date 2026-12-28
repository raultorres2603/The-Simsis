# TASK-089 evidence — gaits, feet, faces and one skeleton

Date: 2026-12-28. Baseline: `main` at `0fd55f8`, in a worktree. [Specification](../../specs/TASK-089-character-fidelity.md).
The probe page and its recorder were copied to the baseline, so both builds were measured by the same code.

## Generated motion

Kimodo-SOMA-RP-v1.2 (`0e3c8902`), code at `e1c219c9`, seed 89, 100 steps, on an RTX 5070 laptop GPU with 8 GB. It used
2.6 GB of video memory and about two minutes for 24 takes. 13 motions gave 228 takes, and 19 clips were chosen from them.

- **Blocker:** the text encoder needs `meta-llama/Meta-Llama-3-8B-Instruct`, whose owner approves each account. There is no such
  account here, so every motion was directed with root paths and headings. Cooking, talking and sitting were **not** generated.
  To lift it, the owner asks Meta for access and accepts the Llama 3 licence.
- **Rejected:** about four of five walks, which carried something, hunched or held the arms up; every take of a sprint without a
  clear step; the swaying idles, whose hips moved 2 cm; and a pivot at full speed, because the body has to go half a metre past
  the place the server gives it.

## Feet

Metres per second that the stillest point of the feet moves while a foot is within 2 cm of the floor
([`gait-metrics.mjs`](../../../scripts/gait-metrics.mjs)). High tier, 60 frames per second. Three runs of the final code;
[all numbers](gait/metrics.json).

| Route                                  | Before | After       | Less        |
| -------------------------------------- | ------ | ----------- | ----------- |
| Walk, 1.4 m/s (man)                    | 0.291  | 0.021–0.022 | **93 %**    |
| Jog, 3.4 m/s, the player's pace (man)  | 1.334  | 0.177–0.185 | **86–87 %** |
| Jog, 3.4 m/s (woman)                   | 1.382  | 0.140–0.179 | **87–90 %** |
| Run, 5.8 m/s (woman)                   | 3.834  | 0.760–0.822 | **79–80 %** |
| Corners of 90° every 1.2 s             | 1.545  | 0.263–0.384 | **75–83 %** |
| Run and stop                           | 0.601  | 0.160–0.168 | **72–73 %** |
| Turning back at full speed             | 1.513  | 0.420–0.487 | 68–72 %     |
| Standing, 1.3, 3.4 and 5.8 m/s in turn | 0.486  | 0.404–0.405 | 17 %        |

- **Turning back** is at the edge of the target of 70 %: the game reverses in one frame.
- **The last route is not comparable.** The baseline's feet hung over the floor and were down in only 37 % of the frames, so most of
  its sliding was not counted; now it is 79 %. What is left comes from the run and from changes of pace within 0.1 s.
- **Under the floor:** ankles and toes stay within 2.5 cm of their resting height, which a test holds for both bodies.

## Smoothness

Largest change of speed of a joint, 99th percentile, in m/s² (before → after): body in a jog 34 → 35, in a run 79 → 68, turning back
334 → 294, turning on the spot 138 → 127. **Legs are livelier:** 89 → 124 in a jog and 132 → 267 in a run, because feet now really
land and leave the floor. In stops the body goes from 45 to 79: the recorded person brakes, where the old one faded into standing.
At the game's 30 frames per second a test limits any jump to 320 m/s².

## Seen in the browser

Pictures were taken from the running page and looked at, on desktop sizes. At 390 × 844 the plaza with an account, a jog and a
conversation were looked at too.

| What                                                                                                            | Picture                                                                                                                                                           | Result                                                                                                        |
| --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Walk, jog, stop                                                                                                 | [walk](screenshots/walk-before-above-after-below.jpg), [jog](screenshots/jog-before-above-after-below.jpg), [stop](screenshots/stop-before-above-after-below.jpg) | Heel, sole and toe; a jog instead of a hurried walk; braking instead of a fighter's stance                    |
| Slope of 12° and stairs of 15 cm                                                                                | [both](screenshots/stairs-and-slope.jpg)                                                                                                                          | Feet on each step and flat on the slope; the higher knee bends                                                |
| The 19 shapes; talking with a beard; eating                                                                     | [shapes](screenshots/face-shapes.jpg), [live](screenshots/talking-and-eating.jpg)                                                                                 | Lids shut, teeth behind the lips, the mouth opens for the fork, the beard follows                             |
| 10 outfits on both bodies: suits, knitwear, boots, hats, scarves, gloves, glasses, jewellery, beards, long hair | [before and after](screenshots/wardrobe-before-after.jpg)                                                                                                         | As before. A tall boot through suit trousers was there already                                                |
| Cooking, the oven, washing up                                                                                   | [after and before](screenshots/kitchen-after-above-before-below.jpg)                                                                                              | Hands in the same places; feet under the body                                                                 |
| Two accounts in the plaza of the local stack                                                                    | [the other player](screenshots/remote-player.jpg)                                                                                                                 | Starts, moves, stops and stands with its owner; both clients show the same standing variant without a message |

Defects found this way and fixed: Idle mixed into the steps of a character that appears walking; feet left 16 cm behind after a stop
or a turn; two runs mixed out of step; soles floating over a slope; feet pulled to the floor from a high seat.

## Frame rate

**Verdict: Low passes. Medium, High and Ultra are not proven.** The limit was that no repeat may lose more than 5 % of the frames or
1.5 ms at p95, and repeats of those three tiers do. They fail in both directions and no tier is worse in every series, which points to the clock of the GPU
and not to the change, but that is a reading and not a proof.

Production builds, plaza, 1440 × 900, dpr 1, integrated Intel GPU (RPL-S), no limit of frames, runs interleaved. Medians of three.

| Tier   | FPS         | p95 ms      | GPU ms      | Draw calls  | Repeats outside | Verdict      |
| ------ | ----------- | ----------- | ----------- | ----------- | --------------- | ------------ |
| Low    | 60.0 → 60.0 | 18.5 → 18.6 | 7.1 → 6.2   | 1393 → 1395 | 0 of 3          | Pass         |
| Medium | 48.5 → 44.6 | 26.5 → 27.7 | 13.2 → 15.8 | 684 → 696   | 3 of 3          | Inconclusive |
| High   | 39.3 → 39.6 | 30.8 → 31.4 | 18.4 → 18.2 | 871 → 889   | 1 of 3          | Inconclusive |
| Ultra  | 37.2 → 39.9 | 32.3 → 32.2 | 19.8 → 18.2 | 868 → 886   | 2 of 3          | Inconclusive |

Medium was run six more times with the order changed each time: between −16 % and +23 %, −3 % by the medians, 2 of 6 outside. The first
series, before the last changes of the code, had said +10 %. The game itself is limited to 30 frames.

Not as the benchmark asks: nobody was signed in, so the plaza had its neighbours and the local character but no other players; the
files do not say whether the adaptive quality acted; and the two fixes of the review below came after the runs. Raw files:
[`bench/`](bench/).

Twelve walking characters hold 60 frames on every tier in both builds; they use 43 textures instead of 112. Posing one costs 0.026 ms
(Node, one core). That test page is held at 60 frames by the browser, so it shows no cost
below that. Not measured: a discrete, an AMD or a phone GPU.

## Size

| Files            | Before      | After       |
| ---------------- | ----------- | ----------- |
| Animation clips  | 2,380,408 B | 960,420 B   |
| Both bodies      | 1,203,348 B | 1,239,044 B |
| Texture of teeth | —           | 31,016 B    |

No limit of `verify-assets.mjs` was raised.

## Automated checks

| Command                                         | Result                                                                                                                                       |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm docs:check`, `lint`, `typecheck`, `build` | Pass; `eslint-suppressions.json` is unchanged                                                                                                |
| `pnpm test`                                     | 1,916 tests: web 1,338, configuration 380, room 161, validation 37                                                                           |
| `node --test scripts/test-canonical-rig.mjs`    | 4 of 4: random poses move the skin by less than 0.2 mm                                                                                       |
| `node --test` of the two older clip converters  | 13 and 7 of 7                                                                                                                                |
| `node scripts/verify-assets.mjs`                | Pass: 171 files, and 1,407 in the MakeHuman pack                                                                                             |
| `podman compose --profile test run --rm smoke`  | Pass                                                                                                                                         |
| `pnpm local:up`, `pnpm local:down`              | Every service healthy; two accounts played; nothing left running                                                                             |
| `node scripts/browser-interaction-check.mjs`    | **Does not finish here, on `main` either:** Chromium stops drawing the tab behind, so its wave never ends. Replaced by two separate browsers |

`pnpm format:check` stops at an old file of the Playwright tool in `.playwright-mcp/`, which Git ignores; every file of the repository
passes.

## Found by reviewing the diff

The author reviewed the finished diff against the skills of the project. Tests and CI had passed with both of these:

- **Trousers could vanish.** A helper that cuts a garment returned the garment itself when there was nothing to cut, and its caller
  then freed it. It returns a copy again.
- **People could turn around after getting up.** The gait controller did not hear that a seat had turned the character, and took it
  for a turn on the spot. `pause()` tells it.

Each has a test that fails without the fix.

## Known limits

- The shape of the bodies is the same. The garments were fitted to it, and the downloads they were made from are not kept.
- No choice of facial features: it needs a column in the accounts.
- Hands are not put on tables, armrests or beds by themselves; meals and work place them as before.
- Skin shows at the collar of the default shirt when an arm reaches far forward, as before.
- The jaw opens 55 % at most. There is no voice, so lips move with made-up syllables.
- Every map is flat: slopes and stairs were seen only on the test page.
