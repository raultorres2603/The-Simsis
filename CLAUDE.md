@AGENTS.md

## Claude Code

`AGENTS.md` above is the canonical repository rulebook. This file adds only the Claude Code
workflow; do not copy rules here — change `AGENTS.md` instead.

- **Plan before edits.** Use plan mode for multi-file, security, migration, economy, or networking
  work. Read the spec, `AGENTS.md`, and the canonical handbook first, and leave plan mode only when
  the scope is clear.
- **Commands.** Use the commands in `AGENTS.md`. `npx pnpm check` is the full gate and
  `npx pnpm docs:check` is the documentation check; the container path is canonical.
- **Role team.** OpenBot agents run the four project roles. Start in the Orchestrator role for
  pipeline work and hand off to the matching OpenBot agent. This repository carries no role prompts
  or model pins; see [Agents workflow](docs/technical/agents-workflow.md#instruction-files).
- **Permissions.** `.claude/settings.json` denies reads of secret files and asks before `git push`.
  These are guardrails, not a substitute for the rules in `AGENTS.md`.
- **Instruction files.** `AGENTS.md` is canonical for every tool. `CLAUDE.md` only imports it plus
  these Claude notes; role definitions and model choices live in OpenBot.
- **Never commit** machine-specific MCP paths, tokens, or `.env` values. Add project-shared MCP
  servers in `.mcp.json` only.
