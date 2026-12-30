# TASK-094 evidence — the soft mosaic

Date: 2026-12-30. Baseline: `8adeabb` (`main`). [Specification](../../specs/TASK-094-soft-mosaic.md).

## In the real game

Local stack with its images built from the final code, one account in its flat, three windows: High and Low at 1280 × 800 and High at 390 × 844. The needs were set to
20 in the database and the first window asked for a shower from the Home panel.

- [The three windows in the same second](screenshots/live.jpg): the one that washes, the one on Low with the simple figure, and the phone. For the last two the
  HUD was hidden and the walls were cut. The same zones are covered in all of them.
- The smoke test of the containers passed.

## What was looked at

Pictures of the test page, read one by one. Rows go in pairs, before and after, for the woman and for the man; in the bathtub and at the toilet, "before" is on the
left or on top.

- Shower, from the front, the side and the back: [High](screenshots/shower-high.jpg), [Low](screenshots/shower-low.jpg)
- Bathtub: [High](screenshots/bath-high.jpg), [Low](screenshots/bath-low.jpg)
- Toilet, sitting and standing: [High](screenshots/toilet-high.jpg), [Low](screenshots/toilet-low.jpg)
- [A suit whose files load, and the same with its files blocked](screenshots/suit-loaded-and-not.jpg)

No intimate detail can be told in them, and what the character does can. The shower and the toilet were also looked at with the other renderer, on its WebGL 2 backend.

## Frame rate

Limit: no repeat may lose more than 5 % of the frames or 1.5 ms at p95.

1440 × 900, dpr 1, integrated Intel GPU (RPL-S), adaptive quality off, no limit of frames of its own, 30 s each, order of the builds changed each round. Medians.

### During a shower

Development build on the test page, the woman from the start of the visit, sampled after the page had loaded. Five repeats, set beforehand.

| Tier   | FPS         | p95 ms      | Worst p95, before → after | GPU ms        | CPU ms    | Draw calls | Repeats outside | Verdict |
| ------ | ----------- | ----------- | ------------------------- | ------------- | --------- | ---------- | --------------- | ------- |
| Low    | 59.9 → 59.9 | 17.6 → 17.5 | 17.6 → 17.5               | 4.82 → 5.5    | 2.9 → 2.6 | 134 → 135  | 0 of 5          | Pass    |
| Medium | 59.9 → 59.7 | 17.6 → 17.6 | 17.6 → 17.6               | 9.89 → 10.16  | 3.9 → 3.8 | 166 → 167  | 0 of 5          | Pass    |
| High   | 59.6 → 59.5 | 17.9 → 18.2 | 20.1 → 18.8               | 11.49 → 11.68 | 4.4 → 4   | 167 → 168  | 0 of 5          | Pass    |
| Ultra  | 59.2 → 58.6 | 18.6 → 18.5 | 18.9 → 18.9               | 11.97 → 12.2  | 4.4 → 4.1 | 167 → 168  | 0 of 5          | Pass    |

### The flat with nobody washing

Production builds, signed in, no room server. Three repeats. They were run with four layers in the veil, which is not drawn there.

| Tier   | FPS     | p95 ms      | Worst p95, before → after | GPU ms      | CPU ms    | Draw calls | Repeats outside | Verdict |
| ------ | ------- | ----------- | ------------------------- | ----------- | --------- | ---------- | --------------- | ------- |
| Low    | 60 → 60 | 17.5 → 17.5 | 17.5 → 17.5               | 2.35 → 2.35 | 2.3 → 2.3 | 111 → 111  | 0 of 3          | Pass    |
| Medium | 60 → 60 | 17.4 → 17.4 | 17.6 → 17.5               | 9.13 → 9.12 | 3.2 → 3.2 | 148 → 148  | 0 of 3          | Pass    |
| High   | 60 → 60 | 17.4 → 17.4 | 18.3 → 17.5               | 9.23 → 9.12 | 3.5 → 3.3 | 149 → 149  | 0 of 3          | Pass    |
| Ultra  | 60 → 60 | 17.6 → 17.4 | 17.8 → 17.6               | 9.53 → 9.14 | 3.4 → 3.4 | 149 → 149  | 0 of 3          | Pass    |

### What failed on the way

- **The first set of the shower** began to sample while the page still loaded, in both builds, and one repeat of High was outside. It is in
  [`bench/four-layers/short-warmup/`](bench/four-layers/short-warmup/) and is not used.
- **With four layers Ultra failed**: p95 18.5 → 20.1 ms and 4 of 8 repeats outside, while no pair of repeats of the baseline differed so much. The raw files are in
  [`bench/four-layers/`](bench/four-layers/). Without drawing the veil the p95 was that of the baseline, and each layer cost about 0.07 ms of GPU, so the veil has
  two now, with the same opacity in all.

The veil still costs GPU time: 0.2 to 0.7 ms. Raw files: [`bench/`](bench/).

## Found in the review of the diff

A fresh-context reviewer read the diff before the last changes, and only read it. It did not review the fixes.

- **Fixed, blocking:** a suit or a dress that had not loaded left the pelvis without the veil at the toilet, with only the painted underwear. The clothes and the veil go
  by one function now (`bareParts`), and a test compares it with what the wardrobe draws.
- **Fixed:** the simple figure had no band at the hips with a one-piece; the veil was built again in each visit; the one of the groin had a hard cut.
- **Not done:** a warning if a body file has no usable rig, which no current file causes.

## Known limits

- That nothing is bare without the veil is proven for the plan, 30 times a second, and seen in the pictures. No test looks at every drawn frame.
- Sitting on the toilet, the veil also makes the lower edge of the shirt a little milky.
- The woman has a band round her back, because the painted underwear has one.
- Whoever sits on the toilet in a one-piece keeps it on, with the default trousers at the ankles. It was so before.
- On Low, the simple figure of another man who pees standing has no band: nothing of it is bare.
- Not checked: WebGPU itself, which the browser of the tests cannot start; other GPUs; a real phone; the toilet and the bathtub live.
