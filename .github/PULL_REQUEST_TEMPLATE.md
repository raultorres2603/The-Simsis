<!--

Title: one line, specific enough to identify the change on its own.
Good:  "feat: networked Wave emote with server-authoritative cooldown"
Bad:   "update", "fixes", "TASK-006"

-->

## Summary

<!-- What does this change do, and why? Two to five sentences a player or a new contributor can read
without opening the diff. -->

## Added

<!-- New features, files, systems, assets, settings, tests. Write "None" if there is nothing. -->

-

## Changed

<!-- Behavior, defaults, configuration, UI, protocol, performance, naming, existing tests. -->

-

## Removed

<!-- Deleted features, files, dependencies, settings, dead code, deprecated paths. Write "None" if
nothing was removed. -->

-

## Verification

<!-- Only commands that were actually run, with results. Never claim a check passed without reading
its output. -->

| Check                                          | Result |
| ---------------------------------------------- | ------ |
| `npx pnpm check`                               |        |
| `npx pnpm docs:check`                          |        |
| `npx pnpm security:scan` (mandatory)           |        |
| `node scripts/verify-assets.mjs`               |        |
| `podman compose --profile test run --rm smoke` |        |

Manual / browser verification:

- [ ] Desktop viewport
- [ ] Mobile viewport
- [ ] Two-tab / multiplayer behavior
- [ ] Other (describe below)

## Documentation

<!-- Spec §14 files updated, task record status, evidence links. -->

- Spec:
- Task record:
- Evidence:

## CI status

<!-- Required checks must be green before this PR is reported as ready. List the check names and the
final status, plus the run link for any failure that was investigated. -->

- `Quality gates`:
- `Vulnerability scan`:
- `Container build validation`:

## Review outcome

- Independent review: **APPROVED** against `docs/specs/<file>.md`
- Findings resolved:
- Accepted deviations / known limitations:

## Notes for the final review

<!-- What to look at first, what was intentionally not done, follow-up tasks opened (e.g. TASK-012). -->
