# TASK-003 Phase 3.2 — Scene Rebuild Evidence

Date: 2026-12-05
Scope: PBR ground, pavement, paths, HDRI lighting, enhanced buildings/fountain/playground, bench GLB,
flower beds, grass tufts, and camera/collider preservation.
Status: implemented; approved by independent review (2026-12-05).

## What changed

- `Ground.tsx`: 96 × 96 grass plane with the 1K Poly Haven grass PBR set, `#b4f0c4` tint, `32 × 32`
  repeat, and the procedural grass texture as the error/loading fallback. The 13.4-radius pavement
  circle, rings, spawn marker, and five path segments use procedural albedo/normal/roughness maps.
- `Lighting.tsx`: 1K Kiara 7 late-afternoon HDRI through `Environment`; environment intensity `0.6`
  on High/Ultra and `0.55` on Medium. Low disables the HDRI and keeps ambient `0.16` + hemisphere
  `0.32`; the `0.85` hemisphere fallback only appears inside the enabled-HDRI `AssetBoundary` while
  the map is loading or fails. Ambient `0.16`, hemisphere fill `0.32`, warm sun `2.25` at
  `[14, 22, 10]`, and cool fill `0.24` at `[-12, 10, -10]`. Shadow map size follows the graphics
  tier.
- `Cafe.tsx`, `Residence.tsx`, `House.tsx`, `Playground.tsx`: procedural plaster, stone, and shingle
  PBR material sets with env-map intensity, normal scale, tiling, and roughness maps.
- `Fountain.tsx`: PBR stone rings and a tiled animated water normal map.
- `StreetFurniture.tsx`: three `bench.glb` instances with a procedural bench fallback; four flower
  beds with 15 instanced flowers each; four lamp posts with tier-gated point lights.
- `Nature.tsx`: nine trees and seven bushes with layered canopies; 160 instanced grass tufts; three
  wild flower patches (18 + 16 + 18 flowers).
- `PlazaScene.tsx` composition and all world coordinates/colliders/camera/spawn are unchanged.

**Partial deviation, accepted:** AC-06 asks texture resolution to match the graphics setting. All
four tiers use the same 1K grass PBR set; only the procedural pavement resolution follows
`textureScale`. This deviation is accepted to keep the 15 MiB asset budget. The evidence does not
claim tier-matched grass resolution.

## Commands and results

| Command                                                                       | Result                                                                        |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `node scripts/verify-assets.mjs`                                              | All checks passed: 14 files, 10.35 MiB total (re-run 2026-12-05)              |
| `npx pnpm --filter @the-simsis/game-config exec vitest run src/world.test.ts` | 1 file, 3 tests passed (re-run 2026-12-05)                                    |
| `npx pnpm build`                                                              | 3/3 tasks passed; web, API, and game-server (implementation run)              |
| `npx pnpm check`                                                              | Exit 0 (implementation run; re-run during documentation finalization: exit 0) |
| `podman compose up --build -d`                                                | Exit 0; db, migrate, web, API, and game-server healthy (implementation run)   |
| `podman compose --profile test run --rm check`                                | Exit 0, uncached (implementation run)                                         |
| `podman compose --profile test run --rm smoke`                                | Passed: web, API, game-server, and `plaza:001` join (re-run 2026-12-05)       |
| `curl http://localhost:5173/`                                                 | HTTP 200 (re-run 2026-12-05)                                                  |
| `curl http://localhost:8787/health`                                           | HTTP 200 (re-run 2026-12-05)                                                  |
| `curl http://localhost:8788/health`                                           | HTTP 200 (re-run 2026-12-05)                                                  |
| `curl http://localhost:5173/assets/models/props/bench.glb`                    | HTTP 200 (re-run 2026-12-05)                                                  |
| `curl http://localhost:5173/assets/hdri/kiara_7_late-afternoon_1k.hdr`        | HTTP 200 (re-run 2026-12-05)                                                  |

The full host gate, the world tests, and the container smoke were green during implementation. This
evidence record does not replace the task record's final gate result.

## Screenshots

- [phase-3.2-scene-1440.png](phase-3.2-scene-1440.png) — 1440 × 900 desktop composition, showing
  the PBR grass/pavement, path, fountain, café, bench, flower, and character pass.
- [phase-3.2-scene-390.png](phase-3.2-scene-390.png) — 390 × 844 narrow-viewport capture showing the
  responsive HUD over the same scene.

These screenshots prove layout and composition only. They do not prove a frame rate.

## Collider and world preservation

`packages/game-config/src/world.ts` is unchanged. The world test covers the bounds, the fountain and
building blockers, and the café wall slide; it passed 3/3. The camera position/zoom, spawn marker, and
movement rules are unchanged. The new paths and flower beds are visual only and add no colliders.

## Known limitations

- Only the 1K HDRI ships. High/Ultra use it at the stronger `0.6` environment intensity; the 2K
  variant is not present.
- The environment remains largely procedural. The café, residence, house, playground, fountain,
  trees, and distant scene are PBR-enhanced geometry, not building/tree GLBs; the bench is the only
  non-character prop GLB.
- The tier config includes environment `lodDistances`, but no separate environment LOD consumer is
  wired yet. Fog and the existing distant scene provide the horizon treatment.
- The available browser captures use SwiftShader where a GPU path is unavailable; they are visual
  evidence, not target-hardware performance evidence.
- Independent review is pending. This record does not claim the visual upgrade is approved.
