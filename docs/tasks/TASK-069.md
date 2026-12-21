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

### Final verification run (forced, no turbo cache)

`typecheck`, `test` and `build` were re-run with `turbo --force`. Typecheck, build, web (854), game-server
(82) and validation (29) passed. `worlds.test.ts › keeps pathfinding p95 under 5 ms` failed once while the
packages ran in parallel and once earlier in the session. It is load sensitive and not caused by this change:
isolated, the p95 on `main` (150 colliders) is 2.67 to 2.82 ms and on this branch (159 colliders) 2.78 to
2.89 ms, and with all 32 cores busy the same test fails on unmodified `main` too (5.3, 9.5 and 15.1 ms) as
well as on the branch (5.0, 10.6 and 8.5 ms). On a quiet machine the game-config suite passed forced
(18 files, 213 tests). The test is unchanged; it is flaky under CPU contention on any checkout.

## Review and limitations

Self-review only. No independent review ran. Only an Intel iGPU was measured. Shop draw calls grow by about 30 (see the evidence file); they were counted from the geometry builder, not in the running game. Party walls stay undrawn; the
mirrors are stylized pale panels; shop floor overlays get no planar reflection. Container smoke and a
two-tab room check were not run: the change adds colliders but no network or container change.

## Documentation impact

Required: yes. Updated `docs/game/world.md`, `docs/game/art-bible.md`,
`docs/technical/rendering-performance.md`, `docs/technical/testing.md`, this record and the spec.
