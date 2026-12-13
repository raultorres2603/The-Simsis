# TASK-039 — Realistic fountain water

## Status

in review — the fountain water uses a tier-aware shader, all repository gates pass, and the pull
request is open against `main`. Merge remains with Lead.

## Goal

Replace the flat blue fountain water with a medium-high realistic surface: moving ripples, a
believable reflection and tint, soft sparkle, and ripples where water falls, on every device tier.

## Scope

- `waterSurface.ts`: a light `onBeforeCompile` patch for `MeshStandardMaterial` (no planar
  reflection or refraction pass) with tiers: Low single normal layer, no env reflection; Medium
  two counter-scrolling layers, HDRI fresnel reflection, outward ripples; High sparkle and rim
  foam; Ultra a third fine layer and a tighter sparkle lobe.
- Shallow-to-deep tint per pool, radial ripple rings from where water falls.
- A richer shared procedural water normal (nine integer-frequency waves).
- `Fountain.tsx`: three pools with their own uniforms, one shared clock, a separate plain material
  for the jet and droplets.
- Capture/benchmark evidence and docs.

## Out of scope

- Buildings (TASK-038), roads, deployment, merging.
- Falling-water curtains, particle spray, planar reflections, refraction, depth-buffer soft edges.

## Constraints

- Low stays cheap (one texture lookup, no env reflection, no ripple/sparkle math).
- Animation lives in `useFrame` on one shared uniform; no React state churn.
- No new assets: the normal is procedural, so `verify-assets` and the licensing records are
  unchanged (file count and bytes stay as on `main`).
- No key-shaped values in committed files.

## Dependencies

TASK-016/017 materials and HDRI environment; TASK-035 account gate (tools inject a stored
session); `scripts/capture-plaza.mjs` (also added by the TASK-038 branch; identical file).

## Spec

No separate spec; the Lead brief is the acceptance source.

## Documentation impact

- Required: yes.
- Updated: `docs/technical/rendering-performance.md` (TASK-039 section and the fountain bullet),
  `docs/art-direction.md` (water tints), `docs/reviews/TASK-039/evidence.md`.
- Checked, no update needed: `README.md`, `docs/technical/assets-licensing.md`,
  `THIRD_PARTY_NOTICES.md` (no new asset).

## Implementation

See the rendering-performance section. The patch only replaces `normal_fragment_maps` and adds one
varying (`wsLocal`, the disc-local position), so geometry, draw calls, and shadows are unchanged.
All three pools share one compiled program per tier; only uniform values differ.

## Verification

```sh
pnpm lint && pnpm typecheck && pnpm test && node scripts/verify-assets.mjs
pnpm docs:check && pnpm format:check
node scripts/capture-plaza.mjs --url http://localhost:5173/ --session <session.json> \
  --tier high --out <dir> --dpr 2 --hide-hud --shot plaza-zoom=8
node scripts/benchmark-fps.mjs --url http://localhost:5173/ --tier low --tier medium --tier high \
  --tier ultra --dpr 1 --adapter integrated --session <session.json> --out <file>.json
```

Results are in [`docs/reviews/TASK-039/evidence.md`](../reviews/TASK-039/evidence.md).

## Review

Pending independent review.

## Open questions / blockers

None.
