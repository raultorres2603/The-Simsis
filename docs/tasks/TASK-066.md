# TASK-066 — Pi workflow hooks

## Scope and specification

Implement the three project-local Pi workflow hooks described in
[`TASK-066-pi-workflow-hooks.md`](../specs/TASK-066-pi-workflow-hooks.md).

## Documentation impact

Required: yes. Spec section 14 lists the engineering manual and test documentation updated with this
change. No player-facing or deployment documentation changes.

## Verification

- Baseline `simsis_check` full: passed; Turbo reused cached results.
- `node --test scripts/pi-workflow-hooks.test.mjs`: 6 tests passed after review fixes.
- Pi RPC startup with `--no-extensions` and explicit project extension: returned the existing
  `simsis-status` command and a session status. This checks extension loading, not model behavior.
- Post-change `simsis_check` full: passed; Turbo reused cached results for package checks.
- Independent review: no findings in the final review; the reviewer did not run checks. Earlier
  findings were fixed and the six host tests were rerun.

## Limitations

The command guard is best-effort, not a sandbox. The reminder conservatively fires after a shell
command when the worktree was already dirty, even if the command made no changes. The default
model-generated compaction summary is retained; its semantic completeness is not guaranteed.
