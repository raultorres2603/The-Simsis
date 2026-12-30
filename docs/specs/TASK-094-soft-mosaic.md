# TASK-094 — A soft, translucent mosaic over the intimate zones alone

## 1. Title and task ID

- **Title:** TASK-094 — A soft, translucent mosaic over the intimate zones alone
- **Task ID:** TASK-094
- **Spec path:** `docs/specs/TASK-094-soft-mosaic.md`
- **Status:** implemented on branch `fix/task-094-soft-mosaic`, not merged or deployed.
- **Inspected state:** `main` at `8adeabb` (TASK-093), 2026-12-29.
- **Dependencies:** TASK-091 (the bathroom and the first mosaic).
- **Readiness:** the owner confirms the values of section 13 in the pull request; none blocks the implementation.

## 2. Context

The mosaic of TASK-091 is opaque squares of 6 cm over the trunk, the arms and the thighs. It looks like an armour of blocks and hides the very
animation it belongs to.

## 3. Goal

Only what is intimate is covered, by something soft that lets the tone and the outline of the body through and nothing of its detail.

## 4. Functional requirements

- **What is covered.** The pelvis, before and behind, of both characters, and the chest of the woman. The arms, the legs, the belly, the rest of
  the back and the chest of the man are in sight. The one of the woman goes round her back in a band, because the painted underwear does.
- **The man who stands at the toilet** keeps his trousers on, so only his groin is covered.
- **How it looks.** Of the colour of the skin, a little milky, with very soft patches. It fades into the body: no hard edge and no steps.
- **It goes with the body** in every pose, with no flicker: standing, turning, stepping over an edge, crouching, sitting and lying.
- **It follows from the clothes.** What is veiled is worked out from what is off, so nothing can be taken off without it. A dress or a
  suit bares the pelvis when the top comes off, and one that has not loaded covers nothing.
- **Everybody sees the same**, the player and the others. The simple figure of the lowest graphics has the same zones.

## 5. Non-functional requirements

- The scene is not drawn a second time and nothing is read back.
- It works with WebGL, with the WebGPU renderer and on every quality.
- The order with the glass of the shower, the water, the steam and the foam is right, and walls hide it.
- The underwear painted on the skin stays, as a safety net.
- No repeat of the matched benchmark loses more than 5 % of the frames or 1.5 ms at p95, neither in an idle flat nor during a shower.

## 6. Out of scope

The animations of the shower, the toilet and the bed (TASK-095), the water and the foam, and any change of the steps, the room or the protocol.

## 7. Affected modules and files

| Path                                                     | What                                                                               |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `apps/web/src/game/scene/modesty/modesty.ts`             | What is off, and which zones that bares                                            |
| `apps/web/src/game/makehuman/wornLooks.ts`               | `bareParts`: what has nothing over it, for the clothes and for the veil            |
| `apps/web/src/game/scene/modesty/veilGeometry.ts`        | The veil of a zone, made from the skin                                             |
| `apps/web/src/game/scene/modesty/Veil.ts`                | Its material, and showing it on a character                                        |
| `apps/web/src/game/scene/modesty/veilPicture.ts`         | The soft patches, and those of the simple figure                                   |
| `apps/web/src/game/scene/home/bathroom/visitTimeline.ts` | Only clothes; the states that existed for the mosaic alone are gone                |
| `apps/web/src/game/scene/CharacterModel.tsx`             | Uses the veil                                                                      |
| `apps/web/src/game/dev/`                                 | The test page: closer cameras, clothes, tone, simple figure and the other renderer |

`Mosaic.ts` and `mosaicCells.ts` are removed.

## 8. Data and API contracts

None change.

## 9. Security considerations

None: it is only drawing. No new input.

## 10. Free-tier and deployment impact

None. No new asset, dependency or request.

## 11. Acceptance criteria (testable)

- [x] **AC-01.** In no frame of any act is an intimate zone bare without the veil, for each character, with separate clothes and with a dress.
- [x] **AC-02.** The veil covers all of the painted underwear, and ends before the knees, the breastbone, the neck and the hands.
- [x] **AC-03.** It stays outside the skin standing, stepping, sitting and crouching.
- [x] **AC-04.** Its border is transparent.
- [x] **AC-05.** In pictures of both characters in the shower, the bathtub and the toilet, from the front, the back and the side, on Low and High, no
      intimate detail can be told and what the character does can be understood.
- [x] **AC-06.** Another window sees the same, live.
- [x] **AC-07.** The limits of the benchmark hold.

## 12. Test scenarios

`visitTimeline.test.ts` states the rule apart from the code that applies it and checks it 30 times a second. `makehuman.test.ts` checks that
what the wardrobe really draws agrees with it, with a dress that has loaded and with one that has not. `veilGeometry.test.ts` builds the veil on the
real body files. The pictures, the windows and the benchmark are in the [evidence](../reviews/TASK-094/evidence.md).

## 13. Open questions and assumptions

### For the owner to confirm

- **How much shows through:** the innermost layer covers 93 % and the four together about 97 % at the middle of a zone, down to nothing at the edge. Less
  would show the edge of the painted underwear.
- **How milky:** 30 % of the way from the skin to a warm white.
- **How soft the edge is:** it fades over 8 cm.
- **The band on the back of the woman.** The request leaves the back in sight, but without the veil there the painted underwear would show. The other way is to
  paint it without a back, which changes the body files.

### Assumptions

- The two character models are the man and the woman, as in TASK-091.
- "Blurred" is a look and not a blur of the picture: four layers one over another, because a real blur would need the scene drawn twice.

### Risks and mitigations

| Risk                                      | Mitigation                                                                |
| ----------------------------------------- | ------------------------------------------------------------------------- |
| The skin comes through in an extreme pose | The first layer has the bones of the skin; the painted underwear is below |
| A new body file has other names of bones  | The tests load the files of the game                                      |

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** `docs/game/systems.md` — update
- **Engineering Manual:** `docs/technical/rendering-performance.md`, `docs/technical/architecture.md` — update
- **ADRs:** none — no decision of architecture
- **Templates/governance:** none
- **Root/project docs:** none — no command or asset changes
- **Historical records:** `docs/tasks/TASK-094.md`, `docs/reviews/TASK-094/evidence.md` — create
- **Validation:** `npx pnpm docs:check`
