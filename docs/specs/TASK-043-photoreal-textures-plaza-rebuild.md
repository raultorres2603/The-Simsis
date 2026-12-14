# TASK-043 — Photoreal Texture Tiers and La Plaza Rebuild

## 1. Title and task ID

- **Title:** TASK-043 — Photoreal Texture Tiers and La Plaza Rebuild
- **Task ID:** TASK-043
- **Spec path:** `docs/specs/TASK-043-photoreal-textures-plaza-rebuild.md`
- **Status:** implemented on branch `feature/task-042-mall-atrium-redesign`, uncommitted, not merged, not deployed.
- **Dependencies:** TASK-016/017 (photographic materials), TASK-042 (mall and first plaza pass).

## 2. Context

The owner wants the game to look photorealistic, with texture sizes that follow the quality presets,
the art instructions and skills updated to match, and La Plaza rebuilt to match a supplied isometric
reference (tiered fountain, café with red and white awning, four-storey MARKET building, tiled-roof
cottages with picket fences and hedges, bus stop, fenced playground, flower beds, notice board,
L-shaped road with crosswalks). People in reference images are online users and are never added.

## 3. Goal

1. `textureScale` of each graphics tier selects the texture file size (Low `512`, Medium `1k`,
   High and Ultra `2k`) and mall procedural textures, sign canvases and anisotropy follow it.
2. The plaza reads like the reference without changing where players can walk.

## 4. Requirements

1. `resolutionForTextureScale()` maps 0.5 to `512`, 1.0 to `1k` and 2.0 to `2k`;
   `selectTextureVariant()` falls back to the largest shipped size, so materials without a 2K file keep working.
2. Only six CC0 Poly Haven materials ship a 2K albedo (road, pavement, facade, buildingStucco, bark,
   grass), reproducible with `scripts/prepare-photoreal-2k-assets.py`. No KTX2 and no 4K.
3. `scripts/verify-assets.mjs` budgets were raised (28,311,552 / 27,787,264 / 11 MiB net, 106 files) and
   `THIRD_PARTY_NOTICES.md` plus `docs/reviews/TASK-043/asset-provenance.json` record the new files.
4. Art instructions (`AGENTS.md`, `README.md`, `docs/art-direction.md`, `docs/game/art-bible.md`,
   `docs/technical/assets-licensing.md`, `testing.md`, `rendering-performance.md`, `docs/game/world.md`)
   describe the tiered texture sizes.
5. Plaza layout: collider set, `WORLD_BOUNDS`, benches, fountain and the frozen walkability fixture are
   unchanged. New geometry is visual only and sits on or beyond the walkable edge.
6. New plaza visuals: paved square with curb and road sidewalks, four-storey Residence with a lit
   "MERCADO" / "MARKET" fascia (`plaza.sign.market`), striped awnings and produce crates; house rotated to face
   the plaza; white picket fences and clipped hedge rows (`PlazaEdge`); walkable lawn patches with
   flowers; notice board; west and north rows of detailed cottages; crosswalks; bus shelter at the
   south road edge; playground slide tower and picket enclosure.
7. `PlazaProbe` mirrors `PlazaScene` (including `PlazaEdge`) and accepts `cx`/`cz` for close-ups.
8. No people are added. No new moving cars (the four `TRAFFIC_DEFINITIONS` stay locked).

## 5. Verification

- Unit tests for the tier mapping, manifest variants and the settings tiers pass.
- `pnpm check` and `node scripts/verify-assets.mjs` pass.
- Plaza captures at High show the new layout; the plaza capture has no new console errors.
- Medium FPS gate from `rendering-performance.md` (see the task record for what was measured).

## 6. Limits

- Characters stay stylized: no CC0 photoreal rigged humans exist, so they are not photoreal.
- ShareTextures materials (roof, wood, metal, masonry, sand, garden) keep their shipped size.
- Decorative houses are procedural boxes with trim, not unique models.
- Intel iGPU High and Ultra already ran below 30 FPS before this task; they are not a gate.

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** texture sizes now follow the quality tier, the asset budget changed and the plaza layout and look changed.
- **Game Codex:** `docs/game/world.md`, `art-bible.md`, `docs/art-direction.md` — update
- **Engineering Manual:** `docs/technical/assets-licensing.md`, `testing.md`, `rendering-performance.md` — update
- **ADRs:** none — no stack, cost or security-model change
- **Templates/governance:** `AGENTS.md`, `README.md` — art-instruction wording updated
