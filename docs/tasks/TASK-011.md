# TASK-011: Remote emote visibility and natural object action motion

## Status

implementing

## Release plan

User decision 2026-12-07: the existing `animations-characters` branch predates the branch-per-feature
policy (20 commits ahead of `main`, with TASK-005–008 bundled in `d2efcc7`). It ships as **one pull
request** to `main` once TASK-011's independent review returns APPROVED, covering TASK-003 through
TASK-012 as a batch, using `.github/PULL_REQUEST_TEMPLATE.md` (Summary / Added / Changed / Removed /
Verification / Documentation / Review outcome). From TASK-012 onward every feature gets its own branch
cut from `main` after that merge.

## Goal

Fix two user-reported defects in the interaction system and make object actions extensible by
configuration:

1. A Wave performed by another player is not visible in a second tab, even though the receiving
   client stores the emote.
2. Sit-down and stand-up read as "flying" because the position interpolates across the full
   approach-to-seat distance for the whole animation. The user wants: walk normally to the bench,
   then play the sit animation in place; on stand-up, finish the animation, then walk/run.

## Scope

- Root-cause and fix the remote Wave rendering path.
- Replace the full-duration position lerp with animation-phase position windows.
- Make sit/stand/other object actions declarative so new furniture reuses the same flow.
- Committed two-tab regression coverage for remote emotes and for object action motion.

## Out of scope

- New animations, new furniture models, new action types beyond sit/stand/talk/wave.
- Protocol version changes, server authority changes, player-vs-player collision for walking players.

## Constraints

- Server authority: the room stays the source of positions, seating and room state.
- Protocol remains v1 additive; no new message types unless unavoidable.
- No new dependencies; zero cost.
- No per-frame React state for world positions; refs/runtimes only.
- i18n for all user-facing copy; English artifacts.
- Section 14 (Documentation impact) must be complete before handoff.

## Dependencies

TASK-006 (networked Wave), TASK-009 (interaction system), TASK-010 (smooth transitions) — all
approved and committed on `animations-characters`.

## Spec

`docs/specs/TASK-011-remote-emotes-and-action-motion.md` — READY. 42 FRs, 22 acceptance criteria,
12 test scenarios, 8 risks, no open questions.

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-011-remote-emotes-and-action-motion.md` §14
- Docs to update: `docs/game/controls.md`, `systems.md`, `characters.md`, `hud.md`, `world.md`,
  `roadmap.md`; `docs/technical/architecture.md`, `networking.md`, `testing.md`,
  `rendering-performance.md`; `docs/technical/assets-licensing.md` verify-unchanged;
  `docs/reviews/TASK-011/evidence.md` create
- Docs updated/verified: pending implementation
- Evidence: spec gate passed — `npx pnpm docs:check` OK (75 docs, 588 internal links, 0 warnings)
- Reviewer result: pending

## Root causes (from the spec, verified against code)

1. Remote emote/talk triggers that arrive while the renderer commits are initialized as already
   consumed: `lastEmoteRevision` starts at `emote?.revision ?? 0` and the action machine at
   `action?.revision ?? 0`, so a Wave/Talk seen during mount never starts. This is the primary cause.
2. Wave suppression consumes the revision instead of deferring it, so a wave seen while sit/stand/talk
   owns the body cannot start when the overlay releases.
3. LOD/asset readiness has no freshness lifetime, so old waves can replay late instead of expiring.
4. Sit/stand read as flying because position eases across the whole approach-to-seat distance for the
   full clip duration. The fix uses source-clip-aligned settle windows: arrive, hold in place, settle
   only during the descent/rise phase, and queue walking until stand-up completes.

## Extensibility

New furniture becomes data: a declarable action/interactable profile (clips, durations, approach rule,
seat offsets, settle windows, collision exemption, network ids) plus a "How to add a new interactable"
checklist. No per-object code in `Characters.tsx`, the overlay, or `PlazaRoom.ts`.

## Implementation

Pending.

## Review

Pending.

## Verification

Pending.

## Open questions / blockers

- Exact root cause of the remote Wave rendering failure (store receives the emote; the overlay does
  not animate). The Specifier must inspect the code paths in
  `apps/web/src/game/scene/CharacterModel.tsx`, `Characters.tsx`,
  `apps/web/src/state/useRoomStore.ts` and `apps/web/src/net/roomClient.ts`.
- Whether the same defect affects remote `talk` overlays and speech bubbles.
