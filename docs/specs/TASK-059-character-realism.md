# TASK-059 — Realistic Character Clothing, Hair and Secondary Motion

## 1. Title and task ID

- **Title:** TASK-059 — Realistic Character Clothing, Accessories, Hair and Secondary Motion
- **Task ID:** TASK-059
- **Spec path:** `docs/specs/TASK-059-character-realism.md`
- **Status:** implemented on branch `feature/character-realism`, not merged, not deployed.
- **Dependencies:** TASK-003 (Remy and Kate GLBs), TASK-040 (cosmetic slots, barber, shop catalog),
  TASK-046 (adaptive quality), TASK-049 (shader warm-up), TASK-057 (animation variants).
- **Follow-up:** [TASK-060](../tasks/TASK-060.md) (equipped outfits for remote players and NPCs,
  facial hair).

## 2. Context

What existed before this task:

| Area        | Before                                                                                                                                       |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Garments    | The GLB's own top, bottom and shoe meshes, recoloured. Shop items were a cached material variant (flat colour plus an optional pattern map). |
| Hair        | One native hair mesh per preset. `hairStyle` (0–4) was stored, validated and broadcast but had no selector and changed nothing.              |
| Barber      | Rigid procedural hairpieces (crop, quiff, bun) on the head bone.                                                                             |
| Accessories | Rigid parts on the head or Spine2 bone (CC0 GLBs or primitives). The bag was rigid.                                                          |
| Motion      | Skeletal clips only (Idle, Walk, Run, sit, talk, TASK-057 variants). Nothing reacted to acceleration or turning.                             |

## 3. Goal

Make Remy and Kate read as dressed people, not recoloured bodies: real garment geometry with fabric
materials and construction details, selectable hair with motion, and secondary motion that reacts
to the animation, all scaled by the graphics presets, without changing their identity, proportions,
rig, the network protocol, the persistence schema or the server.

## 4. Architecture (decision)

| Option                                          | Verdict                                                                                                                                                                                                                |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authored garment GLBs per item                  | **Rejected for now**: no rigged CC0 garments fit both rigs; authoring 14 items × 2 bodies is an art pipeline the user did not approve.                                                                                 |
| **Garments generated from the body at runtime** | **Chosen** (user decision "generate in-repo"). Deterministic, cached per model, item and tier, skinned to the character's own skeleton with weights copied from the nearest body vertex, so every existing clip works. |
| Hair cards + spring bones                       | **Chosen**. Alpha-tested strand cards over a fitted scalp cap; long hair and ponytails ride small bone chains with spring motion.                                                                                      |
| General physics engine (Ammo, Rapier, Cannon)   | **Rejected**: not approved, and far more than a few chains and one skirt need.                                                                                                                                         |
| **Selective Verlet cloth**                      | **Chosen** for skirt hems only: one particle grid per skirt, fixed step, leg capsule collisions.                                                                                                                       |
| GPU cloth or compute                            | **Rejected**: WebGL 2 without compute; the particle counts (≤ 324) are cheap on the CPU.                                                                                                                               |

Modules (`apps/web/src/game/wardrobe/`):

| Module                                            | Role                                                                                                                                           |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `bodyRig.ts`                                      | Analyses a Remy or Kate clone once: joints, limb paths, body rings, part classification, units per metre. Cached by body geometry.             |
| `garmentGeometry.ts`, `garmentBuilder.ts`         | Builds one `SkinnedMesh` per garment: copied original surface, skin fill, fitted lofts, construction details. Cached per model, item and tier. |
| `garmentCatalog.ts`                               | Pure data: which fabric, sleeve and leg length, layer and details each existing shop item gets, plus the default outfit.                       |
| `fabricMaterials.ts`                              | PBR fabric materials from the CC0 map sets, shared by slot, fabric, colour, pattern and tier; per-character skin-fill material.                |
| `hairCards.ts`                                    | Deterministic hair recipes, card growth, scalp cap, spring chains, hat trimming.                                                               |
| `springBones.ts`                                  | Tail-follow spring solver for bone chains, fixed step, sphere colliders.                                                                       |
| `verletCloth.ts`, `skirtCloth.ts`                 | Verlet particle grid, constraints and leg capsules; the skirt binding, thigh drape and skinned display.                                        |
| `motionScheduler.ts`                              | Per-frame budget: local player first, then the nearest visible characters within the tier's distance, up to the cap.                           |
| `wardrobeQuality.ts`                              | Tier table and `effectiveMotionBudget` (adaptive can only lower it).                                                                           |
| `characterWardrobe.ts`, `useCharacterWardrobe.ts` | One character's wardrobe: build, attach, simulate, dispose. React hooks for `CharacterModel`.                                                  |

Integration: `CharacterModel` runs the wardrobe after the tint and cosmetics effects and before the
shader warm-up, and steps motion in `useFrame` after the animation mixer has written the pose. Every
object the wardrobe adds carries `userData.wardrobe`, so the tint pass skips it. The original top,
bottom, shoe and (for card styles) hair meshes are hidden, not deleted; `dispose()` restores them.

## 5. Clothing

- **Construction:** where a new garment covers the body, the original garment surface is kept and
  pushed out by the fabric thickness for outer layers. Where the new garment is shorter (tees,
  shorts, skirts), that surface is pulled in and shaded as skin, so no gap and no hole appear. Longer
  sleeves, trouser legs and boot shafts are lofted along the measured limb, with seams, elbow and
  knee folds and hem turn-backs. Details: ribbed cuffs, hems and collars, shirt collar, hood with
  drawstrings, zip, buttons, snaps, belt with buckle, cargo pockets, shoe soles.
- **Fabrics:** cotton jersey, fleece, wool knit, denim, wool suiting, leather, synthetic, linen. Seven
  use a CC0 Poly Haven albedo, normal and roughness set; linen reuses the CC0 ShareTextures Fabric 175
  set already in the repo (512 px WebP), each tinted by the catalog colour
  and optional pattern; High and Ultra add cloth sheen and leather clearcoat.
- **Items:** every existing top, bottom and shoe item maps to a build (tees, zip hoodie, linen shirt,
  wool sweater, varsity jacket; sprint shorts, tailored trousers, pleated skirt, cargo pants;
  runners, canvas lows, trail boots, neon kicks). With nothing equipped the default tee, jeans and
  sneakers are builds too, coloured by the creator palette.
- **Skin fill:** the colour is sampled from the hand texels of the body texture, because Kate's body
  atlas does not paint the legs as skin.

## 6. Hair

| Index | Style                   | Build                                | Motion             |
| ----- | ----------------------- | ------------------------------------ | ------------------ |
| 0     | Short                   | Cards                                | Rigid              |
| 1     | Original                | The preset's own GLB hair (dyeable)  | None (static mesh) |
| 2     | Ponytail                | Cards + tail                         | 3 spring joints    |
| 3     | Bun                     | Cards + bun                          | Rigid              |
| 4     | Long                    | Cards                                | Up to 20 joints    |
| Shop  | Barber crop, quiff, bun | Cards (the bun item grows a topknot) | Rigid              |

Index 1 is every existing player's saved value, so nobody's look changes until they pick another
style. The label of index 1 is "Original" (it used to be "Curly", which never existed as geometry).
A hat trims the cards under it. Hair colour and the barber hair dye tint cards and cap. The style is
the existing synced `appearance.hairStyle`, so remote players and NPCs see it with no protocol or
schema change. The five NPC presets keep their saved `hairStyle` values, but those values now draw cards: Laura
wears the ponytail, Marta long hair, Sofía and Diego short hair; Carlos (index 1) keeps his own hair.

## 7. Accessories

Hats and glasses stay rigid on the head bone (correct for rigid items). The bag now hangs from a
pivot bone (`cosmetic-bag-pivot`) that swings as a one-joint spring pendulum with a back collider.
Hood drawstrings are two-joint spring chains. Belts exist as garment details on trousers. Not
built: jewellery, watches, dresses (no catalog items exist and no new shop or economy was allowed).

## 8. Secondary motion

- **Spring bones:** tail-follow springs with stiffness, drag, gravity, length constraints and
  sphere colliders (head, upper back and shoulders for hair, chest for hood strings, back for the
  bag). Fixed step, at most a few steps per frame,
  interpolated for display, reset after a teleport.
- **Verlet cloth:** the pleated skirt is a particle grid (16×4 to 36×9) pinned at the waist, with
  structural, shear and bending constraints, damping, gravity, a weak pull to the tailored shape and
  leg capsule collisions. Seated, the thigh flex blends the rest target toward a lap shape skinned to
  the thighs (`ClothSkin`), so the hem drapes over the lap instead of falling through the legs.
- **Reaction:** both read the animated pose each frame, so walk, run, stop, turn, sit and gestures
  move hair, bag, strings and hem through the pose alone; no per-clip tuning.
- **Determinism:** fixed timestep, fixed constraint order, seeded recipes; tests assert identical
  output for identical input and frame-rate independence.

## 9. Tier table

| Field                      | Low             | Medium             | High                          | Ultra        |
| -------------------------- | --------------- | ------------------ | ----------------------------- | ------------ |
| Fabric maps                | Albedo          | + normal           | + roughness, sheen, clearcoat | Same as High |
| Garment ring segments      | 14              | 18                 | 24                            | 32           |
| Garment rings per metre    | 14              | 20                 | 28                            | 36           |
| Hair card density          | 0.4             | 0.65               | 1                             | 1.35         |
| Hair card segments         | 3               | 4                  | 5                             | 6            |
| Spring rate (Hz)           | 20              | 30                 | 60                            | 60           |
| Verlet cloth               | Off (kinematic) | 3 iterations, 20×5 | 4, 28×7                       | 6, 36×9      |
| Simulated characters (max) | 1               | 4                  | 8                             | 14           |
| Simulation distance (m)    | 8               | 12                 | 16                            | 22           |

Adaptive quality halves the character cap per rung, trims the distance by 15 % per rung, removes one
cloth iteration per rung (floor 2) and caps springs at 30 Hz from rung 3. It never raises any value
above the preset and never rebuilds geometry. A preset change rebuilds the garments (cached per
tier). Distance and visibility LOD: characters outside the frustum, beyond the distance or over the
cap hold their rest pose; the existing capsule LOD for far non-local characters is unchanged.

## 10. Scope boundaries

- No change to the network protocol, persistence schema, server, shop catalog or economy.
- Equipped shop outfits stay on the local player and the creator preview (as before); remote players
  and NPCs wear the default builds in their palette colours. Syncing equipment is TASK-060.
- No new dependency; three.js only. No physics engine.
- Remy and Kate keep their faces, bodies, proportions and rig.

## 11. Simulation versus animation versus material approximation

| Effect                                           | Kind                                                            |
| ------------------------------------------------ | --------------------------------------------------------------- |
| Long hair, ponytail, bag, hood strings           | Real simulation (spring bones)                                  |
| Pleated skirt hem                                | Real simulation (Verlet), plus a skinned lap target when seated |
| Garments, short hair, buns, shoes, hats, glasses | Skeletal animation (skinned or bone-attached)                   |
| Wrinkles, weave, knit, leather grain             | Material approximation (normal and roughness maps)              |
| Elbow and knee folds, seams, hems                | Static geometry, deformed by the skeleton                       |

## 12. Requirements

1. Every garment is a new skinned mesh on the existing skeleton; no recolouring of body meshes.
2. Card styles hide the native hair; index 1 keeps it.
3. The preset is the ceiling for every wardrobe value; adaptive quality only lowers the motion budget.
4. Fixed-step, deterministic simulation; rest pose when out of budget; nothing explodes after a
   teleport or a long frame.
5. Dispose restores the original meshes and frees per-character resources; shared geometry and
   materials are cached for the session.
6. The barber items and hair dye keep working.

## 13. Verification

- Unit tests (`wardrobe/secondaryMotion.test.ts`, `wardrobe/wardrobe.test.ts` plus updated cosmetics,
  palette, asset manifest and UI data tests): tier monotonicity, Verlet off on Low only, adaptive
  ceiling, spring lag and settle, determinism, fixed step, length and collider constraints,
  teleport, rest at 0 Hz, cloth stability, trailing, leg collision, hairstyle mapping and
  persistence, garment selection, card density, hat trim, runtime tier switch, dispose, scheduler
  ranking, seated drape.
- Character probe (`?characterProbe=1`, DEV only) and `scripts/capture-character.mjs`: rendered
  before/after shots of idle, walk, run, stop-and-go, turn, sit, stand, gestures, every hairstyle,
  barber cuts, outfits and accessories on High; the idle front view also on Low, Medium and Ultra.
- Interleaved before/after frame-rate benchmark on the plaza, four tiers, three repeats.
- Evidence: [`docs/reviews/TASK-059/evidence.md`](../reviews/TASK-059/evidence.md).

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** new character rendering pipeline, a selectable hairstyle, new assets and tier fields.
- **Game Codex:** `docs/game/characters.md`, `docs/game/README.md`, `docs/game/art-bible.md`,
  `docs/game/hud.md` — update (hairstyle picker, 38 options, garments)
- **Engineering Manual:** `docs/technical/character-animation.md`,
  `docs/technical/rendering-performance.md`, `docs/technical/assets-licensing.md`,
  `docs/technical/testing.md` — update
- **ADRs:** none — no stack, cost or security-model change
- **Templates/governance:** none
