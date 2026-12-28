# TASK-088 — Kitchen: a crash with missing furniture, and the cleanup of TASK-087

## 1. Title and task ID

- **Title:** TASK-088 — Kitchen: a crash with missing furniture, and the cleanup of TASK-087
- **Task ID:** TASK-088
- **Spec path:** `docs/specs/TASK-088-kitchen-cleanup.md`
- **Status:** implemented on branch `fix/task-088-kitchen-cleanup`, not merged or deployed.
- **Inspected state:** `main` at `cc51172` (TASK-087), 2026-12-28.
- **Dependencies:** [TASK-087](TASK-087-home-kitchen-and-wardrobe.md).
- **Readiness:** the owner approved the list of fixes and improvements.

## 2. Context

Two reviewers with a fresh context read the change of TASK-087. They found a crash, messages that say what is not so, comments and pages
that contradict the code, and code that is not used or is repeated.

The crash: the character sets off when the **first** piece of the work is there, and the scene then takes every later piece for granted. With
something on every worktop, serving a dish from the worktop throws; with no kitchen cabinet, washing up at the sink does.

## 3. Goal

Nothing the player asks of the kitchen breaks the scene, and what the game says about the kitchen is true. No recipe, price, animation or
message of the network has another shape.

## 4. Functional requirements

### 4.1 Missing furniture

- The character only sets off when the home has every piece the work goes through. It is checked again on arrival.
- Otherwise a notice names what is missing, for cooking, serving, storing and washing up.

### 4.2 What the player is told

- Until the room has sent the kitchen, both tabs of the panel say that there is no connection with the home, and not that the fridge is empty.
- The number in the tab of the fridge leaves out the dish on the worktop, which stays in the list with its mark.
- "Thrown away" is said when the room has done it. If the room refuses, only the refusal is said.

### 4.3 Servings

- The room only accepts the servings on offer: 1, 2, 4, 6 or 8. The database already refused any other.

### 4.4 Code and pages

- Comments and pages say what the code does. Code without use is removed, and what was written twice is written once.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.**
- **Performance.** The scene draws the same: the same poses and geometry at every moment, and no lower frame rate.
- **i18n.** New names of furniture in Spanish and English.
- **Security.** The check of the servings is stricter. Nothing else that the room trusts changes.

## 6. Out of scope

- An error for an unknown door: it would turn a wrong picture into a scene that is gone.
- One search for both kinds of rings in `kitchen.ts`: the room and the browser must choose the same place, for six lines less.
- One `FakeSocket` for all the tests of the rooms, and shared helpers in `verify.sql`: a task of their own.

## 7. Affected modules and files

- `apps/web/src/game/world/homeActivity.ts`, `apps/web/src/home/homeKitchen.ts` — the check of the pieces and the messages
- `apps/web/src/ui/panels/KitchenPanel.tsx`, `apps/web/src/ui/hud/menuOptions.ts` — what the panel and the menu say
- `apps/web/src/game/scene/home/activity/`, `homeFixtures.ts` — repeated and unused code
- `packages/validation`, `packages/game-config` — servings, names of furniture, comments
- **Explicitly untouched:** migrations, `HomeKitchen.ts` and `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`

## 8. Data and API contracts

`home-cook-start` has the same fields. `servings` was any integer from 1 to 8 and is now one of `SERVING_CHOICES`, the only ones the game
has ever sent. Stored data and the other messages do not change.

## 9. Security considerations

No new input, function or permission. The room still checks the furniture, the money and the time by itself.

## 10. Free-tier and deployment impact

None. There is no migration, and the game and the room can be deployed in any order.

## 11. Acceptance criteria (testable)

- [x] **AC-01.** With every worktop taken, serving from the worktop does not begin and names the free worktop.
- [x] **AC-02.** With no kitchen cabinet, washing up at the sink does not begin and names the cabinet.
- [x] **AC-03.** A piece that goes during the walk stops the work on arrival.
- [x] **AC-04.** Without news of the kitchen the panel says so in both tabs.
- [x] **AC-05.** "Thrown away" is only said once the dish is gone.
- [x] **AC-06.** The room refuses 0, 3 and 9 servings.
- [x] **AC-07.** The scene is the same as before at every moment of every activity.

## 12. Test scenarios

`homeKitchen.test.ts` has AC-01, 02, 03 and 05, and `packages/validation` has AC-06; all failed before the change. AC-04 and AC-07 are in the
[evidence](../reviews/TASK-088/evidence.md).

## 13. Open questions and assumptions

- A dish on a worktop that is covered afterwards can only be thrown away until a worktop is free again.
- If another window is cooking, the notice still says that the dish was left half done. Going on from there takes over, as before.

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** `docs/game/hud.md`, `docs/game/controls.md` — update
- **Engineering Manual:** `docs/technical/networking.md` — update
- **ADRs:** none — no decision of architecture
- **Templates/governance:** none — no rule changes
- **Root/project docs:** none — no asset or command changes
- **Historical records:** `docs/tasks/TASK-088.md`, `docs/reviews/TASK-088/evidence.md` — create
- **Validation:** `npx pnpm docs:check`
