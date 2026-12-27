# TASK-086 evidence — terraces that can be walked on and furnished

Date: 2026-12-27. Baseline: `main` at `e890829`, where 1,713 tests passed. [Specification](../../specs/TASK-086-playable-terraces.md).

## Automated checks

| Check                                                                          | Result                                                                                                                                                |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
|                                                                                | `pnpm docs:check`, `lint`, `typecheck`, `test` and `build` on the host                                                                                | Pass: 1,735 tests |
| Prettier on every tracked file                                                 | Pass. `pnpm check` itself stops on an ignored file that an earlier browser session left in `.playwright-mcp/`                                         |
| `pnpm local:up`; `podman compose ps`; web, API and game server                 | Pass: healthy, HTTP 200. The migration was applied to the volume there was                                                                            |
| `verify.sql` in the Compose `migrate` service, with the new terrace block      | Pass                                                                                                                                                  |
| `bash scripts/verify-local-supabase.sh`                                        | Pass                                                                                                                                                  |
| `podman compose --profile test run --rm check` after building the images again | Pass: 1,735 tests                                                                                                                                     |
| `podman compose --profile test run --rm smoke`                                 | 5 of 6 runs pass. The first one timed out waiting for the second sit on a bench of the plaza, which this task does not touch; the cause was not found |                   |

## The homes from before

A scratch database with every migration but the new one and four homes, and then the new one:

| Home                                                     | Result                                               |
| -------------------------------------------------------- | ---------------------------------------------------- |
| As the landlord left it                                  | Bed, nightstand, lamp and wardrobe clear of the door |
| The bed moved by the player                              | Nothing moves                                        |
| A plant of the player in the bedroom                     | Nothing moves                                        |
| A rug of the player there and a plant in the living room | Moved like the first one                             |

The same pieces before and after, and `verify.sql` passed on that database.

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

The console had the known errors of drei (`synchronously unmount a root`) and no others.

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

After those builds, the code only changed what a click on a box behind the wall does.

## Known limits

- Bookcases, pictures and wall units against that wall seem to float while it is down, as on the cut inner walls.
- While workers are outside and the player is not, the wall hides them.
- The long parts of a sofa put together on the terrace do not fit beside it, and some lie over the kerb.
- The window and the small one of the bathroom are not where the façade shows its two French windows. It was so before.

## Not run

- Firefox, Safari, a real phone, a screen reader, WebGPU and a discrete GPU.
- The migration on a hosted database: the project is not deployed.
- An independent review.
