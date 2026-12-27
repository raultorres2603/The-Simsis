# TASK-086 evidence — terraces that can be walked on and furnished

Date: 2026-12-27. Baseline: `main` at `e890829`, where 1,713 tests passed. [Specification](../../specs/TASK-086-playable-terraces.md).

## Automated checks

| Check                                                                          | Result                                                                                                                                                                                  |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm docs:check`, `lint`, `typecheck`, `test` and `build` on the host         | Pass: 1,737 tests                                                                                                                                                                       |
| Prettier on every tracked file                                                 | Pass. `pnpm check` itself stops on ignored files that browser sessions leave in `.playwright-mcp/`                                                                                      |
| `pnpm local:up`; `podman compose ps`; web, API and game server                 | Pass: healthy, HTTP 200. Both migrations were applied to the volume there was                                                                                                           |
| `verify.sql` in the Compose `migrate` service, with the new terrace block      | Pass                                                                                                                                                                                    |
| `bash scripts/verify-local-supabase.sh`                                        | Pass                                                                                                                                                                                    |
| `podman compose --profile test run --rm check` after building the images again | Pass: 1,737 tests                                                                                                                                                                       |
| `podman compose --profile test run --rm smoke`                                 | 11 of 12 runs pass, the last six on the final code. The first one timed out waiting for the second sit on a bench of the plaza, which this task does not touch; the cause was not found |

The CI of the pull request builds the images, but does not run the smoke test.

## The homes from before

A scratch database with every migration but the two new ones and nine homes, and then the new ones:

| Home                                                                 | Result                                               |
| -------------------------------------------------------------------- | ---------------------------------------------------- |
| As the landlord left it                                              | Bed, nightstand, lamp and wardrobe clear of the door |
| The bed moved by the player                                          | Nothing moves                                        |
| A plant of the player in the bedroom                                 | Nothing moves                                        |
| A rug of the player there and a plant in the living room             | Moved like the first one                             |
| A wall of the player in the living room, or new paint in the bedroom | Moved like the first one                             |
| A partition with a door in the bedroom                               | Nothing moves                                        |
| The wall between the bedroom and the living room gone                | Nothing moves                                        |
| A partition and a plant of the player in the bedroom                 | Nothing moves                                        |

The same 256 pieces before and after, and only their row changes. The first migration alone moved the furniture of the homes with a partition or without
that wall: it looked only at furniture. The second one puts it back. `verify.sql` passes on another scratch database with every migration.

A home with two walls in front of the new door could not be saved: the editor refused to take either down, because the
other was still there. Now they come down one at a time (`homeTools.test.ts`, which failed before the fix). In the game, with an account whose
home had them, on the default graphics: at 1440 × 900 each wall is marked and comes down with a click, saving stays closed until both are gone, and the room
saves it for 56.25 €; at 390 × 844 both come down too, without saving.

## Seen in the game

Chromium, the local stack with a new confirmed account, Spanish. High unless it says otherwise.

| Check                                                                                                     | Viewport   | Result |
| --------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| A click on the wall over the bed walks up to it; one through the glazed door goes outside                 | 1440 × 900 | Pass   |
| To the south end of the terrace and back to the living room with clicks                                   | 1440 × 900 | Pass   |
| The leaves open from inside with the wall up; the wall and the awning go in the door and come back inside | 1440 × 900 | Pass   |
| A table and two chairs bought and placed outside with the pointer; 248.90 € paid of 2,000 €               | 1440 × 900 | Pass   |
| A plant on the way out is refused with its reason; a shelf in hand brings the wall back                   | 1440 × 900 | Pass   |
| Workers bring everything, put the chairs together outside, and leave the box of the table                 | 1440 × 900 | Pass   |
| The player puts the table together outside, stops before the end and sits on a chair there                | 1440 × 900 | Pass   |
| The plan names the terrace and shows the player on it                                                     | 1440 × 900 | Pass   |
| At home, on the terrace, and the editor in both modes                                                     | 390 × 844  | Pass   |
| The flat on Low                                                                                           | 1440 × 900 | Pass   |
| The street: terraces, awning, numbers and gate (development probe)                                        | 1440 × 900 | Pass   |

- [Sitting outside](screenshots/terrace-seated.jpg), [the door from inside, with a worker](screenshots/door-from-inside.jpg) and
  [the editor](screenshots/editor-outside.jpg)
- [The plan](screenshots/plan.jpg), [390 × 844](screenshots/mobile-390.jpg) and [the street](screenshots/street.jpg)

Found by looking and fixed: the door was hidden behind the wardrobe, so it moved beside the bathroom; the awning, the numbers of the
buildings and the sign of the gate were hidden by the deeper balconies; a click on the wall opened the menu of the bed, or went outside;
the corner of the terrace was cut on a phone when the editor opened.

The console had the known errors of drei (`synchronously unmount a root`), and two HTTP 400 of `auth/v1/token?grant_type=refresh_token`, when the
page was opened. They look like sessions kept from an earlier local stack, which was not confirmed. They did not come back in the later session.

## Frame rate

Production builds of `e890829` and `2002036`, `?adaptive=0&fpsCap=0`, `--idle --no-blur`, 1440 × 900 at DPR 1, 4 s warm-up, 12 s
samples, Intel Raptor Lake-S iGPU, headless Chromium, both versions interleaved with the order rotated. Limits, set before: at most 5 % less
FPS and 10 % more p95 than the baseline of the same repeat. Medians of three repeats, FPS / p50 ms / p95 ms; raw files in `bench/`.

| Map and tier   | Before             | After              | Repeats outside | GPU ms      | Draw calls |
| -------------- | ------------------ | ------------------ | --------------- | ----------- | ---------- |
| Flat, low      | 60.0 / 16.7 / 17.8 | 60.0 / 16.7 / 18.3 | 0 of 3          | 1.9 → 1.9   | 94 → 115   |
| Flat, medium   | 60.0 / 16.7 / 18.2 | 60.0 / 16.7 / 18.4 | 0 of 3          | 5.4 → 5.2   | 131 → 152  |
| Flat, high     | 60.1 / 16.7 / 18.2 | 60.0 / 16.7 / 18.3 | 0 of 3          | 5.4 → 5.7   | 132 → 153  |
| Flat, ultra    | 60.1 / 16.7 / 18.1 | 60.0 / 16.6 / 18.5 | 0 of 3          | 6.0 → 5.7   | 132 → 153  |
| Street, low    | 60.0 / 16.7 / 18.4 | 60.0 / 16.7 / 18.3 | 0 of 3          | 4.2 → 3.9   | 286 → 286  |
| Street, medium | 60.0 / 16.7 / 18.7 | 60.0 / 16.7 / 18.8 | 0 of 3          | 8.7 → 8.8   | 390 → 390  |
| Street, high   | 60.0 / 16.7 / 19.1 | 60.0 / 16.7 / 19.4 | 0 of 3          | 9.8 → 9.9   | 399 → 399  |
| Street, ultra  | 60.0 / 16.7 / 19.4 | 60.0 / 16.7 / 18.7 | 0 of 3          | 10.6 → 10.7 | 399 → 399  |

**Every tier passes.** The runs reach the 60 Hz of the screen; the time of the GPU, which is not capped, varies by less than half a
millisecond in both directions. The flat was measured with the wall up, which is its dearest state. The owner was playing another game on the
NVIDIA GPU meanwhile, with some four cores in use: it affects both versions the same.

After those builds, the code only changed what a click on a box behind the wall does and which walls the editor takes down. Neither draws
anything, so it was not measured again.

## Known limits

- Whoever has old walls in front of the door pays the usual price to take them down before saving anything else.
- Bookcases, pictures and wall units against that wall seem to float while it is down, as on the cut inner walls.
- While workers are outside and the player is not, the wall hides them.
- The long parts of a sofa put together on the terrace do not fit beside it, and some lie over the kerb.
- The window and the small one of the bathroom are not where the façade shows its two French windows. It was so before.

## Not run

- Clicks on a box behind the raised wall: that fix has no test and was not tried in the game.
- In the game: the plaza gate in its new place, moving, storing or selling something that is already on the terrace, the last step of a piece put together
  outside, and walking with the keyboard. Selling there has no test of its own.
- Looking at Medium, Ultra and the English texts, and the frame rate with the wall down.
- Firefox, Safari, a real phone, a screen reader, WebGPU and a discrete GPU.
- The migration on a hosted database: the project is not deployed.
- An independent review.
