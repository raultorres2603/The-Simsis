# TASK-081 — Agent framework that acts by itself

## Status

in-review

## Scope

As specified in [TASK-081](../specs/TASK-081-agent-framework.md).

## What changed

- **Added:** a list of the skills each kind of work needs, and a hook that names the unread ones; a vulnerability scan of dependencies
  and code, in CI and before each pull request; approval for merges and writes to `main` by the GitHub MCP.
- **Changed:** the approval hook reads commands word by word; `AGENTS.md` is shorter; the actions of CI are named by commit; three
  skills are manual.
- **Removed:** the Mixamo server, with paths of one computer, from `opencode.json`.

## Evidence

- `node --test` on the four files of tests of the framework: 29 pass.
- The approval hook over 1,328 shell commands of past sessions: 9 ask, all with a reason (8 on `.dev.vars` or a copy of an
  environment file, 1 `podman compose down -v`).
- `pnpm security:scan`: no advisory in 550 packages and no finding in 515 files. In a copy with a planted `eval` and `lodash` 4.17.15
  it fails with both.
- Pi 1.11.0 loads the extension: `/simsis-status`, the two prompts and the 26 skills are listed over RPC.
- `pnpm check`: see the pull request.
- Visual inspection: not applicable.

## Review and limitations

Self-reviewed by the author against the diff. No independent review.

- The hooks were tested with a simulated Pi. The gate has not yet stopped a real pull request: a session loads the new hooks after
  `/reload`.
- The approval hook reads text and is not a sandbox. The scan is not a proof of safety.
- Whether skills are read more can only be seen in the next sessions.

## Documentation impact

Required: yes. Updated the pages listed in section 14 of the spec.
