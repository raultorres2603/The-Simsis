# TASK-039 evidence

Branch `feat/realistic-water`, cut from `origin/main` at `3d9f151`.

## Gates

| Command                          | Result                                              |
| -------------------------------- | --------------------------------------------------- |
| `pnpm lint`                      | pass                                                |
| `pnpm typecheck`                 | pass                                                |
| `pnpm test`                      | pass (web 42 files / 427 tests; all packages green) |
| `node scripts/verify-assets.mjs` | All checks passed (no asset added or changed)       |
| `pnpm docs:check`                | OK                                                  |
| `pnpm format:check`              | pass                                                |

## Screenshots (fountain crop of the zoomed plaza view, DPR 2, HUD hidden)

| Tier   | Before                      | After                        |
| ------ | --------------------------- | ---------------------------- |
| Low    | `before/fountain-low.webp`  | `after/fountain-low.webp`    |
| High   | `before/fountain-high.webp` | `after/fountain-high.webp`   |
| Medium | —                           | `after/fountain-medium.webp` |
| Ultra  | —                           | `after/fountain-ultra.webp`  |

Captured with `scripts/capture-plaza.mjs`; no browser console errors (so no shader compile errors)
on any tier. Observed: Low has a shallow-to-deep tint and a calm single layer; Medium adds
counter-scrolling layers and ripple rings from the basin rims; High adds sparkle and rim foam;
Ultra is the busiest and a little noisy at the highest zoom.

## FPS (headless Chromium, Intel RPL-S, DPR 1, integrated adapter, 30 s per tier)

Raw: `bench-before-run1.json`, `bench-after-run1.json`, `bench-after-run2.json` (never
overwritten). Table and discussion are in `docs/technical/rendering-performance.md`. All tiers are
inside the average <= 10 % and p95 <= 15 % bounds; Medium swings between +6.9 % and -7.5 % across
the two after runs, so only one baseline run limits the comparison.

## Not tested

Real GPUs, mobile, Safari; moving the camera close to the water; no animation video (screenshots
only).
