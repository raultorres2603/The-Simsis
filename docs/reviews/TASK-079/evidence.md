# TASK-079 evidence — code that is easy to maintain

Date: 2026-12-24. Baseline: `c5b4763`, the last commit of TASK-078.

## Before and after

ESLint with the limits of the task, on code without tests; Knip 6 and jscpd 5 from a temporary folder, not installed in the project.

| Measure                                               | Before  | After              |
| ----------------------------------------------------- | ------- | ------------------ |
| Complexity of the function that handles room messages | 119     | under 20           |
| The same in the server, and its lines                 | 92, 409 | under 20           |
| Unused files, and exports that nothing imports        | 1, 105  | 0, 0               |
| Duplicated lines                                      | 0.36 %  | not measured again |
| Build context sent for the images                     | 6.2 GB  | 104 MB             |

46 files are left over some limit: 40 functions by length, 27 by complexity and 6 places by nesting.

## Checks

| Check                                                                                                                 | Result |
| --------------------------------------------------------------------------------------------------------------------- | ------ |
| `serverMessages.test.ts` on the code before the change, and after it                                                  | Pass   |
| `pnpm check`: format, docs, lint, types, tests and builds                                                             | Pass   |
| `node --test scripts/skill-routing.test.mjs`                                                                          | Pass   |
| A function of 133 lines is refused by `pnpm lint`, and so is a count that is higher than what there is                | Pass   |
| `podman compose --profile test run --rm --no-deps check`, which already failed in `main`: it could not see `.agents`  | Pass   |
| `podman compose --profile test run --rm --no-deps smoke` on the new images: seats, collisions, limits, disconnections | Pass   |

## The timing tests of the paths

They failed now and then, in CI (#72 and #73) and here, on code that had not changed: one pause of the machine was enough. The three
copies of the measurement are one now (`pathTiming.ts`), which keeps the quietest of five batches and the same budgets.

| `turbo run test --force`, six times, with the containers running | Failed |
| ---------------------------------------------------------------- | ------ |
| Before                                                           | 4 of 6 |
| After                                                            | 0 of 6 |

The first version of the new tests measured too many paths and ran out of time in the CI of TASK-080. The figures are of the version
that is left.

A path that takes 6 ms is still over the budget of 5 ms. With twice as many busy loops as cores for the whole run, the new tests fail
as well: there the machine is slow, not only disturbed.

## In the game

On the new images, with a new account: taking a piece, arrows, `R`, `Escape`, dragging a plant, `Ctrl+Z` and
`Ctrl+Shift+Z`, a floor chosen and applied with the keyboard, a wall by dragging and undone, and the ticket opened with `Enter` and
paid. 4,280.94 € were charged, the same as the ticket and the database say. A wall through a bookcase kept the draft from being saved.

## Not run

- A frame rate benchmark: no drawing code changed, only what was not used.
- The scenes that are still over the limits were not touched.
- An independent review.
