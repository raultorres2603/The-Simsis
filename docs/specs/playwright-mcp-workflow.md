# Playwright MCP browser automation workflow

## Goal and acceptance

Agents use the installed Playwright MCP for agent-driven automated browser tests and inspection.
Shared rules and the web app testing skill direct agents to discover the exposed tools, wait for
readiness, assert observable outcomes and clean up their own browser sessions. If the MCP is not
available, agents report the blocker and identify any appropriate fallback without silently installing
dependencies. The project does not commit machine-specific MCP configuration or credentials.

Existing project test suites, smoke checks and matched FPS benchmarks remain required where
applicable. Site-specific automation restrictions, including ShareTextures' manual-only intake,
remain in force. No application, deployment, dependency or MCP installation changes are in scope.

## Verification

Inspect the instructions for consistency and MCP availability, run the documentation check and the
full quality gate, and report any blockers. This is a nonvisual workflow change.

## 14. Documentation impact

- Update `AGENTS.md`, `.agents/skills/webapp-testing/SKILL.md` and
  `docs/technical/agents-workflow.md` in the same change.
- No Game Codex, ADR, deployment or application documentation changes are needed.
- Run `npx pnpm docs:check`.
