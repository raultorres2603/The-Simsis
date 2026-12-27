# TASK-083 evidence — photorealistic rendering enhancement

Date: 2026-12-26. Baseline: `origin/main` at `34b101c`. The audit, technique by technique, is in the
[specification](../../specs/TASK-083-photoreal-rendering.md#41-audit). Merged as pull request #79.

## What was seen on which commit

Corrected in [TASK-085](../TASK-085/evidence.md): this file used to read as if every check had been made on the final commit. The last
two commits that change what is drawn are `5b96075`, the colours of the skin, and `6d1ea6b`, a faster way to build the leaves.

- **Before the final skin colours:** the four presets with an account, and the avatar creator with an account.
- **With the final skin colours, before the faster leaves:** the tour of the maps. The geometry of the leaves was then compared
  value by value: 4,380 parts and 42,565,660 values of the shopping centre, the street and the flat, with 0 differences.
- **Once, by the author, and not repeated on the final commit:** the size of a phone, WebGPU, NVIDIA and the lost WebGL context.
- **Not seen yet:** the avatar creator with the final skin colours.

## Automated checks

| Check                                                                                                                      | Result |
| -------------------------------------------------------------------------------------------------------------------------- | ------ |
| `pnpm check` on `34b101c`, before any change: 1,091 tests in the web                                                       | Pass   |
| `pnpm check` on this branch: format, docs, lint, types, builds and 1,152 tests in the web, with `main` at `f924adf` merged | Pass   |
| `eslint-suppressions.json`                                                                                                 | Equal  |
| `node scripts/verify-assets.mjs`: 174 files, 29,164,358 bytes, the same as before                                          | Pass   |
| `node scripts/bench-smoke.mjs` on the production build, Low on plaza and mall, software renderer (SwiftShader)             | Pass   |
| `pnpm security:scan`                                                                                                       | Pass   |
| Compose `check` and `smoke`                                                                                                | Pass   |

## Seen

Headless Chromium, 1440 × 900 at DPR 1.5 unless said. "Probe" pages need no account (`?plazaProbe=1`, `?mallProbe=1`,
`?characterProbe=1`); "Game" is the game itself behind the login card, which was hidden.

| Check                                                                                                                      | Result | Where |
| -------------------------------------------------------------------------------------------------------------------------- | ------ | ----- |
| Plaza (three views), both floors of the shopping centre, street and flat, on Low, Medium, High and Ultra, before and after | Pass   | Probe |
| Two characters with three skin tones and outfits, close and whole, on the four presets                                     | Pass   | Probe |
| High → Low → Ultra → Medium in the settings store without reloading                                                        | Pass   | Game  |
| WebGL context lost and restored: water, leaves, contact shadows and edges come back                                        | Pass   | Game  |
| Plaza, mall, flat, street and plaza again, one after the other in the same page                                            | Pass   | Game  |
| 390 × 844 at DPR 2                                                                                                         | Pass   | Game  |
| Production build: the worker that draws the leaves loads, plaza High and mall Medium                                       | Pass   | Game  |
| NVIDIA RTX 5070 (laptop), plaza High and mall Ultra: the same picture as on Intel, no shader errors                        | Pass   | Both  |
| `?renderer=webgpu`, native, plaza High and mall Ultra: the same picture as WebGL, no validation errors                     | Pass   | Game  |

Seen again on the review, with the local stack and a signed-in account, 1440 × 900 at DPR 1:

- The plaza on the four presets, with the player walking and the whole interface on, before the final skin colours: [Low, Medium,
  High and Ultra](screenshots/signed-in-presets.jpg).
- On High, with the final skin colours, through the doors and without reloading: [street, flat, editor of the flat, plaza and both
  floors of the shopping centre](screenshots/signed-in-tour-high.jpg).
- The avatar creator with a light, a brown and a dark skin, on High, and the avatar saved, before the final skin colours.
- No console errors, except the one about unmounting a root, which `main` has too.

- Before on the left, after on the right: [plaza](screenshots/plaza-high.jpg), [fountain](screenshots/fountain-high.jpg),
  [café](screenshots/cafe-high.jpg), [indoors](screenshots/indoors-high.jpg),
  [foliage and street](screenshots/foliage-and-street-high.jpg), all on High, and [Low](screenshots/low.jpg)
- [Characters](screenshots/characters-high.jpg), before above and after below; [the four presets](screenshots/presets-after.jpg)
  after, Low, Medium, High and Ultra; [phone](screenshots/mobile-390x844.jpg);
  [WebGPU and WebGL](screenshots/webgpu-left-webgl-right.jpg)

The visual probe of the shopping centre draws its pool with the old flat water, because it does not ask for the animated one. The
pool was seen in the game.

### Found and fixed on the review

- The two darkest skins lost their features: with one sun where there were two, the film curve crushed them. On the lit cheek one of
  them went from 109 to 45 out of 255, and the light one from 198 to 151. Dark tones now get some of it back, in their own hue. The
  six tones on both characters, before in the two rows above and after below: [High](screenshots/skin-tones-high.jpg) and
  [Low](screenshots/skin-tones-low.jpg). [Characters](screenshots/characters-high.jpg) was taken before this. It is a number for each
  material, so the benchmark was not run again.

- The shapes of the shopping centre took more than twice as long to build as on `main`, 2.3 s against 1.0 s for every fixture at every
  detail in the unit test, because each ball of leaves joined its own triangles. GitHub found it: the test went over its 5 s. The
  ball is joined once for each detail now, and the test takes 1.1 s. The 558 groups of leaves of both floors have the same
  vertices, normals and UVs as before the fix.

### Known limit, seen on the review

- At DPR 1 and from far away there are single white pixels on seams of clothes and on hair. `main` has them too; they can be seen
  better now that the picture is not washed out. The edges of the texture islands were suspected here, and that was wrong: the page
  behind the canvas showed through. Found and fixed in [TASK-085](../TASK-085/evidence.md).

### Found and fixed on the way

- The sun inside the sky photograph lit walls again, five times more than the ground: the reason why High looked washed out.
- The old ambient occlusion could not be seen on any preset, and cost a second render of the scene.
- The water of the top bowl of the fountain flickered with the stone under it.
- Dashes along edges in the shadows of Low and Medium: the bias was the same for every size of map.
- Mine, before they were committed or measured: stripes in the contact shadows, from depth read next to where it was asked for; haze
  that hid the far side on Low; a stop of a quarter of a second to draw the leaves, now in a worker; and a texture that changed
  its size, which WebGPU does not allow while it is in use.

## Frame rate

Limits, written before measuring: against the baseline of the same repeat, at most 5 % fewer FPS and 10 % more p95.

Production builds of `34b101c` and `bfb26bf`, `scripts/benchmark-fps.mjs --idle --no-blur --gpu-cost`, `?adaptive=0&fpsCap=0`,
1440 × 900 at DPR 2, 6 s warm-up, 12 s samples, Intel Raptor Lake-S iGPU, headless Chrome 153.0.8010.12, both versions interleaved with the
order turned in each repeat, each run alone on the machine. Medians, FPS / p50 ms / p95 ms:

| Map   | Preset | Before             | After              | FPS   | p95   | Repeats outside |
| ----- | ------ | ------------------ | ------------------ | ----- | ----- | --------------- |
| plaza | Low    | 46.2 / 21.9 / 23.1 | 46.8 / 21.6 / 22.9 | +1 %  | −1 %  | 1 of 8          |
| plaza | Medium | 38.6 / 25.9 / 29.4 | 38.0 / 25.9 / 29.9 | −2 %  | +2 %  | 1 of 8          |
| plaza | High   | 24.1 / 41.3 / 47.0 | 25.8 / 39.0 / 41.9 | +7 %  | −11 % | 0 of 3          |
| plaza | Ultra  | 16.0 / 63.2 / 66.7 | 24.1 / 41.0 / 47.4 | +51 % | −29 % | 0 of 3          |
| mall  | Low    | 60.0 / 16.7 / 18.0 | 60.0 / 16.7 / 18.0 | 0 %   | 0 %   | 0 of 3          |
| mall  | Medium | 43.7 / 23.0 / 25.0 | 46.5 / 21.5 / 23.1 | +6 %  | −8 %  | 0 of 3          |
| mall  | High   | 26.8 / 37.4 / 40.6 | 28.4 / 35.2 / 37.6 | +6 %  | −7 %  | 0 of 3          |
| mall  | Ultra  | 15.6 / 64.2 / 70.7 | 23.6 / 42.5 / 45.8 | +51 % | −35 % | 0 of 3          |
| house | Low    | 60.0 / 16.7 / 17.3 | 60.0 / 16.7 / 17.4 | 0 %   | +1 %  | 0 of 3          |
| house | Medium | 60.0 / 16.7 / 17.7 | 60.0 / 16.7 / 17.4 | 0 %   | −2 %  | 0 of 3          |
| house | High   | 60.0 / 16.7 / 17.7 | 60.0 / 16.7 / 17.4 | 0 %   | −2 %  | 0 of 3          |
| house | Ultra  | 51.0 / 19.6 / 21.2 | 60.0 / 16.6 / 17.5 | +18 % | −17 % | 0 of 3          |

- **Ten of the twelve cells pass: every repeat is inside. Plaza Low and plaza Medium do not pass by that rule**, because one repeat
  of each is outside: number 2, with 7 % fewer FPS and 7 % more p50. It did not happen again: five more pairs of each were run, all
  are counted above, and the other seven of each are inside, some faster and some slower. Their medians are inside.
- What speaks against a regression in those two is the next table: with the GPU at full speed Low costs the same and Medium 11 % less,
  in every repeat. Whether that is enough is for the reviewer to say.
- Plaza on Low and Medium moves between two speeds in both versions, from 46 to 60 FPS on Low: this GPU changes its clock when it is
  not full. The next table does not have that problem.
- After `bfb26bf` came the brightness of the lawn of the shopping centre, a number, and the merge of `main` with the home delivery
  (TASK-082), whose scene was seen with this light but not measured again.

### Cost of a frame

The same builds with vertical sync off, so the GPU stays at full speed: `EXT_disjoint_timer_query_webgl2`, 4 s samples, three
interleaved repeats, which differ by less than 2 %. Medians, before → after:

| Map   | Preset | GPU ms      | CPU ms    | Draw calls    | Triangles             | Programs | Textures  | Texture memory (MB) |
| ----- | ------ | ----------- | --------- | ------------- | --------------------- | -------- | --------- | ------------------- |
| plaza | Low    | 4.6 → 4.6   | 4.7 → 4.7 | 1,386 → 1,394 | 215,272 → 215,552     | 43 → 43  | 83 → 83   | 90 → 90             |
| plaza | Medium | 14.8 → 13.1 | 6.4 → 4.4 | 1,094 → 685   | 1,137,385 → 720,554   | 85 → 82  | 183 → 183 | 322 → 309           |
| plaza | High   | 27.3 → 25.7 | 8.5 → 6.6 | 1,279 → 872   | 1,771,474 → 1,287,997 | 86 → 83  | 184 → 184 | 497 → 478           |
| plaza | Ultra  | 49.2 → 27.6 | 9.2 → 6.7 | 1,276 → 869   | 2,008,094 → 1,460,523 | 85 → 83  | 184 → 184 | 552 → 479           |
| mall  | Low    | 2.5 → 2.5   | 2.3 → 2.3 | 713 → 700     | 300,580 → 297,156     | 28 → 27  | 37 → 37   | 32 → 32             |
| mall  | Medium | 16.2 → 14.0 | 4.7 → 3.3 | 1,312 → 889   | 1,681,461 → 1,160,096 | 47 → 44  | 90 → 93   | 144 → 135           |
| mall  | High   | 30.6 → 28.4 | 5.1 → 3.8 | 1,398 → 947   | 2,238,952 → 1,505,104 | 53 → 51  | 101 → 104 | 313 → 298           |
| mall  | Ultra  | 55.8 → 34.4 | 8.4 → 6.4 | 1,908 → 1,457 | 3,593,665 → 2,604,001 | 54 → 52  | 104 → 107 | 376 → 306           |
| house | Low    | 0.9 → 0.9   | 0.5 → 0.5 | 92 → 92       | 81,160 → 81,160       | 24 → 23  | 29 → 29   | 32 → 32             |
| house | Medium | 5.8 → 5.2   | 1.0 → 0.7 | 193 → 127     | 211,721 → 140,126     | 41 → 40  | 68 → 68   | 137 → 124           |
| house | High   | 8.9 → 8.2   | 1.1 → 0.8 | 194 → 128     | 240,599 → 156,304     | 47 → 45  | 68 → 68   | 252 → 232           |
| house | Ultra  | 12.7 → 8.6  | 1.2 → 0.8 | 194 → 128     | 245,591 → 161,344     | 47 → 46  | 68 → 68   | 306 → 232           |

- **No preset costs more on any map.** Medium saves 11 to 13 % of the GPU time, High 6 to 8 % and Ultra 32 to 44 %.
- What pays for it: the scene is no longer drawn again for the ambient occlusion, which saves 2 to 3.5 ms on Medium and High and 19 ms
  on Ultra with the new contact shadows already counted, and the glow is worked out at half size. SMAA costs 0.8 to 2 ms.
- `N8AO`, which is already installed, looked the same as the contact shadows and cost 4.5 ms more than the old occlusion on plaza
  Medium. MSAA in the composer cost 2.3 to 6.7 ms. Both were left out.

Raw files in `bench/`; `gpu-cost-uncapped.jsonl` has the second table, one run on each line.

A first round was thrown away: another browser was drawing on the same GPU and doubled the times of both versions. Since then each
pair is run again if any other browser works during it.

## Not run

- The benchmark with a signed-in player, which its procedure asks for. The runs show the map, the character and the neighbours of the
  game behind the login card, with the card and its blur removed, and nobody walks. Both versions were measured the same way.
- The whole `pnpm check` just before the last benchmark: lint, types and the tests of the settings had passed on `bfb26bf`, and the
  whole gate passed later.
- Two players in the same room looking at each other, beyond what the container smoke checks.
- `scripts/render-stability-check.mjs` and `scripts/browser-interaction-check.mjs`. Losing the context was checked by hand, above.
- Frame rates on a discrete GPU, a real phone, Firefox or Safari, and WebGPU.
- An independent review.
