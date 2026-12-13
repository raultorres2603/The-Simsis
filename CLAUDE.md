@AGENTS.md

## Claude Code

`AGENTS.md` above is the canonical repository rulebook. This file adds only the Claude Code
workflow; do not copy rules here — change `AGENTS.md` instead.

- **Plan before edits.** Use plan mode for multi-file, security, migration, economy, or networking
  work. Read the spec, `AGENTS.md`, and the canonical handbook first, and leave plan mode only when
  the scope is clear.
- **Commands.** Use the commands in `AGENTS.md`. `npx pnpm check` is the full gate and
  `npx pnpm docs:check` is the documentation check; the container path is canonical.
- **Subagents.** The four role definitions live in `.claude/agents/`. Start in the Orchestrator role
  for pipeline work, then delegate to `specifier`, `implementer`, and `reviewer` in order. The
  Claude definitions inherit the session model because the OpenCode model pins do not map to Claude
  aliases.
- **Permissions.** `.claude/settings.json` denies reads of secret files and asks before `git push`.
  These are guardrails, not a substitute for the rules in `AGENTS.md`.
- **Instruction files.** `AGENTS.md` is canonical for every harness. `.opencode/agents/` and
  `.claude/agents/` implement the same four roles; see
  [Agents workflow](docs/technical/agents-workflow.md#instruction-files).
- **Never commit** machine-specific MCP paths, tokens, or `.env` values. Add project-shared MCP
  servers in `.mcp.json` only.
