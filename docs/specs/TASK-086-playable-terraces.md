# TASK-086 — Terraces that can be walked on and furnished

## 1. Title and task ID

- **Title:** TASK-086 — Terraces that can be walked on and furnished
- **Task ID:** TASK-086
- **Spec path:** `docs/specs/TASK-086-playable-terraces.md`
- **Status:** implemented on branch `feature/task-086-playable-terraces`, not merged, not deployed.
- **Dependencies:** TASK-073 (flats), TASK-076 and 077 (editor), TASK-078 (balcony over the street), TASK-084 (assembly).
- **Readiness:** no open decisions.

## 2. Context

The balcony of a flat was scenery: 0.95 m deep, outside the map, and with no door to it. The owner asked (2026-12-27) for a rule in
the generation of homes: a terrace or balcony must be playable. The player goes out to it and, when it is big enough, puts, removes
and moves furniture there. It is reached from where terraces usually are: the living room, the main bedroom, or both.

## 3. Goal

No home shows a terrace that its player cannot use. It is not a new flat model, and there are no new products.

## 4. Functional requirements

### 4.1 The rule

- Whoever adds or changes a home model gives each terrace a door, the ground to walk and, from 1.25 m deep, cells for furniture.
  That is a chair with room to walk past it. Less than 1 m deep is not a terrace that can be walked on, and is not drawn as one.
- The door opens into a living room or a bedroom of the flat as the landlord leaves it, never into a bathroom.
- The terrace on the façade is the one of the flat behind it: same place, same size.

### 4.2 The terrace of the flats

- 5.5 × 1.75 m, the same in the five flats of a building, which all have the same model and the same rent.
- A glazed double door joins it to the bedroom. It opens by itself for the player and folds against the sides.
- Everything of the editor works there: buying, moving, turning, storing, selling, boxes, workers and assembly. Pieces that need a
  wall behind them do not go outside.
- Nothing may block the door: no furniture on either side, and no inner walls in the metre in front of it.
- The floor and the railing of the terrace, and the wall between it and the flat, cannot be changed.

### 4.3 Seeing it

- The wall between the flat and the terrace is between the terrace and the camera. It drops to a kerb, and the awning goes away,
  while the player is outside, in the door, or moves furniture. It stays up for the works on walls and while a hanging piece is in hand.
- A click on that wall walks up to it; one through its door or windows goes outside.
- The plan of the map shows the terrace with its name.

### 4.4 Homes from before

- The bed, the nightstand with its lamp and the wardrobe make way for the door when nobody has changed that bedroom, neither its
  furniture nor its walls. Paint does not count.
- In any other home everything stays, and the editor asks to clear the door before the next save. Old walls in front of it come
  down one at a time.

## 5. Non-functional requirements

- **Zero cost, no new dependencies or assets.**
- **Performance.** The budgets of the graphics tiers, before and after ([evidence](../reviews/TASK-086/evidence.md)).
- **Accessibility.** The arrow keys take a piece over the wall and back. The wall changes at once, with nothing that moves.
- **i18n.** Spanish and English.
- **Security.** Section 9.

## 6. Out of scope

Outdoor furniture, other floors for the terrace, more than one door, moving the door, other flat sizes, weather and night.

## 7. Affected modules and files

| Path                                                                            | Change                                                       |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `packages/game-config/src/homeTerrace.ts`                                       | Where the terrace and its door are, and when it is furnished |
| `packages/game-config/src/homeLayout.ts`, `homeStructure.ts`, `worlds/house.ts` | Placement rules, clear door, the bedroom and the map         |
| `packages/game-config/src/homeDelivery.ts`, `homeAssembly.ts`                   | Nobody works through the façade                              |
| `packages/validation/src/index.ts`                                              | Cells outside the flat                                       |
| `apps/web/src/game/scene/home/TerraceFacade.tsx`, `facade.ts`, `facadeView.ts`  | The wall, its door, and when it drops                        |
| `apps/web/src/game/scene/home/apartmentBuilding.ts`, `surroundings/`            | One balcony for every flat                                   |
| `apps/web/src/home/homeEditor.ts`, `ui/illustrations/mapPlan.ts`                | Editing outside, and the plan                                |
| `packages/game-config/src/worlds/street.ts`, `StreetScene.tsx`                  | The gate and the numbers, clear of the deeper balconies      |
| `supabase/migrations/20261231000100_playable_terraces.sql`                      | Cells accepted, and the bedroom                              |
| `supabase/migrations/20261231000200_terrace_changed_walls.sql`                  | The bedroom stays where its walls were changed               |
| `apps/web/src/home/homeTools.ts`                                                | Old walls in front of the door can be taken down             |

## 8. Data and API contracts

The placement of a piece may have negative `x`: columns −8 to −2, rows 2 to 23. No new columns, messages or prices.
`PROTOCOL_VERSION` is 14, because an older tab would refuse a home with something outside. See
[the terrace](../technical/persistence.md#the-terrace-task-086).

## 9. Security considerations

- The room checks the same shared rules before saving, and validates movement with the same map.
- The database keeps its own range of cells. The migration opens nothing to the browser and moves no money.

## 10. Free-tier and deployment impact

None. Migrate, then deploy the server and the web together; open tabs must reload.

## 11. Acceptance criteria (testable)

- [x] **AC-01 — Way out.** From the front door to anywhere on the terrace on foot, and never through the wall (`homeTerrace.test.ts`).
- [x] **AC-02 — Room.** In the landlord's flat the door opens into the bedroom (`homeTerrace.test.ts`).
- [x] **AC-03 — Furniture.** Pieces are accepted outside, and refused across the wall, at the door or when they do not fit
      (`homeTerrace.test.ts`, `homeEditor.test.ts`).
- [x] **AC-04 — Works.** No wall in front of the door (`homeTerrace.test.ts`).
- [x] **AC-04b — Old walls.** Two walls in front of the door come down one at a time, and then the home can be saved
      (`homeTools.test.ts`).
- [x] **AC-05 — Workers.** What goes outside is delivered and put together from outside (`homeTerrace.test.ts`).
- [x] **AC-06 — Database.** It accepts those cells and no others, and furnishes like the game (`verify.sql`, `furniture.test.ts`).
- [x] **AC-07 — Seen.** Going out, sitting, and editing outside, on desktop and mobile
      ([evidence](../reviews/TASK-086/evidence.md)).
- [x] **AC-08 — Frame rate.** Every tier within the limits ([evidence](../reviews/TASK-086/evidence.md#frame-rate)).

## 12. Test scenarios

### TS-01 — Breakfast outside

1. At home, walk to the bedroom and through the glazed door. Expected: it opens, and the wall and the awning go away.
2. Open the editor, buy a chair and put it on the terrace. Pay. Expected: the workers leave it there, and it can be used.
3. Try to put a plant in front of the door. Expected: it says that it blocks a door.

## 13. Open questions and assumptions

### Assumptions

- The living room of this model does not reach the street, so its terrace is the one of the bedroom. A player who takes down the
  wall between both has it in the living room.
- The third floor had a wider balcony on the façade. As the flat inside is the same one, now it has the same terrace.
- Balconies are 1.75 m deep instead of 0.95 m: with less, nobody can walk past a table for two.

### Risks and mitigations

| Risk                                                  | Mitigation                                             |
| ----------------------------------------------------- | ------------------------------------------------------ |
| Furniture on the wall seems to float while it is down | The same as on the cut inner walls since TASK-074      |
| A home from before has something in front of the door | It can be used as before; the editor says what to move |

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** `docs/game/world.md`, `systems.md` — updated.
- **Engineering Manual:** `docs/technical/persistence.md`, `networking.md`, `rendering-performance.md` — updated.
- **ADRs:** none — a rule of the content, not of the architecture.
- **Templates/governance:** `AGENTS.md` — the rule for home models.
- **Root/project docs:** none — no new asset or command.
- **Historical records:** `docs/tasks/TASK-086.md`, `docs/reviews/TASK-086/evidence.md` — created.
- **Validation:** `npx pnpm docs:check`.
