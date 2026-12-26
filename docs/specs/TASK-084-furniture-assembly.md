# TASK-084 — Furniture assembly, piece by piece, and the rest of the catalog

## 1. Title and task ID

- **Title:** TASK-084 — Furniture assembly, piece by piece, and the rest of the catalog
- **Task ID:** TASK-084
- **Spec path:** `docs/specs/TASK-084-furniture-assembly.md`
- **Status:** implemented on branch `feature/task-084-furniture-assembly`, not merged or deployed.
- **Dependencies:** TASK-076 (the editor and the ticket), TASK-082 (the workers and the boxes).
- **Readiness:** open verification items are tracked below and in the evidence.

## 2. Context

Last of the four deliveries of the interior editor that the owner approved on 2026-12-23
([TASK-076](TASK-076-home-editor.md#2-context)). Until now furniture came out of its box assembled.

## 3. Goal

Furniture comes dismantled in its box. The workers put it together when the player pays for it on the ticket, and otherwise leave
the box in its place for the player's character. Either way every part is seen: it is picked up, taken to its place in the right
order and fixed, until the piece is there.

## 4. Functional requirements

### 4.1 Steps and times

| Piece                       | Steps | A worker, 3 s a step | The player, 7.5 s a step |
| --------------------------- | ----- | -------------------- | ------------------------ |
| Chair                       | 6     | 18 s                 | 45 s                     |
| Small table, sofa           | 8     | 24 s                 | 1 min                    |
| Shelf unit                  | 10    | 30 s                 | 1 min 15 s               |
| Bed                         | 14    | 42 s                 | 1 min 45 s               |
| Wardrobe                    | 20    | 1 min                | 2 min 30 s               |
| Appliance, by a worker only | none  | 25 s                 | —                        |

- A step puts one part in its place, or turns over what is built upside down so far.
- One worker for up to 2 minutes of work, two for up to 5 and three for more. They share the pieces and work at once.

### 4.2 The ticket

- Each new piece that comes in parts has its own checkbox under **Assembly service**, not ticked at first: 15 % of its price, and
  10 € at least. Delivery is free. Appliances have no checkbox: they come unpacked and working.
- The fee is not paid back when the piece is sold, which gives 95 % of the price of the piece. Discarding leaves everything as it was.

### 4.3 The box

- A piece without the service is left in its flat box, in its place. Its place is solid from the moment it is paid, and nobody can
  use the piece until it is built.
- The box opens by its flaps with the parts inside. They come out in piles on free floor, the first ones on top, and the cardboard
  is folded. The workers take it away.
- At home the HUD says how many boxes there are. **See boxes**, or a click on one, lists them: **Assemble**, or **Send for a worker**
  with its price.

### 4.4 The player assembles

- The character walks to the box and builds. A bar says which step it is, with a button to stop. Walking away, sitting down, opening the
  editor or leaving home stops too.
- Finished steps stay, and the work goes on from the next one, also after a reload or in another window.
- A worker can be called for any box, new or half built, and does only the steps that are left. The fee is the whole one and is paid
  then. They come to the door like any other visit.
- **The game closed:** the workers go on; the player is paused.

### 4.5 More furniture

Fourteen everyday pieces, procedural, with prices of a Spanish high-street shop: cube shelf, desk, desk chair, chest of drawers, tall
bathroom cabinet, shoe cabinet and coat stand, which come in parts; and waste bin, toaster, laundry basket, full-length mirror, wall
shelf and two pictures, which come whole. The catalog has 48.

## 5. Non-functional requirements

- **Zero cost, no new dependencies or downloads.** Parts, screws and screwdriver are procedural, with the materials there were.
- **Performance.** Nothing is added to a flat without boxes. Limits, written before measuring:
  - An idle flat, against `main` in the same repeat: at most 5 % less FPS and 10 % more p95, on the four presets.
  - Three workers assembling, without a frame cap: at least 45 FPS and at most 33.3 ms of p95, on the four presets.
- **Tiers.** On Low the workers are silhouettes, as every character there but the player's own, and the parts still move.
- **Accessibility.** Everything has a button in the HUD; state in text; native dialogs; reduced motion stops the icon of the door. The
  assembly itself is the content the player asked for, so it is not removed.
- **i18n.** Spanish and English complete.

## 6. Out of scope

Dismantling furniture; opening or using appliances; broken or missing parts; helping a worker; workers as obstacles.

## 7. Affected modules and files

| Path                                                                   | Change                                                       |
| ---------------------------------------------------------------------- | ------------------------------------------------------------ |
| `supabase/migrations/20261230000100_furniture_assembly.sql`            | Products, steps, fee, state of each box, and three functions |
| `packages/game-config/src/furniture.ts`, `homeAssembly.ts`             | Steps, fee, times, and what waits for its table              |
| `packages/game-config/src/homeDelivery.ts`, `homeLayout.ts`            | What each worker does; the ticket                            |
| `packages/game-types`, `packages/validation`                           | Protocol 13                                                  |
| `apps/game-server/src/rooms/assembling.ts`, `homeSession.ts`           | The room counts the steps                                    |
| `apps/web/src/game/scene/home/assembly/`                               | Parts, piles, where to stand, and the hands                  |
| `apps/web/src/game/scene/home/cabinet.ts`, `everydayFixtures.ts`       | Cabinets made of boards; the new pieces                      |
| `apps/web/src/home/homeAssembly.ts`, `game/world/assembleFurniture.ts` | State, payment, and the walk to the box                      |
| `apps/web/src/ui/home/`, `ui/panels/BoxesPanel.tsx`                    | Checkboxes of the ticket, the bar and the list of boxes      |

The builder of each piece says where the part of each step begins, so the finished piece and its parts are the same drawing.

## 8. Data and API contracts

See [Furniture assembly](../technical/persistence.md#furniture-assembly-task-084) and
[Home messages](../technical/networking.md#home-messages-task-076).

## 9. Security considerations

- The browser never says a fee, a time or how many steps are done. `home-assembly` only says start or stop; the room counts with its
  clock from where the player stands, and `home_assembly_save` refuses more steps than there has been time for.
- The fee is worked out by the database. `expectedCoins` is a guard. A repeated `requestId` is charged once.
- Money moves only in `home_commit` and `home_assembly_call`, `SECURITY DEFINER`, with a fixed `search_path`, for `service_role`
  alone. Nothing new credits coins.
- One start a second and one payment a second for each home, inside the general limit of messages.
- The gain of cheating the clock would be the use of something already paid.

## 10. Free-tier and deployment impact

Three small columns per piece. While a player builds, one short database call each time a step ends. No timers or alarms in the room.
**Migrate, then deploy the server and the web together;** open tabs must reload (protocol 13). What homes have, or have on order, comes
whole as before. Between the migration and the deploy the old server still reads every home.

## 11. Acceptance criteria (testable)

- [x] **AC-01 — Steps.** Every piece in parts has the approved steps, a part in each one, and together they are the piece
      (`furniture.test.ts`, `parts.test.ts`).
- [x] **AC-02 — Money.** Fee, total, balance and resale are the database's, once (`verify.sql`).
- [x] **AC-03 — Clock.** The room counts whole steps, stops with the player, and the database refuses to go faster (`assembling.test.ts`,
      `home.test.ts`, `verify.sql`).
- [x] **AC-04 — Authority.** The browser cannot start, save, call or write a box (`verify-local-supabase.sh`).
- [x] **AC-05 — Visit.** Crew, order and times follow 4.1; a box is left without the service; a half-built one is finished
      (`homeDelivery.test.ts`).
- [ ] **AC-06 — Seen.** Each kind of furniture, at several moments: hands on the parts, nothing under the floor, no jumps, right order
      (`AssemblyStage.test.ts`, and looked at).
- [ ] **AC-07 — Live.** With an account: workers assembling, a box left, building, stopping, reloading and going on, calling a worker,
      without money, keyboard, 390 × 844, both languages and the four presets ([evidence](../reviews/TASK-084/evidence.md)).
- [x] **AC-08 — Performance.** The limits of section 5 passed on all four presets in the documented host benchmark.

## 12. Test scenarios

### TS-01 — A chair by the workers and a table by the player

1. At home, buy a dining chair and a coffee table. On the ticket tick the assembly of the chair. Expected: 10 € more.
2. Pay, and open the door. Expected: the chair is put together in 6 steps, and the box of the table stays in its place.
3. Press **See boxes** and **Assemble**. Stop after a few steps and reload. Expected: the same steps are done.
4. **Keep assembling** to the end. Expected: the table can be used.

## 13. Open questions and assumptions

### Owner decisions (2026-12-23)

- Steps, times, crew, fee, the state while the game is closed, and calling a worker later, as in section 4.

### Assumptions

- **Steps of the rest, by the piece they are most like.** As a chair: armchair, desk chair and coat stand. As a small table: dining
  tables, nightstand and desk. As a shelf unit: television unit, kitchen base and sink, chest of drawers, cube shelf, shoe cabinet and
  bathroom cabinet.
- **What comes whole**, with no checkbox, in 15 s as before: rugs, lamps, plants, pictures, mirror, bins; what hangs on a wall, because
  a box cannot be left there; and shower, toilet and washbasin, which need a plumber.
- Laying out the parts takes a worker 5 seconds before the first step. Like the way in, it is not in the approved times and does not
  count for the crew. For the player it is inside the first step, so the total is the approved one.
- The fee of a worker who is called for a half-built piece is the whole one.
- What stands on a piece that is still a box (a lamp on a table) waits on the floor beside it, unpacked and working.
- **In the editor** a box is shown as the finished piece, marked **To be assembled**. It can be moved, stored or sold like any other, and
  keeps its steps. It counts for the limit of 75 pieces.
- One character: beginning in one window stops the other one of the same account.
- The owner spoke of 36 products; there were 34.

### Risks and mitigations

| Risk                                               | Mitigation                                                                                      |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| The connection is lost without the room being told | Steps count until 15 s after the last sign of life; what was finished is saved as it goes.      |
| No free floor for the parts in a full flat         | They go in fewer and higher piles, and at worst over other furniture. Only the drawing suffers. |
| Room and browser count a different number of steps | The room decides; the browser asks a moment later and shows what it is told.                    |

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** `docs/game/systems.md`, `hud.md`, `world.md`, `roadmap.md` — updated.
- **Engineering Manual:** `docs/technical/persistence.md`, `networking.md`, `rendering-performance.md` — updated.
- **ADRs:** none — the room and database authority are the ones already in place.
- **Templates/governance:** none.
- **Root/project docs:** `AGENTS.md` — nothing changes: the assembly debits and credits nothing.
- **Historical records:** `docs/tasks/TASK-084.md`, `docs/reviews/TASK-084/evidence.md` — created.
- **Validation:** `npx pnpm docs:check`.
