# Character Animation

> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-16
> **Source of truth:** `packages/game-config/src/characterVariants.ts`, `apps/web/src/game/scene/CharacterModel.tsx`
> **Related spec:** `docs/specs/TASK-057-character-animation-variants.md`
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
| Seated eating           | one composed clip: `Sitting` legs and hips with the `Eat` upper body              |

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

## Locomotion

- Speed ramps up at 12 units/s², brakes near a click target, and glides briefly after keys are
  released (`locomotion.ts`).
- Walk and Run playback follows the ground speed within 0.7–1.45× and 0.8–1.35×. Switching between
  them keeps the step phase.
- The body pitches with acceleration and banks into turns (at most 0.1 and 0.12 rad). The lean is
  visual only; collision and position do not change.
- Remote avatars estimate their own speed from interpolation, with hysteresis between walk and run,
  because the server only sends a `moving` flag.

## Limitations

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
```

## Related sources

- [TASK-057 spec](../specs/TASK-057-character-animation-variants.md) and
  [record](../tasks/TASK-057.md)
- [Characters guide](../game/characters.md)
- [Assets and licensing](assets-licensing.md)
