# TASK-064 — Pi agent workflow

## Goal

Install Pi on the development computer and make it a supported entry point for The Simsis agents.
Carry over the shared workflow and portable skills while keeping OpenBot and Claude Code usable.

## Acceptance

- Pi starts from a trusted checkout, discovers the repository skills, and keeps AGENTS.md as the
  shared operating rules. Local user configuration and credentials stay outside git.
- The project extension reports Git state without modifying it. The explicit local check tool
  invokes only existing named repository checks, reports exit status and bounds the returned output.
  The project extension never runs a build, deploys or publishes on startup. A fresh session
  dispatches no subagent on startup. Disable automatic resumption and schedules for this local install.
- The pinned project subagent plugin loads and supports explicit delegation. Use fresh context
  for independent reviews and preserve the existing human merge boundary.
- Offline RPC verifies skill and command discovery, with mock-free local Git/check behavior where
  possible. Run pnpm check before updating the existing pull request. Model-backed work requires
  a configured provider account.

## Design and rollback

Use native Agent Skills locations under .agents and keep the existing repository-only skills in
their current directories. Add one project extension, two user-invoked prompt templates, and a
pinned project package declaration. Keep the four-role contract in AGENTS.md. Keep provider choice
and MCP endpoint configuration local. Exclude local Pi state from Git and the build context. No application, schema, CI workflow or
deployment changes.
Pi trust can be declined at startup. Removing the project declaration and extension restores the
previous repository configuration without changing game data.

## 14. Documentation impact

- Documentation required: yes

- Root rules: update AGENTS.md with the Pi entry point and the imported skills location.
- Engineering Manual: update docs/technical/agents-workflow.md with setup, use, scope and verification.
- Task evidence: docs/tasks/TASK-064.md.
- Game Codex: no impact.
- ADRs and deployment: no impact.
- Validation: run pnpm docs:check as part of pnpm check.
