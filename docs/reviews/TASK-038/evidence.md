# TASK-038 evidence

Branch `feat/building-textures`, cut from `origin/main` at `3d9f151`.

## Gates

| Command                          | Result                                                                      |
| -------------------------------- | --------------------------------------------------------------------------- |
| `pnpm lint`                      | pass                                                                        |
| `pnpm typecheck`                 | pass                                                                        |
| `pnpm test`                      | pass (web 42 files / 425 tests; all packages green)                         |
| `node scripts/verify-assets.mjs` | All checks passed; 84 files, 17,350,378 B; building group 599,408 / 655,360 |
| `pnpm docs:check`                | OK                                                                          |
| `pnpm format:check`              | pass                                                                        |

## Screenshots (plaza, DPR 2, HUD hidden)

| View           | Before                        | After                        |
| -------------- | ----------------------------- | ---------------------------- |
| High, wide     | `before/plaza-high.webp`      | `after/plaza-high.webp`      |
| High, max zoom | `before/plaza-zoom-high.webp` | `after/plaza-zoom-high.webp` |
| Low, wide      | `before/plaza-low.webp`       | `after/plaza-low.webp`       |
| Low, max zoom  | `before/plaza-zoom-low.webp`  | `after/plaza-zoom-low.webp`  |

Captured with `scripts/capture-plaza.mjs`. Observed: roofs read as tiles with variation, walls show
plaster grain and a grimy plinth (Medium+), glass is blue-grey instead of white, and no browser
console errors on either tier.

## FPS (headless Chromium, Intel RPL-S, DPR 1, integrated adapter)

Raw: `bench-before-run1.json`, `bench-after-run1.json`, `bench-after-run2.json` (never overwritten).
Numbers are in `docs/technical/rendering-performance.md` (TASK-038 section); all tiers are inside
the average ≤ 10 % and p95 ≤ 15 % bounds. Only one baseline run exists, so run-to-run noise
(Ultra moved from 25.3 to 27.6 FPS between two identical-code runs) is the limit of the comparison.

## Asset provenance

`asset-provenance.json` holds the exact Poly Haven URLs, raw byte counts, and sha256 of the raw
and derived files. Raw JPEGs were fetched outside the repository and are not committed.

## Not tested

Real GPUs, mobile devices, and Safari; Low was only checked on the same integrated GPU.
