---
name: regression-guard
description: Use when a change touches existing behavior, shared code, public APIs, stored data, schemas or config, to prove nothing that worked before is broken. Covers a baseline before editing, backward-compatibility checks, regression tests and a before/after diff. Use with safe-code-change on any non-trivial change.
example-prompt: Add an optional filter to the export API and make sure existing exports and saved data still work.
---

# Regression guard

Outcome: everything that worked before still works after the change, and the proof is a check anyone can rerun, not a claim.

## 1. Baseline before editing
- Find what the change can touch: callers, shared modules, exported names, routes, data written to storage or databases, config keys, env var names, CLI flags and file formats.
- Run the full existing test, lint, typecheck and build commands on the untouched code. Record pass and fail counts. If the baseline is already red, record those failures as existing; do not count them as yours and do not hide them.
- Save baseline outputs that a later diff can use: a public API's exports, a sample response, a schema dump, a fixture file.

## 2. Map the compatibility surface
Classify each item the change touches:
- **Public contract** (API response shape, exported functions, CLI flags, URLs): stays compatible unless the user approved a break.
- **Stored data** (rows, files, local storage, tokens): records written before the change must still read correctly.
- **Config and env names**: old names keep working, or the rename ships with a documented migration.
- **Internal only**: covered by normal tests.

## 3. Compatibility rules
- Prefer additive changes: new optional fields, new functions, new columns with defaults. Remove old paths only in a later change the user approves.
- Old callers, old clients and old data must keep working. Test each one with a fixture captured from the baseline.
- Database migrations: confirm the previous app version still works against the migrated schema, and that the migration is safe on existing rows. Do not drop a column in the same change that stops using it.
- If a break cannot be avoided, that is the user's decision: report it as blocked with the exact break and its impact.

## 4. Regression tests
- Add or keep a test for every behavior the change touches. Assert observable outputs, not internals.
- For a bug fix, write the failing test first (systematic-debugging).
- Never weaken, skip, delete or loosen an existing test to get green. If a test encodes behavior the user wants changed, report it and wait for approval.

## 5. Verify after the change
- Rerun the same baseline command set. Any test that passed before and fails now is a regression.
- Diff the saved baseline outputs against the new ones. Every difference must be intended and listed.
- Rerun the old-client and old-data fixtures.
- Stop every process you started (no-orphan-processes).

## 6. Report
- Baseline result, after result, and the output diff.
- Compatibility surface checked, and anything not checked with the reason.
- Any intended break, flagged for user approval.
- Use an independent review (review-checklist) when the change touches auth, payments, security, data migrations or a public API.

Count a pass only if the commands ran against the changed code. Say which checks did not run.
