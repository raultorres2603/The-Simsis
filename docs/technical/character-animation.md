# Character Animation

> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-28
> **Source of truth:** `packages/game-config/src/characterVariants.ts`, `apps/web/src/game/scene/CharacterModel.tsx`
> **Related spec:** `docs/specs/TASK-057-character-animation-variants.md`, `docs/specs/TASK-059-character-realism.md`, `docs/specs/TASK-089-character-fidelity.md`, `docs/specs/TASK-090-fluid-animation.md`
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

The [TASK-099 candidate](../specs/TASK-099-body-joints.md) places the shoulder pivots relative to the measured elbows during the canonical upgrade. Compare inverse bind positions with the A-pose skin, not rest node positions: the collar lift changes the latter. The combined collar follows estimated upper-arm elevation above 30°, capped at 0.45 radians. Work reaches remember the bend plane until release. `jointLimits.ts` constrains the IK directions relative to chest and pelvis, rolling the elbow around the shoulder-to-wrist ray before sacrificing contact.

An arm gets to a far posture in a few frames: `keepPace` in `armRig.ts` limits how far its bones and its elbow go in each one, and an arm that is late keeps a little weight until it is back at the clip. `bodySolids.ts` measures the head and the trunk of each body as ellipsoids, and no hand goes through them.

The limits hold in the finished posture, after the clip and every layer. [`everyAction.test.ts`](../../apps/web/src/game/scene/everyAction.test.ts) plays each action of [`everyAction.testutil.ts`](../../apps/web/src/game/scene/everyAction.testutil.ts) with both bodies at 30 frames a second and reads the bones. Add a new action there. Clips alone (walking, gestures) are not in it.

The skin behind the shoulder joint follows the collarbone and not the upper arm. The rule is in [`twistWeights.ts`](../../apps/web/src/game/makehuman/twistWeights.ts): the bodies get it when they are built and a garment when it is first worn, so that skin and cloth stay together. After a change there, build the bodies again.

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
| 6     | Work and meal layers         | Arms, shoulders, back and head; the hips over the feet     |
| 7     | Twist joints, then the face  | Forearm and shoulder skin; face shapes and eyes            |
| 8     | Springs and cloth (wardrobe) | Hair, bags and loose clothes, over the finished pose       |

Whoever moves a character does it with the frame priority `MOVE_FIRST`, before the character is posed:
feet meet the floor where the character stands now.

## Variants

`VARIANT_SETS` holds one set per situation (`idle`, `talking`, `sittingTalking`, `wave`, `sitting`,
`sittingGesture`). A variant has a weight, an optional cooldown, and a clip, bone offsets,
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

To add a variant, add a data entry. A new clip also needs a converter entry, a manifest entry, a role,
and a notices row (see [Mesh2Motion workflow](mesh2motion-workflow.md)). A missing or broken clip
falls back to the base clip.

## Posture offsets

`createPoseLayer` rotates named bones on top of the playing clip, in the character's own axes, and
blends between postures. Each frame it restores the clip pose **before** `mixer.update` and applies
the offsets after it, so offsets never accumulate. Thicker lying poses also lift the body a little.

Four Mesh2Motion clips stand like a fighter, one foot half a metre ahead. Only their upper body is used
(`usedPart` in `characterAnimation.ts`); the legs come from the idle clip.

## Working with the hands (TASK-082, TASK-090)

Whoever cooks, washes up, delivers or puts furniture together has a stage that says, for any second, where
everything is and where each hand belongs (`WorkPose`). It never says how to get there.
[`workLayer.ts`](../../apps/web/src/game/scene/workLayer.ts) does that part, the same for all of them:

- **The way of a hand** ([`handPath.ts`](../../apps/web/src/game/scene/motion/handPath.ts)). When the place of
  a hand jumps to another thing, the hand leaves with the speed it had, goes there by an arc in 0.2 to 0.5 s,
  by the distance, opens on the way and closes on it. Once there it is exactly on it, however that moves.
- **The body follows from the hands.** The back turns to the hand that is further, the weight goes to its
  side, the shoulder gives when the arm is almost straight, and the head turns to what the hands do, or to
  `look`. When an arm is still too short, the back bends by what is missing (`shortOf`).
- **Bending** ([`posture.ts`](../../apps/web/src/game/scene/motion/posture.ts)). Low things are for the knees,
  far ones for the back, and 60 % of a lean is in the hips, with the feet put back by the leg solver. The same
  numbers say where a dish is before a chest that has bent (`withPosture`), so it never goes through the face.
- **Wrists** do not bend more than 60 degrees from the forearm.

What an act has to do ([`kitchenActs.ts`](../../apps/web/src/game/scene/home/activity/kitchenActs.ts),
[`tableActs.ts`](../../apps/web/src/game/scene/home/activity/tableActs.ts)): tell a hand its next place some
0.4 s before the thing begins to move, and call `workDoor`, `workCabinet` or `stoop` before asking where the
chest is. [`contact.test.ts`](../../apps/web/src/game/scene/home/activity/contact.test.ts) plays every recipe
and errand with the bones of both bodies and fails when something moves with no palm on it, when a dish gets
to the face or when a hand goes faster than 6 m/s.

Remote players: the room says that somebody cooks, not how, so others do not see these movements.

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
- Cutlery has a hold over a plate on the table, one over a dish in the other hand and one at the mouth
  (`CUTLERY` in `mealLayer.ts`, TASK-090). The hand goes on behind the tool, the index finger lies along it, and
  the elbow goes out as the fork goes up. The back leans to the plate and to the fork, and rises to chew.
- Posture and gesture variants, standing and seated, pause while an item is held: looking around would
  move the face away from the fork.
- A change between carrying, serving, eating and leaving blends from the last pose, relative to the body.
  `mealLayer.test.ts` walks every item through the whole sequence at 60 FPS and fails on a jump.
- To add an item: give it `portions` (and `cutlery`) in `cafe.ts` and a mesh in `mealMeshes.ts`.
- To look at it: `?characterProbe=1&item=salad&motion=eat` or `&motion=dine`, with `cam=quarter`.

## Locomotion

The game moves the character ([`locomotion.ts`](../../apps/web/src/game/scene/locomotion.ts)): a click walks at
1.6 m/s and a double click, or Shift, jogs at 3.4 (`WALK_SPEED` and `JOG_SPEED`, TASK-090). A walk gets to its speed
at 4.5 m/s² and a jog at 12. [`gaitController.ts`](../../apps/web/src/game/scene/motion/gaitController.ts) only
follows, with the 19 clips of `locomotion.glb`:

- **Walking, jogging and running** are loops that share the same moment of the step, so any mix of them is a
  step. The mix comes from the speed: a walk up to 2 m/s, a jog from 2.5, towards a run above 3.4. The cadence comes from the stride of the mix and from the
  ground really covered, so the feet do not slide, step back while the body still turns, and stop at a wall.
- **Setting off** plays a recorded start by the ground covered, and **stopping** the recorded stop whose
  feet and distance left are nearest to those of the moment (`matchFeet`).
- **Turning on the spot** by more than 0.6 rad plays a recorded turn by the angle; the body follows the
  heading of the game with a short delay, only on screen.
- **Every change is a cut** to the new motion. The difference with what was on screen dies away with a
  half-life of 0.07 s ([`inertialBlend.ts`](../../apps/web/src/game/scene/motion/inertialBlend.ts)).
- **Everybody walks a little differently:** the seed mixes two recorded ways of walking and says which foot
  goes first. Every client computes the same.
- Setting off at a walk plays the start of a walk, also when the speed is there from one frame to the next.
- Remote avatars estimate their speed from interpolation, because the server only sends a `moving` flag. So
  nothing but the interpolation may place them while they walk: neither a render nor the action overlay. Told to stop, they coast for 0.08 s in the choice of the clip.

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

| Effect                          | Kind                            | Notes                                                                                           |
| ------------------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------- |
| Long hair, ponytail             | Spring bones (`springBones.ts`) | Tail-follow springs with gravity, drag, length limits, head, upper-back and shoulder colliders. |
| Bag, hood drawstrings           | Spring bones                    | One-joint pendulum on the `cosmetic-bag-pivot` bone; two-joint string chains.                   |
| Loose clothes                   | XPBD cloth (`cloth/`)           | See [Cloth](#cloth-task-096).                                                                   |
| Other clothes, short hair, hats | Skeletal only                   | Skinned to the body (weights copied from the nearest body vertex) or rigid on a bone.           |

Both use a fixed step (springs 20–60 Hz by tier, cloth 60 Hz), cap the steps per frame, interpolate for
display and reset after a teleport, so a stop, a turn or a long frame cannot make them explode. Walking,
running, stopping, turning and gestures move hair and hem through the pose alone. The scheduler
(`motionScheduler.ts`) lets the local player and the nearest visible characters simulate, up to the
tier cap; the rest hold their rest pose. Details and tiers:
[TASK-059 spec](../specs/TASK-059-character-realism.md) and
[rendering and performance](rendering-performance.md#task-059-garments-hair-cards-and-secondary-motion).

## Cloth (TASK-096)

[`cloth/`](../../apps/web/src/game/cloth/) moves the loose part of 80 garments ([specification](../specs/TASK-096-cloth-simulation.md)).
A simple grid of particles is simulated on the CPU, and the visible mesh follows it on the GPU.

- **Solver** (`xpbdSolver.ts`): XPBD with one iteration for each substep. Stretch, shear and bend have a compliance in physical units, so the number of
  particles or steps of a quality does not change the fabric. `fabrics.ts` has cotton, denim, silk, wool and knit. It sits behind the interface
  `ClothSolver`, so another one can take its place.
- **It belongs to the animation.** Each particle has a place on the finished pose and a longest distance from it: 0 at the waist, more
  towards the hem. It never goes further into the body than its gap at rest. `clothPart.ts` has the limits for each kind of part.
- **What it touches.** Capsules on the bones (`bodyCapsules.ts`) for trunk, hips, thighs, calves and arms, a box for the seat, and the floor, with friction.
- **Drawing.** Each particle is a matrix of a skeleton (`clothSkeleton.ts`) and each loose vertex takes four of them (`clothBinding.ts`). Shadows and
  WebGPU need nothing of their own.
- **Rest.** After 0.6 s still it sleeps: only the check that wakes it is left, when a limb moves 8 mm. A new garment, a new map or a teleport starts at rest.
- **Crouching** gives the garment back to the bones without a jump (`crouch.ts`).
- **Skin.** The files name the skin under loose cloth. It is drawn, so a lifted hem shows a leg and not a hole, and goes in up to 1.5 cm.
- **Sheets.** `clothSheet.ts` is a rectangle with points that are held and released. Clothes that are carried, the curtains of the flat and the blanket use it.

The grids are files made by [`build-cloth.mjs`](../../scripts/makehuman/README.md#cloth). Try a garment, a fabric and a movement at
`/?characterProbe=1&bench=1&worn=full-3171`; `grid=1` shows the grid and the capsules.

## Limitations

- Cloth does not collide with itself or with the cloth of another garment, so deep folds may cross.
- The cloth of a character that crouches, of anybody on Low and of far characters follows the bones.
- Only the player moves the curtains.
- Other players see an empty plate being served; the food or cup replaces it when the diner starts to eat,
  because the room learns the item from the consumed receipt. Someone who joins during a meal sees the
  diner sitting without a dish until the next one.
- The jaw opens at most 55 %: wider, the inside of the mouth comes out through the chin.
- Lips move with made-up syllables: there is no voice to follow yet.
- Feet still slide 0.2 m/s in a jog and 0.8 in a run, where the foot rolls off the floor, and 0.4 when the
  player turns around at full speed: the game reverses in one frame and a body cannot.
- Text cannot direct the generated motion, so cooking and talking have no generated clips
  ([ADR-0008](../adr/ADR-0008-generated-motion-and-one-skeleton.md)). Work is posed, as described above.
- Skin shows at the collar of the default shirt when both arms are far ahead, as at a table.
- Hands reach what the meal and work layers tell them to. Nothing else puts them on a table or an armrest.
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

To see somebody work, from any side and without signing in, open
`?mallProbe=1&map=house&walls=down&zoom=380&do=cook:roast-chicken:4&follow=60,18`; `do=` also takes `serve:`, `store:`, `wash:`
and `dress`. For a night, `bed=0`, with `up=60` to get up after 60 seconds.
For a table, `?characterProbe=1&motion=dine&item=roast-chicken&cam=table`.

Routes: `straight`, `stops`, `reverse`, `corners`, `speeds` and `spin`; `ground=slope|stairs` for a floor that
is not flat; `face=jawOpen:0.4,browDown:1` holds a face; `motion=talk|eat|dine|sit`.

## A night in bed (TASK-098)

- **The plan** (`planBedtime` in `packages/game-config/src/bedtime.ts`) says each step, its place and its time, for the room and the browser. It
  shares walking, undressing and dressing with the bathroom (`homeErrand.ts`, `scene/home/activity/clothesActs.ts`).
- **The body** (`scene/home/bed/bedPoses.ts`) is a set of targets in the frame of the bed: hips, chest, head, hands and feet. Each part has its own
  part of the time, so the body never turns as a block. Asleep it goes from the back to either side and back, slowly, and the ribs breathe. `lyingLayer.ts` puts the skeleton there, before the work layer.
- **The blanket** (`scene/bedding/`) has a fixed shape worked out from capsules around the body, and a `ClothSheet` that may leave it by a few centimetres. The hands
  hold its edge while they move it. Pillows give way under the head.
- **The pyjama** is a look and not equipment (`wornLooks.ts`). What is off, with it half on too, decides the veil (`modesty.ts`).

## Related sources

- [TASK-057 spec](../specs/TASK-057-character-animation-variants.md) and
  [record](../tasks/TASK-057.md)
- [TASK-059 spec](../specs/TASK-059-character-realism.md) and [record](../tasks/TASK-059.md)
- [TASK-089 spec](../specs/TASK-089-character-fidelity.md), [record](../tasks/TASK-089.md) and
  [evidence](../reviews/TASK-089/evidence.md)
- [TASK-090 spec](../specs/TASK-090-fluid-animation.md), [record](../tasks/TASK-090.md) and
  [evidence](../reviews/TASK-090/evidence.md)
- [Motion pipeline](../../scripts/motion/README.md)
- [Characters guide](../game/characters.md)
- [Assets and licensing](assets-licensing.md)
