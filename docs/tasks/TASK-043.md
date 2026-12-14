# TASK-043 — Photoreal Texture Tiers and La Plaza Rebuild

## Status

Implemented on branch `feature/task-042-mall-atrium-redesign`, uncommitted at the time of writing.
Not merged, not deployed. Spec:
[`docs/specs/TASK-043-photoreal-textures-plaza-rebuild.md`](../specs/TASK-043-photoreal-textures-plaza-rebuild.md).

## Goal

Make the game look as photorealistic as the free assets allow, scale texture sizes with the quality
preset, update the art instructions, and rebuild La Plaza to match the owner's isometric reference.

## Scope delivered

- Texture size follows the tier (`512` / `1k` / `2k`), six Poly Haven materials gained 2K files,
  mall procedural textures and sign canvases scale with `textureScale`, Ultra uses 16x anisotropy.
- Art docs and agent instructions updated (see the spec, requirement 4).
- Plaza: paved square, four-storey MARKET building, house facing the plaza, picket fences, hedges,
  lawns with flowers, notice board, cottage rows, crosswalks, relocated bus shelter, slide tower.
- `PlazaEdge.tsx` (new), `MarketFront.tsx` (new), `plaza.sign.market` i18n key (es and en).

## Decisions

- Colliders and the frozen walkability fixture were left alone, so gameplay is identical.
  Lawns are walkable, and the notice board sits at the south edge beyond `WORLD_BOUNDS`.
- No new traffic cars: `trafficGeometry.test.ts` locks the four definitions.
- The Residence lost its first-floor balcony because the slab hid the sign from the isometric camera.
- Dev server note: the `pnpm local:up` container copies source; use host Vite for visual checks.

## Not verified here

Medium FPS passed in a matched interleaved run against `HEAD` (after 33.7-34.1 FPS vs baseline 29.8-30.7; see
[`docs/reviews/TASK-043/benchmark-evidence.md`](../reviews/TASK-043/benchmark-evidence.md)). High/Ultra and discrete GPUs were not measured. No independent fresh-context review was run.
Frame rate on a discrete GPU; High/Ultra on the Intel iGPU were already under 30 FPS. Characters are
not photoreal. The pre-existing console error "synchronously unmount a root" appears in captures.

## Documentation impact

- Required: yes
- Docs updated: this record, the spec, `docs/game/world.md`, `docs/game/art-bible.md`,
  `docs/art-direction.md`, `docs/technical/assets-licensing.md`, `docs/technical/testing.md`,
  `docs/technical/rendering-performance.md`, `README.md`, `AGENTS.md`.
