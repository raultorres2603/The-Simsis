# Character Animation

> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-17
> **Source of truth:** `packages/game-config/src/characterVariants.ts`, `apps/web/src/game/scene/CharacterModel.tsx`
> **Related spec:** `docs/specs/TASK-057-character-animation-variants.md`, `docs/specs/TASK-059-character-realism.md`
> **Related code:** `apps/web/src/game/scene/variantLayer.ts`, `apps/web/src/game/scene/locomotion.ts`, `apps/web/src/game/scene/CharacterActionOverlay.tsx`, `apps/web/src/game/scene/characterAnimation.ts`

## Purpose

How characters vary their poses and how movement speeds up, slows down, and turns. All of it is
cosmetic and client-side: the server, the action catalog's triggers, and the wire protocol do not
know about variants.

## Variants

`VARIANT_SETS` holds one set per situation (`idle`, `talking`, `sittingTalking`, `wave`, `sitting`,
`sittingGesture`, `sleeping`). A variant has a weight, an optional cooldown, and a clip, bone offsets,
or both. Time is cut into slots of uneven length; `pickVariant` chooses one variant per slot from the
character's seed and the slot number only. So two clients agree without messages, no posture repeats
back to back while it has a cooldown, and characters do not change together. The seed is the player id
or the NPC name.

| Situation               | Variants                                                                          |
| ----------------------- | --------------------------------------------------------------------------------- |
| Standing                | idle, relaxed, arms folded, hand on hip, a one-shot shake, look left or right     |
| Talking (stand or seat) | the base clip, a gesture clip, a nod                                              |
| Waving                  | the shipped wave or a greeting                                                    |
| Sitting                 | neutral, relaxed, lean forward, casual legs, plus small head and posture gestures |
| Sleeping                | on the back, on the side, curled                                                  |

To add a variant, add a data entry. A new clip also needs a converter entry, a manifest entry, a role,
and a notices row (see [Mesh2Motion workflow](mesh2motion-workflow.md)). A missing or broken clip
falls back to the base clip.

## Posture offsets

`createPoseLayer` rotates named bones on top of the playing clip, in the character's own axes, and
blends between postures. Each frame it restores the clip pose **before** `mixer.update` and applies
the offsets after it, so offsets never accumulate. Thicker lying poses also lift the body a little.

## Two track conventions

The Mixamo clips rotate the helper nodes of the runtime rigs
(`<bone>_$AssimpFbx$_Rotation`). The Mesh2Motion clips rotate the base bones. Playing or holding
both for one joint adds the two rotations (arms crossed over the chest), so tracks are matched by
joint, with the helper suffix removed (`jointOfTrack` in `characterAnimation.ts`).

## Carrying and eating (TASK-070)

No clip is involved. After the mixer and the posture offsets, `createMealLayer`
([`mealLayer.ts`](../../apps/web/src/game/scene/mealLayer.ts)) places the item in world space and then
poses the arms to hold it through
[`armRig.ts`](../../apps/web/src/game/scene/armRig.ts): a two-bone solver with a wrist, a palm direction
and a finger curl per hand. Bones are turned from their rest orientation, so nothing depends on a rig's
local axes. The layer saves each bone it turns and `restore()` puts it back before the next
`mixer.update`.

- Timing comes from `mealProgress` in [`meals.ts`](../../packages/game-config/src/meals.ts): a pure
  function of the item, the place (`hand` or `table`) and the elapsed time. Clients share no other state.
- The dine action is an anchored action like Sit with `leadInSeconds` in its enter phase. The sit-down
  clip is held on its first frame while the dish is served; every window shifts by the lead-in.
- The plate position is the seat's `mealSpot`, derived from the café table in front of the chair.
- Posture and gesture variants, standing and seated, pause while an item is held: looking around would
  move the face away from the fork.
- A change between carrying, serving, eating and leaving blends from the last pose, relative to the body.
  `mealLayer.test.ts` walks every item through the whole sequence at 60 FPS and fails on a jump.
- To add an item: give it `portions` (and `cutlery`) in `cafe.ts` and a mesh in `mealMeshes.ts`.
- To look at it: `?characterProbe=1&item=salad&motion=eat` or `&motion=dine`, with `cam=quarter`.

## Locomotion

- Speed ramps up at 12 units/s², brakes near a click target, and glides briefly after keys are
  released (`locomotion.ts`).
- Walk and Run playback follows the ground speed within 0.7–1.45× and 0.8–1.35×. Switching between
  them keeps the step phase.
- The body pitches with acceleration and banks into turns (at most 0.1 and 0.12 rad). The lean is
  visual only; collision and position do not change.
- Remote avatars estimate their own speed from interpolation, with hysteresis between walk and run,
  because the server only sends a `moving` flag.

## Secondary motion (TASK-059)

Garments, hair and accessories ride the same skeleton as the body, so every clip above (locomotion,
variants, sit, lie, talk, gestures) drives them with no per-clip work. On top of the skeletal pose,
[`wardrobe/`](../../apps/web/src/game/wardrobe/) adds secondary motion that reads the pose the
mixer has just written (it runs in `useFrame` after the animation callback):

| Effect                           | Kind                            | Notes                                                                                            |
| -------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------ |
| Long hair, ponytail              | Spring bones (`springBones.ts`) | Tail-follow springs with gravity, drag, length limits, head, upper-back and shoulder colliders.  |
| Bag, hood drawstrings            | Spring bones                    | One-joint pendulum on the `cosmetic-bag-pivot` bone; two-joint string chains.                    |
| Pleated skirt                    | Verlet cloth (`verletCloth.ts`) | Waist pinned to the hips, leg capsules; seated, the thigh flex blends the target to a lap shape. |
| Garments, short hair, buns, hats | Skeletal only                   | Skinned to the body (weights copied from the nearest body vertex) or rigid on a bone.            |

Both solvers use a fixed step (20–60 Hz by tier), cap the steps per frame, interpolate for display
and reset after a teleport, so a stop, a turn or a long frame cannot make them explode. Walking,
running, stopping, turning and gestures move hair and hem through the pose alone. The scheduler
(`motionScheduler.ts`) lets the local player and the nearest visible characters simulate, up to the
tier cap; the rest hold their rest pose. Details and tiers:
[TASK-059 spec](../specs/TASK-059-character-realism.md) and
[rendering and performance](rendering-performance.md#task-059-garments-hair-cards-and-secondary-motion).

## Limitations

- Other players see an empty plate being served; the food or cup replaces it when the diner starts to eat,
  because the room learns the item from the consumed receipt. Someone who joins during a meal sees the
  diner sitting without a dish until the next one.
- Mouths do not open; the characters have no jaw bone.
- The walk clip was authored at about 1.55 units/s and the game walks at 3.4, so some foot sliding
  remains. A faster authored walk clip would be needed to remove it.
- There are no authored start, stop, or turn clips and no foot IK.
- Position messages that arrive 200 ms or more late can show a remote player in the wrong gait for
  a moment.
- Variants depend on each client's clock; very different clocks can show different variants.
- Clap and cheer have no UI trigger and were not added. There is no wristwatch accessory, so there is
  no watch gesture. There is no clothing-adjust gesture either.
- The greeting variant of Wave stays at chest height; only the original wave raises the hand above
  the shoulder.
- The posture offsets are tuned on the two shipped models. A test keeps knees and feet on the
  mattress in every lying posture; other clipping is only checked by eye.

## Verification

```sh
npx pnpm --filter @the-simsis/game-config exec vitest run src/characterVariants.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/game/scene/variantLayer.test.ts src/game/scene/locomotion.test.ts
node --test scripts/test-prepare-mesh2motion-clips.mjs
node scripts/verify-assets.mjs
npx pnpm --filter @the-simsis/web exec vitest run src/game/wardrobe
```

## Related sources

- [TASK-057 spec](../specs/TASK-057-character-animation-variants.md) and
  [record](../tasks/TASK-057.md)
- [TASK-059 spec](../specs/TASK-059-character-realism.md) and [record](../tasks/TASK-059.md)
- [Characters guide](../game/characters.md)
- [Assets and licensing](assets-licensing.md)
