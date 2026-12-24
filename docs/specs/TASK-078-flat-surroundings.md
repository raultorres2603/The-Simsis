# TASK-078 — What is around the flat, and no ceilings

## 1. Title and task ID

- **Title:** TASK-078 — What is around the flat, and no ceilings
- **Task ID:** TASK-078
- **Spec path:** `docs/specs/TASK-078-flat-surroundings.md`
- **Status:** implemented on branch `feature/task-078-flat-surroundings`, not merged, not deployed.
- **Dependencies:** TASK-073 (addresses and façades), TASK-077 (walls and finishes; its pull request goes first).
- **Readiness:** no open decisions.

## 2. Context

The flat floated in a plain blue sky, so nothing told the player that it has a balcony or which door of the building it is. The
owner asked (2026-12-24) for the scenery outside to show the place of the flat: the street where the balcony is, the inside of the
building where it faces the inside, and the other flats, dark and blurred, instead of the blue.

The owner also decided that a flat of one storey has no ceilings to decorate. Roofs are for houses, and in a home with several
storeys the floor of each one is the ceiling of the one below.

## 3. Goal

A player at home can tell by looking around which floor and door they live at, and that their balcony is over the street.

## 4. Functional requirements

### 4.1 Surroundings

- The street is behind the wall with the windows, as in the street map, at the depth of the player's floor.
- The balcony of the flat is outside that wall, with the plants and the orange awning that the façade shows. The windows are open
  holes through which it is seen.
- The courtyard of the block is at the back, with the rear façade of the floors below.
- The rest of the storey is at the sides: the landing behind the front door and the neighbouring flats, as the door says; the
  passage to the plaza or the next building, as the building says.
- The flat of a neighbour has furniture when somebody lives there, and is empty when not.
- All of it is out of focus, and everything but the street is dark. No blue background is left on any screen size or zoom.

### 4.2 Ceilings

- The editor has no ceilings: neither the tab, the finishes, the view from below nor their prices.
- The layer goes from the shared types, the messages, the rules and the database.

## 5. Non-functional requirements

- **Zero cost, no new dependencies or assets.** It is drawn with the geometry the game already has.
- **Performance.** Drawn once for each visit; one draw call a frame, and the balcony.
- **Tiers.** The same picture on all of them; the balcony follows the detail of the tier.
- **Accessibility.** Decoration only: it says nothing that the Home panel does not say in words. It does not move.
- **i18n.** No new text; the ones of the ceilings are removed in both languages.

## 6. Out of scope

Walking on the balcony, flats that only face the courtyard, day and night, people or moving cars outside, houses, storeys and roofs.

## 7. Affected modules and files

| Path                                                                 | Change                                              |
| -------------------------------------------------------------------- | --------------------------------------------------- |
| `apps/web/src/game/scene/home/surroundings/`                         | Plan, scene, blurred picture and balcony            |
| `apps/web/src/game/scene/home/apartmentBuilding.ts`                  | Balcony, windows and residents shared with the flat |
| `apps/web/src/game/scene/home/homeSurfaces.ts`, `houseShell.ts`      | Holes for the windows; no ceilings                  |
| `apps/web/src/home/`, `ui/home/`, `game/systems/CameraRig.tsx`       | No ceilings nor view from below                     |
| `packages/game-types`, `packages/validation`, `packages/game-config` | No `ceiling` layer; protocol 11                     |
| `supabase/migrations/20261227000100_flats_without_ceilings.sql`      | Drops the layer and its prices                      |

## 8. Data and API contracts

`HomeStructure` loses `ceiling`; `PROTOCOL_VERSION` is 11. See
[Home structure](../technical/persistence.md#home-structure-task-077).

## 9. Security considerations

- The neighbours drawn are the ones `street_residents` already gives the player: which flats of their street are taken.
- The new migration redefines three functions that stay closed to the browser, with the grants they had.

## 10. Free-tier and deployment impact

1 KB less per account. Migrate, then deploy the server and the web together; open tabs must reload. The migration pays nothing back
for ceilings: TASK-077 was never deployed.

## 11. Acceptance criteria (testable)

- [x] **AC-01 — Place.** For every door of both buildings the storey has no gaps and the player's flat once, in the middle
      (`surroundingsPlan.test.ts`).
- [x] **AC-02 — Height.** The street is 3.5, 6.5 or 9.5 m below, by floor (`surroundingsPlan.test.ts`, `surroundingsScene.test.ts`).
- [x] **AC-03 — Neighbours.** Furnished or empty, by who lives there (`surroundingsPlan.test.ts`, and seen).
- [x] **AC-04 — Windows.** The wall is open where the windows are (`homeSurfaces.test.ts`, and seen).
- [x] **AC-05 — No blue.** Desktop, ultrawide and mobile, at every zoom (seen).
- [x] **AC-06 — No ceilings.** A saved home loses the layer and keeps the rest; a request with one is refused (`verify.sql`).
- [x] **AC-07 — Memory.** Everything built for the picture is freed (`surroundingsScene.test.ts`).

## 12. Test scenarios

### TS-01 — Two addresses

1. Go home with an account on the first floor. Expected: the street close under the balcony, and the orange awning.
2. Do it with one on the third floor. Expected: the street much lower, no flat next door, and stairs at both sides.
3. Open the editor and choose **Works**. Expected: partitions, walls and floors.

## 13. Open questions and assumptions

### Assumptions

- Every flat has its windows to the street, because the façades of the street map show the five balconies there. The inside of the
  building is seen at the back and at the sides. Moving some flats to the courtyard would change the façades and where neighbours
  live, so it is the owner's decision.
- The front door is drawn to the north for everyone, so the stairs are to the north of every flat. In the first door of each floor
  that puts them at the end of the building, not in the middle.

### Risks and mitigations

| Risk                                            | Mitigation                                                       |
| ----------------------------------------------- | ---------------------------------------------------------------- |
| Drawing the picture delays the entry            | About 70 ms once, behind the fade of the trip                    |
| The background competes with the flat           | Blur of half a metre, and a shade over everything but the street |
| A camera that turns would need another approach | The picture depends on its fixed direction; noted in the code    |

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** `docs/game/world.md`, `systems.md`, `hud.md`, `roadmap.md` — updated.
- **Engineering Manual:** `docs/technical/rendering-performance.md`, `persistence.md`, `networking.md` — updated.
- **ADRs:** none — no durable decision beyond the scene.
- **Templates/governance:** none.
- **Root/project docs:** none — no new asset or command.
- **Historical records:** `docs/tasks/TASK-078.md`, `docs/reviews/TASK-078/evidence.md` — created.
- **Validation:** `npx pnpm docs:check`.
