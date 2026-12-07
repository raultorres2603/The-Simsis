# Task: TASK-010 — Smooth Object Animation Transitions

## Summary

Fix two animation transition bugs when interacting with objects:

1. Character teleports onto bench and collides with it during sit-down animation
2. Character teleports away from bench before stand-up animation completes

## Status

approved

## Goal

Implement smooth position interpolation during sit-down and stand-up animations using transition states, easing functions, and animation-driven motion. Eliminate teleportation and visual collisions.

## Scope

### In Scope

- Add transition states (`sitting-down`, `standing-up`) to the action state machine
- Implement position interpolation with ease-in-out cubic easing
- Query animation clip durations and use them for transition timing
- Handle interruptions gracefully (cancel sit-down, queue stand-up movement)
- Add tests for transition states, interpolation, and easing
- Update documentation

### Out of Scope

- Changes to animation clips themselves
- Changes to bench/seat positioning
- New action types or interaction patterns

## Constraints

- Must use existing Mixamo animation clips (no new animations)
- Must maintain server-authoritative validation
- Must not break existing action system (Wave, Talk, etc.)
- Must handle edge cases (interruptions, rapid inputs)
- Must pass all existing tests plus new transition tests

## Dependencies

- TASK-009 (Interaction System) — must be completed first
- Animation clips from TASK-009 (SitDown, StandUp)

## Spec

See [`docs/specs/TASK-010-smooth-object-animations.md`](../specs/TASK-010-smooth-object-animations.md)

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-010-smooth-object-animations.md` §14
- Docs updated/verified: `docs/game/characters.md`, `docs/game/controls.md`,
  `docs/technical/architecture.md`, `docs/technical/testing.md`, `docs/game/roadmap.md`,
  `docs/reviews/TASK-010/evidence.md` (with screenshots)
- Evidence: `npx pnpm docs:check` OK (73 docs, 586 internal links, 0 warnings)
- Reviewer result: approved

## Implementation

Implemented on 2026-12-07. Summary:

- Pure transition state machine now carries start/end position and rotation, startedAt, durationMs,
  progress, and optional pending movement. The reducer receives `now` and uses the clamped
  animation clock so position and clip stay synchronized at low FPS.
- New `apps/web/src/game/transitions.ts` with ease-in-out cubic, vector/rotation interpolation and
  shared transition types.
- `CharacterActionOverlay` samples the transition and emits positions/rotation/seated offset/
  completion. Sit duration 2.9 s, stand duration 2.4 s, derived from the source Hip motion.
- Seated hip Y offset uses the Hips bone against `BENCH_SEAT_HEIGHT` + clearance, fixing the
  floating/inside-bench result.
- Movement during sit-down cancels at the interpolated position and walks; movement during stand-up
  is queued and applied only on completion. Clicking another object while seated stands and ignores
  the new action.
- Remote avatars interpolate from the `player-action` sit/stand broadcasts; the seated collision
  circle stays at the seat centre for server parity.
- Browser probe samples the local runtime: max step 0.266 sit / 0.333 stand / 0.048 mobile, final
  position within 0.05 of the seat, no walking before stand completes.
- Evidence: `docs/reviews/TASK-010/evidence.md` with 8 screenshots.

## Verification

- `npx pnpm format` — exit 0
- `npx pnpm check` — exit 0 (format, docs, lint, typecheck, tests, build)
- `npx pnpm docs:check` — OK (73 docs, 586 internal links, 0 warnings)
- `node scripts/verify-assets.mjs` — 20 files, 11.57 MiB, all checks passed
- `podman compose up --build -d` — exit 0, services healthy
- `podman compose --profile test run --rm smoke` — exit 0, all probes passed
- `npx pnpm check:browser --out docs/reviews/TASK-010` — exit 0
- Tests: game-config 63, validation 21, web 138 — 222 total

## Review

**APPROVED** — independent review 2026-12-07 (Reviewer model `opencode-go/qwen3.7-plus#high`).
No Critical, High, or Medium findings. All acceptance criteria verified against the actual diff and
re-run gates. The duplicate `## Verification` header and this note were the only Low-severity items.
