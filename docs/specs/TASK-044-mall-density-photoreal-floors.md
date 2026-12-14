# TASK-044 — Denser Mall First Floor and Photographic Mall Floors

## 1. Title and task ID

- **Title:** TASK-044 — Denser Mall First Floor and Photographic Mall Floors
- **Task ID:** TASK-044
- **Spec path:** `docs/specs/TASK-044-mall-density-photoreal-floors.md`
- **Status:** implemented on branch `feature/task-042-mall-atrium-redesign`, not merged, not deployed.
- **Dependencies:** TASK-042 (mall atrium redesign), TASK-043 (texture tiers and asset budget).

## 2. Context

After TASK-043 the plaza used photographic textures, but the shopping center still drew every surface
from procedural canvas textures, and the first floor looked sparse next to the ground floor. The owner
asked for a denser first floor and photographic mall textures like the plaza. People are never added.

## 3. Goal

1. The first floor (`mall1`) carries more lounges, trees, planters, garden beds, rugs, lamps, totems
   and a small market kiosk block, without blocking any route.
2. The concourse stone floor and the café and shop plank floors use CC0 photographs, sized by the
   graphics tier like the plaza.

## 4. Requirements

1. Floors only: `tileFloor` and `plankFloor` receive photographic maps. Wood, wall, plaster, stone and
   lawn slots stay procedural because their box UVs do not tile correctly with photographs.
2. Procedural textures draw first and remain the fallback. The photographs load afterwards through
   `applyMallPhotoTextures` (`apps/web/src/game/scene/mall/mallPhotoTextures.ts`), swap `map`,
   `normalMap` and `roughnessMap` in place with no React re-render, and are freed on cleanup.
3. Tier mapping reuses `resolutionForTextureScale()`: Low loads nothing (flat-lit basic materials),
   Medium loads 1K, High and Ultra load 2K. A failed load keeps the procedural look.
4. Two CC0 Poly Haven materials: `marble_01` (Rob Tuytel) and `oak_wood_planks` (Dimitrios Savva).
   `scripts/prepare-mall-photoreal-assets.py` reproduces the 14 WebP files in
   `apps/web/public/assets/textures/mall/` (1,572,256 B) and writes
   `docs/reviews/TASK-044/asset-provenance.json`. Albedo keeps the photographed colour.
5. `assetManifest.ts` registers both materials with 2K, 1K and 512 variants;
   `scripts/verify-assets.mjs` budgets are 30,408,704 B absolute, 29,884,416 B effective, 13 MiB net,
   120 files and a 2 MiB `mall` group cap. `THIRD_PARTY_NOTICES.md` lists sources and hashes.
6. First floor additions live in `packages/game-config/src/worlds/mall1.ts` and are shared with the
   server: three more lounges, seven more tree planters, a garden bed and a terrace bed, bay and wall
   planters, four market kiosk islands, five runner rugs, four lamp posts and two totems. The escalator
   approach stays clear and every seat remains reachable (`mallSeating.test.ts`).

## 5. Verification

- `mallPhotoTextures.test.ts` (Low loads nothing, Medium and 2K URLs and colour spaces, failure keeps
  procedural, late loads freed), the new manifest ladder test and the `mall1 density (TASK-044)` tests.
- `pnpm check` and `node scripts/verify-assets.mjs`.
- High captures of both floors show photographic floors, the denser first floor and no new console errors.
- Medium FPS: see the task record for what was measured.

## 6. Limits

- Only floors are photographic. Walls, ceilings and furniture fabrics stay procedural.
- Characters stay stylized.
- Intel iGPU High and Ultra already ran below 30 FPS before this task.

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** the mall now loads photographic floor textures by tier, the asset budget changed and the first floor layout grew.
- **Game Codex:** `docs/game/world.md`, `docs/game/art-bible.md` — update
- **Engineering Manual:** `docs/technical/assets-licensing.md`, `testing.md`, `rendering-performance.md` — update
- **ADRs:** none — no stack, cost or security-model change
- **Templates/governance:** none
