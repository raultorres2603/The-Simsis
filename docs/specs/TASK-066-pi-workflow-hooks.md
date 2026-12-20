# TASK-066 — Pi workflow hooks

## Goal and scope

Add lightweight project-local Pi hooks for obvious risky tool operations, an end-of-task evidence
reminder, and preservation of Git context after compaction. Preserve the existing Pi workflow,
normal developer operations and built-in conversation summarization.

## Acceptance

- Direct edit/write calls targeting environment or credential files require explicit interactive
  confirmation; noninteractive calls are blocked. Recognizable deployment and destructive commands
  also require confirmation. Dry runs and ordinary development commands remain usable.
- These are best-effort guardrails, not a security sandbox: shell indirection, custom tools, other
  processes and provider-side actions can bypass detection. Never inspect or log secret values.
- A changed worktree or successful direct file edit during a turn triggers at most one nonblocking
  verification reminder per user request, without automatically running checks or asking for approval.
- Default Pi compaction retains its summarization and file tracking. After compaction, add a small
  current Git status message and instruct the agent to retain goals, decisions and outstanding
  verification from the built-in summary. Do not copy transcript content or credentials.
- No task on clean, unchanged work triggers a verification reminder. No infinite continuation loops.
- Tests exercise actual registered handlers including allow, deny, no UI, continuation guard, and
  compaction event behavior. Existing startup status and `simsis_check` remain intact.

## Design and verification

A small extension module registered by `.agents/pi/workflow.ts` uses Pi lifecycle events. It uses
existing `pi.exec` and `pi.sendMessage` APIs, no dependencies or provider configuration. Tests run
with `node --test scripts/pi-workflow-hooks.test.mjs`; the full project quality gate and docs check
also run. Rollback removes the module registration, tests and documentation only.

## 14. Documentation impact

- Documentation required: yes.
- Game Codex: none; agent tooling only.
- Engineering Manual: `docs/technical/agents-workflow.md` and `docs/technical/testing.md`.
- Project docs and records: `docs/tasks/TASK-066.md` and this specification.
- ADRs, historical records and deployment: none; no architecture or product changes.
- Validation: `node --test scripts/pi-workflow-hooks.test.mjs`, `pnpm docs:check`, and full quality gate.
