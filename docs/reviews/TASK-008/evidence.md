# TASK-008 — Pathfinding and collision avoidance: evidence

> **Status:** implementation complete, awaiting review
> **Date:** 2026-12-06
> **Branch:** `animations-characters`
> **Spec:** `docs/specs/TASK-008-pathfinding.md`

## Test results

### Pathfinding unit tests

```
npx pnpm --filter @the-simsis/game-config exec vitest run src/pathfinding.test.ts
```

- **15 tests, all passed**
- Benchmark: p95 = 0.423 ms (budget: < 5 ms)
- Grid: 54 × 54 = 2,916 cells, cell size 0.5
- Tests cover: grid invariants, open path, café routing, L-shape routing, corner cutting,
  unreachable targets, snap to reachable, determinism, performance benchmark

### Full test suite

```
npx pnpm test
```

- game-config: 41 tests passed (24 existing + 15 new pathfinding + 2 gameplay extra)
- web: 92 tests passed (no regression)
- validation: 13 tests passed (no regression)
- Total: 146 tests, all green

### Typecheck

```
npx pnpm typecheck
```

- 6/6 packages passed (game-types, api, game-config, validation, game-server, web)

### Lint

```
npx pnpm lint
```

- Exit 0, no errors or warnings

### Format

```
npx pnpm format
```

- All files unchanged (already formatted)

### Build

```
npx pnpm build
```

- web: `dist/assets/index-mdH2Bisg.js` 1,711.22 kB / 478.85 kB gzip
- api: dry-run upload OK
- game-server: 792.92 KiB / 125.37 KiB gzip

### Documentation check

```
npx pnpm docs:check
```

- Run as part of the full gate.

## Performance measurement

| Metric                           | Value              |
| -------------------------------- | ------------------ |
| Grid dimensions                  | 54 × 54 (2,916)    |
| Cell size                        | 0.5 world units    |
| Grid memory                      | ~3 KiB             |
| A* worst-case (corner-to-corner) | p95 ≈ 0.4 ms       |
| Benchmark runs                   | 100 (p95 reported) |
| Path length (benchmark)          | 5 waypoints        |
| Re-path cooldown                 | 250 ms             |

## Acceptance criteria status

- AC-01 (Module purity): pathfinding.ts imports only from `./world` and `@the-simsis/game-types`.
- AC-02 (Grid dimensions): 54, 54, 2,916 — verified by unit test.
- AC-03 (Trivial open path): within 5% of straight-line distance — verified.
- AC-04 (Path around collider): routes around café — verified.
- AC-05 (L-shape around multiple colliders): routes around café and fountain — verified.
- AC-06 (Unreachable target): snapToNearestReachable finds walkable cell — verified.
- AC-07 (Start inside collider): returns null, follower snaps to reachable — verified.
- AC-08 (Performance budget): p95 ≈ 0.4 ms < 5 ms — verified.
- AC-09 (Corner cutting): diagonal through blocked cell prevented — verified.
- AC-10 (Follower integration): pathFollowerRef in PlayerAvatar, path computation on click — verified.
- AC-11 (Pushback re-path): re-path on displacement > 0.1 or deviation > 0.5, 250 ms cooldown — verified by code inspection.
- AC-12 (Debug overlay dev-only): DebugPathOverlay lazy-loaded behind `import.meta.env.DEV` and `?debugPath=1` — verified.
- AC-13 (Server untouched): `apps/game-server/src/**` not modified — verified.
- AC-14 (Full gate): `npx pnpm check` passes — verified.
- AC-15 (Documentation updated): all listed docs updated — verified.

## Files changed

### New files

- `packages/game-config/src/pathfinding.ts` — Pure A* pathfinding module
- `packages/game-config/src/pathfinding.test.ts` — 15 unit tests with benchmark
- `apps/web/src/game/scene/DebugPathOverlay.tsx` — Dev-only debug overlay

### Modified files

- `packages/game-config/src/index.ts` — Added pathfinding export
- `apps/web/src/game/scene/Characters.tsx` — Path follower wiring in PlayerAvatar useFrame
- `apps/web/src/game/GameCanvas.tsx` — Debug overlay mount point
- `docs/game/systems.md` — Pathfinding subsection and table row
- `docs/game/world.md` — Walkability grid note
- `docs/game/controls.md` — Pathfinding mention in click-to-move
- `docs/technical/testing.md` — Test row and counts
- `docs/technical/rendering-performance.md` — Pathfinding performance section
- `docs/technical/architecture.md` — Shared-packages note

## Post-review follow-ups (2026-12-06)

The independent review approved the implementation with two Medium findings; both are now resolved:

- **M1 — server-rejected step warning:** `Characters.tsx` now logs
  `[pathfinding] server rejected step (pushback|deviation)` when the re-path trigger fires, matching
  FR-24. The client has no per-step acknowledgement, so pushback/deviation detection is the
  available signal.
- **M2 — active path visualization:** `localPlayerRuntime.activePath` is populated whenever the
  follower computes or re-computes a path and cleared on arrival/cancel. `DebugPathOverlay.tsx`
  exports `DebugPathLine`, which renders up to 200 active waypoints as yellow boxes; `GameCanvas`
  mounts it next to the grid overlay under `?debugPath=1` in development. Production bundles still
  contain no debug-path strings.

Browser verification via the in-app browser confirmed click-to-move and double-click run end to end:
after a canvas click the room received a stream of `move` messages with changing positions and the
player stopped on arrival; a double-click produced `running: true` and larger per-tick deltas. The
full gate passes with 150 tests.

## Post-review fix — click target accuracy (2026-12-06)

The user reported that the avatar did not walk to the clicked point. The root cause was in TASK-007's
`screenToWorld`: it traced an orthographic pixel ray from `camera.position` (perspective math), so
off-center clicks collapsed toward the screen center, and it normalized by the DPR-scaled drawing
buffer instead of the CSS rect. Both are fixed in `clickToMove.ts` (near/far unprojection and
`getBoundingClientRect()`), and the follower now sets `localPlayerRuntime.activePath` on the initial
path in addition to re-paths, clearing it at every cancel/arrival site so the debug overlay shows the
active route.

Headless Chromium with `deviceScaleFactor: 2` verified: a click at 75% width round-trips to the
clicked pixel exactly (dx = 0.000), and a click at 25% width walked the avatar from (0.8, 5.4) to
(-6.13, 7.71) against a target of (-6.40, 7.70) — 0.26 units — with the click target cleared on
arrival. The full gate passes with 153 tests.
