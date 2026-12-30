# Agents Workflow

> **Status:** living
> **Owner:** agent-workflow
> **Last reviewed:** 2026-12-24
> **Source of truth:** `AGENTS.md`, `CLAUDE.md`
> **Related spec:** `docs/specs/TASK-064-pi-agent-workflow.md`, `docs/specs/TASK-081-agent-framework.md`
> **Related code:** `.agents/pi/workflow.ts`, `.agents/pi/guardrails.ts`, `.agents/pi/commandRisk.ts`, `.agents/pi/skillRouting.ts`, `.agents/pi/securityGate.ts`, `scripts/security-scan.mjs`, `scripts/pi-workflow-hooks.test.mjs`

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

Delegation is optional. `AGENTS.md` gives a standing authorization for truly parallel work and for
independent reviews; any other delegation needs a request from the user. When it is helpful and
authorized, use an available subagent and provide a focused brief, scope and evidence; never assume a
particular agent name exists. If delegation is unavailable, continue directly where possible and
report any limitation on independence.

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
[profile routing skill](../../.agents/skills/pi-agent-profile-routing/SKILL.md): discover the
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
npm install -g --ignore-scripts @earendil-works/pi-coding-agent@1.11.0
pi --version
```

Open a terminal in the repository root and run `pi`. Review the project trust prompt. Pi loads
`AGENTS.md` and discovers every skill under `.agents/skills/`. Once the project is trusted, Pi
resolves the pinned `pi-subagents` package in `.pi/settings.json`. After reviewing the declaration, use `pi list --approve` to verify the
installation. Use `/login` inside Pi to choose and authenticate an available provider.

- `/simsis-status` shows Git branch and working tree status; the startup hook shows a summary.
- `/simsis-plan <task>` and `/simsis-review <change>` expand planning and review briefs.
- `/simsis-release` asks the model for a read-only release decision. In chat, `simsis_release` can inspect, publish with owner confirmation, or audit a run. See [Pi release flow](deployment.md#pi-release-flow).
- The model tool `simsis_check` accepts `docs`, `assets`, `security` or `full` and runs the existing local check.
- Use `/skill:<name>` to load a specific skill. Delegate only when helpful and authorized; independent
  review requires a fresh context and must be described accurately.
- Pi's native MCP support remains available for individually configured endpoints. This project
  installs no credentials or remote MCP endpoints. The development computer's user-level
  `~/.pi/agent/extensions/subagent/config.json` disables `autoResume`, `asyncByDefault` and
  `scheduledRuns.enabled`; other computers follow their own configuration.

Pi packages and extensions run local code after trust. Review project changes before accepting trust
on another checkout. To inspect the project with its Pi resources ignored, use `pi --no-approve`.
See [Pi installation](https://pi.dev/) and [Pi subagents](https://github.com/nicobailon/pi-subagents).

### What runs by itself

| Piece                                             | When it acts                                                                         |
| ------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `AGENTS.md`                                       | Always in context.                                                                   |
| Approval hook                                     | Before each tool call; see below.                                                    |
| Reminder hook                                     | Once per request that changed files: verification, and the skills that were not read |
| Context hook                                      | After a compaction: branch and number of changes.                                    |
| Skills                                            | When the model reads them. The list in `AGENTS.md` says which ones a task needs.     |
| `/simsis-plan`, `/simsis-review`, `/skill:<name>` | Only when somebody types them. They are shortcuts; no rule depends on them.          |

The reminder looks at the files of the branch and of the working tree, not at the words of the request, so it works in any
language. It names each skill once per session; the agent reads it or says why it does not apply. It comes at the end of the work:
the list in `AGENTS.md` is what makes the skill arrive before.

The approval hook asks the user, and refuses when there is nobody to ask, before:

- a push to `main`, a forced push (`--force-with-lease` is allowed), and Git commands that discard the working tree;
- merging a pull request or writing to `main` through the GitHub MCP;
- deployments, publishing a release, the rollback workflow, `release:bootstrap --apply`, `supabase db push`, `supabase db reset` and `podman compose down -v`;
- removing a whole folder of the project, the home folder or the root;
- reading or writing `.env`, `.dev.vars` or credentials, and writing `.env.local`. Reading `.env.local` is allowed: it holds only
  the values the browser receives.

It reads the text of the command, so it stops mistakes and not a hidden command: a script that runs one of these from its own file
passes. The rules of the `main` branch on GitHub are the real barrier.

### Vulnerability gate

When the agent opens a pull request, a hook runs
[`scripts/security-scan.mjs`](../../scripts/security-scan.mjs) and refuses if there is a finding, if the scan cannot run, if there
are changes without a commit, or if the current branch is not the one of the pull request. It recognises the
GitHub MCP, `gh pr create`, and calls to the REST API with `gh api` or `curl`, also inside `bash -c`; a script in its own file or a
GraphQL call passes, and then the job of CI is what is left. What the scan covers is in [Testing](testing.md#vulnerability-scan).

OSV-Scanner (`osv-scanner experimental-mcp`) and Semgrep (`semgrep mcp`) have an MCP server too. The project does not use them: a
model decides when to call an MCP tool, and a mandatory step cannot depend on that. The hook uses the same scanners.

Claude Code and other tools do not load this hook. There the rule of `AGENTS.md` and the job of CI apply.

### MCP servers

Tool definitions travel with every request, so expose directly only the tools you use. Keep tokens in the environment and never in
a configuration file, and pin versions instead of using `@latest`. This is user configuration, outside the repository.

## Skill selection and distribution

Every skill of the repository lives in `.agents/skills/`: the generic ones, which are versioned shared
assets, and those written for this project, which `AGENTS.md` names. New repository-specific skills go
there too; new generic skills belong in the agent's global setup unless the user approves sharing them
here. Preserve existing skill names and paths unless a migration is planned.

[`AGENTS.md`](../../AGENTS.md#skills) lists the skills for each kind of work. `design-taste-frontend`, `openai-docs` and
`find-skills` have `disable-model-invocation`: Pi does not offer them to the model, and `/skill:<name>` loads them.

[`maintainable-code`](../../.agents/skills/maintainable-code/SKILL.md) says how code is split, named and cleaned up here. ESLint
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
