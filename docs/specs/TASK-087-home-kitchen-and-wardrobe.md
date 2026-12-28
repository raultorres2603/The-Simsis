# TASK-087 — Using the furniture: right click, the wardrobe and the kitchen

## 1. Title and task ID

- **Title:** TASK-087 — Using the furniture: right click, the wardrobe and the kitchen
- **Task ID:** TASK-087
- **Spec path:** `docs/specs/TASK-087-home-kitchen-and-wardrobe.md`
- **Status:** implemented on branch `feature/task-087-home-kitchen-and-wardrobe`, not merged or deployed.
- **Inspected state:** `main` at `a0af336` (TASK-086), 2026-12-27.
- **Dependencies:** TASK-055 (needs), TASK-070 (meals), TASK-076 (home furniture), TASK-084 (hands and bodies at work).
- **Readiness:** the owner reviews the figures of section 13 in the pull request; none blocks the implementation.

## 2. Context

Homes are furnished, but the wardrobe, the kitchen and the appliances are scenery. The character is edited from a card of the HUD,
anywhere. A left click both walks and acts, so a click near a sofa opens a menu when the player only wanted to walk past it.

## 3. Goal

Furniture is used. The wardrobe is where the character changes, the fridge is where cooking begins, in the way of The Sims 4, and the plates
are washed. Every step is seen: doors open, food is cut, the oven lights up. Left click walks and right click acts.

## 4. Functional requirements

### 4.1 Right click

- **Left click** walks, and a double one runs. It never opens a menu, enters a shop or goes through a door.
- **Right click** acts on what is under the pointer, on every map: seats, beds, counters, doors, boxes, the wardrobe, the fridge, food and
  plates. Where there is nothing to do it does nothing.
- On a touch screen, holding a finger for half a second is the right click.
- It works in both control modes. The wardrobe, the fridge, the dish on the worktop and the dirty plates also have a button in the HUD.

### 4.2 The wardrobe

- The character is edited only at a wardrobe of the player's own home. A right click on one takes the character there, both doors open and
  then the editor appears. Closing it closes the doors.
- The two buttons of the HUD that opened the editor do the same at home, and say what is missing anywhere else.
- A wardrobe that is stored, on order or in its box cannot be used.
- Trying on and buying clothes in the shops does not change.

### 4.3 Recipes and what they need

A right click on the fridge opens the kitchen: the recipes, and what is inside.

| Recipe            | Price a serving | Hunger | Keeps in the fridge | On a plate | It needs, besides the fridge and a kitchen cabinet |
| ----------------- | --------------- | ------ | ------------------- | ---------- | -------------------------------------------------- |
| Ham baguette      | 1.60 €          | 35     | 2 h                 | no         | worktop                                            |
| Garden salad      | 1.90 €          | 35     | 2 h                 | yes        | worktop                                            |
| Potato omelette   | 1.30 €          | 45     | 4 h                 | yes        | worktop, hob                                       |
| Pasta with tomato | 1.20 €          | 50     | 4 h                 | yes        | worktop, hob                                       |
| Grilled salmon    | 4.50 €          | 55     | 3 h                 | yes        | worktop, hob                                       |
| Roast chicken     | 2.80 €          | 65     | 4 h                 | yes        | worktop, oven                                      |
| Vegetable lasagna | 2.40 €          | 60     | 5 h                 | yes        | worktop, hob, oven                                 |
| Margherita pizza  | 2.10 €          | 55     | 4 h                 | yes        | worktop, oven                                      |

- The player chooses 1, 2, 4, 6 or 8 servings. The price is for all of them and is charged when the recipe is chosen.
- What is missing is said on the recipe, which cannot be chosen. A piece counts when it is in its place, delivered and put together, and a
  worktop when nothing stands on it.

### 4.4 Cooking

- The character does it step by step, each where it belongs: takes the ingredients out of the fridge, the tools out of the cabinet, cuts
  the food slice by slice, cooks it on the hob, puts the dish in the oven, which lights up, waits, and takes it out.
- A bar in the HUD says the step, with a button to stop. Walking away stops too. What is paid is not lost: the finished steps stay, and the player
  goes on from the fridge or the HUD, also after a reload. An unfinished dish can be thrown away. There is one at a time.
- When it is done, the dish is on the worktop with its servings. Another recipe waits until it is served, stored or thrown away.

### 4.5 Food

- A right click on the dish: **have a serving**, **store in the fridge** or **throw away**. The fridge lists what it holds, with its servings and how long
  it keeps, and serves from there.
- **It goes off.** A dish keeps 30 minutes on the worktop and the hours of its recipe in the fridge. The clock runs only while the player is connected, on
  any map. What has gone off cannot be served, only thrown away.
- The fridge holds 8 dishes.
- A serving is taken in the hands and eaten as the food of the cafés: at a table, on any seat or standing. It fills the hunger of its recipe.

### 4.6 Plates

- There are 8 plates, in one kitchen cabinet. A serving that goes on a plate needs a clean one.
- After eating, the dirty plate stays where it was eaten: on the table, or on the floor beside the character. The baguette leaves nothing.
- Nobody sits to eat in front of a dirty plate.
- A right click on it: **wash up**, which needs a kitchen sink, or **put in the dishwasher**, which is disabled without one.
- Washing up: the character takes the plate to the sink, turns the tap on and scrubs it, takes it to the cabinet it came from, opens it and puts it on
  the pile. With the dishwasher, opens it and puts the plate in the rack.

## 5. Non-functional requirements

- **Zero cost, no new dependencies or downloads.** Everything is procedural, with the materials there were.
- **Performance.** Nothing is added to a home where nobody is doing anything, but the dishes and plates that are out. No light is added: a new one
  compiles every material again. Limits, written before measuring: against `main` in the same session, at most 5 % less FPS and 10 % more p95 in an
  idle flat; and at least 28 FPS of the 30 of the cap while cooking.
- **Tiers.** On Low the props are simpler and there is no steam. Everything can still be told apart.
- **Accessibility.** The menus work with the keyboard, disabled options say why in text, and there is a button for each action. The
  animation is the content the player asked for, so reduced motion does not remove it.
- **i18n.** Spanish and English complete.
- **Security.** The browser never says what something costs, how many servings are left or how long it took: section 9.

## 6. Out of scope

Cooking skill, burning food, quality of dishes, cooking for other players, reheating, groceries, broken appliances, cleaning anything but
plates, rubbish, and using the bathroom, the television or the washing machine. Another window of the same account sees the character walk
and the result, not the work of the hands.

## 7. Affected modules and files

| Path                                                                                | Change                                                                      |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `supabase/migrations/20270101000100_home_kitchen.sql`                               | Recipes, the dish being cooked, food, plates, the online clock              |
| `packages/game-config/src/recipes.ts`, `kitchen.ts`                                 | Recipes and steps; which piece does what, where to stand, where things rest |
| `packages/game-config/src/meals.ts`                                                 | Home dishes are eaten like the food of the cafés                            |
| `packages/game-types`, `packages/validation`                                        | Protocol 15                                                                 |
| `apps/game-server/src/kitchen/`, `rooms/HomeKitchen.ts`                             | The room pays, counts the time, serves and washes                           |
| `apps/web/src/home/homeKitchen.ts`, `game/world/homeActivity.ts`                    | What the browser knows of the kitchen, and what the character is asked      |
| `apps/web/src/game/scene/home/activity/`                                            | The furniture that opens, the food, and what the body does                  |
| `apps/web/src/game/systems/sceneAction.ts`, `sceneTarget.ts`, `game/GameCanvas.tsx` | Right click and long press                                                  |
| `apps/web/src/ui/panels/KitchenPanel.tsx`, `ui/hud/ActionMenu.tsx`                  | The kitchen, and one menu for seats, food and plates                        |

Untouched: the handbook, the art direction, the shops, the plaza scene and the home editor.

## 8. Data and API contracts

Protocol 15. From the browser: `home-cook-start` (recipe, servings, expected price, request id), `home-cook` (`resume`, `stop`, `discard`),
`home-food` (`serve`, `store`, `discard`) and `home-plate` (the plate and how). From the room: `home-kitchen`, the whole kitchen after each
change and on entering; `home-serving`, the receipt of a serving, only to who took it; and `home-kitchen-rejected`. `player-action.itemId` can
be a recipe. Types are in `packages/game-types` and schemas in `packages/validation`.

The database is described in [Persistence](../technical/persistence.md#the-kitchen-task-087).

## 9. Security considerations

- The room takes the account from the verified socket, and only that of the owner of the home. It checks the pieces with the shared rules.
- `home_cook_start` is the only function that moves money: it takes the price from `recipes`, debits with a condition and is bound to its request id.
  Nothing here gives money back.
- Food only comes out of a dish that was paid and had its time, by the clock of the database. A serving is a receipt that is used once.
- Every table has RLS and no write grant for the browser. Every function is for `service_role` alone.
- New messages have a limit of size and of pace.

## 10. Free-tier and deployment impact

| Area              | Task use                                                                                                                | Guardrail                                                       |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Database requests | One a minute for each connected player, for the clock                                                                   | Same pace as the needs; a failed one is made up for by the next |
| Database rows     | At most 9 dishes, 8 plates and one unfinished dish a home                                                               | Limits in the functions                                         |
| Deployment        | A migration that adds and replaces `consume_order`, which still takes the orders of the cafés; then game server and web | Protocol 15 makes old tabs reload                               |

## 11. Acceptance criteria (testable)

- [x] **AC-01.** Left click on a seat, a counter or a door only walks; right click acts. Same with a long press.
- [x] **AC-02.** The editor of the character opens only at a wardrobe, after its doors are open, and they close after it.
- [x] **AC-03.** Choosing a recipe charges its price for the servings, once, however many times the request arrives.
- [x] **AC-04.** Without an oven, roast chicken says so and cannot be chosen. The same for each piece.
- [x] **AC-05.** Each recipe shows its own steps, with the food cut, cooked and in the lit oven.
- [x] **AC-06.** Stopping keeps the finished steps, also after a reload.
- [x] **AC-07.** Servings are counted down, from the worktop and from the fridge.
- [x] **AC-08.** Food goes off with the time connected and not with the time away, and then it cannot be served.
- [x] **AC-09.** A plated dish leaves a dirty plate where it was eaten; the baguette does not.
- [x] **AC-10.** Washing up ends with the plate in the cabinet. The dishwasher is disabled without one.
- [x] **AC-11.** The browser can neither write the tables nor call the functions.
- [x] **AC-12.** `pnpm check` passes, and the flat holds the limits of section 5.

## 12. Test scenarios

Unit tests for the recipes, the choice of pieces, the timeline of each recipe and the drift with the migration; tests of the room with a
store that behaves as the database; `supabase/local/verify.sql` for money, clocks, limits and grants; and the whole path in a browser against the
local stack, with pictures of each step on desktop and mobile. Results are in the [evidence](../reviews/TASK-087/evidence.md).

## 13. Open questions and assumptions

### For the owner to confirm

- The prices, the hunger, the hours and the number of plates and dishes of section 4 are proposals.
- Doors and counters also moved to right click, so that one rule holds everywhere.

### Assumptions

- There is one appliance with hob and oven, so both come and go together.
- A plate put in the dishwasher is clean at once.

### Risks and mitigations

| Risk                                           | Mitigation                                                                                |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Players do not find the right click            | The hint of the controls says it, and a left click on something to use reminds of it once |
| A kitchen where the pieces are far apart       | Walking is part of each step and adapts to the distance                                   |
| Changing the furniture with food or plates out | Their place is worked out from the furniture there is, not stored as a height             |

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** `docs/game/controls.md`, `docs/game/systems.md`, `docs/game/hud.md`, `docs/game/world.md`, `docs/game/characters.md` — update
- **Engineering Manual:** `docs/technical/persistence.md`, `docs/technical/networking.md`, `docs/technical/architecture.md`,
  `docs/technical/rendering-performance.md` — update
- **ADRs:** none — no decision of architecture
- **Templates/governance:** `AGENTS.md` — the rule of the two buttons
- **Root/project docs:** none — no asset or command changes
- **Historical records:** `docs/tasks/TASK-087.md`, `docs/reviews/TASK-087/evidence.md` — create
- **Validation:** `npx pnpm docs:check`
