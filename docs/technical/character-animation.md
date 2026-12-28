# Character Animation

> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-28
> **Source of truth:** `packages/game-config/src/characterVariants.ts`, `apps/web/src/game/scene/CharacterModel.tsx`
> **Related spec:** `docs/specs/TASK-057-character-animation-variants.md`, `docs/specs/TASK-059-character-realism.md`, `docs/specs/TASK-089-character-fidelity.md`
> **Related code:** `apps/web/src/game/scene/motion/`, `apps/web/src/game/scene/face/`, `apps/web/src/game/scene/variantLayer.ts`, `apps/web/src/game/scene/locomotion.ts`, `apps/web/src/game/scene/CharacterActionOverlay.tsx`, `apps/web/src/game/scene/characterAnimation.ts`

## Purpose

How characters walk, stand, turn, keep their feet on the floor and move their faces, and how they vary their
poses. All of it is
cosmetic and client-side: the server, the action catalog's triggers, and the wire protocol do not
know about variants.

## The skeleton (TASK-089)

Both bodies stand on one canonical skeleton with the joint names of Mixamo
([`canonical-rig.mjs`](../../scripts/makehuman/canonical-rig.mjs)). A clip holds local rotations on it and
does the same on both. Three kinds of joints are new: the eyes, a twist joint in each forearm and one in
each upper arm. New joints go at the end of the list: a garment file refers to its joints by number.

A forearm used to turn as one piece. Now the skin between elbow and wrist follows the twist joint, which
rolls 60 % of the way with the hand ([`twistLayer.ts`](../../apps/web/src/game/scene/motion/twistLayer.ts)).
Garments get the same split of weights when they are first worn
([`twistWeights.ts`](../../apps/web/src/game/makehuman/twistWeights.ts)), so cloth and skin stay together.

## Who poses the body, and in which order

[`characterMotion.ts`](../../apps/web/src/game/scene/motion/characterMotion.ts) lists the layers. Each one
gives back what it found, in the opposite order, before the next frame, so nothing adds up.

| Order | Layer                        | Owns                                                       |
| ----- | ---------------------------- | ---------------------------------------------------------- |
| 1     | Gait controller              | Which walking clips play, at which moment and how strongly |
| 2     | Mixer                        | The pose of the clips                                      |
| 3     | Inertial blend               | The jump between two motions                               |
| 4     | Posture offsets              | Torso, neck and seated postures (variants)                 |
| 5     | Foot planting                | Legs and the height of the hips                            |
| 6     | Work and meal layers         | Arms, fingers, bending; crouching puts the feet back       |
| 7     | Twist joints, then the face  | Forearm and shoulder skin; face shapes and eyes            |
| 8     | Springs and cloth (wardrobe) | Hair, bags and skirts, over the finished pose              |

Whoever moves a character does it with the frame priority `MOVE_FIRST`, before the character is posed:
feet meet the floor where the character stands now.

## Variants

`VARIANT_SETS` holds one set per situation (`idle`, `talking`, `sittingTalking`, `wave`, `sitting`,
`sittingGesture`, `sleeping`). A variant has a weight, an optional cooldown, and a clip, bone offsets,
or both. Time is cut into slots of uneven length; `pickVariant` chooses one variant per slot from the
character's seed and the slot number only. So two clients agree without messages, no posture repeats
back to back while it has a cooldown, and characters do not change together. The seed is the player id
or the NPC name.

| Situation               | Variants                                                                          |
| ----------------------- | --------------------------------------------------------------------------------- |
| Standing                | idle, shifting the weight, arms folded, hand on hip, look around, a sigh          |
| Talking (stand or seat) | the base clip, gestures, explaining, a shrug, a laugh, a nod                      |
| Waving                  | the shipped wave, a greeting or a nod with the hand                               |
| Sitting                 | neutral, relaxed, lean forward, casual legs, plus small head and posture gestures |
| Sleeping                | on the back, on the side, curled                                                  |

To add a variant, add a data entry. A new clip also needs a converter entry, a manifest entry, a role,
and a notices row (see [Mesh2Motion workflow](mesh2motion-workflow.md)). A missing or broken clip
falls back to the base clip.

## Posture offsets

`createPoseLayer` rotates named bones on top of the playing clip, in the character's own axes, and
blends between postures. Each frame it restores the clip pose **before** `mixer.update` and applies
the offsets after it, so offsets never accumulate. Thicker lying poses also lift the body a little.

Four Mesh2Motion clips stand like a fighter, one foot half a metre ahead. Only their upper body is used
(`usedPart` in `characterAnimation.ts`); the legs come from the idle clip.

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

The game moves the character ([`locomotion.ts`](../../apps/web/src/game/scene/locomotion.ts): 12 units/s² up,
a short glide down). [`gaitController.ts`](../../apps/web/src/game/scene/motion/gaitController.ts) only
follows, with the 19 clips of `locomotion.glb`:

- **Walking, jogging and running** are loops that share the same moment of the step, so any mix of them is a
  step. The mix comes from the speed: a walk up to 1.75 m/s, a jog from 2.25, towards a run from 3. The
  player's 3.4 m/s is a jog, as it is for people. The cadence comes from the stride of the mix and from the
  ground really covered, so the feet do not slide, step back while the body still turns, and stop at a wall.
- **Setting off** plays a recorded start by the ground covered, and **stopping** the recorded stop whose
  feet and distance left are nearest to those of the moment (`matchFeet`).
- **Turning on the spot** by more than 0.6 rad plays a recorded turn by the angle; the body follows the
  heading of the game with a short delay, only on screen.
- **Every change is a cut** to the new motion. The difference with what was on screen dies away with a
  half-life of 0.07 s ([`inertialBlend.ts`](../../apps/web/src/game/scene/motion/inertialBlend.ts)).
- **Everybody walks a little differently:** the seed mixes two recorded ways of walking and says which foot
  goes first. Every client computes the same.
- Remote avatars estimate their speed from interpolation, with hysteresis, because the server only sends a
  `moving` flag. Told to stop, they coast for 0.08 s in the choice of the clip.

## Feet on the floor

[`footPlanting.ts`](../../apps/web/src/game/scene/motion/footPlanting.ts) and
[`footTrack.ts`](../../apps/web/src/game/scene/motion/footTrack.ts), with the two-bone legs of `legRig.ts`:

- A foot that is down stays where it is, up to 16 cm from where the clip has it. In the air the correction
  dies away.
- A foot is never inside the floor. On a slope the sole turns with it; the hips come down for the lower
  foot, at most 35 cm. The floor is a function `height(x, z)` (prop `ground`); every map is flat today.
- Who stands with a foot out of place brings it back with a small step, one at a time.
- On a chair the hips stay, and feet more than 14 cm over the floor hang.
- A character that was moved more than 60 cm in a frame forgets where its feet were.
- On Low only the local player's feet are planted.

## Faces

Both bodies have a `Face` mesh with 19 shapes with ARKit names, teeth and a tongue
([`faceShapes.ts`](../../apps/web/src/game/scene/face/faceShapes.ts)).
[`faceController.ts`](../../apps/web/src/game/scene/face/faceController.ts) blinks every two to six seconds,
moves the eyes, talks, bites and chews, on top of an expression that `expressionOf.ts` takes from what the
body does. A beard takes the movement of the skin under it (`beardShapes.ts`).

- **For a future voice:** pass `viseme` (the 15 Oculus names) and the lips follow it instead of the
  syllables the controller makes up.
- **Reduced motion:** the eyes do not wander and the brows stay calm; blinking stays.
- **Distance:** faces move up to 5, 9, 14 and 20 m on Low, Medium, High and Ultra. Further away they rest,
  and nothing is computed. Teeth and tongue are drawn only behind open lips.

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
- The jaw opens at most 55 %: wider, the inside of the mouth comes out through the chin.
- Lips move with made-up syllables: there is no voice to follow yet.
- Feet still slide 0.2 m/s in a jog and 0.8 in a run, where the foot rolls off the floor, and 0.4 when the
  player turns around at full speed: the game reverses in one frame and a body cannot.
- Text cannot direct the generated motion, so cooking and talking have no generated clips
  ([ADR-0008](../adr/ADR-0008-generated-motion-and-one-skeleton.md)).
- Hands reach what the meal and work layers tell them to. Nothing puts them on a table or an armrest.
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
npx pnpm --filter @the-simsis/web exec vitest run src/game/scene
node --test scripts/test-canonical-rig.mjs
node --test scripts/test-prepare-mesh2motion-clips.mjs
node scripts/verify-assets.mjs
npx pnpm --filter @the-simsis/web exec vitest run src/game/wardrobe
```

To see and measure the feet, start the web server and give
[`capture-character.mjs`](../../scripts/capture-character.mjs) a plan with `gait`:

```sh
echo '[{"name":"jog","tier":"high","wait":3,"gait":4,
  "query":"model=kate&motion=route&route=straight&speed=3.4&cam=followSide"}]' > plan.json
node scripts/capture-character.mjs --url http://localhost:5173/ --out OUT --plan plan.json
node scripts/gait-metrics.mjs OUT/jog.gait.json
```

Routes: `straight`, `stops`, `reverse`, `corners`, `speeds` and `spin`; `ground=slope|stairs` for a floor that
is not flat; `face=jawOpen:0.4,browDown:1` holds a face; `motion=talk|sleep|eat|dine|sit`.

## Related sources

- [TASK-057 spec](../specs/TASK-057-character-animation-variants.md) and
  [record](../tasks/TASK-057.md)
- [TASK-059 spec](../specs/TASK-059-character-realism.md) and [record](../tasks/TASK-059.md)
- [TASK-089 spec](../specs/TASK-089-character-fidelity.md), [record](../tasks/TASK-089.md) and
  [evidence](../reviews/TASK-089/evidence.md)
- [Motion pipeline](../../scripts/motion/README.md)
- [Characters guide](../game/characters.md)
- [Assets and licensing](assets-licensing.md)
