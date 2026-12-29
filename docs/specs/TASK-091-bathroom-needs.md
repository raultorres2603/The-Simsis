# TASK-091 — Bladder and hygiene: toilets, showers and bathtubs

## 1. Title and task ID

- **Title:** TASK-091 — Bladder and hygiene: toilets, showers and bathtubs
- **Task ID:** TASK-091
- **Spec path:** `docs/specs/TASK-091-bathroom-needs.md`
- **Status:** implemented on branch `feature/task-091-bathroom-needs`, not merged or deployed.
- **Inspected state:** `main` at `8df8982` (TASK-089 and TASK-090), 2026-12-28.
- **Dependencies:** TASK-055 (needs), TASK-074 (inner doors), TASK-076 (home furniture), TASK-087 (right click), TASK-090 (hands and bodies).
- **Readiness:** the owner reviews the figures of section 13 in the pull request; none blocks the implementation.

## 2. Context

Characters are hungry, thirsty and tired, but the bathroom of every flat is only furniture.

## 3. Goal

Two more needs that are met in the bathroom, in the way of The Sims 4: the character goes to the toilet, undresses, washes behind a mosaic
and dresses again. Whoever washes has the bathroom for them alone.

## 4. Functional requirements

### 4.1 The needs

- **Bladder** empties in 75 active minutes and **Hygiene** in 150. They begin full, are saved, private and owned by the server like the other three.
- The toilet gives back all of Bladder, and the shower and the bathtub all of Hygiene.

### 4.2 The toilet

- A right click on a toilet offers **Use the toilet**. The Home panel has a button for the nearest one.
- The room picks by chance what it is for: one time in three to poo, and otherwise to pee.
- **Men pee standing** and **women sitting**. Everybody sits to poo.
- The lid goes up and comes down, the trousers go down to the ankles and up again, and the toilet is flushed.

### 4.3 The shower and the bathtub

- A right click offers **Take a shower** or **Take a bath**, and the Home panel has one button for the nearest of them.
- There is a **bathtub** in the catalog, for 599 €. It fills while the character undresses and empties afterwards.
- The character takes the shoes, the top and the trousers off, one after another, and **leaves them tidy**, in the first of these that is in the room,
  free and within reach: a coat stand, where they hang; a table or a low piece with a free top; the lid of the toilet; the laundry basket; the floor.
- They step over the edge, turn the water on, wash, come out and dress in the opposite order.
- A dress comes off with the top. Hats, glasses, necklaces and bags go with it. Hair and jewellery stay.

### 4.4 The mosaic

- From before the first garment that shows the body until after the last one, squares of skin colour cover it. On the toilet they cover the
  hips, and only the groin of who stands. In the water they cover the chest.
- **Everybody in the room sees the same.** On the lowest graphics, where other players are simple figures, those have the squares too.

### 4.5 The closed bathroom

- It closes only to wash. The room of a shower is the one between its walls and doors.
- **Whoever is inside leaves first.** Their character walks out by itself and the player cannot stop it. Then the door closes and the clothes
  come off. Until then the bather waits and may call it off. After 10 seconds the room takes out whoever is still there.
- **Nobody comes in** until the bather is dressed. The door stays closed, the character stops before it and the player reads why.
- **A shared bathroom does not close.** That is any shower with no door between it and the way in. A public one with many showers will be so;
  there is none in the game yet.
- Using the toilet does not close the room, but nobody can undress in it meanwhile.

### 4.6 While it lasts

- The character does not take orders. A bar in the HUD says what they do, with **Finish** to end the main part before its time: the need
  comes back by the share that is done, and the character still dresses.
- Without a connection it ends at once, the bathroom opens, and what was done counts.

## 5. Non-functional requirements

- The room owns the act, the clock, the closed room and the needs. The browser only says which piece, and that it wants to finish.
- No position crosses the wire during a visit: every browser works it out from where it began.
- The mosaic is geometry of the scene, with no second drawing of it, so every renderer and quality has it.
- An idle flat loses no more than 5 % of its frames and 1.5 ms at p95 in any repeat of the matched benchmark.

## 6. Out of scope

A public bathroom, consequences of an empty bar, washing the hands, towels, sound, and guests in a home: a home still admits only its account, so
today the other people in a bathroom are other windows of it.

## 7. Affected modules and files

| Path                                                    | What                                                               |
| ------------------------------------------------------- | ------------------------------------------------------------------ |
| `packages/game-config/src/bathroom.ts`                  | The steps, where the clothes go, the room that closes, the way out |
| `packages/game-config/src/needs.ts`                     | The two needs                                                      |
| `packages/game-types`, `packages/validation`            | Protocol 16                                                        |
| `apps/game-server/src/rooms/HomeBathroom.ts`            | Who is in a bathroom, with `bathing.ts`                            |
| `apps/web/src/game/world/bathroom.ts`                   | What the player asks for, the way out and the closed door          |
| `apps/web/src/game/scene/home/bathroom/`                | The body, the clothes and the water                                |
| `apps/web/src/game/scene/modesty/`                      | What is off, and the mosaic                                        |
| `apps/web/src/game/scene/workLayer.ts`                  | Sitting on something, and stepping over something                  |
| `supabase/migrations/20270102000100_bathroom_needs.sql` | Two columns, `needs_save` and the price of the bathtub             |

## 8. Data and API contracts

The messages are in [Networking](../technical/networking.md#home-messages-task-076) and the database in
[Persistence](../technical/persistence.md#needs-and-café-food-task-055). `needs_save` takes the two new values with a default, so the game server that is
deployed goes on working on the new database.

## 9. Security considerations

The room checks that the piece exists, can be used and is within one metre; that nobody uses it; and each step into a closed room. The browser
never says which act, how long, or how much of a need. Tries are half a second apart. `needs_save` stays for `service_role` alone.

## 10. Free-tier and deployment impact

No new service or asset. One message to the room at the beginning and one at the end of a visit. The migration goes before the servers, and these before
the web: a v15 browser is told to reload.

## 11. Acceptance criteria (testable)

- [x] **AC-01.** Bladder and Hygiene drain, are shown, and come back after a reload.
- [x] **AC-02.** The toilet offers its action, and what it is for is by chance and decided by the room.
- [x] **AC-03.** A man pees standing and a woman sitting; both sit to poo.
- [x] **AC-04.** Showers and bathtubs offer their action; undressing, washing and dressing are seen, in that order.
- [x] **AC-05.** The clothes hang from a coat stand, or lie folded on a table, on the lid of the toilet or on the floor, in that order.
- [x] **AC-06.** No part of the body is bare without the mosaic, in any frame, for the player or for the others.
- [x] **AC-07.** Whoever is in the bathroom walks out by themselves, and clicks and keys do not stop it.
- [x] **AC-08.** Nobody gets in until the bather is dressed, not even with a modified browser. Then anybody does.
- [x] **AC-09.** A shower without a door of its own does not close anything.
- [x] **AC-10.** Finishing early gives back only a share. Losing the connection opens the bathroom.
- [x] **AC-11.** A game server from before the migration can still save three needs.

## 12. Test scenarios

Unit tests of the steps, the clothes and the room (`bathroom.test.ts` in `game-config`), of the room server (`bathroom.test.ts` in `rooms`), of the browser
(`bathroom.test.ts` in `world`), of what is on in every frame (`visitTimeline.test.ts`), of the squares (`mosaicCells.test.ts`), of the body (`workLayer.test.ts`) and
of the clothes (`makehuman.test.ts`); `supabase/local/verify.sql` for the migration; and two windows of an account on the local stack. Results
are in the [evidence](../reviews/TASK-091/evidence.md).

## 13. Open questions and assumptions

### For the owner to confirm

- The 75 and 150 minutes, the one in three, and the 599 € of the bathtub are proposals.
- A public bathroom needs a place and a design. The rule for it is written and tested.

### Assumptions

- The two character models are the man and the woman.
- Undressing is private in the same room as the washing: a shower in a bedroom closes the bedroom.

### Risks and mitigations

| Risk                                  | Mitigation                                                               |
| ------------------------------------- | ------------------------------------------------------------------------ |
| Somebody stays inside on purpose      | The room takes them out after 10 seconds                                 |
| The bather closes the browser         | The end of the connection opens the bathroom                             |
| The furniture changes during a visit  | Nothing is saved while somebody is in a bathroom                         |
| The mosaic leaves a hole in some pose | The capsules are wider than the body, and the skin has painted underwear |

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** `docs/game/systems.md`, `docs/game/hud.md`, `docs/game/world.md`, `docs/game/controls.md`, `docs/game/characters.md` — update
- **Engineering Manual:** `docs/technical/networking.md`, `docs/technical/persistence.md`, `docs/technical/architecture.md`,
  `docs/technical/rendering-performance.md` — update
- **ADRs:** none — no decision of architecture
- **Templates/governance:** none
- **Root/project docs:** none — no asset or command changes
- **Historical records:** `docs/tasks/TASK-091.md`, `docs/reviews/TASK-091/evidence.md` — create
- **Validation:** `npx pnpm docs:check`
