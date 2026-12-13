# TASK-037 — Retire Repository CLI Agent Roles

## Status

in review — the duplicate role folders are removed, the shared contract is rewritten, and the docs
and format gates pass. The pull request and merge remain with Lead.

## Goal

Stop carrying a second copy of the team as CLI prompt files. OpenBot now executes the four roles;
the repository keeps one shared contract in `AGENTS.md`, `CLAUDE.md`, and `docs/`, so changing the
executing team or its models needs no repository change.

## Scope

- Delete `.opencode/agents/` and `.claude/agents/`.
- Remove `default_agent` from `opencode.json`; keep its MCP server entries.
- Rewrite `AGENTS.md`, `docs/technical/agents-workflow.md`, `docs/technical/documentation.md`, and
  `docs/technical/development.md` so they describe OpenBot as the executing team.
- Remove the dead `.opencode` test-service mount and build-context ignore entry.
- Mark `docs/adr/ADR-0007-agent-model-lineup.md` as superseded and keep the record.
- Add this task record and `docs/reviews/TASK-037/evidence.md`.

## Out of scope

- Application code, migrations, schema, runtime behavior, or deployment.
- Rewriting historical task, spec, or review records.
- Removing `AGENTS.md`, `CLAUDE.md`, `.claude/settings.json`, `.agents/skills/`, or
  `skills-lock.json`.
- Choosing a new model lineup for OpenBot.

## Constraints

- Docs and config only.
- Keep `AGENTS.md` harness-neutral: no provider name, model id, or prompt-file path.
- Keep CLAUDE.md as a thin `@AGENTS.md` import plus Claude-only notes.
- Zero cost, no paid service, no card.

## Dependencies

The user's explicit approval to delete the role folders; none beyond that.

## Spec

No separate spec. The delegated TASK-037 brief and the user's approval are the acceptance source;
this is an editorial and configuration change, so the workflow allows it without a Specifier pass.

## Documentation impact

- Required: yes.
- Updated: `AGENTS.md`, `CLAUDE.md`, `docs/technical/agents-workflow.md`,
  `docs/technical/documentation.md`, `docs/technical/development.md`, `docs/technical/README.md`,
  `docs/templates/spec.md`, `docs/adr/ADR-0007-agent-model-lineup.md`, `docs/adr/README.md`,
  `.containerignore`, `compose.yaml`, `opencode.json`.
- Evidence: `npx pnpm docs:check` and `npx pnpm format:check` results in the review evidence.
- Historical records remain untouched, including the superseded ADR body.

## Implementation

The repository no longer stores role prompts. OpenBot owns the executing agents and their model
choices; the repo owns the shared rules, templates, and durable task record. `CLAUDE.md` remains a
23-line import shim so Claude Code still reads the same contract.

## Verification

`pnpm docs:check` passes with no broken links or warnings, and `pnpm format:check` is clean. No
application gate is needed because no application code changed. Exact output is in
`docs/reviews/TASK-037/evidence.md`.

## Review

Pending independent review.

## Open questions / blockers

None.
