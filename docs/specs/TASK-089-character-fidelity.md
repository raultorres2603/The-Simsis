# TASK-089 — Character fidelity: gaits, feet, faces and one skeleton

## 1. Title and task ID

- **Title:** TASK-089 — Character fidelity: gaits, feet, faces and one skeleton
- **Task ID:** TASK-089
- **Spec path:** `docs/specs/TASK-089-character-fidelity.md`
- **Status:** implemented on branch `feature/task-089-character-fidelity`, not merged or deployed.
- **Inspected state:** `main` at `0fd55f8` (TASK-088), 2026-12-28.
- **Dependencies:** [TASK-057](TASK-057-character-animation-variants.md), [TASK-062](TASK-062-makehuman-characters.md),
  [TASK-070](TASK-070-realistic-eating.md), [TASK-082](TASK-082-home-delivery.md).
- **Readiness:** the owner asked for it with goals, tools and limits.

## 2. Context

The audit of `0fd55f8` confirmed what was reported and measured it:

| Finding                                                                                           | Measured                                              |
| ------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Feet slide: the walk was recorded at 1.5 m/s, its playback was capped, and the game moves at 3.4. | 1.33–1.38 m/s in a jog, 0.29 in a walk, 3.83 in a run |
| Two skeletons with helper nodes and rest rotations that differ.                                   | 129 and 217 nodes; up to 22°                          |
| Two conventions of tracks, matched by name at run time.                                           | 9 of 26 files had no helper tracks                    |
| Clips without the sway of the hips.                                                               | Every clip                                            |
| No clips for starting, stopping or turning; no foot IK outside crouching.                         | —                                                     |
| Faces that do not move; eyes fixed to the head.                                                   | No face shapes, no joint of the jaw                   |
| Some standing variants keep the feet half a metre apart, front to back.                           | 0.47 m in three clips                                 |

## 3. Goal

People look and move like people in the running game, on both bodies, with every garment and account as they
were, inside the budgets of size and frame time.

## 4. Functional requirements

1. **Skeleton.** Both bodies share one skeleton. A pose of the old ones bends the skin in the same way on it.
   Joints of the garments keep their numbers. Eyes and forearms get joints of their own.
2. **Gaits.** Recorded loops for walking, jogging and running, starts, stops and turns on the spot, chosen by
   speed, ground covered, angle and the place of the feet. The speed of the game does not change, and the
   animation never moves the character.
3. **Feet.** A foot that is down stays; no foot is inside the floor; slopes and steps are followed.
4. **Faces.** Blinking, eyes, brows, jaw, lips, expressions, speech without a voice, biting and chewing, and
   a way in for the visemes of a voice.
5. **Library.** More standing and conversation motions, chosen by the deterministic schedule of TASK-057.
6. **Pipeline.** Everything can be made again from scripts and a file of choices.

## 5. Non-functional requirements

- At least 70 % less sliding in a straight walk, jog and run, and in stops and corners.
- No clip, face or foot writes React state in a frame. Nothing is allocated for each vertex in a frame.
- Assets stay inside the caps of `verify-assets.mjs`, which are not raised.
- Frame rate: no repeat of the matched benchmark more than 5 % or 1.5 ms (p95) worse than its baseline.

## 6. Out of scope

- New shapes of the bodies: the files of 600 garments were fitted to the present ones and the downloads
  they were made from are not kept.
- A choice of facial features in the wardrobe: it needs a column in the accounts and a decision of the owner.
- Voices. Stairs or slopes in the maps: the feet are ready, the maps are flat.

## 7. Affected modules and files

- `scripts/motion/` (new), `scripts/makehuman/`, `scripts/capture-character.mjs`, `scripts/gait-metrics.mjs`.
- `apps/web/src/game/scene/motion/` and `face/` (new); `CharacterModel.tsx`, `CharacterActionOverlay.tsx`,
  `characterAnimation.ts`, `locomotion.ts`, `legRig.ts`, `characterTint.ts`, `Characters.tsx`, `DeliveryWorker.tsx`.
- `apps/web/src/game/makehuman/`: twist weights, beards, covered skin. `packages/game-config`: variants.
- `apps/web/public/assets/`: both bodies, every clip, `teeth.webp`.

## 8. Data and API contracts

No message, table, account field or item changes. Body ids stay `remy` and `kate`. `CharacterModelAssets`
has `locomotion` instead of `walk` and `run`. The debug snapshot of a character has a new field, `gait`.

## 9. Security considerations

The server still decides where everybody is. Generated and downloaded files are read as data by offline
scripts, and only the packed results enter the repository. No model, key or provider is used at run time.

## 10. Free-tier and deployment impact

None. Kimodo, Blender and MPFB run on a developer's computer. The download for a first visit changes by the
sizes in the [evidence](../reviews/TASK-089/evidence.md#size).

## 11. Acceptance criteria (testable)

1. `characterMotion.test.ts` holds the limits of sliding, depth and jolts for both bodies, and passes on
   slopes, stairs and rubble, after a teleport, against a wall and with frames of 0 and 0.5 s.
2. `gait-metrics.mjs` shows at least 70 % less sliding than `main` on the routes of section 5.
3. `test-canonical-rig.mjs`: random poses of both old skeletons move no point of the skin by more than 0.2 mm.
4. `face.test.ts` holds for the shapes of both shipped files.
5. The representative garments of every slot look on both bodies as they did on `main`.
6. `pnpm check`, `verify-assets.mjs` and the matched benchmark pass.

## 12. Test scenarios

Straight walk, jog and run; stops; reversal; corners; changes of speed; turns on the spot; sitting, dining,
eating, talking and sleeping; beards; galleries of garments on both bodies; the plaza with other people.

## 13. Open questions and assumptions

- 3.4 m/s is a jog for a person, so the player's normal pace now looks like one. A slower normal pace would
  be a rule of the game and belongs to the owner.
- Text prompts for Kimodo need an account with access to Llama 3 ([ADR-0008](../adr/ADR-0008-generated-motion-and-one-skeleton.md)).

## 14. Documentation impact

| Page                                                                          | Change                                            |
| ----------------------------------------------------------------------------- | ------------------------------------------------- |
| [character-animation.md](../technical/character-animation.md)                 | Skeleton, order of the layers, gaits, feet, faces |
| [mesh2motion-workflow.md](../technical/mesh2motion-workflow.md)               | New skeleton, retired clips                       |
| [assets-licensing.md](../technical/assets-licensing.md)                       | Kimodo in the registry, present inventory         |
| [rendering-performance.md](../technical/rendering-performance.md)             | Cost and tiers                                    |
| [testing.md](../technical/testing.md), [characters.md](../game/characters.md) | New tests; what players see                       |
| `scripts/motion/README.md`, `scripts/makehuman/README.md`                     | How to make the files again                       |
| [ADR-0008](../adr/ADR-0008-generated-motion-and-one-skeleton.md)              | New decision                                      |
| `THIRD_PARTY_NOTICES.md`                                                      | New and retired files                             |
