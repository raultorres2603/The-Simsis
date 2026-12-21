# TASK-069 evidence — shop identities

Self-review, not independent: no fresh-context reviewer ran. Raw JSON in [`json/`](json/), screenshots in
[`screenshots/`](screenshots/).

## FPS (mall map, matched before/after)

- **Baseline:** `main` at `26c91a5`, built in a temporary worktree, preview on `127.0.0.1:4191`.
  **After:** the working tree of `feature/shop-identities` on top of it, preview on `127.0.0.1:4192`.
  Production builds, `?adaptive=0` (fixed tier), `--map mall`, `--no-blur`, 1440 × 900 CSS at DPR 1,
  4 s warm-up and a 15 s sample, 3 repeats per tier, phases interleaved and the order alternated per
  repeat (`bench-<phase>-<tier>-r<n>.json`, 24 files = 2 phases × 4 tiers × 3 repeats).
- **Machine:** Intel Raptor Lake-S UHD iGPU (Mesa, ANGLE/GL), Chrome 159 headless. Only the iGPU was
  measured; no discrete GPU run. The default start camera shows the concourse and the shop row only in
  part, so the shops are a fraction of what each frame draws.
- **Limits (as TASK-049):** FPS no more than 5% below baseline, p95 no more than 10% above baseline, every
  repeat checked.

Medians of three repeats, FPS / p50 ms / p95 ms / max ms:

| Tier   | Baseline                  | After                     | FPS change | p95 change | Verdict |
| ------ | ------------------------- | ------------------------- | ---------- | ---------- | ------- |
| Low    | 60.0 / 16.7 / 19.0 / 23.9 | 60.0 / 16.7 / 19.3 / 28.4 | 0.0%       | +1.6%      | pass    |
| Medium | 48.9 / 20.0 / 25.4 / 32.9 | 49.7 / 19.8 / 25.4 / 38.6 | +1.6%      | 0.0%       | pass    |
| High   | 36.9 / 26.7 / 33.7 / 43.6 | 37.8 / 26.2 / 33.1 / 41.9 | +2.4%      | −1.8%      | pass    |
| Ultra  | 23.4 / 42.3 / 51.4 / 61.0 | 23.5 / 41.9 / 51.5 / 60.6 | +0.4%      | +0.2%      | pass    |

Every repeat is inside the limits. The worst single repeat is Low r1 (p95 19.6 → 20.7 ms, +5.6%) with
both phases at the 60 FPS vsync cap. No console errors in any run. Low sits at the vsync cap, so it hides
small differences.

Shop geometry before and after, from `buildShopGeometry` (one mesh, hence one draw call, per used material
slot; the old file was rebuilt from `main` in a scratch test, not committed):

| Shop          | Meshes before → after | Triangles Low   | Triangles High    |
| ------------- | --------------------- | --------------- | ----------------- |
| Kinetik       | 9 → 14                | 14,936 → 16,672 | 82,264 → 88,032   |
| Stride Lab    | 9 (High 10) → 15      | 12,152 → 16,346 | 94,936 → 115,706  |
| Atelier Norte | 9 → 17                | 14,612 → 12,414 | 81,964 → 56,754   |
| Ola Street    | 9 → 16                | 15,584 → 11,846 | 84,064 → 59,290   |
| Barbería      | 10 → 15 (High 17)     | 7,832 → 5,324   | 30,568 → 14,720   |
| **Total**     | 46 (47) → 77 (79)     | 65,116 → 62,602 | 373,796 → 334,502 |

So the five shops add about 30 draw calls (plus 4 floor planes, and more shadow casters) and draw fewer
triangles overall. Against about 1,380 mall draw calls (TASK-049 measurement, not re-measured here) that is
about 2% more draws. The FPS table above is the evidence that this change is not measurable on the iGPU in those runs; draw
calls were not counted in the running game, and no CPU-bound device was measured.

## Visual inspection

Live mall probe (`?mallProbe=1&map=mall`, the same shell, signs, fixtures and fit-outs as the game) and
one in-game capture from the benchmark harness that shows the clerks inside the shops.

| Viewport   | Tier       | State                                                           |
| ---------- | ---------- | --------------------------------------------------------------- |
| 1440 × 900 | High       | top view of the row; isometric view of each of the five shops   |
| 1440 × 900 | Low, Ultra | isometric view of the shop row                                  |
| 390 × 844  | High       | isometric view of Stride Lab / Atelier Norte and the east shops |

Findings fixed during inspection: chrome mirrors rendered black and glass mirrors showed a sawtooth
reflection (now a glossy pale panel), the Atelier mirror z-fought with its brass frame on Low, Stride Lab's
LED panels were too wide, the first Ola Street ramp read as a table (lighter plank and solid side cheeks),
and a runway stripe crossed the doorway line (shortened). Remaining: the mirrors read as pale panels rather
than reflections, and shop floor overlays do not receive Ultra's planar reflection.

Before and after: [`before-desktop-top.webp`](screenshots/before-desktop-top.webp) and
[`desktop-high-top.webp`](screenshots/desktop-high-top.webp).
