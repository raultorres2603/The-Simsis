# TASK-076 — Home editor: furniture, grid and ticket

## 1. Title and task ID

- **Title:** TASK-076 — Home editor: furniture, grid and ticket
- **Task ID:** TASK-076
- **Spec path:** `docs/specs/TASK-076-home-editor.md`
- **Status:** implemented on branch `feature/task-076-home-editor`, not merged, not deployed.
- **Dependencies:** TASK-071 (euros), TASK-073 (the flat), TASK-074 (wall views).
- **Readiness:** no open decisions.

## 2. Context

Phase 3 of the [neighbourhoods and homes](../game/roadmap.md#neighbourhoods-and-homes) plan. Until now the flat was the same
for everyone, on the server too. The owner asked for an editor in the style of The Sims 4 and approved four deliveries. This
is the first.

| Delivery | Scope                                                                              |
| -------- | ---------------------------------------------------------------------------------- |
| 1 (this) | Each account's furniture, the grid, buying, selling, storing and the ticket        |
| 2        | Walls that are not load-bearing, paint and wall styles, floors, ceilings           |
| 3        | Workers at the door, boxes, hand truck and unpacking                               |
| 4        | Assembly piece by piece, by a worker or by the player, and the rest of the catalog |

## 3. Goal

A player furnishes the flat they rent, pays for all the changes at once, and finds it the same on any device. Every saved
home can be walked and used. It is not a market between players, and furniture arrives assembled until delivery 3.

## 4. Functional requirements

### 4.1 The draft

- The editor opens only inside the flat, standing up and with a connection. The characters are hidden meanwhile.
- Nothing is bought, sold or moved until the ticket is paid. Discarding asks first and leaves everything as it was.
- Undo and redo cover every change since the editor was opened.

### 4.2 The grid

- The flat is 40 × 26 cells of 25 cm; a line is drawn every two. Pieces turn in quarters.
- A piece is refused, with the reason, when it leaves the flat, crosses an inner wall, overlaps another one, blocks a door,
  or takes the cells from which another is used.
- Rugs go under everything. Small pieces stand on furniture and move with it. Wall pieces need a wall behind and only low
  furniture below.
- The draft cannot be saved while there is a usable piece the character cannot walk to.

### 4.3 Money

- 34 products with prices of a Spanish high-street shop. A home holds 75 pieces.
- Selling gives back 95 % of the price paid, rounded down to the cent, whatever the product costs now.
- What the landlord left can be moved and stored, not sold: otherwise every new account could turn it into money.
- Moving and storing are free. The ticket lists purchases, sales, total, balance and what is left.

### 4.4 Saving

- The room checks the layout again and the database the ownership, the prices and the balance. All or nothing.
- A save without an answer can be tried again and is never charged twice.
- A change made in another window is detected and the old draft refused.

## 5. Non-functional requirements

- **Zero cost, no new dependencies or downloads.** Models are procedural; the catalog pictures are taken by the game itself.
- **Performance.** The furniture is one mesh per material. Results in the [evidence](../reviews/TASK-076/evidence.md).
- **Accessibility.** Everything works with the keyboard and by touch; reasons are text, not only colour; native dialogs.
- **i18n.** Spanish and English complete.
- **Security.** Section 9.

## 6. Out of scope

Walls, paint, floors and ceilings; delivery and assembly; cooking or opening appliances; buying homes; visits; and trade between
players, which the owner put off.

## 7. Affected modules and files

| Path                                                                    | Change                                       |
| ----------------------------------------------------------------------- | -------------------------------------------- |
| `supabase/migrations/20261225000100_home_editor.sql`                    | Furniture, receipts, `home_commit`           |
| `packages/game-config/src/furniture.ts`, `homeGrid.ts`, `homeLayout.ts` | Catalog, cells, rules and ticket             |
| `packages/game-config/src/worlds/house.ts`, `interactables.ts`          | A flat with any furniture; its seats         |
| `packages/game-types`, `packages/validation`                            | Protocol 9                                   |
| `apps/game-server/src/home/homeStore.ts`, `rooms/PlazaRoom.ts`          | The room walks by, checks and saves the home |
| `apps/web/src/home/`                                                    | Reading, draft and payment                   |
| `apps/web/src/game/scene/home/`, `game/world/activeWorld.ts`            | Furniture, grid, pointer, pictures           |
| `apps/web/src/ui/home/`, `styles/editor.css`                            | Interface                                    |

The inner walls moved up to 10 cm to stand on lines of the grid, and both inner doors are now 95 cm wide.

## 8. Data and API contracts

See [Home furniture](../technical/persistence.md#home-furniture-task-076) and
[Home messages](../technical/networking.md#home-messages-task-076).

## 9. Security considerations

- The browser sends places, product names and piece ids, never prices. `expectedTotal` is only a guard.
- `home_commit` credits coins, the second function that does. The owner approved it on 2026-12-23. It pays 95 % of what the
  receipt of that piece says, once, and `service_role` alone can call it.
- Buying and selling the same piece always loses money, so it cannot be repeated for profit.
- Only the owner can be in the room of a home, and the room only saves the home of its own id.

## 10. Free-tier and deployment impact

About 28 rows per account at first, 75 at most, and one short receipt per save. **Migrate, then deploy the server and the web
together;** open tabs must reload (protocol 9).

## 11. Acceptance criteria (testable)

- [x] **AC-01 — Places.** Each rule of 4.2 refuses what it should and nothing else (`homeLayout.test.ts`).
- [x] **AC-02 — Money.** Prices, resale, balance and limits are the database's (`verify.sql`).
- [x] **AC-03 — Once.** A repeated save is not charged twice (`verify.sql`, `homeEditor.test.ts`, `home.test.ts`).
- [x] **AC-04 — Authority.** The browser cannot write furniture or call `home_commit` (`verify-local-supabase.sh`), and the room
      refuses a layout that breaks a rule (`home.test.ts`).
- [x] **AC-05 — Persistence.** The furniture and the balance survive a reload (live).
- [x] **AC-06 — Draft.** Discarding, undo and redo leave no trace (`homeEditor.test.ts`, and live).
- [x] **AC-07 — Interface.** Mouse, keyboard and touch, on desktop and mobile ([evidence](../reviews/TASK-076/evidence.md)).

## 12. Test scenarios

### TS-01 — A microwave

1. At home, press the sofa button. Buy the microwave and put it on the table. Expected: 89.95 € to pay.
2. Save and pay. Expected: the balance goes down by 89.95 €. Reload: the microwave is there.
3. Edit again and sell it. Expected: 85.45 € back.

## 13. Open questions and assumptions

### Owner decisions (2026-12-23)

- The rented flat can be edited, without selling the landlord's furniture.
- Immediate sale for 95 %, instead of the 90 % of TASK-071, and no exchange between players for now.

### Assumptions

- A piece is used from the cells in front of it even if it cannot be used yet, so homes stay valid when it can.

### Risks and mitigations

| Risk                                    | Mitigation                                                                         |
| --------------------------------------- | ---------------------------------------------------------------------------------- |
| A later rule makes a saved home invalid | It still loads and can be walked; the editor marks the piece before the next save. |
| The room cannot read the furniture      | Empty flat, no saving, and the next save or visit reads it again.                  |

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** `docs/game/world.md`, `systems.md`, `hud.md`, `roadmap.md` — updated.
- **Engineering Manual:** `docs/technical/persistence.md`, `networking.md` — updated.
- **ADRs:** none — the room and database authority are the ones already in place.
- **Templates/governance:** `AGENTS.md` — economy tables and who may credit coins.
- **Root/project docs:** none — no new asset or command.
- **Historical records:** `docs/tasks/TASK-076.md`, `docs/reviews/TASK-076/evidence.md` — created.
- **Validation:** `npx pnpm docs:check`.
