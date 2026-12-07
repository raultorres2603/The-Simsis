# TASK-011: Remote emote visibility and natural object action motion

## Status

in-review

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

Implemented 2026-12-07, including the user's contact/collider amendment.

- **Remote rendering freshness:** revision 0 on mount, ref-only pending/start/expiry arbitration with a
  500 ms Wave window, Talk remaining-lifetime handling, deferred Talk during object transitions, stale
  actions never replay, NPCs excluded.
- **Contact-based motion:** approach replaced by a contact point = object front face + measured shin
  depth (0.34 from the seat centre). `MAX_SETTLE_DISTANCE` 2.5 → 0.35. Measured travel 0.350 (sit) and
  0.340 (stand); per-frame max step 0.024 / 0.021. Queued walk/run releases only after stand completes.
- **Measured colliders:** runtime Box3 per preset; two-circle facing-aware standing collider (0.22 torso
  half-width, 0.08 walking radius); seated blocking = 0.28 body circle + 0.56 forward leg reach with a
  0.18 leg circle. Oriented (OBB) bench footprint replaces the over-blocking AABB.
- **Declarative profiles:** `anchored` / `release` / `overlay` action kinds, per-object contact metadata,
  resolved anchors, keyed clip maps, generic occupancy in store/room, and a synthetic-chair fixture
  proving new furniture needs no per-object code.
- **Product-visible:** bench-2 seat 2 is unsittable (the flower bed blocks every adjacent contact within
  the bound) and fails with a typed error instead of gliding.

## Review

Pending independent review (Reviewer at `max` effort: server authority and collider semantics changed).

Review focus: bench-2 seat 2 becomes unsittable (product-visible seat-capacity change); the walking
collider uses the measured shin/contact depth rather than the full Box3 depth; one cold browser run
exceeded the 250 ms remote-Wave budget and failed rather than being relaxed.

## Verification

- `npx pnpm --filter @the-simsis/game-config test` — 7 files, 77 passed
- `npx pnpm --filter @the-simsis/validation test` — 1 file, 21 passed
- `npx pnpm --filter @the-simsis/web test` — 15 files, 163 passed
- `node scripts/verify-assets.mjs` — 20 files, 11.57 MiB, all checks passed
- `npx pnpm docs:check` — OK (78 docs, 604 internal links, 0 warnings); `format:check` clean
- `pnpm check` via corepack (`npx pnpm` hit an npm `ECOMPROMISED` cache error) — exit 0
- Production bundle grep — 0 matches for every `__simsis*` debug hook
- `podman compose --profile test run --rm smoke` — passed, including seated leg-area blocking and
  late-join contact/seat-centre authority
- `corepack pnpm check:browser --out docs/reviews/TASK-011` — passed: remote Wave 41 ms, remote Talk
  185 ms, sit travel 0.350, stand travel 0.340, post-stand run, mobile seated, leg blocking
- Evidence: `docs/reviews/TASK-011/evidence.md` + screenshots

## Open questions / blockers

- Resolved: the remote failure was mount-time revision consumption plus consume-instead-of-defer
  suppression; the same defect affected remote Talk and is fixed by the shared freshness rule.
- Needs a user decision: bench-2 seat 2 is now unsittable because the flower bed blocks every adjacent
  contact. Options: accept (3 usable bench-1/0 seats + 2 on bench-2), move the flower bed, or move the
  bench transform. Tracked for the batch PR notes.
- Needs a user decision: whether the walking collider should keep the measured shin depth (0.09) or use
  the full Box3 depth (≈0.19), which slightly increases torso overlap with low props.
