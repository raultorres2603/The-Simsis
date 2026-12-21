# TASK-069 — A distinct identity for each ground-floor shop

## Scope

Give Kinetik, Stride Lab, Atelier Norte, Ola Street and Barbería Marea each a different floor plan, colour
story, floor, back wall and lighting, as specified in
[TASK-069](../specs/TASK-069-shop-identities.md). Counter, clerk, approach, exit, dialog and catalogue are
unchanged.

## What changed

- New shared floor plans (`packages/game-config/src/worlds/shopLayouts.ts`) feed the colliders and the
  rendered fit-out. `mall.ts` derives the shop colliders from them; the plinth constants are removed.
- `shopGeometry.ts` is rebuilt around the plans (12 piece kinds), `shopPalette.ts` holds the colours and
  floor treatments, `shopMaterials.ts` makes the tinted slot copies, `PartBuilder.group` places a piece
  from its own frame. The storefront header line and door tubes use the shop accent; signs use the palette.

## Evidence

See [the evidence file](../reviews/TASK-069/evidence.md) for the FPS runs, the screenshots and the visual
findings.

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm format:check`, `pnpm docs:check` and
  `node scripts/verify-assets.mjs`: see the pull request for the final results.
- New tests: `shopLayouts.test.ts` (9) and `shopIdentity.test.ts` (10 across qualities).

## Review and limitations

Self-review only. No independent review ran. Only an Intel iGPU was measured. Party walls stay undrawn; the
mirrors are stylized pale panels; shop floor overlays get no planar reflection. Container smoke and a
two-tab room check were not run: the change adds colliders but no network or container change.

## Documentation impact

Required: yes. Updated `docs/game/world.md`, `docs/game/art-bible.md`,
`docs/technical/rendering-performance.md`, `docs/technical/testing.md`, this record and the spec.
