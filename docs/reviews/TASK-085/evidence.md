# TASK-085 evidence — white pixels on clothes and hair

Date: 2026-12-26. Baseline: `main` at `74f0b70`. [Specification](../../specs/TASK-085-white-pixels.md).

## Cause

Not the textures. The white was the page behind the canvas (`#cfe6f3`), seen through pixels whose alpha was under 1.

`createWornMaterial` turned on `alphaToCoverage` for the 159 items with a cut-out texture. three.js then does not write 1 in the
alpha of a solid material: it writes `smoothstep(alphaTest, alphaTest + fwidth(a), a)`, which is under 1 on every edge of the
texture, and on the seams between its islands, where `fwidth` jumps. Only a buffer with several samples uses that alpha. The composer
has one, so it went on to the canvas, where alpha is opacity.

| Proof, WebGL, High unless said                                               | Result                                    |
| ---------------------------------------------------------------------------- | ----------------------------------------- |
| Colour the page behind the canvas magenta                                    | The white pixels turn magenta             |
| Same frame, only `alphaToCoverage` off                                       | 3,361 → 0 holes, 284 → 83 isolated pixels |
| Medium: the old picture over a black page against the new picture, 12 frames | The same: 0 pixels differ by more than 1  |
| High and Ultra, the same, with the shadow of hair off in both, 8 frames      | The same: 0 pixels differ by more than 1  |
| Scene read back as floats, old and new                                       | 572 → 0 pixels with alpha under 1         |

### Discarded

One change at a time on the same frozen frames, High at DPR 1. As it was: 199 isolated pixels and 2,324 holes in 4 frames.

| Suspect                                           | Isolated / holes with it taken away                | Verdict                                             |
| ------------------------------------------------- | -------------------------------------------------- | --------------------------------------------------- |
| Bright texels around the islands, through mipmaps | 202 / 2,417 without mipmaps                        | No. On the fixed build 94 → 102: not a second cause |
| Tint over 1                                       | 184 / 2,292 with the tint at most 1                | No. On the fixed build 94 → 92                      |
| Normal maps at low mips                           | 200 / 2,304 without them                           | No. On the fixed build 94 → 93                      |
| Sharp highlights                                  | 210 / 2,285 with roughness 1                       | No                                                  |
| SMAA                                              | 287 / 2,105 without it (115 / 0 fixed, 4 frames)   | No                                                  |
| Glow                                              | 206 / 2,351 without it (52 / 0 fixed, 4 frames)    | No                                                  |
| NaN or infinity                                   | 0 such values in the scene; brightest 2.58 in both | No                                                  |
| Cracks between body and clothes                   | The old picture over black is the new one          | No: they would still be there                       |

## Counts

`scripts/perf/white-pixels.mjs`: the neighbours of the plaza behind the login card, 1440 × 900, eight wheel steps, 6 frames half a
second apart. `isolated` counts single bright pixels on characters without their eyes; `holes`, pixels that change with the colour of
the page. A first version of the counter was thrown away: it also counted smoothed outlines, and gave 196 with the defect gone. The
pixels it marks now were checked by eye over the picture.

Before and after on the same frames, with the code of `74f0b70`:

| Preset | DPR | Isolated  | Holes     |
| ------ | --- | --------- | --------- |
| Low    | 1   | 12 → 12   | 269 → 0   |
| Low    | 1.5 | 45 → 48   | 389 → 0   |
| Medium | 1   | 251 → 48  | 3,445 → 0 |
| Medium | 1.5 | 570 → 279 | 6,417 → 0 |
| High   | 1   | 284 → 83  | 3,361 → 0 |
| High   | 1.5 | 610 → 231 | 5,514 → 0 |
| Ultra  | 1   | 322 → 111 | 3,266 → 0 |
| Ultra  | 1.5 | 544 → 154 | 5,795 → 0 |

- The same run on `dc48fad`, which has the fix: 0 holes in the eight rows. Isolated, DPR 1 / 1.5: Low 7 / 31, Medium 92 / 305, High
  107 / 119, Ultra 118 / 227. The neighbours stand in other poses, so these are not compared one by one with the table.
- What is left was looked at: smoothed outlines where the ground shows next to a leg or a sleeve, drops of paint and buckles. None is
  white. Low stops at DPR 1 and Medium at 1.25, so at 1.5 the browser enlarges them.
- Shopping centre, both floors, street and flat on High, 2 frames each: 0 holes.
- WebGPU, native on Intel, the plaza on the four presets: Low 101 → 0, Medium 1,517 → 0, High 1,482 → 0, Ultra 1,547 → 0, 3 frames.

## Colours

Twenty characters, both bodies, the ten hairstyles, nine beards, light and dark colours, with the lighting and the effects of the
game. Average colour over them, old picture over a black page against new:

| Preset | From far           | Near               |
| ------ | ------------------ | ------------------ |
| Medium | Every pixel equal  | Every pixel equal  |
| High   | 0.01 of 255 darker | 0.03 of 255 darker |
| Ultra  | 0.01 of 255 darker | 0.04 of 255 darker |

- On High and Ultra hair casts a shadow. three.js cut it at 0.5 with `alphaToCoverage`; now it is cut at 0.35, like the hair. It is a
  little fuller: 288 pixels of 1,296,000 change from far and 3,297 of 2,916,000 near, by 36 at most.
- On Low the picture is drawn with several samples, so the edges of the cut-outs do change. The average is 0.02 darker, over the whole
  picture.

## Seen

Headless Chromium on an Intel GPU, before above and after below. The lower half is the code of `dc48fad`, except in the first
picture, where it is `74f0b70` with the flag off. The commits after `dc48fad` do not change the game.

| Picture                                                                                        | Baseline shown above      |
| ---------------------------------------------------------------------------------------------- | ------------------------- |
| [Plaza, High, DPR 1](screenshots/plaza-high.jpg)                                               | The code of `74f0b70`     |
| [Twenty characters from far, High](screenshots/wardrobe-high.jpg)                              | The old flag on `dc48fad` |
| [Low, Medium, High and Ultra from far](screenshots/presets.jpg), and near on the four          | The old flag on `dc48fad` |
| [Near, High, DPR 1.5](screenshots/near-high.jpg)                                               | The old flag on `dc48fad` |
| [Canvas of the avatar creator](screenshots/creator.jpg), on a light and a dark stage, DPR 1.75 | The old flag on `dc48fad` |
| [WebGPU, plaza, High](screenshots/webgpu-high.jpg)                                             | The old flag on `dc48fad` |

- The defect was in the avatar creator too, and worse on dark hair over the light stage. Its component was mounted alone, without the
  panel or an account.
- White shoes, the plaid skirt, buttons and grey hair keep their whites.

## Worker of the leaves

Tests first, red on `74f0b70`. Then in Chromium, on the plaza probe of `dc48fad`: with a download that fails and with a file that is not
a picture, the worker answers `null` and is closed once; normally it answers 1,048,576 bytes and is closed once.

## Frame rate

Limits, written in the specification before measuring: against the baseline of the same repeat, at most 5 % fewer FPS and 10 % more
p95; and at most 3 % more GPU time for each frame in the median.

Production builds of `74f0b70` and `585289f`, `scripts/benchmark-fps.mjs --idle --no-blur --gpu-cost`, `?adaptive=0&fpsCap=0`, plaza,
1440 × 900 at DPR 2, 6 s warm-up, Intel Raptor Lake-S iGPU, headless Chrome 153.0.8010.12, order turned in each repeat, under the
lock of the machine. Every run is in [`bench/runs.jsonl`](bench/runs.jsonl).

**The change cannot be told from the noise, and High does not pass by the written rule.** Low, Medium and Ultra do.

### Round 1: three repeats, 12 s samples

Medians, FPS / p50 ms / p95 ms:

| Preset | Before             | After              | FPS of each repeat | p95 of each repeat    | Outside |
| ------ | ------------------ | ------------------ | ------------------ | --------------------- | ------- |
| Low    | 52.5 / 18.0 / 22.8 | 57.6 / 16.9 / 22.3 | +10, +2, +4 %      | −2, −1, 0 %           | 0 of 3  |
| Medium | 41.1 / 24.8 / 27.9 | 40.0 / 25.4 / 27.4 | −4, −3, 0 %        | −4, 0, −4 %           | 0 of 3  |
| High   | 26.3 / 38.9 / 41.1 | 25.9 / 38.7 / 46.6 | 0, −2, −2 %        | 0, **+14**, **+14** % | 2 of 3  |
| Ultra  | 24.3 / 40.7 / 46.4 | 25.1 / 40.6 / 43.3 | +5, +3, +1 %       | −14, −5, −4 %         | 0 of 3  |

### Round 2: High again, six repeats of 12 s, with the baseline measured twice as a control

| Against the baseline of the repeat | p95 of each repeat                  | Outside | Median FPS | Median p95 ms |
| ---------------------------------- | ----------------------------------- | ------- | ---------- | ------------- |
| After                              | **+18**, −34, **+25**, −8, +9, +6 % | 2 of 6  | 25.8       | 48.0          |
| Control, the same build            | −15, −29, −5, −21, +6, +3 %         | 0 of 6  | 26.1       | 43.3          |

The median of the baseline was 25.8 FPS and 47.0 ms. The same build differs from itself by up to 29 % on p95: with 12 s this number is
mostly noise.

### Round 3: High, six repeats of 30 s, with the ports of the two servers swapped

|         | Median FPS | Median p50 ms | Median p95 ms | p95 against before, each repeat | Outside |
| ------- | ---------- | ------------- | ------------- | ------------------------------- | ------- |
| Before  | 26.8       | 38.0          | 41.3          |                                 |         |
| Control | 26.5       | 38.2          | 41.8 (+1 %)   | +3, −4, +8, −9, −1, +2 %        | 0 of 6  |
| After   | 26.6       | 38.1          | 42.2 (+2 %)   | +7, +1, +3, −18, +1, +3 %       | 0 of 6  |

Over the three rounds High is outside on p95 in 4 of 15 repeats, all of them with samples of 12 s, and never on FPS. Longer samples do
not show a difference larger than the one of the control. That is not the same as proof that there is none.

### Cost of a frame

Vertical sync off, so the GPU stays at full speed. Three repeats, medians, before → after:

| Preset | GPU ms        | CPU ms    | Draw calls    | Triangles             | Textures  | Texture memory (MB) |
| ------ | ------------- | --------- | ------------- | --------------------- | --------- | ------------------- |
| Low    | 4.61 → 4.72   | 4.6 → 4.5 | 1,394 → 1,394 | 215,552 → 215,552     | 83 → 83   | 90.0 → 90.0         |
| Medium | 13.01 → 13.01 | 4.4 → 4.4 | 685 → 685     | 720,554 → 720,554     | 183 → 183 | 308.8 → 308.8       |
| High   | 25.64 → 25.64 | 6.6 → 6.7 | 871 → 871     | 1,287,985 → 1,287,985 | 184 → 184 | 477.8 → 477.8       |
| Ultra  | 27.54 → 27.56 | 6.7 → 6.5 | 868 → 868     | 1,460,511 → 1,460,511 | 184 → 184 | 478.7 → 478.7       |

All inside 3 % in the median. Single repeats: Low 0, +3, −1 %; High 0, 0, +6 %; Ultra 0, 0, +12 %.

### Thrown away

- A first batch of 16 runs, repeats 1 and 2 of round 1. The other agent of this machine was taking screenshots in Chromium without the
  lock, a game was running at the start, and other browsers were looked for only at the end of each run, which proves nothing.
  Its numbers were not kept or read.
- Since then other browsers of Playwright are looked for twice a second during each run, and none was found in the 84 runs above. The
  desktop itself was in use: Chrome, Discord and Steam were open.

## Automated checks

Run on `d599848`, the last commit that changes anything outside the review documentation.

| Check                                                                                                       | Result |
| ----------------------------------------------------------------------------------------------------------- | ------ |
| `pnpm check`: format, docs, lint, types, builds and tests, 1,160 of them in the web                         | Pass   |
| `pnpm docs:check`                                                                                           | Pass   |
| `pnpm security:scan`                                                                                        | Pass   |
| `node scripts/verify-assets.mjs`. No file under `public/` changed, so sizes and texture memory are the same | Pass   |
| `eslint-suppressions.json`                                                                                  | Equal  |
| `podman compose --profile test run --rm check` and `smoke`                                                  | Pass   |

The Podman verification started the local stack, waited for HTTP 200 on the web root and both health endpoints, checked that the
migration job had completed, ran the full container gate and the container-network room smoke test, then stopped the stack. The
first health request raced Worker startup and was retried; no product or container configuration changed.

The production bundle of the web has the same name, `index-BFFzZvjL.js`, as the one that was measured.

## Account verification

A maintainer checked the live, signed-in avatar creator on `d599848`, with local Supabase and room networking disabled for the preview.
At [1440 × 900](screenshots/account-desktop.jpg), the masculine body with Ebony skin, dark curls and a moustache kept readable facial
features and a solid hair silhouette. At [390 × 844](screenshots/account-mobile.jpg), the feminine body with Caramel skin and dark
braided hair rendered within the preview, with no visible white flecks or horizontal clipping. The checker did not save the test styles.
These were visual spot checks, not a second alpha-count benchmark.

## Not run

- The shop fitting room in the signed-in flow.
- A player walking. The frames were half a second apart, of neighbours that stand.
- NVIDIA, a phone, Firefox and Safari. WebGPU was seen in Chromium on Intel, and its frame rate was not measured.
- Near views on WebGPU, and the pictures of the other maps, which were only counted.
- An independent full review.
