# TASK-082 — Home delivery: workers, door, boxes, hand truck and unpacking

## 1. Title and task ID

- **Title:** TASK-082 — Home delivery: workers, door, boxes, hand truck and unpacking
- **Task ID:** TASK-082
- **Spec path:** `docs/specs/TASK-082-home-delivery.md`
- **Status:** implemented on branch `feature/task-082-home-delivery`, not merged, not deployed.
- **Dependencies:** TASK-076 (the editor), TASK-077 (walls), TASK-078 (the landing behind the front door).
- **Readiness:** no open decisions.

## 2. Context

Third of the four deliveries of the interior editor that the owner approved on 2026-12-23
([TASK-076](TASK-076-home-editor.md#2-context)). Until now what was bought stood in its place as soon as the ticket was paid.

## 3. Goal

What a player buys is brought home. Workers wait at the front door until the player opens to them; they carry the boxes in, with a
hand truck when they are heavy, open each one where the piece goes and leave it ready to use.

## 4. Functional requirements

### 4.1 The order

- Every piece bought is on order until a worker leaves it installed. It belongs to the player from the moment it is paid.
- Paying tells that the workers are on their way. They are at the door 10 seconds later and wait there for ever.
- Until they come in, the place of each piece is marked on the floor with tape and nobody walks through it: the flat that was
  checked and paid is the one that is walked. The seats and beds on order cannot be used.
- The editor stays open to changes while they wait: a piece on order can be moved, stored or sold like any other. More purchases
  join the same visit, which arrives 10 seconds after the last one. One stored on order comes with the visit after it is placed.

### 4.2 The door

- An icon over the front door, a head with a spanner, says that they are there. The HUD has the same button, for the keyboard and
  for screen readers.
- Pressing it takes the character to the door. The door opens, the character greets, and the first worker greets back.
- The player may leave home, before or after opening.

### 4.3 The work

- One worker for up to 2 minutes of unpacking, two for up to 5 and three for more. They share the pieces and work at once.
- An appliance takes 25 seconds to unpack and anything else 15, after carrying it to its place. Rugs go first, then what stands
  on the floor, then what hangs, then what stands on something: nobody waits for a table that has not come.
- Each box is seen opening: the tape is cut, the four flaps open, the protection comes out, and the cardboard is folded down around
  the piece. What hangs is lifted from its box to the wall, and a rug is unrolled.
- The piece can be used as soon as it is unpacked. The workers take the cardboard with them, and the door closes behind the last.
- The clock is the server's. Closing the game changes nothing: on coming back the work is where it should be, or finished.
- While they work the editor does not open and nothing can be saved. The HUD says how many pieces are ready.

### 4.4 Money

Delivery and unpacking are free, and the ticket says so. The paid assembly service comes with delivery 4.

## 5. Non-functional requirements

- **Zero cost, no new dependencies or downloads.** Boxes, hand truck and door are procedural; the workers are the characters
  there already are, in clothes of the shop catalog.
- **Performance.** Nothing is added to a flat without a delivery except the leaf of the door. Results in the
  [evidence](../reviews/TASK-082/evidence.md).
- **Tiers.** On Low the workers are the same silhouettes as any other character, and the boxes have no drawing.
- **Accessibility.** State in text in a live region; the action has a button of the HUD; reduced motion stops the icon.
- **i18n.** Spanish and English complete.

## 6. Out of scope

Assembly piece by piece, by a worker or by the player, and its price (delivery 4): until then a piece of furniture comes out of
its box assembled, and a sofa or a bed that would not fit through the door unfolds as it does. Opening appliances. Workers as
obstacles: the player and they walk through each other.

## 7. Affected modules and files

| Path                                                                 | Change                                               |
| -------------------------------------------------------------------- | ---------------------------------------------------- |
| `supabase/migrations/20261229000100_home_delivery.sql`               | Pieces on order, arrival and start of the workers    |
| `packages/game-config/src/homeDelivery.ts`                           | Who brings what, by where and when                   |
| `packages/game-types`, `packages/validation`                         | Protocol 12                                          |
| `apps/game-server/src/home/homeStore.ts`, `rooms/`                   | Opens the door and keeps what is on order closed     |
| `apps/web/src/home/homeDelivery.ts`, `game/world/receiveDelivery.ts` | What is missing at each moment; the walk to the door |
| `apps/web/src/game/scene/home/delivery/`                             | Workers, boxes, hand truck, tape and icon            |
| `apps/web/src/game/scene/home/FrontDoor.tsx`, `houseShell.ts`        | A door that opens, in a hole of the wall             |
| `apps/web/src/game/scene/workLayer.ts`, `CharacterModel.tsx`         | Hands on things, bending and crouching               |
| `apps/web/src/ui/home/DeliveryStatus.tsx`                            | State and button in the HUD                          |

## 8. Data and API contracts

See [Home delivery](../technical/persistence.md#home-delivery-task-082) and
[Home messages](../technical/networking.md#home-messages-task-076).

## 9. Security considerations

- `home-delivery-open` has no contents. The room checks who asks, that they stand by the door and when they last asked, works
  out the times itself, and `home_delivery_start` checks that they name exactly what is on order.
- `installed_at` has no browser grant to write. Skipping the workers would only give the use of something already paid.
- `home_delivery` runs with the rights of who calls it, so RLS leaves each player their own.
- No new way for value to move: delivery is free and credits nothing.

## 10. Free-tier and deployment impact

One timestamp per piece and two per home. No timers in the room: every state comes from comparing times. **Migrate, then deploy
the server and the web together;** open tabs must reload (protocol 12). What homes already have counts as installed.

## 11. Acceptance criteria (testable)

- [x] **AC-01 — Plan.** Every product, wherever it goes, has a worker who can walk to it; crews, order and times follow 4.3
      (`homeDelivery.test.ts`).
- [x] **AC-02 — Database.** Purchases are on order; only the exact list starts, once, and not before the workers arrive; nothing
      is saved while they work (`verify.sql`).
- [x] **AC-03 — Authority.** The browser cannot install a piece nor open for another player (`verify-local-supabase.sh`), and the
      room refuses from far away and keeps the seats on order closed (`home.test.ts`).
- [x] **AC-04 — Door.** Icon and HUD button take the character to the door, which opens; both greet (live).
- [x] **AC-05 — Boxes.** A box with hand truck, one by hand, one on a worktop, one for the wall and a rug are carried and opened
      without anything out of place (seen at several moments of each).
- [x] **AC-06 — Clock.** After a reload in the middle the work goes on where it was; after leaving, it is finished (live).
- [x] **AC-07 — Interface.** Desktop and mobile, both languages, keyboard ([evidence](../reviews/TASK-082/evidence.md)).

## 12. Test scenarios

### TS-01 — A fridge

1. At home, buy a fridge and pay. Expected: "the workers are on their way", tape on the floor, and 10 seconds later the icon.
2. Press it. Expected: the character walks, the door opens, both greet, and a worker brings the box in on a hand truck.
3. Reload half-way. Expected: the worker is where the clock says. When he leaves, the fridge stays and the door closes.

## 13. Open questions and assumptions

### Owner decisions (2026-12-23)

- Number of workers, 25 seconds per appliance, free delivery, workers who wait without a limit, and the server's clock.

### Assumptions

- 15 seconds for what is not an appliance, until assembly replaces it.
- A piece on order sells for 95 % too: it was paid, and the rule has no exceptions.

### Risks and mitigations

| Risk                                                  | Mitigation                                                                    |
| ----------------------------------------------------- | ----------------------------------------------------------------------------- |
| Room and browser work out different times             | What is installed is what the database says; the plan only moves the workers. |
| A deploy in the middle of a delivery changes the plan | The same: at worst a worker is seen in another place.                         |

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** `docs/game/world.md`, `systems.md`, `hud.md`, `roadmap.md` — updated.
- **Engineering Manual:** `docs/technical/persistence.md`, `networking.md`, `rendering-performance.md` — updated.
- **ADRs:** none — the room and database authority are the ones already in place.
- **Templates/governance:** none.
- **Root/project docs:** none — no new asset or command.
- **Historical records:** `docs/tasks/TASK-082.md`, `docs/reviews/TASK-082/evidence.md` — created.
- **Validation:** `npx pnpm docs:check`.
