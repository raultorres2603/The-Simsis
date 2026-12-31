# TASK-098 — Evidence

[Specification](../../specs/TASK-098-sleep-pyjamas.md) · Baseline: `main` at `cf9bb45`.

## Performance

1440 × 900, DPR 1, Intel RPL-S graphics, headless Chromium 153, adaptive quality off, before and after in alternating order. The screen refreshes at 60 Hz, so
frames stop there. The limits are that no repeat loses more than 5 % of the frames or 1.5 ms at p95. Raw results are in `bench/`.

**The machine was not quiet:** it ran a game during these runs. In the shop the baseline differed from itself by up to 39 % of the frames, so there a single repeat proves nothing.

| Scene                      | Quality          | Result                                                                                                                  |
| -------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------- |
| House, moving              | Low, High, Ultra | Within the limits: worst repeat −0.2 % and +0.6 ms                                                                      |
| House, moving              | Medium           | One of the first 3 repeats was over (+3.6 ms). The 5 later pairs: at most +0.2 ms                                       |
| Night in a bed, 30 s of it | Low, High, Ultra | Within the limits: worst repeat −3.3 % and +0.9 ms                                                                      |
| Night in a bed             | Medium           | One of the first 3 repeats was over (+2.5 ms). The 5 later pairs: +0.4 to +0.5 ms                                       |
| Shop, nobody in bed        | Low              | Within the limits: worst repeat +0.9 ms                                                                                 |
| Shop, nobody in bed        | High             | First run −7 to −8 % in all 3 repeats: see below. After the fix, 10 pairs: median −1.8 % and +0.5 ms, better in 5 of 10 |
| Shop, nobody in bed        | Medium, Ultra    | **Not settled.** After the fix, 4 repeats go both ways, as the baseline does with itself                                |

The first run found a real cost: beds that nobody used had the grid of the simulation, 29,100 triangles more in the shop on High. They now have two columns,
since the blanket is the same all along, and the shop draws as many triangles as before (893,598 for 893,814). The first run is from before that change.

During the night the GPU takes about 1.7 ms more on High and the CPU about 1.2 ms, for the blanket, the pyjama and the bed drawn apart.

## Pictures

Times are seconds after the order. All were looked at.

| Sheet                                              | What it shows                                     |
| -------------------------------------------------- | ------------------------------------------------- |
| [Before, home](screenshots/before-home.jpg)        | The old clips in the single bed                   |
| [Before, shop](screenshots/before-shop.jpg)        | The same in the shop                              |
| [Home, female](screenshots/home-female-high.jpg)   | The whole visit on High; asked to get up at 60 s  |
| [Home, male](screenshots/home-male-high.jpg)       | The same                                          |
| [Double, High](screenshots/double-female-high.jpg) | The near pillow, the sheet and turns in the night |
| [Double, Low](screenshots/double-male-low.jpg)     | The fixed shape of the blanket                    |
| [Shop](screenshots/shop-male-high.jpg)             | Only the shoes come off; asked to get up at 40 s  |
| [One-piece dress, Low](screenshots/dress-low.jpg)  | The veil over both zones, and the dress on again  |
| [Mobile](screenshots/mobile-390x844.jpg)           | 390 × 844                                         |

| Defect before                                           | Second     | Now                                                           |
| ------------------------------------------------------- | ---------- | ------------------------------------------------------------- |
| The body stands inside the bed                          | 0.5        | Sits on the edge                                              |
| Feet through or over the bed while the whole body spins | 1.3–1.8    | Hips turn first, then the chest; the legs go up over the edge |
| Dressed, in shoes and on top of the blanket             | 5.5        | In a pyjama and barefoot, under it                            |
| The back over the pillow                                | 3.8–4.4    | The head presses the pillow                                   |
| Spins over the bed and slides off it                    | up 2.8–4.3 | Uncovers, sits and rises                                      |

## Review

An independent reviewer read the branch at `382700f`, in a clean context and without changing it.

| Finding                                                                  | Outcome                                                     |
| ------------------------------------------------------------------------ | ----------------------------------------------------------- |
| No specification or documents                                            | Written                                                     |
| The server stopped others beside a bed in use, and their browser did not | Fixed; the new room test failed before and passes now       |
| `world/bed.ts` had no tests                                              | Added `bed.test.ts`                                         |
| The blanket was laid again in every frame                                | Only when it changes, and ten times a second with breathing |
| News of a bed was lost if it came before the furniture                   | Kept until the furniture comes                              |
| The button to wave looked available in bed                               | Disabled                                                    |
| `shop-exit` was accepted in bed                                          | Refused                                                     |
| Unused `lyingInset` and a doubled comment                                | Removed                                                     |

These fixes, and the lighter beds that came after the benchmark, had no second independent review.

## Not checked

- Two real browsers in one room: what others see is covered by tests and by the shared plan.
- A room of the server that hibernates during a visit. The visit is in the attachment, and no test restores it.
- The HUD button of a bed in a live session with an account.
- The shop on Medium and Ultra on a quiet machine.
- WebGPU, which is not the default.
