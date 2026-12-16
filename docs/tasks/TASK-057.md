# TASK-057 — Character Animation Variants and Smoother Locomotion

## Status

in-review

## Goal

Characters vary how they stand, talk, sit, sleep, eat and wave, and start, stop and turn without
snapping. Spec: [TASK-057 spec](../specs/TASK-057-character-animation-variants.md).

## Scope

- Data-driven variant sets with a deterministic scheduler.
- Posture offsets for sitting and sleeping; CC0 Mesh2Motion clips for idle, talking and waving.
- Seated eating built from the sitting and eat clips.
- Acceleration, braking, gait cadence and body lean; remote running speed.

## Out of scope

New gameplay actions, clap and cheer, authored start/stop/turn clips, foot IK.

## Constraints

- Zero cost, no payment card, no paid service or trial.
- No protocol change, no new dependency, no runtime call to Mesh2Motion.

## Dependencies

None. TASK-056 (navigation) is separate and independently testable.

## Spec

- `docs/specs/TASK-057-character-animation-variants.md` — acceptance criteria B1 to B8.

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-057-character-animation-variants.md` §14
- Docs updated/verified: `docs/technical/character-animation.md`, `docs/game/characters.md`,
  `docs/technical/mesh2motion-workflow.md`, `docs/technical/assets-licensing.md`,
  `docs/technical/README.md`, `THIRD_PARTY_NOTICES.md`, this record, the spec.
- Evidence: see Verification.
- Reviewer result: APPROVED

## Implementation

One agent wrote the spec and the code (no separate Orchestrator or Specifier agents exist here); a
fresh-context agent reviews.

Problems found in the running game and fixed:

| Problem                                                          | Cause                                                                             | Fix                                   |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------- |
| Arms crossed in idle, talking and wave                           | Mixamo and Mesh2Motion clips rotate different nodes of one joint, so both applied | Match tracks by joint                 |
| The eating hand never reached the mouth (present since TASK-055) | The `Consume` clip sticks the arm out sideways on these rigs                      | `eat.glb` now holds `Consume_Item`    |
| A leg in the air in the curled sleeping posture                  | Untuned bone offsets                                                              | New offsets and a test on both models |
| A remote runner could drop back to walking for a moment          | Late position messages at low frame rates pulled the speed estimate below the cut | Slower smoothing and a test           |

## Review

Independent fresh-context review (2026-12-16): APPROVED. The reviewer did not run the full check, the
browser or the frame-rate benchmark. The remote gait smoothing change and the container smoke test
fix came later; a second review of both: APPROVED.

## Verification

In-game check in the local stack (2026-12-16, one player, local browser, Remy unless noted):

- Standing variants look natural on Remy and Kate; seated postures and gestures cycle.
- Eating standing and seated brings the hand to the mouth (seated checked on Remy and Kate).
- Talking standing and seated, and both waves, play. The greeting stays at chest height.
- Walk, run, walk, idle switch correctly; the body leans forward on start and back on stop.
- Sleeping on the back, on the side and curled (curled checked on Remy and Kate after the fix).
- A second player saw sitting down, sitting, walking, idle and idle variants as they happened.
- Phone-sized viewport (390 by 844): the game loads and a tap walks the character.
- Not confirmed live: a remote runner showing the run clip. The observing tab froze for up to a
  second at a time and showed walking. A test with messages up to 100 ms late keeps a runner running
  (20, 30, 60 fps) and a walker walking (20, 60 fps).
- Container smoke test: passed.
- Not checked: the low graphics tier.

Frame rate, production builds, `scripts/benchmark-fps.mjs --tier medium --dpr 1 --map plaza
--no-blur --sample-seconds 30`, headless Chromium on an Intel Raptor Lake-S integrated GPU, two
alternating runs each:

| Build          | Average FPS | Frame time p50 (ms) | Frame time p95 (ms) |
| -------------- | ----------- | ------------------- | ------------------- |
| `main` fb1d138 | 30.7 / 33.5 | 29.5 / 28.3         | 53.9 / 43.1         |
| Feature branch | 33.9 / 34.0 | 27.9 / 27.7         | 42.0 / 41.2         |

No regression. A game was running on the same computer during these runs, so the absolute numbers
say nothing about the 60 FPS target. Only the side-by-side comparison is meaningful.
The plaza scene does not include lying or seated characters, so their cost was not measured alone.

## Open questions / blockers

- None.
