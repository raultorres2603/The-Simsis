# Agents Workflow

> **Status:** living
> **Owner:** agent-workflow
> **Last reviewed:** 2026-12-13
> **Source of truth:** `AGENTS.md`, `CLAUDE.md`
> **Related spec:** `docs/specs/TASK-064-pi-agent-workflow.md`
> **Related code:** `scripts/check-docs.mjs`

## Purpose

The current agent owns the task from investigation to reporting: planning, specification,
implementation, verification, documentation, and communication. These are responsibilities,
not separate mandatory agents. `AGENTS.md` is the canonical operating rulebook.

The owner has approved this single-agent operational workflow in place of the role handoffs
described in section 7 of the historical architecture handbook. The handbook remains unchanged and
canonical for architecture and technical constraints; this exception only changes who performs the
work. Historical task records and reviews describe their own time and are not rewritten.

## Working sequence

1. Read the applicable repository instructions, skills, existing code and documentation. Identify
   scope, risks, acceptance criteria and verification commands. Proceed autonomously and make
   reasonable implementation decisions without routine questions or approval requests. Ask only
   when an essential decision cannot be inferred safely or explicit authorization is required.
2. For a behavior change, write a testable spec in `docs/specs/` with section 14 documenting impact.
   Keep the task record current. The same agent may plan and implement the task.
3. Implement the approved scope, add appropriate tests and update the documentation identified by
   the spec. Preserve the security, cost and architecture boundaries in `AGENTS.md`.
4. Check the actual diff and run the relevant deterministic checks and quality gate. For a visual
   or visually interactive change, inspect the rendered screen or scene at relevant desktop and
   mobile sizes and affected states: view the live result or screenshots, check for defects, fix
   in-scope findings and recheck. Capturing a screenshot, checking the DOM or passing tests alone is
   not visual inspection. Record viewports, states, findings and evidence; if blocked, report the
   exact blocker and unchecked scope rather than claiming visual verification or readiness. Mark
   nonvisual changes not applicable. Record exact results and limitations; do not claim a test or
   review passed if it did not run.
5. A fresh-context independent review is useful for high-risk changes when available and authorized,
   but no named specialist or mandatory handoff is required. If the author reviews their own work,
   label that review as not independent. Fix findings and recheck; do not hide unresolved issues.
6. Follow the branch and pull-request policy in `AGENTS.md`. The user performs the final review and
   merge. Report blockers rather than claiming completion without the required evidence.

Delegation is optional. When helpful and authorized, use an available subagent and provide a focused
brief, scope and evidence; never assume a particular agent name exists. If delegation is unavailable,
continue directly where possible and report any limitation on independence.

## Instruction files

| File                    | Purpose                                                                       |
| ----------------------- | ----------------------------------------------------------------------------- |
| `AGENTS.md`             | Canonical repository rules, verification and definition of done.              |
| `CLAUDE.md`             | Claude Code entry point importing `AGENTS.md` and adding tool-specific notes. |
| `docs/tasks/`           | Durable task records and evidence.                                            |
| `docs/specs/`           | Testable specifications and section 14 documentation impact.                  |
| `docs/reviews/`         | Review findings and evidence, where recorded.                                 |
| `.claude/settings.json` | Secret-file deny rules and push confirmation.                                 |

Provider and model choices remain user-local. Do not commit credentials, local session state or
machine-specific MCP paths. Before authorized Pi delegation, follow the
[profile routing skill](../../.agents/repo-skills/pi-agent-profile-routing/SKILL.md): discover the
available roles instead of guessing names. Native roles can inherit the active Claude (`anthropic`)
or ChatGPT/Codex (`openai-codex`) model; user and project overrides may alter the effective model.
The external CLI adapters are separate executables, not provider selections, and require their own
installation and authentication.

Prefer direct work for small or sequential tasks. Delegate bounded independent work only when its
value justifies the overhead, and supply a complete brief with scope, evidence and stop conditions.
Project settings restrict the built-in `scout` and `reviewer` to explicit inspection tools; neither
has a shell or file-writing tool. The parent runs tests and supplies committed diffs as needed.
These tool restrictions are not a filesystem sandbox. Model inheritance is the default, not an
optimization guarantee: consider a lighter authenticated, authorized model only when suitable and
its cost or quota is understood. The CI quality job runs
`node --test scripts/pi-agent-profile-routing.test.mjs` against the checked-out project; the
container's `pnpm check` cannot cover Pi settings because runtime images exclude `.pi`.

## Pi development entry point

Install the version verified for this repository on a computer with the project Node version:

```sh
npm install -g --ignore-scripts @earendil-works/pi-coding-agent@1.10.0
pi --version
```

Open a terminal in the repository root and run `pi`. Review the project trust prompt. Pi loads
`AGENTS.md`, discovers portable skills under `.agents/skills/` and loads repository-only skills from
`.agents/repo-skills/`. Once the project is trusted, Pi resolves the pinned `pi-subagents` package
in `.pi/settings.json`. After reviewing the declaration, use `pi list --approve` to verify the
installation. Use `/login` inside Pi to choose and authenticate an available provider.

- `/simsis-status` shows Git branch and working tree status; the startup hook shows a summary.
- `/simsis-plan <task>` and `/simsis-review <change>` expand planning and review briefs.
- The model tool `simsis_check` accepts `docs`, `assets` or `full` and runs the existing local check.
- Use `/skill:<name>` to load a specific skill. Delegate only when helpful and authorized; independent
  review requires a fresh context and must be described accurately.
- Pi's native MCP support remains available for individually configured endpoints. This project
  installs no credentials or remote MCP endpoints. The development computer's user-level
  `~/.pi/agent/extensions/subagent/config.json` disables `autoResume`, `asyncByDefault` and
  `scheduledRuns.enabled`; other computers follow their own configuration.

Pi packages and extensions run local code after trust. Review project changes before accepting trust
on another checkout. To inspect the project with its Pi resources ignored, use `pi --no-approve`.
See [Pi installation](https://pi.dev/) and [Pi subagents](https://github.com/nicobailon/pi-subagents).

## Skill selection and distribution

The existing generic skills under `.agents/skills/` are versioned shared assets, not an instruction
to copy every new generic skill into this repository. New repository-specific skills belong under
`.agents/repo-skills/`; new generic skills belong in the agent's global setup unless the user approves
sharing them here. Preserve existing skill names and paths unless a migration is planned.

For every code change, read
[`maintainable-code`](../../.agents/repo-skills/maintainable-code/SKILL.md): how code is split, named and cleaned up here. ESLint
limits complexity (20), lines in a function (120) and nesting (4). `eslint-suppressions.json` counts what was already over them
in TASK-079 and may only shrink.

For application UI, use `frontend-design` for overall visual direction and `ui-ux-pro-max` for
specific UX reference questions. Use `animate` to implement new UI motion and `emil-design-eng` to
polish or review component interactions. `design-taste-frontend` is for an explicitly requested
standalone website or landing page, not the in-game HUD, menus or 3D scenes. Scene work uses
`threejs-rendering` and the repository FPS benchmark. The project's art direction, accessibility,
browser automation and other `AGENTS.md` rules take precedence over generic skill guidance.

For implementation, `safe-code-change` is the entry point; use `feature-plan`,
`project-docs-bootstrap`, `regression-guard` and `review-checklist` for their applicable planning,
documentation, compatibility and review triggers. Review independence requires authorization and a
fresh context; label self-review accurately. These guides do not replace the required final quality
gate or the behavior-change specification.

## Browser automation

For agent-driven browser tests and inspection, use the installed Playwright MCP tools exposed by the
current harness. The [web app testing skill](../../.agents/skills/webapp-testing/SKILL.md) describes
readiness, assertions, visual inspection and cleanup. If the MCP is unavailable, report the blocker
and identify any appropriate fallback; do not silently install dependencies or commit local MCP
configuration. Existing project suites, smoke checks and the matched FPS benchmark remain separate
requirements. Respect site-specific restrictions, including ShareTextures' manual-only intake.

## Evidence and documentation

- Report the exact commands and observed results, including checks that could not run and why.
- A spec's `## 14. Documentation impact` lists exact paths and validation. Update the listed docs in
  the same change and run `npx pnpm docs:check`. See [Documentation governance](documentation.md).
- Record review findings with severity, location and evidence. Clearly distinguish independent
  review, self-review and work not reviewed. Never claim self-review was independent.
- Screenshots and machine-readable review evidence belong under `docs/reviews/`; build output does not.
- Keep English code, comments, specs, reports and documentation; localize game-facing text.

## Escalation

Ask the user before changing the approved stack, cost, security boundaries, visual direction or
architecture, making a destructive migration, exposing secrets, or making a decision that cannot be
safely inferred from the request and repository. Do not rewrite the architecture handbook,
`docs/art-direction.md`, or historical task, spec and review records.

## Verification

Inspect `AGENTS.md`, `CLAUDE.md`, this page, relevant skills and prompt templates for consistent
instructions. Run `npx pnpm docs:check` after changing workflow documentation.

## Related sources

- [Architecture handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md) — technical architecture and historical role workflow.
- [AGENTS.md](../../AGENTS.md) — repository rules and operating workflow.
- [Documentation governance](documentation.md) — metadata, ownership and documentation lifecycle.
- [TASK-064](../tasks/TASK-064.md) — historical Pi workflow setup.
