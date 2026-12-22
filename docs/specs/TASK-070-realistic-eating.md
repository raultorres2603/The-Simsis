# TASK-070 — Realistic eating and drinking

## 1. Title and task ID

- **Title:** TASK-070 — Realistic eating and drinking
- **Task ID:** TASK-070
- **Spec path:** `docs/specs/TASK-070-realistic-eating.md`
- **Status:** implemented on branch `feature/realistic-eating`, not merged, not deployed.
- **Dependencies:** TASK-041 (cafés), TASK-055 (needs), TASK-057 (animation variants).

## 2. Context

Every café item was finished in one 4.5 s gesture, carried in one hand that swung with the walk, and
other players never saw the item. The project owner asked for bites that depend on the item, a bowl held
with both hands, a drink carried level, and a table mode with a plate and cutlery.

## 3. Goal

Eating and drinking look believable for all eleven café items, standing, walking and at a café table,
for the player and for everyone watching.

## 4. Requirements

1. **Portions per item** (`cafe.ts`): croissant 2 bites, sandwich 5, salad 8; espresso 2 sips, cortado 3,
   cappuccino and orange juice 4, latte, matcha, hot chocolate and iced coffee 5. `meals.ts` derives the
   duration and every phase from the item id; the item visibly shrinks after each portion.
2. **Carry:** upper arm down and forearm level (90°) with a drink that stays upright while walking; the
   salad bowl in both hands; croissant and sandwich in one.
3. **In the hand:** drinks tilt further as they empty, the sandwich is bitten with both hands, the salad is
   eaten with a fork while the left hand keeps the bowl. Walking does not interrupt it.
4. **At a table:** a café chair that faces a table advertises `dine` next to `sit`. The menu offers it only
   while an item is held ("Eat at the table" or "Drink at the table"). The character walks there, turns to
   the table, puts the dish down (1.9 s), sits, and then eats: fork and knife for the sandwich, fork for the
   salad, hands for the croissant, cup lifted from its saucer for drinks.
5. **Authority:** taking the seat consumes nothing. Once seated the client sends the existing `eat` or
   `drink` with the receipt; the room consumes it once, restores the need and broadcasts the item id it read
   from the receipt. Leaving before that keeps the item.
6. **Leaving during a meal**, changing map or disconnecting ends it. The need was already restored in full, so nothing is lost.
7. Wave is blocked while eating. A wave with an item in the hand passes it to the left hand.

## 5. Design

- `armRig.ts` is a two-bone arm solver plus finger curl. It turns bones from their measured rest
  orientation, so one implementation drives both character rigs.
- `mealLayer.ts` runs after the mixer, over any leg animation. It poses the item in world space first and
  makes the hands follow it.
- `mealMeshes.ts` builds bread, bowl, plate and cutlery once per item and stage and shares them.
- `ClipPhaseProfile.leadInSeconds` holds the sit-down clip while the dish is served.
- Rejected: authored clips. None of the licensed libraries has seated cutlery or two-hand bowl clips, and a
  clip cannot follow an item that shrinks or a table at a given place.

## 6. Out of scope

Lounge sofas with coffee tables, needs restored bite by bite, hunger penalties, and showing a carried item to
other players before it is eaten.

## 7. Affected modules and files

`packages/game-config` (`cafe`, `meals`, `actions`, `interactables`, `worlds/fixtures`, `i18n`),
`packages/game-types`, `packages/validation`, `apps/game-server/src/rooms/PlazaRoom.ts`, and in `apps/web`
the scene, cosmetics, interactions, stores, room client and HUD menu.

## 8. Data and API contracts

- `PROTOCOL_VERSION` 6: adds the `dine` action id and `player-action.itemId` (one of the café ids).
- No database change.

## 9. Security considerations

The browser never names the item it eats; the message schema rejects the field. The server only accepts
`dine` on a seat whose catalogue entry has a table. The order id stays private.

## 10. Free-tier and deployment impact

One extra room message per table meal. Deploy the game server first, then the web client.

## 11. Acceptance criteria

- [x] Portions and durations per item, tested for all eleven items in both places.
- [x] Elbow between 80° and 100° and a vertical cup, tested on both rigs.
- [x] Both hands on the bowl, tested on both rigs.
- [x] Serve, sit, eat with the right cutlery, and leave, seen by the player. A second player sees the same,
      with an empty plate until the first bite.
- [x] The receipt is consumed once, only after sitting down.

## 12. Test scenarios

See the [evidence file](../reviews/TASK-070/evidence.md).

## 13. Open questions and assumptions

- The sandwich, croissant and salad can still be eaten away from a table; the owner's text asked for a table
  only to eat from a plate.
- With fork and knife the fork is in the left hand, as is usual in Spain.

## 14. Documentation impact

- **Documentation required:** yes.
- **Game Codex:** `docs/game/systems.md`, `hud.md`, `controls.md`, `world.md`, `characters.md`.
- **Engineering Manual:** `docs/technical/networking.md`, `character-animation.md`, `testing.md`,
  `assets-licensing.md`, `rendering-performance.md`.
- **ADRs:** none — no stack, cost or security-model change.
- **Historical records:** `docs/tasks/TASK-070.md`, `docs/reviews/TASK-070/evidence.md` and this spec.
- **Validation:** `npx pnpm docs:check`.
