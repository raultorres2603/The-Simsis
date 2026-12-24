# TASK-078 evidence — what is around the flat, and no ceilings

Date: 2026-12-24. Baseline: `1c175d6`, the last commit of TASK-077.

## Automated checks

| Check                                                                                                                             | Result |
| --------------------------------------------------------------------------------------------------------------------------------- | ------ |
| `pnpm check`: format, docs, lint, types, tests and builds                                                                         | Pass   |
| `verify.sql` on a new plain Postgres, migrated to TASK-077, given a home with a paid ceiling and floor, and then migrated to this | Pass   |
| In that home the `ceiling` layer is gone, the floor is kept and no ceiling prices are left                                        | Pass   |
| `verify.sql` in the Compose `migrate` service, on the volume there was                                                            | Pass   |

## Seen

Chromium. "Game" is the local stack with the final images, two new confirmed accounts and the Playwright MCP; "Probe" is
`?mallProbe=1&map=house` on a development server, without an account.

| Check                                                                                                    | Result | Where |
| -------------------------------------------------------------------------------------------------------- | ------ | ----- |
| Building 1, doors 1, 2, 3 and 5, and building 2, doors 1 and 4: height, sides, passage and empty flats   | Pass   | Probe |
| The railing of the balcony through the window, and the awning over the wall (Ultra, close)               | Pass   | Probe |
| Low and Medium at 1440 × 900                                                                             | Pass   | Probe |
| 2560 × 1080, zoomed out further than the game allows: the street and the flats reach every edge          | Pass   | Probe |
| 390 × 844, in the probe and in the game                                                                  | Pass   | Both  |
| The furthest zoom of the game at 1440 × 900                                                              | Pass   | Game  |
| Door 1 with nobody else on the street has empty flats around it; door 2 sees the one of door 1 furnished | Pass   | Game  |
| The editor has partitions, walls and floors, and no button to look up                                    | Pass   | Game  |
| Wallpaper in the bedroom leaves its window open; 753.30 € paid, and the balance matches the database     | Pass   | Game  |
| A ticket of 3,231.90 € with 2,000 € cannot be paid                                                       | Pass   | Game  |
| Five trips from the street to the flat and back: the same geometries, textures and memory each time      | Pass   | Game  |
| The WebGL context lost and restored: the picture is drawn again                                          | Pass   | Probe |

- [At home](screenshots/home-high.jpg), [the second door, with a neighbour](screenshots/second-door-neighbour.jpg) and
  [works](screenshots/works-without-ceilings.jpg)
- [Five addresses and the window](screenshots/addresses-and-window.jpg): building and door 1-1, 1-3, 1-5, 2-1 and 2-4
- [Low](screenshots/low.jpg), [ultrawide](screenshots/ultrawide.jpg) and [390 × 844](screenshots/mobile-390.jpg)

Found and fixed on the way: the blur multiplied the light by the alpha that adds up in the target, and the picture was drawn again
each time the home was read, even with the same neighbours.

The errors of the café sign when leaving the plaza (`removeChild`), described in the
[evidence of TASK-077](../TASK-077/evidence.md#console), are still there.

## Cost of the picture

Measured in the browser with the Intel GPU below, four times: 30 to 43 ms to build the scene and 25 to 32 ms to draw and blur it,
once for each visit and behind the fade. Nothing is left in memory but the texture.

## Frame rate

Production builds, map `house`, `?adaptive=0&fpsCap=0`, `--no-blur`, 1440 × 900 at DPR 1, 4 s warm-up, 15 s samples, Intel Raptor
Lake-S iGPU, headless Chromium, both versions interleaved with the order rotated. Limits, against the baseline of the same repeat:
at most 5 % less FPS and 10 % more p95. Medians of three repeats, FPS / p50 ms / p95 ms; raw files in `bench/`:

| Tier   | Before             | After              | Repeats outside |
| ------ | ------------------ | ------------------ | --------------- |
| Low    | 60.0 / 16.7 / 17.4 | 60.0 / 16.7 / 17.3 | 0 of 3          |
| Medium | 60.0 / 16.7 / 17.6 | 60.0 / 16.7 / 17.9 | 0 of 3          |
| High   | 60.0 / 16.7 / 17.7 | 60.0 / 16.6 / 18.1 | 0 of 3          |
| Ultra  | 60.0 / 16.6 / 18.3 | 60.0 / 16.7 / 18.2 | 0 of 3          |

**Every tier passes.** The runs reach the 60 Hz of the screen, so they show no loss and not the margin that is left. A first round
was thrown away: one of the two servers had not started, and its runs had measured nothing.

## Not run

- WebGPU: the device is lost on this machine and the game goes back to WebGL.
- Discrete GPU, browsers other than Chromium, screen readers and a real phone.
- The migration on a hosted database.
- An independent review.
