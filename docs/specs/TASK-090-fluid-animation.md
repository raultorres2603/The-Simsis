# TASK-090 — Fluid animation: walking again, hands that work and meals at a table

## 1. Title and task ID

- **Title:** TASK-090 — Fluid animation: walking again, hands that work and meals at a table
- **Task ID:** TASK-090
- **Spec path:** `docs/specs/TASK-090-fluid-animation.md`
- **Status:** implemented on branch `feature/task-089-character-fidelity`, not merged or deployed.
- **Inspected state:** `99adcc0` (TASK-089), 2026-12-28.
- **Dependencies:** [TASK-070](TASK-070-realistic-eating.md), [TASK-087](TASK-087-home-kitchen-and-wardrobe.md),
  [TASK-089](TASK-089-character-fidelity.md).
- **Readiness:** the owner reported three defects and asked for every animation to be more fluid.

## 2. Context

| Finding                                                                                                    | Measured or seen                           |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| A click moved people at 3.4 m/s, which is a jog. There was no walk.                                        | `PLAYER_SPEED`                             |
| Food and tools flew ahead of the hands: things began to move when the hand was told to go.                 | Up to 0.86 m between a parcel and a palm   |
| Dishes went through the face of who crouched to open a door: they were carried at a fixed height.          | Seen in the oven, the cabinet and the sink |
| People stood up and crouched again between opening a cabinet and reaching into it.                         | Seen                                       |
| Only the arms and one joint of the back moved. Between two acts, people folded their arms or looked round. | Seen                                       |
| At a table the hand hung from a wrist bent by 90 degrees, and the fork pointed back at the arm.            | Seen, on both bodies                       |
| Other players jerked, and jogged with the legs of a slow walk.                                             | 1.1 m/s estimated for somebody who did 3.4 |

## 3. Goal

A click walks. People work and eat with the whole body, and nothing moves before a hand has it.

## 4. Functional requirements

1. A single click, a tap or the movement keys walk. A double click, a double tap or Shift with the keys jog. A single
   click while jogging walks again. The room enforces both speeds.
2. In every act of cooking, serving, storing, washing up and dressing, what moves has a palm on it.
3. A hand leaves and arrives without a jolt, also when it changes its mind on the way.
4. Dishes never get to the face. Who takes something from a low cabinet goes down once.
5. The back, the hips, the shoulders and the head go with the hands. The feet stay.
6. At a table the fork goes from the plate to the lips with a wrist that a person has; people lean in and sit up to chew.
7. Other players walk and jog like the local one.

## 5. Non-functional requirements

- No React state in a frame. No new asset, dependency, message, table or account field.
- The time of a recipe does not change: the database and the room have it too.
- Frame rate: no repeat of the matched benchmark more than 5 % or 1.5 ms (p95) worse than its baseline.

## 6. Out of scope

- Showing other players how somebody cooks: the room does not send it.
- New recorded or generated clips. The collar of the default shirt.

## 7. Affected modules and files

- `packages/game-config`: `gameplay.ts`, `navigation.ts`, `recipes.ts`, `i18n.ts`. `apps/game-server`: `PlazaRoom.ts`.
- `apps/web/src/game/scene/`: `motion/handPath.ts`, `motion/posture.ts` and `motion/spring.ts` (new), `workLayer.ts`,
  `armRig.ts`, `legRig.ts`, `mealLayer.ts`, `locomotion.ts`, `motion/gaitController.ts`, `Characters.tsx`,
  `home/activity/`, `home/assembly/track.ts`, `home/delivery/hands.ts`.
- `apps/web/src/game/systems/useKeyboard.ts`, and the two test pages in `apps/web/src/game/dev/`.

## 8. Data and API contracts

`PLAYER_SPEED` and `RUN_SPEED` are now `WALK_SPEED` (1.6) and `JOG_SPEED` (3.4). The optional `running` flag of `move`
stays and means "faster than a walk". An old client that walks at 3.4 without the flag is held to 1.6 until it reloads.
A recipe that was left after its first step goes back to the beginning of the step, once: the steps have other lengths.

## 9. Security considerations

The fastest speed that the room accepts goes from 5.8 to 3.4 m/s. Nothing else is trusted that was not before.

## 10. Accessibility and i18n

The hints say walk and jog in Spanish and English. Shift is optional: everything can be reached at a walk.

## 11. Test plan

- `contact.test.ts`: every recipe and errand, on both bodies, frame by frame.
- `handPath.test.ts`, `posture.test.ts`, and the paces in `gaitController.test.ts` and `locomotion.test.ts`.
- `navigation.test.ts`: every seat, counter and door, walking and jogging.
- In a browser with two accounts: speeds, clips and places on both screens; cooking, serving and eating at home.

## 12. Acceptance criteria

The requirements of section 4, checked as section 11 says, and pictures of every act looked at.

## 13. Risks and rollback

A walk makes the maps longer to cross; a double click is there for that. Reverting the commits restores the rest:
no data changes.

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** `docs/game/controls.md`, `docs/game/characters.md`, `docs/game/roadmap.md` — update
- **Engineering Manual:** `docs/technical/character-animation.md`, `docs/technical/networking.md`,
  `docs/technical/architecture.md`, `docs/technical/testing.md`, `docs/technical/rendering-performance.md` — update
- **ADRs:** none — no architecture changes
- **Templates/governance:** none — no rule changes
- **Root/project docs:** none — commands and setup are unchanged
- **Historical records:** `docs/tasks/TASK-090.md`, `docs/reviews/TASK-090/evidence.md` — create
- **Validation:** `npx pnpm docs:check`
