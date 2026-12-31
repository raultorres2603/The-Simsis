# TASK-098 — Sleeping in a pyjama and under the blanket

## 1. Title and task ID

- **Title:** Sleeping in a pyjama and under the blanket
- **Task ID:** TASK-098
- **Spec path:** `docs/specs/TASK-098-sleep-pyjamas.md`
- **Status:** implemented on branch `feature/task-098-sleep-pyjamas`, not merged or deployed.
- **Dependencies:** TASK-096 (the cloth solver), TASK-094 (the veil and undressing in the bathroom), TASK-062 (MakeHuman garments).

## 2. Context

The blanket was a fixed box of the bed, and characters lay on top of it dressed and in shoes. A clip turned the whole body as a block over the
bed, with the feet through the mattress, and getting up slid the character off it.

## 3. Goal

A character changes, gets into bed, sleeps covered, and on waking gets up and dresses, with no jump and no turn as a block.

## 4. Functional requirements

- **FR-01.** At home the order to sleep is a planned visit: take the pyjama from under the pillow, take off shoes, top and bottom, put the pyjama on,
  open the blanket, sit, lift the legs, lie back and cover. Getting up is the reverse, and ends with the bed made.
- **FR-02.** In the shop, a public place, only the shoes come off.
- **FR-03.** Asked to get up before lying down, the character finishes the step at hand and undoes what was done.
- **FR-04.** Asleep, they breathe and change posture slowly. The head stays on the pillow.
- **FR-05.** The blanket goes over the body, folds when it is pulled aside, and is held by the hands while they pull.
- **FR-06.** The pyjama is one design for both bodies. It is free, everybody has it, and it is not in the shop, the inventory or the stored equipment.
- **FR-07.** Hats, glasses and bags also come off; hair stays. The veil of TASK-094 covers what neither the clothes nor the pyjama cover.
- **FR-08.** Everybody in the room sees it, also who arrives later.
- **FR-09.** Energy rises only from lying covered until the order to get up.
- **FR-10.** It works in the single bed, the double bed and the three beds of the shop.

## 5. Non-functional requirements

- No repeat of the benchmark loses more than 5 % of the frames or 1.5 ms at p95, at rest or during the visit.
- The blanket is not computed while it is still. Low has a fixed shape over the body and no simulation.
- No new dependency, and no asset without a recorded licence.

## 6. Out of scope

Sharing a bed under one blanket, choosing a pyjama, sleeping sounds, and beds in other maps.

## 7. Affected modules and files

| Path                                                          | Change                                                    |
| ------------------------------------------------------------- | --------------------------------------------------------- |
| `packages/game-config/src/bedtime.ts`, `homeErrand.ts`        | The plan of a visit, and what it shares with the bathroom |
| `packages/game-types`, `packages/validation`                  | `BedVisit`, the message `bed`, protocol 17                |
| `apps/game-server/src/rooms/Beds.ts`, `needs/needsSession.ts` | The clock, the reservation and when energy rises          |
| `apps/web/src/game/world/bed.ts`                              | The visits of the room in the browser                     |
| `apps/web/src/game/scene/home/bed/`, `scene/bedding/`         | The stage, the poses, the blanket and the pillows         |
| `apps/web/src/game/scene/lyingLayer.ts`                       | A body that lies down by targets                          |
| `apps/web/src/game/scene/home/activity/`                      | Undressing and dressing, shared with the bathroom         |
| `apps/web/src/game/makehuman/wornLooks.ts`, `scene/modesty/`  | The pyjama as a temporary look, and the veil with it      |
| `scripts/makehuman/build-pyjama.mjs`                          | Paints the fabric of the pyjama                           |

## 8. Data and API contracts

- `ServerMessage` gains `bed` with `{ playerId, visit }`; a null `visit` ends it. `PROTOCOL_VERSION` is 17.
- The browser still sends only the existing order to sleep and the order to stand. It sends no times or places of the visit.
- Nothing is stored in the database, and there is no migration.
- Detail: [networking](../technical/networking.md).

## 9. Security considerations

The server makes the plan, holds the clock and reserves the bed. A browser cannot say that it is asleep, so changing gives no energy.
Moves and other actions are refused during the visit. No new input is accepted from the browser.

## 10. Free-tier and deployment impact

No new service. A visit costs one message when it begins, one when they are asked to get up and one when it ends. A browser of the previous version has to reload,
as with every change of protocol.

## 11. Acceptance criteria (testable)

- [x] **AC-01.** The whole visit was seen with both characters in the single bed, and in the double bed and one of the shop.
- [x] **AC-02.** The body does not go into the mattress more than its softness in any posture, and the blanket does not go into the bed (`bedContact.test.ts`).
- [x] **AC-03.** The body stays under the blanket, in Low and High (`bedContact.test.ts`).
- [x] **AC-04.** Hips and chest lie down at different moments and nothing jumps between frames (`bedContact.test.ts`).
- [x] **AC-05.** Energy does not rise while they change, and does once they lie covered (`Beds.test.ts`).
- [x] **AC-06.** The stored equipment does not change (`Beds.test.ts`, `bedTimeline.test.ts`).
- [x] **AC-07.** Cancelling dresses them first, and a lost connection or a change of map gives the clothes back (`bedtime.test.ts`, `bed.test.ts`).
- [x] **AC-08.** Others can walk beside a bed in use (`Beds.test.ts`).
- [ ] **AC-09.** The limits of the benchmark hold. See the [evidence](../reviews/TASK-098/evidence.md#performance).

## 12. Test scenarios

Unit and room tests as named above. By eye: `/?mallProbe=1&map=house&walls=down&bed=0&up=60`, with `who=remy` for the other body, `wear=` for a garment, and
`map=mall1` for the shop.

## 13. Open questions and assumptions

**For the owner to confirm**

| Value                   | Now                                     |
| ----------------------- | --------------------------------------- |
| Design of the pyjama    | One for all: light blue with white dots |
| In the shop             | Only the shoes come off                 |
| From the order to lying | About 30 s at home and 12 s in the shop |

**Known limits**

- While the blanket is pulled, a finger can show up to 5 cm over it, as it holds the edge.
- The arm under who lies on their side goes up to 13.5 cm into the mattress and the pillow, which do not sink there.
- Walks of the bathroom that turn a corner take a little longer, because the shared plan now counts every turn.

## 14. Documentation impact

- **Documentation required:** yes.
- **Game Codex:** `systems.md`, `characters.md`, `world.md`, `hud.md`.
- **Engineering Manual:** `networking.md`, `character-animation.md`, `rendering-performance.md`, `architecture.md`, `assets-licensing.md`, `testing.md`.
- **ADRs:** none.
- **Templates/governance:** none.
- **Root/project docs:** `scripts/makehuman/README.md`.
- **Historical records:** `docs/tasks/TASK-098.md`, `docs/reviews/TASK-098/evidence.md`.
- **Validation:** `npx pnpm docs:check`.
