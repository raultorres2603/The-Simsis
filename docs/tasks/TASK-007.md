# TASK-007 — Click-to-move and control preference

## Status

approved — independent review 2026-12-06. All 33 AC pass. Medium finding (missing RUN_SPEED/running tests) resolved; 135 tests total (web 92, game-config 26, validation 17).

## Goal

Replace the current WASD-only control with a user-selectable input mode that defaults to **click/tap-to-move** (like The Sims), with an optional double-click to run. Keep WASD available. Persist the choice in `the-simsis-preferences` so the user never has to choose again. No login or registration is required — this is a purely client-side preference plus a small server-authority extension to permit running.

## Scope

- A new `ControlMode = 'click' | 'keyboard'` preference, default `click`, persisted and validated through `useGameStore`'s existing persist/merge contract.
- A Settings panel control (alongside the graphics block) with clear labels and 44 px accessible targets; both locales.
- Click/tap on the 3D canvas converts screen coordinates to the plaza ground via orthographic unproject, sets a movement target, and clears any active WASD input. A second quick click (double-click) flags the movement as a run.
- WASD continues to work when the mode is `keyboard`; in `click` mode WASD input is ignored but not broken.
- The server accepts a new additive `running?: boolean` on `move` (or equivalent) and a new `RUN_SPEED` constant; existing rate limits and 8 KiB cap remain. `PROTOCOL_VERSION` stays `1` (additive message); document the reasoning.
- Server validates step length against `PLAYER_SPEED` when not running and `RUN_SPEED` when running, keeping full authority over positions.
- Pathfinding and collision avoidance are out of scope (TASK-008).
- No new dependencies, no new dependencies, no stack change, no paid service.

## Out of scope

- Pathfinding / collision-avoidance (TASK-008).
- Mobile touch gestures beyond a basic tap.
- Accounts, login, or cross-device persistence.
- Emotes, camera control, or HUD redesign beyond the Settings entry.

## Constraints

- Zero cost, no payment card, no paid service or trial.
- Server authority: the browser never dictates authoritative positions.
- English project artifacts; Spanish-first player copy through `@the-simsis/game-config` i18n.
- No per-frame React state for world positions.
- `PROTOCOL_VERSION` stays `1` unless the Specifier documents why a bump is required.

## Dependencies

TASK-003 approved (character runtime). TASK-004 documentation governance approved. TASK-008 pathfinding is independent but its grid should align with the colliders and bounds defined here.

## Spec

- `docs/specs/TASK-007-click-to-move.md` — READY, 13 acceptance criteria, pure screen-to-world helper, additive protocol extension, server-authority validation.

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-007-click-to-move.md` §14
- Docs updated/verified: pending Specifier; expected `docs/game/controls.md`, `docs/game/hud.md`, `docs/game/systems.md`, `docs/technical/networking.md`, `docs/technical/architecture.md`, `docs/technical/rendering-performance.md`, `docs/technical/testing.md`, `docs/reviews/TASK-007/evidence.md`; `docs/tasks/TASK-007.md` is Orchestrator-owned.
- Evidence: pending `npx pnpm docs:check` and full gate.
- Reviewer result: pending

## Implementation

Pending spec approval.

## Review

**APPROVED** 2026-12-06. All 33 AC pass. Medium finding (missing RUN_SPEED/running tests) resolved with 6 new tests. Low findings: HUD hint not dynamically updated per mode (cosmetic, spec allows), `lastRunningSent` ref vestigial (dead code, no functional impact).

**Post-review fix (2026-12-06, reported by the user "not going where I click"):** two defects in
`screenToWorld`:

1. **Orthographic ray construction (primary).** The function traced the pixel ray from
   `camera.position` through the near-plane point, which is perspective-camera math. Orthographic
   rays are parallel, so every off-center click landed compressed toward the screen center. It now
   unprojects the near (-1) and far (+1) clip points and intersects that parallel ray with y = 0.
2. **Wrong normalization size.** It divided by `canvas.width/height`, the drawing-buffer size scaled
   by `devicePixelRatio`, while clicks are CSS pixels. It now takes client coordinates and the
   canvas element, and measures the CSS rect through `getBoundingClientRect()` itself so callers
   cannot pass the buffer size.

Tests were extended with an off-center pixel round-trip (the case that fails with the perspective
ray), a DPR-2 regression (stub exposing a 2x buffer and a 1x CSS rect), and a page-offset case;
`clickToMove.test.ts` now has 12 tests. Headless Chromium at `deviceScaleFactor: 2` verified a
right-quarter click round-trips to the clicked pixel exactly (dx = 0.000) and the avatar walked to
within 0.26 world units of the clicked point with `clickTarget` cleared on arrival.
`localPlayerRuntime.activePath` is now populated on the initial path and cleared at every cancel
site so the `?debugPath=1` overlay shows the active route. Full gate: 153 tests (web 95,
game-config 41, validation 17).

## Verification

- `npx pnpm --filter @the-simsis/game-config exec vitest run src/gameplay.test.ts` — 13 tests pass (was 11, +2 for RUN_SPEED clamp and sanity check)
- `npx pnpm --filter @the-simsis/validation exec vitest run src/index.test.ts` — 17 tests pass (was 13, +4 for running flag variants)
- `npx pnpm --filter @the-simsis/web exec vitest run src/game/systems/clickToMove.test.ts` — 9 tests pass
- `npx pnpm --filter @the-simsis/web test` — 92 tests pass (web suite)
- `npx pnpm --filter @the-simsis/web typecheck` — exit 0
- `npx pnpm --filter @the-simsis/web build` — exit 0
- `npx pnpm lint` — exit 0
- `npx pnpm docs:check` — exit 0 (66 docs, 522 internal links)
- `npx pnpm format:check` — exit 0
- `npx pnpm check` — exit 0 (full gate, 135 tests total)
- `node scripts/verify-assets.mjs` — 15 files, 10.46 MiB, all checks passed

## Open questions / blockers

None blocking. The user explicitly stated that no account/login is required for these features; persistence stays local.
