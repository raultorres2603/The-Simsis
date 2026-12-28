# TASK-087 evidence — right click, the wardrobe and the kitchen

Date: 2026-12-27. Baseline: `main` at `a0af336`. [Specification](../../specs/TASK-087-home-kitchen-and-wardrobe.md).

## Automated checks

| Check                                                                                                                       | Result                                                                                                                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check` on the host: format, docs, lint, types, tests and build                                                        | Pass: 1,862 tests (web 1,284, game config 380, game server 161, validation 37)                                                                                                            |
| `verify.sql`, whole, in the Compose `migrate` service on a new volume                                                       | Pass, with the new kitchen block. A separate Compose project, removed afterwards                                                                                                          |
| `bash scripts/verify-local-supabase.sh` on the local Supabase stack                                                         | Pass                                                                                                                                                                                      |
| The seven tables and six functions of the kitchen, asked for with the token of a player                                     | 403 every time                                                                                                                                                                            |
| `scripts/browser-interaction-check.mjs`, now with the right click and the held finger: four accounts, desktop and 390 × 844 | Pass **on the GPU, with a temporary copy**. As it is, with software rendering, the second tab does not load in its 30 s on this machine, and the script of `main` stops at the same place |
| Geometry of every piece of furniture in the four tiers, against the baseline                                                | The same vertices                                                                                                                                                                         |

`npx pnpm security:scan` on the committed branch: no findings. The images built from it start in order and are healthy, and
`podman compose --profile test run --rm smoke` passes (one run). The `check` service was not run in containers. That a recipe without its
oven cannot be chosen or paid was checked with unit tests of the rules and of the room, not in the browser.

## Seen in the game

Chromium, the local stack with confirmed accounts, Spanish, 1440 × 900 unless it says otherwise.

| Check                                                                                                                                                                         | Result |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Left click on the fridge, a door, a café counter, a shop counter and near an armchair: only walks. Right click on each: kitchen, street, menu of the café, shop, **Sentarse** | Pass   |
| A held finger on the fridge and on a bench; a tap only walks (touch events, 390 × 844 for the bench)                                                                          | Pass   |
| The avatar card walks to the wardrobe, the doors open, the editor appears; elsewhere it says to go home                                                                       | Pass   |
| Roast chicken for two: 5.60 € charged, cooked to the end, on the worktop with its servings                                                                                    | Pass   |
| Eaten at the table and standing: the dirty plate stays on the table and on the floor                                                                                          | Pass   |
| Baguette stored in the fridge, served from there and eaten: no plate                                                                                                          | Pass   |
| Washing up ends in the cabinet. The dishwasher is disabled without one, and works with one added                                                                              | Pass   |
| Walking away stops; after a reload the dish goes on without paying again                                                                                                      | Pass   |
| With the clock of the account moved forward in the database, the food cannot be served, only thrown away                                                                      | Pass   |
| Kitchen panel and the bar while cooking, also at 390 × 844                                                                                                                    | Pass   |
| The eight recipes step by step (development probe)                                                                                                                            | Pass   |

- [Cutting](screenshots/cutting.jpg), [the hob](screenshots/hob.jpg), [the oven](screenshots/oven.jpg) and [the other recipes](screenshots/other-recipes.jpg)
- [Washing up](screenshots/washing-up.jpg), [the wardrobe](screenshots/wardrobe.jpg) and [eating](screenshots/eating.jpg)
- [The kitchen panel](screenshots/kitchen-panel.jpg) and [cooking, desktop and mobile](screenshots/cooking-desktop-and-mobile.jpg)

Found by looking and fixed: on a phone, the click of the lifted finger landed on the middle of the menu that had just opened, and closed it
(`sceneAction.test.ts` failed before the fix).

## Frame rate

Production builds of `a0af336` and `b751372`, `?adaptive=0&fpsCap=0`, `--idle --no-blur`, 1440 × 900 at DPR 1, 4 s warm-up, 12 s samples, Intel
Raptor Lake-S iGPU, headless Chromium, interleaved with the order rotated. Limits, set before: at most 5 % less FPS and 10 % more p95 than the
baseline of the same repeat. Medians of three repeats, FPS / p50 ms / p95 ms; raw files in `bench/`. The development server, the local stack and
light editing of documents ran at the same time, for both versions. Two differences from the usual matrix: nobody was signed in, and only the build of
this branch had the address of the local Supabase, so it had the login screen (hidden by `--no-blur`) and the baseline did not. Both drew the
same number of calls.

| Map and tier | Before             | After              | Repeats outside | GPU ms    | Draw calls |
| ------------ | ------------------ | ------------------ | --------------- | --------- | ---------- |
| house low    | 60.0 / 16.7 / 17.5 | 60.0 / 16.7 / 17.5 | 0 of 3          | 2.1→2.1   | 115→115    |
| house medium | 60.0 / 16.7 / 17.6 | 60.0 / 16.7 / 17.5 | 0 of 3          | 7.2→7.2   | 152→152    |
| house high   | 60.0 / 16.7 / 17.8 | 60.0 / 16.7 / 17.7 | 0 of 3          | 7.2→7.2   | 153→153    |
| house ultra  | 60.0 / 16.7 / 17.7 | 60.0 / 16.7 / 17.8 | 0 of 3          | 7.5→7.1   | 153→153    |
| mall low     | 60.0 / 16.6 / 18.0 | 60.0 / 16.7 / 18.1 | 0 of 3          | 9.3→9.4   | 699→699    |
| mall medium  | 60.0 / 16.7 / 18.4 | 60.0 / 16.7 / 18.3 | 0 of 3          | 12.2→12.1 | 888→888    |
| mall high    | 45.3 / 22.2 / 24.2 | 45.2 / 22.3 / 24.2 | 0 of 3          | 15.8→15.8 | 945→945    |
| mall ultra   | 35.7 / 28.2 / 31.2 | 35.7 / 28.1 / 31.5 | 0 of 3          | 21.1→21.1 | 1449→1449  |

**Verdict: pass.** What changed after `b751372` is the listener of the held finger and documents.

Cooking, on the **development** build with the probe, a lasagna for eight during 40 s, one run each. The limit was 28 FPS of the 30 of the cap; the cap was off.

| Tier  |         | FPS  | p50 / p95 / max ms | GPU ms | Draw calls |
| ----- | ------- | ---- | ------------------ | ------ | ---------- |
| low   | Idle    | 60   | 16.7 / 17.2 / 28.5 | 2.23   | 102        |
| low   | Cooking | 60   | 16.6 / 17.7 / 52.5 | 2.88   | 235        |
| high  | Idle    | 60   | 16.7 / 17.2 / 19.6 | 8.85   | 139        |
| high  | Cooking | 59.8 | 16.7 / 18.1 / 72.9 | 10.08  | 287        |
| ultra | Idle    | 60   | 16.7 / 17.3 / 22.1 | 9.25   | 139        |
| ultra | Cooking | 59.9 | 16.7 / 18.1 / 61.1 | 9.7    | 287        |

There are single frames of 52 to 73 ms while cooking, against 20 to 29 ms without it. Where they come from was not looked into.

## Known limits

- The room checks the furniture, the money and the time of cooking, but not where the player is when they serve, store or wash: a changed browser
  can skip the walk and the animation. It gains no value by it.
- Going from one map to another can leave up to a minute out of the time connected, when the old room closes after the new one opens. Food then
  keeps a little longer. Found by reading the code; not measured.
- If the answer to a serving is lost after the database has given it, that serving is lost.
- `scripts/render-stability-check.mjs`, `scripts/check-auth-gate.mjs` and `scripts/capture-plaza.mjs` were not run. The first one opens every panel from the HUD, and the avatar
  card does not open one any more; by its code it goes on without it.

- Other windows see the character walk and the result, not the work of the hands.
- Opening the game with `?map=mall` in the address starts the character away from where the room has it, so the first seat is refused
  as too far. Coming through the doors works. The code of both starting places is not of this task and was left alone.
- The console shows the known error of drei (`synchronously unmount a root`) when a page opens, and a React `removeChild` error the first
  time the player goes from the home to the street. `main` logs the second one the same: once in each of two rounds, with both versions.
- Not measured or seen: the dedicated GPU, WebGPU, a real phone, and Safari or Firefox.
- Self-reviewed, not independent.
