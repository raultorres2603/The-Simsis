# TASK-016: Raise visual fidelity — detailed cars, foliated trees, richer textures (optimized)

## Status

implementing — schedule gate cleared: TASK-014 merged to `main` as PR #3 (commit `98fcc39`) on
2026-12-08. Branch `feature/visual-fidelity` cut from `main` at `98fcc39`. Baseline verified at the
branch cut: `node scripts/verify-assets.mjs` green, exactly 20 shipped files / 12,135,484 bytes
(TASK-014 touched no assets, so the spec §13 absolute cap of 16,329,788 bytes needs no amendment).
Host preparation tooling confirmed: Python 3 + Pillow 12.3.0.

## Goal

The user wants the world to look more realistic and less primitive, while staying optimized:

- Cars are three colored boxes with cylinder wheels. The user wants cars that read like real cars
  (body silhouette, cabin, lights, bumpers, wheels with rims).
- Trees use flat-colored `IcosahedronGeometry` blobs. The user wants visible foliage rather than a
  plain colored ball.
- Overall more realistic materials/textures (the procedural canvas textures in
  `apps/web/src/game/textures.ts` are the current baseline), but optimized for the existing
  performance budgets.

## Scope (proposed, pending user answers)

- Rebuild the `Car` in `apps/web/src/game/scene/DistantScene.tsx` as a detailed procedural mesh:
  shaped body (bevel/chamfer or extruded profile), windshield/windows, headlights/taillights,
  grille, mirrors, wheels with tire + rim, shared geometry across the four cars with per-car color.
- Give trees and bushes real foliage: alpha-mapped leaf card clusters or an
  atlas-backed canopy, plus bark texture detail, while staying instanced / low draw-call.
- Upgrade surface materials (ground, facades, roof, roads) with higher-quality procedural or
  externally sourced CC0 PBR maps, respecting the per-tier `textureScale` and anisotropy settings.
- Stay within the Medium+ post-processing pipeline and the existing LOD tiers; record a before/after
  draw-call and frame-time measurement.

## Out of scope

- Photoreal characters (explicitly forbidden by `docs/art-direction.md` "Avoid").
- New rendering features requiring stack changes (path tracing, environment maps beyond current use,
  geometry instancing libraries).
- Full scene-wide material rework of every prop; the plaza + street hero set first.

## Constraints

- **Art direction:** `docs/art-direction.md` says "stylized realism ... no photoreal skin or gritty
  materials". This task increases fidelity _within_ that direction; it is NOT a pivot to
  photorealism. Any real pivot requires explicit user approval and possibly an ADR.
- Zero cost: only CC0 / explicitly free-licensed external assets, with attribution records; or purely
  procedural generation. No dependency additions without approval.
- Performance: keep the 60 fps target on mid-range integrated GPUs; respect DPR caps, LOD pairs,
  character caps, and texture memory per tier; alpha-tested foliage must not blow up shadow passes.
- No per-frame React state; keep geometry/material creation in `useMemo` with disposal on unmount.
- All artifacts in English; in-game copy unaffected.
- Branch `feature/visual-fidelity` cut from `main`, after TASK-014 merges (blink fix and perf data
  are inputs).

## Dependencies

- TASK-014 (render stability findings and measurement harness) — **merged** 2026-12-08 (PR #3).
- User decisions — resolved 2026-12-07 (see Open questions).

## Spec

`docs/specs/TASK-016-visual-fidelity.md` — **READY**, 21 acceptance criteria. Locked decisions:

- **Cars:** procedural (not glTF — avoids vehicle licensing/decimation and replica-trademark risk);
  exact hatchback recipe with shaped bodywork, glazing, grille, mirrors, lights, rimmed wheels;
  six instanced material batches replace 32 draws at ~86-px on-screen length.
- **Foliage:** LOD-mixed — alpha-tested six-leaf crossed cards near/mid (≤90 clusters × 2 quads,
  dilated alpha to kill mip halos), opaque canopy cores far; alpha-matched depth shadows on
  High/Ultra, cheap core shadows on Low/Medium.
- **Textures:** closed allowlist of 7 CC0 entries with exact download URLs (Poly Haven: asphalt
  floor, pavement 01, beige wall 001, bark brown 02, blue metal plate; ambientCG: LeafSet001;
  reuse of shipped grass), prepared offline to 24 derived WebP files by opt-in
  `scripts/prepare-visual-fidelity-assets.py` (Python/Pillow; no npm/KTX2 dependency), provenance +
  hashes + `THIRD_PARTY_NOTICES.md` + verifier enforcement; CC0 rechecked at intake 2026-12-07 and
  mandatory recheck at download.
- **Budgets:** net asset increase ≤ 4 MiB (total ≤ 16,329,788 B); texture payload 36 MiB expected /
  40 MiB ceiling (12/16 on Low, 72 transient during tier swap); no net draw-call increase; triangle
  caps 3,000/5,500/8,000/8,000 by tier; Medium ≥30 FPS with ≤1 ms avg/p50 and ≤2 ms p95 regression.

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-016-visual-fidelity.md` §14
- Docs to update: `docs/game/world.md`, `docs/game/art-bible.md`,
  `docs/technical/rendering-performance.md`, `docs/technical/assets-licensing.md`,
  `docs/technical/testing.md`, `THIRD_PARTY_NOTICES.md`, plus `docs/reviews/TASK-016/` evidence
- Explicitly untouched: `docs/art-direction.md` (fidelity upgrade stays inside stylized realism),
  canonical handbook, `docs/reference/**`, ADRs, dependency manifests, compose
- Docs updated/verified: pending implementation
- Evidence: pending (`npx pnpm docs:check`, full gate, asset verifier, matched benchmarks)
- Reviewer result: pending

## Implementation

Dispatched to the Implementer 2026-12-08 (`deepseek-v4.1-flash#max` — largest cross-cutting task in
the project) on branch `feature/visual-fidelity`. Preparation order per spec: license recheck at
intake (Poly Haven + ambientCG terms pages and all seven asset pages, record actual UTC download
dates) → run `scripts/prepare-visual-fidelity-assets.py` and commit the 24 derived WebP files +
provenance → car geometry → foliage/LOD → material upgrades → `ParkedPBRMaterial` staging (no
scene-wide re-suspension; `GameCanvas` untouched) → matched benchmarks vs fresh TASK-014 baseline →
§14 docs and `docs/reviews/TASK-016/` evidence.

## Review

Pending.

## Verification

Per spec §11: screenshot pairs at defined camera/zoom states, measured draw-call/triangle/texture-
memory budgets per tier, matched before/after `bench:fps` runs on the reference integrated GPU,
asset verifier green (hashes, provenance, budgets), `npx pnpm check`, container smoke, desktop +
mobile manual passes — all recorded in `docs/reviews/TASK-016/evidence.md`.

## Open questions / blockers

- Resolved with the user 2026-12-07: hybrid CC0+procedural sourcing; raised asset budget (~4 MiB net
  cap); stylized-realism fidelity upgrade, not a photoreal pivot; dedicated approach choices (cars
  procedural, foliage LOD-mixed) now locked in the spec.
- Remaining intake-time checks (non-blocking, enforced by the spec): source pages must still be CC0
  at download; unavailable reference hardware blocks only the performance-evidence criterion (AC-13),
  never a fabricated pass.
- Schedule dependency on TASK-014 is cleared (merged 2026-12-08).
