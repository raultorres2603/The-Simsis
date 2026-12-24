# TASK-077 — Home editor: walls, paint, floors and ceilings

## 1. Title and task ID

- **Title:** TASK-077 — Home editor: walls, paint, floors and ceilings
- **Task ID:** TASK-077
- **Spec path:** `docs/specs/TASK-077-walls-and-finishes.md`
- **Status:** implemented on branch `feature/task-077-walls-and-finishes`, not merged, not deployed.
- **Dependencies:** TASK-076 (the editor), TASK-074 (wall views).
- **Readiness:** no open decisions.

## 2. Context

Second of the four deliveries of the interior editor that the owner approved on 2026-12-23
([TASK-076](TASK-076-home-editor.md#2-context)). Until now the inner walls, the paint and the floors were the same for everyone.

## 3. Goal

A player changes the walls, doors, paint, floors and ceilings of the flat they rent, sees the result before paying, and pays for
it with the same ticket as the furniture. Every saved flat can still be walked and used.

## 4. Functional requirements

### 4.1 Walls and doors

- Inner walls stand on the 25 cm lines of the grid and can be built, pulled down and given doors one metre wide.
- The outer walls and the short wall of the bathroom are load-bearing: nothing touches them.
- Refused, with the reason: a wall in a window or in the way in, less than half a metre from another one, a door without a wall
  at both sides or without room to open, and more than 60 m of walls.
- A room without a door may be drafted, not saved.
- Pulling down a wall takes the doors it held. Furniture that the change leaves badly placed is named, as in TASK-076.

### 4.2 Finishes

- 57 for walls (nine kinds), 17 for floors (five) and 8 for ceilings (four).
- They cover a whole room, one wall, or a rectangle that never leaves its room.
- Pointing shows the finish on the flat, with its area and price, before it is applied.
- Ceilings are seen and covered from below, with a button that looks up.

### 4.3 Money

- 110 € a metre to build, 45 € to pull down, 240 € a door, and finishes by the square metre laid. Doors and windows are not
  deducted. A new wall is painted white on both sides in its price.
- Only the difference between the saved flat and the draft is charged, and it is never negative.
- The ticket lists each work with its measure. Paying them shows a moment in black and the flat finished.

### 4.4 Suggested place

- The editor offers a new piece the nearest free place that leaves every other piece within reach. TASK-076 could offer one
  that shut in a chair.

## 5. Non-functional requirements

- **Zero cost, no new dependencies.** Three CC0 photographs from Poly Haven (3.6 MB in 21 files, within the asset budget); the
  other finishes are drawn by the game in a worker.
- **Performance.** One mesh per finish. Only the finishes in use are loaded. Results in the
  [evidence](../reviews/TASK-077/evidence.md).
- **Tiers.** Photographs of 512, 1K and 2K. Low is flat-lit but keeps the drawing: it is what the player bought.
- **Accessibility.** Mouse, touch and keyboard; reasons and prices are text in a live region; colours have names.
- **i18n.** Spanish and English complete.

## 6. Out of scope

Workers, delivery and assembly (deliveries 3 and 4); roof tiles, which come with the houses; moving windows or the front door;
turning the camera; using a sloped or an upper floor.

## 7. Affected modules and files

| Path                                                              | Change                                           |
| ----------------------------------------------------------------- | ------------------------------------------------ |
| `supabase/migrations/20261226000100_home_structure.sql`           | Structure of a home, prices, cost, `home_commit` |
| `packages/game-config/src/homeFinishes.ts`, `homeStructure.ts`    | Catalog; walls, rooms, rules, changes and cost   |
| `packages/game-config/src/homeLayout.ts`, `worlds/house.ts`       | Every rule goes by the walls of the home         |
| `packages/game-types`, `packages/validation`                      | Protocol 10                                      |
| `apps/game-server/src/home/homeStore.ts`, `rooms/PlazaRoom.ts`    | The room walks by, checks and saves the walls    |
| `apps/web/src/home/homeTools.ts`, `homeBrush.ts`, `homeEditor.ts` | Tools, preview and draft                         |
| `apps/web/src/game/scene/home/`                                   | Surfaces, materials, drawings, view from below   |
| `apps/web/src/ui/home/HomeWorksPanel.tsx`, `styles/editor.css`    | Interface                                        |
| `apps/web/src/ui/illustrations/mapPlan.ts`                        | The map of the flat shows its own walls          |

## 8. Data and API contracts

See [Home structure](../technical/persistence.md#home-structure-task-077) and
[Home messages](../technical/networking.md#home-messages-task-076).

## 9. Security considerations

- The browser sends the layers it wants and the total it saw, never a price. The room checks the shape and the rules, and the
  database works out the cost from the structure it has stored.
- `homes` stays `SELECT`-only for its owner. The new functions are closed to the browser; `home_works` has no grant.
- Encoded layers are bounded: 8 KiB per message, and decoding stops at the length of the layer.
- Works credit nothing, so building and pulling down cannot be repeated for profit.

## 10. Free-tier and deployment impact

About 6 KB more per account, compressed by Postgres. **Migrate, then deploy the server and the web together;** open tabs must
reload (protocol 10). The migration gives every existing home the walls it has today.

## 11. Acceptance criteria (testable)

- [x] **AC-01 — Rules.** Each rule of 4.1 refuses what it should and nothing else (`homeStructure.test.ts`).
- [x] **AC-02 — Money.** The database charges what the ticket says (`verify.sql`; 200 random flats compared).
- [x] **AC-03 — Once.** Repeated works are not charged twice (`verify.sql`).
- [x] **AC-04 — Authority.** The browser cannot write a structure or read the prices (`verify-local-supabase.sh`), and the room
      refuses walls that break a rule and walks by the ones it saved (`home.test.ts`).
- [x] **AC-05 — Same flat.** The starter flat has the walls it had (`homeStructure.test.ts`, and seen).
- [x] **AC-06 — Tools.** Drag, two clicks, keyboard and touch (`homeTools.test.ts`, and live).
- [x] **AC-07 — Persistence.** Walls, finishes and balance survive a reload (live).
- [x] **AC-08 — Suggested place.** No product is offered a place that shuts another piece in (`homeEditor.test.ts`).

## 12. Test scenarios

### TS-01 — A study

1. At home, open the editor and choose **Works**. Build a partition across the living room to close a corner. Expected: the
   editor says there is a room without a door, and does not save.
2. Open a door in it. Choose **Walls**, a finish and the new room. Expected: the finish shows before the click.
3. Save and pay. Expected: the ticket lists metres, door and square metres; the character can walk in; a reload keeps it all.

## 13. Open questions and assumptions

### Owner decisions (2026-12-23)

- Load-bearing: the outer walls and the short wall of the bathroom. Ceilings are seen by looking up. Works are not paid back.

### Assumptions

- A whole room is painted with all its walls, including the ones the fixed camera never shows.
- Gotelé and other small reliefs are drawn a little bigger than real, or the camera would not show them.

### Risks and mitigations

| Risk                                     | Mitigation                                                                  |
| ---------------------------------------- | --------------------------------------------------------------------------- |
| A finish code is given to another finish | Every home would change: the catalog says not to, and the tests fix prices. |
| Too many changes for one message         | The browser says so and asks to save in parts.                              |

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** `docs/game/world.md`, `systems.md`, `hud.md`, `roadmap.md` — updated.
- **Engineering Manual:** `docs/technical/persistence.md`, `networking.md`, `assets-licensing.md` — updated.
- **ADRs:** none — the room and database authority are the ones already in place.
- **Templates/governance:** `AGENTS.md` — `home_works` has no browser grant.
- **Root/project docs:** `THIRD_PARTY_NOTICES.md` — three materials.
- **Historical records:** `docs/tasks/TASK-077.md`, `docs/reviews/TASK-077/evidence.md` — created.
- **Validation:** `npx pnpm docs:check`.
