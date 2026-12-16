# TASK-057 — Character animation variants and smoother locomotion

## 1. Title and task ID

TASK-057: characters vary how they stand, talk, sit, sleep, eat and wave, and start, stop and turn
without snapping.

## 2. Context

Every semantic pose plays one fixed clip. Characters stand, sit and sleep identically and in step.
Walking starts and stops at full speed, the walk clip plays at its authored cadence (about 1.55
units/s) while the player moves at 3.4, and remote runners show the walk clip because their speed is
reported as the walking constant.

## 3. Goal

Visible, data-driven variety and movement that accelerates, brakes and banks, without new gameplay
actions, network messages or dependencies.

## 4. Functional requirements

- Variant sets are plain data in `packages/game-config` (`characterVariants.ts`): weights, cooldowns,
  jittered periods, one-shot or loop, optional clip and optional bone offsets.
- The schedule is a pure function of a per-character seed and the wall clock: never the same variant
  twice in a row, no two characters changing together.
- Idle: relaxed, arms folded, hand on hip, a one-shot shake, look left, look right.
- Talking standing and sitting: an extra gesture clip and a nod.
- Sitting: neutral, relaxed, lean forward, casual legs; secondary head and posture gestures.
- Sleeping: on back, on side, curled.
- Waving: the shipped wave or a greeting.
- Seated eating plays the eat motion instead of the drink sip.
- `eat.glb` holds Mesh2Motion `Consume_Item`, because the earlier `Consume` bite missed the mouth.
- Walking and running accelerate and brake, the gait clips follow the ground speed within limits,
  switching Walk and Run keeps the step phase, and the body leans with acceleration and turns.
- A missing or broken variant clip falls back to the base clip.

## 5. Non-functional requirements

No per-frame React or store updates, no allocation per frame beyond a schedule change, no new
dependency, no runtime call to Mesh2Motion. Variant clips load only for characters that can show
them. Server authority and the wire protocol are unchanged.

## 6. Out of scope

New gameplay actions, clap and cheer (no UI sends them), authored walk/run start, stop and turn clips
(none available with a usable licence), wristwatch gestures (no such accessory), foot IK.

## 7. Affected modules and files

`packages/game-config/src/{characterVariants,actions,index}.ts`,
`apps/web/src/game/scene/{CharacterModel,CharacterActionOverlay,Characters}.tsx`,
`apps/web/src/game/scene/{characterAnimation,variantLayer,locomotion}.ts`,
`apps/web/src/game/loaders/assetManifest.ts`,
`scripts/prepare-mesh2motion-clips.mjs`, `scripts/verify-assets.mjs`, the new GLBs under
`apps/web/public/assets/models/animations/`.

## 8. Data and API contracts

`VARIANT_SETS`, `hashSeed`, `variantSlot`, `pickVariant`, `variantAt`. New clip roles are
client-side only. `eating` uses `SittingEat` as its seated clip: a clip built at load time from the
legs and hips of `Sitting` and the upper body of `Eat`.

## 9. Security considerations

None: cosmetic client behaviour only.

## 10. Free-tier and deployment impact

None. Eight compact CC0 animation files (115 KB in total) are added to the static assets; the asset budget caps are unchanged.

## 11. Acceptance criteria (testable)

- B1: for every set the schedule never repeats a variant back to back and honours cooldowns.
- B2: the same seed and time give the same variant; different seeds change at different times.
- B3: posture offsets return the bones exactly to the clip pose when removed, frame after frame.
- B4: speed ramps up and brakes within the set limits and arrives at the goal.
- B5: every new GLB is animation-only, rotation-only, listed in the manifest and the notices.
- B6: in the running game, Remy and Kate show the variants without broken poses.
- B8: in every lying posture, knees and feet stay near hip height on both models.
- B7: full quality gate passes; frame rate is not measurably lower than on `main`.

## 12. Test scenarios

Unit tests for the scheduler, the pose layer, locomotion math and the converter; a manual run in the
local stack on both character models; the FPS benchmark against `main`.

## 13. Open questions and assumptions

- Variants are cosmetic: clients with very different clocks may show different ones.
- Posture variants are bone offsets on the shipped clips, not new authored animations.
- Some foot sliding remains, because the clips were authored for slower movement than the game's.

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** new animation behaviour and assets.
- **Game Codex:** `docs/game/controls.md` — no change in inputs; `docs/game/characters.md` — update.
- **Engineering Manual:** `docs/technical/character-animation.md` — create;
  `mesh2motion-workflow.md`, `assets-licensing.md`, `README.md` index — update.
- **ADRs:** none — same engine and asset pipeline.
- **Templates/governance:** none.
- **Root/project docs:** `THIRD_PARTY_NOTICES.md` — update.
- **Historical records:** `docs/tasks/TASK-057.md`, this spec.
