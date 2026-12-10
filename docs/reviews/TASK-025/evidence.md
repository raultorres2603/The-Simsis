# TASK-025 evidence — broadleaf near LOD back to procedural leaf cards

> **Status:** implemented — awaiting review
> **Branch:** `fix/paddock-procedural-interim` (worktree
> `/var/home/raultorraco/.local/share/opencode/worktree/4b30af/simsis-hotfix`)
> **Base:** `main` @ `6a1991e` (record commit `9b5d22c`)
> **Spec:** [`docs/tasks/TASK-025.md`](../../tasks/TASK-025.md) (the task record is the spec)

## What changed

- `apps/web/src/game/scene/glbModels.ts`: `TREE_MODEL_MAP` now contains only `cherry-west` and
  `south-center`. Every broadleaf key resolves to `null`, so `Foliage` never hides its procedural
  trunk/branch/core/card instances for a broadleaf placement. The `paddockTree` source bounds, fit,
  palette roles, and instance capacities remain authored for TASK-024.
- `apps/web/src/game/scene/GLBFoliage.tsx`: `MODEL_PATHS`/`MODELS` mount only `cherryBlossom` and
  `shrubClump`. The paddock `StagedGLB` is no longer mounted, so `paddock-tree.glb` is never
  requested. LOD thresholds, hysteresis, 4 Hz cadence, cherry/shrub/prop behavior, assets, manifest,
  notices, and verifier inventory are unchanged.
- `apps/web/src/game/scene/glbModels.test.ts`: fixtures now pin two cherry GLB near trees on
  Medium/High/Ultra, zero on Low, broadleaf near = procedural at every tier, and no GLB height for
  broadleaf; cherry §4.4 heights are unchanged.
- Docs: interim note in `docs/technical/rendering-performance.md`, asset-pipeline row in
  `docs/game/roadmap.md`, current-build broadleaf wording in `docs/game/world.md` and
  `docs/game/art-bible.md`. TASK-019 evidence/history was not rewritten.

## Commands and exact results

### Targeted unit tests

```sh
npx pnpm --filter @the-simsis/web exec vitest run \
  src/game/scene/glbModels.test.ts \
  src/game/scene/foliage.test.ts \
  src/game/loaders/assetManifest.test.ts
```

```txt
 Test Files  3 passed (3)
      Tests  53 passed (53)
```

### Asset inventory

```sh
node scripts/verify-assets.mjs
```

```txt
75 files, 16524878 bytes total (effective cap 20448154 B; absolute cap 24718396 B; net +271028 B of 4 MiB)
TASK-019 foliage 183208 B / cap 183208
TASK-019 props   87820 B / cap 87820
All checks passed.
```

The inventory is unchanged: the paddock asset stays in the tree, manifest, notices, and caps,
deliberately unused until TASK-024.

### Full quality gate

```sh
npx pnpm check
```

```txt
Tasks:    3 successful, 3 total   (web test: 25 files / 283 tests passed)
@the-simsis/web:build: ✓ built
```

`npx pnpm check` runs `format:check`, `docs:check`, `lint`, `typecheck`, `test`, and `build`; the run
exited successfully.

### Documentation check

```sh
npx pnpm docs:check
```

```txt
docs:check: OK (111 docs, 911 internal links, 27 external links skipped, 0 warnings)
```

### Frozen whole-frame counters

Method: fresh page per tier booted directly at that tier (`?debugFps=1`), 1440 × 900 CSS, DPR 1, HUD
hidden, clock frozen at 26.944444 s, snapshot read inside `requestAnimationFrame` after a completed
frame via `window.__simsisVisualFidelity.getSnapshot()`. The game-server container was stopped for
the capture so a stale/second guest avatar could not inflate the single-client baseline; the local
player, NPCs, and scene remained. (An earlier run with a leaked headless guest produced Medium
1,124,557 triangles, still a normal remote-avatar artifact, not this change.)

| Tier   | Calls |  Call cap | Triangles | Triangle cap | Geometries | Textures |
| ------ | ----: | --------: | --------: | -----------: | ---------: | -------: |
| Low    |   942 | 942 exact |   177,654 |       177654 |        627 |       71 |
| Medium | 1,293 |     1,649 | 1,013,447 |    1,028,193 |        568 |      138 |
| High   | 1,484 |     1,650 | 1,021,187 |    1,029,753 |        596 |      138 |
| Ultra  | 1,501 |     1,650 | 1,019,211 |    1,029,749 |        563 |      134 |

All four tiers are inside the TASK-019 hard caps and Low matches the exact procedural baseline.
Raw values: [`counter-snapshots.json`](./counter-snapshots.json).

### Medium 30-second FPS sanity capture

```sh
node scripts/benchmark-fps.mjs --url http://localhost:5173/ \
  --tier medium --dpr 1 --adapter auto --out docs/reviews/TASK-025/medium-fps.json
```

```txt
avgFps=46.6 p50Ms=20.6 p95Ms=27 maxMs=393.7
renderer=ANGLE (Intel, Mesa Intel(R) Graphics (RPL-S), OpenGL ES 3.2)
frames=1397 durationMs=30010
```

The harness uses the repository's zero-dependency CDP launcher (headless Chromium with
`--disable-background-timer-throttling`, `--disable-renderer-backgrounding`, and
`--disable-backgrounding-occluded-windows`) and reported the real Intel RPL-S GPU. This is a
one-tier sanity capture, not the full TASK-019 matched baseline/after matrix. Full report:
[`medium-fps.json`](./medium-fps.json).

### Network request log

Capture filter `/assets/models/` over a fresh High-tier page load. Zero paddock requests.

| Path                                             | Requests | Status |
| ------------------------------------------------ | -------: | ------ |
| `/assets/models/foliage/paddock-tree.glb`        |    **0** | —      |
| `/assets/models/foliage/cherry-tree-blossom.glb` |        1 | 200    |
| `/assets/models/foliage/shrub-clump.glb`         |        1 | 200    |
| Park props, benches, characters, animation GLBs  |       19 | 200    |

The single cherry source request serves both cherry placements (one parsed source, two instances).
Full log: [`network-models.json`](./network-models.json).

### Screenshots

- [`plaza-high-broadleaf-procedural.png`](./plaza-high-broadleaf-procedural.png) — 1440 × 900, High
  tier, HUD hidden, local player walked beside the `west-1` broadleaf tree. The seven broadleaf
  placements show leafy procedural canopies; the two cherry GLBs stay pink.
- [`broadleaf-closeup-high.png`](./broadleaf-closeup-high.png) — 340 × 340 1:1 crop of the same
  High-tier capture (no upscale) around the nearest broadleaf: green leaf cards and trunk, not the
  flat-facet paddock blob.

Captures were produced with headless Chromium using the repository benchmark flags (real Intel
RPL-S GPU, no background-tab throttling). The interactive `browse` Chrome window was occluded and
throttled to ~1 fps, so it was used for the network log and tier snapshots only; the two screenshots
come from the unthrottled CDP session.

### Container cold start and smoke

```sh
podman compose up --build -d
podman compose ps
curl -sS http://localhost:8787/health
curl -sS http://localhost:8788/health
podman compose --profile test run --rm smoke
podman compose down
```

```txt
podman compose up --build -d: images built; db healthy; migrate exited 0;
web/api/game-server healthy.
web root 200; api {"ok":true,"service":"the-simsis-api","version":"0.1.0"};
game-server {"ok":true,"service":"the-simsis-game-server"}.
smoke: welcome plaza:001; emote broadcast/rate-limit/unjoined/invalid OK;
sit/stand/occupancy/collision/action-rate checks OK; "Container smoke passed."
```

`podman compose down` (no `-v`) preserves the named database volume.

## Known limitations and deviations

- The close-up is a native-resolution crop of a 1440 × 900 High capture rather than a 1440 × 900
  zoomed frame: the orthographic follow camera keeps a near tree ~10 world units off-centre, so a
  full-frame 1440 × 900 shot shows the tree fully but at scene scale. The crop adds no scaling and is
  labelled as such.
- FPS is a single Medium 30 s sanity run on Intel RPL-S; it is not a replacement for the TASK-019
  four-tier matched matrix, which the record explicitly does not require for this restore.
- Counter numbers depend on room occupancy; the recorded baseline stops the game-server so only the
  local player and authored NPCs render.
