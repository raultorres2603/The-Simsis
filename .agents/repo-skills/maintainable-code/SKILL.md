---
name: maintainable-code
description: Keep the code of The Simsis easy to read and change. Use whenever you write, change, clean up or review TypeScript, React, scene, server or SQL code in this repository.
---

# Maintainable code

## Outcome

Somebody who has not read the task can find the code, understand it and change it in one place. The change leaves no dead code, and
the size limits of the linter pass without new exceptions.

## Before writing

1. Look for what already does it. Search `packages/game-config`, `packages/validation` and the folder you are in. A second copy of
   a rule, a price, a message shape or a geometry is a defect.
2. Decide where it lives with the module map in `AGENTS.md`. Rules shared by the browser and the server go in `packages/*`.
3. Separate deciding from doing: a pure function that works out the result, with a test, and a thin layer that draws, sends or
   stores it. `surroundingsPlan.ts` with `surroundingsScene.ts`, and `homeStructure.ts` with `HouseWalls.tsx`, are examples.

## While writing

- **One job for each function.** The linter stops at a complexity of 20, 120 lines and 4 levels of nesting. Aim for far less: most
  functions here have under 40 lines.
- **One handler for each case.** A growing `switch` becomes a table or one function per case, as in `serverMessages.ts` and
  `PlazaRoom.onPlayerMessage`.
- **Name the parts of a long component** and move them out: `HomeEditorHud` is a bar, the problems, what is in hand and a catalog.
- **More than five parameters** ask for an object.
- **Names say what it is for**, in English, with the words of the game. No abbreviations that need a comment.
- **Constants have a name and a unit.** `HOME_SAVE_COOLDOWN_MS`, not `1000`.
- **Comments say why**, or what cannot be seen in the code: a rule of the owner, a limit of the browser, a value that must match the
  database. Never repeat the code. Wrap them at 100 columns; Prettier does not.
- **Export only what another file imports.** The compiler finds unused private code, not unused exports.
- **Types instead of casts.** `any`, `as unknown as` and `!` need a reason that can be read next to them.
- **What is created is freed** by the same owner: geometries, materials, textures, listeners, timers.
- **Values repeated in SQL** have a test that reads the migration and fails when they differ.

## Changing what exists

1. Run its tests. If the behaviour you touch has none, write them first and see them pass on the old code.
2. Move code and change behaviour in different commits.
3. Delete what is no longer used in the same change: code, exports, translations, styles, docs and test helpers.
4. Do not tidy unrelated files. Report what you find.

## The linter ratchet

`eslint-suppressions.json` counts the functions that were over the limits when they were introduced (TASK-079). It may only shrink:

- Never add to it, never raise a limit and never disable these rules in a file. Split the function.
- When you bring one under the limit, run `pnpm exec eslint . --prune-suppressions` and commit the file.

## Verify

- `pnpm check` passes and `eslint-suppressions.json` has not grown.
- `git diff` has no commented-out code, leftover logs or names from an abandoned idea.
- Read the diff once as the next person: anything that needed an explanation in the pull request needs a better name or a comment.
