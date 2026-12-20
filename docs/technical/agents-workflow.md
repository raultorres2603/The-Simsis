# Agents Workflow

> **Status:** living
> **Owner:** agent-workflow
> **Last reviewed:** 2026-12-13
> **Source of truth:** `AGENTS.md`, `CLAUDE.md`, `docs/tasks/TASK-037.md`
> **Related spec:** `docs/specs/TASK-004-documentation-system.md`
> **Related code:** `docs/tasks/TASK-037.md`, `scripts/check-docs.mjs`

## Purpose

Describe the four-role workflow, the handoff sequence, the artifacts each role produces, the evidence
rules, and the escalation path. This is the operating summary; `AGENTS.md` remains canonical for
repository behavior. OpenBot and Pi can execute the roles. The repository carries the shared contract.

## Roles

| Role         | Owns                                                                                   | Must not                                                         |
| ------------ | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Orchestrator | Coordination, task records, scope boundaries, handoffs, completion, user relationship. | Implement product code or approve its own review.                |
| Specifier    | Testable specifications, acceptance criteria, affected modules, risks, docs impact.    | Write production code or make unapproved architecture decisions. |
| Implementer  | Code, tests, migrations, docs listed by the spec, and implementation evidence.         | Change scope, skip tests silently, or claim unverified success.  |
| Reviewer     | Independent verification of the diff against the spec, security, and evidence.         | Edit the implementation to fix findings.                         |

The role names describe responsibilities. OpenBot keeps its agent definitions, tool permissions and
model choices in OpenBot. Pi uses the shared contract and can hand off authorized work to a fresh
session.

The handbook's section 7 is the canonical description of the roles and their authority. This document
does not add a fifth role or a parallel approval path.

## Instruction files

| File                    | Read by                       | Purpose                                                                                                  |
| ----------------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------- |
| `CLAUDE.md`             | Claude Code                   | Entry point. Its first line imports `@AGENTS.md`; the rest adds Claude-only plan-mode and command notes. |
| `AGENTS.md`             | OpenBot and any CLI assistant | Canonical repository rules: stack, security, workflow, commands, and definition of done.                 |
| `docs/tasks/`           | Executing team                | Durable task record: status, scope, docs impact, implementation evidence, and review outcome.            |
| `docs/specs/`           | Executing team                | Testable specifications, including the section 14 documentation impact.                                  |
| `docs/reviews/`         | Executing team                | Review findings and evidence.                                                                            |
| `.claude/settings.json` | Claude Code                   | Least-privilege secret-file deny rules and a push confirmation; it contains no role definitions.         |

`CLAUDE.md` and `AGENTS.md` both exist because Claude Code reads `CLAUDE.md` when one is present and
then ignores a sibling `AGENTS.md`, while OpenBot and other tools read `AGENTS.md` directly. Keeping
`AGENTS.md` canonical and making `CLAUDE.md` a two-part file — an `@AGENTS.md` import plus
Claude-specific notes — gives every tool one rulebook without a second copy that can drift.

## Executing team

OpenBot and Pi follow the same role boundaries. Claude Code reads `AGENTS.md` through `CLAUDE.md`.
Provider and model choices remain user-local. When a task needs a different role, use the authorized
handoff mechanism in the current agent host.

## Pi development entry point

Install the version verified for this repository on a computer with the project Node version:

```sh
npm install -g --ignore-scripts @earendil-works/pi-coding-agent@1.10.0
pi --version
```

Open a terminal in the repository root and run `pi`. Review the project trust prompt. Pi loads
`AGENTS.md`, discovers portable skills under `.agents/skills/` and loads the repository-only skills
from `.agents/repo-skills/`. Once the project is trusted, Pi resolves the pinned `pi-subagents`
package in `.pi/settings.json`. After reviewing the declaration, use `pi list --approve` to verify
the installation. Use `/login`
inside Pi to choose and authenticate an available provider. No provider, account or model is selected
by the repository.

- `/simsis-status` shows Git branch and working tree status. The startup hook also shows a summary
  in Pi's footer. Both are read-only.
- `/simsis-plan <task>` and `/simsis-review <change>` expand planning and review briefs. These
  prompts keep the roles and approval boundaries above.
- The model tool `simsis_check` accepts `docs`, `assets` or `full`. It runs the existing local
  repository check and returns the exit code and bounded output. Checks run on explicit invocation.
- Pi hooks ask for approval before direct writes to common secret filenames and recognizable
  destructive or deployment commands; they block without UI. They are best-effort guardrails,
  not a sandbox: shell indirection, custom tools and external processes can bypass them.
- When the worktree changes during a request, a single verification reminder asks the agent to
  check and report evidence; it does not run checks automatically. After compaction, the built-in
  summary remains in use and a short Git status reminder is added to the session.
- Use `/skill:<name>` to load a specific skill. Existing repository React guidance covers that
  area. OpenBot-specific skills such as Library and scheduled-work tools stay in OpenBot.
- Use the subagent plugin for explicitly authorized handoffs and a fresh-context independent
  review. Set `context: "fresh"` when launching a reviewer. The handoff includes only the review
  brief, spec, diff and relevant evidence.
  Pi's native MCP support remains available for individually configured endpoints. This project
  installs no credentials or remote MCP endpoints. The development computer's user-level
  `~/.pi/agent/extensions/subagent/config.json` disables `autoResume`, `asyncByDefault` and
  `scheduledRuns.enabled`. Other computers follow the plugin defaults until configured separately.

Pi packages and extensions run local code after trust. Review project changes before accepting
trust on another checkout. To inspect the project with its Pi resources ignored, use
`pi --no-approve`. Keep authentication, MCP endpoint configuration, sessions and downloaded package
state outside committed files.

See [Pi installation](https://pi.dev/) and [Pi subagents](https://github.com/nicobailon/pi-subagents).

## Handoff sequence

```text
Orchestrator -> Specifier -> Orchestrator -> Implementer -> Orchestrator -> Reviewer
                                      ^                              |
                                      |______ CHANGES_REQUESTED _____|
```

1. **Orchestrator → Specifier.** Provide the task, user context, constraints, relevant files, and the
   documentation system rules.
2. **Specifier → Orchestrator.** Return an implementation-ready spec with acceptance criteria, risks,
   open questions, and a complete section 14 documentation impact.
3. **Orchestrator → Implementer.** Send only an approved spec, the exact file scope, the docs paths,
   and the verification commands. Do not send a spec with a missing or vague section 14.
4. **Implementer → Orchestrator.** Return the diff, tests, commands actually run, docs updates, and
   known limitations.
5. **Orchestrator → Reviewer.** Provide the spec, the actual diff, the implementation report, and the
   test evidence. The Reviewer inspects the code, not just the summary.
6. **Reviewer → Orchestrator.** Return `APPROVED`, `CHANGES_REQUESTED`, or `BLOCKED` with severity and
   file/line references.
7. **Rework.** Route findings back to the Implementer, then re-review. Do not mark complete with an
   unresolved Critical or High finding.
8. **Completion.** Confirm the listed docs are updated in the same change, the docs check passed, and
   the task record is current.

## Artifacts

| Artifact             | Location                                                   | Owner                             | Purpose                                                                 |
| -------------------- | ---------------------------------------------------------- | --------------------------------- | ----------------------------------------------------------------------- |
| Task record          | `docs/tasks/TASK-<id>.md`                                  | Orchestrator                      | Status, scope, spec, implementation, review, verification, docs impact. |
| Specification        | `docs/specs/TASK-<id>-*.md`                                | Specifier                         | Testable requirements and acceptance criteria.                          |
| Implementation diff  | Repository working tree                                    | Implementer                       | Code, tests, migrations, and listed docs.                               |
| Review report        | `docs/reviews/TASK-<id>*.md` and `docs/reviews/TASK-<id>/` | Reviewer                          | Findings, evidence, screenshots, and outcome.                           |
| Game Codex           | `docs/game/**`                                             | Game design / product / art       | Player-facing explanation.                                              |
| Engineering Manual   | `docs/technical/**`                                        | Engineering / QA / agent-workflow | Current technical reference.                                            |
| ADR                  | `docs/adr/ADR-*.md`                                        | Decision owner                    | Durable decisions, context, consequences, alternatives.                 |
| Documentation impact | Spec section 14 and task record                            | Specifier / Orchestrator          | Exact docs paths and validation.                                        |

## Evidence rules

- Report the exact command and its observed result. “Should pass” is not evidence.
- Record which tests, builds, smoke checks, screenshots, and container commands actually ran.
- If a command cannot run, state the precise blocker and what was verified instead.
- Never claim a deployment, capacity, review, or external service result that was not observed.
- Reviews use severity: **Critical** (exploitable security, data loss, unauthorized access, billing
  risk), **High** (acceptance criterion unmet, major correctness defect), **Medium** (edge case,
  reliability, maintainability), **Low** (style, naming, wording).
- Screenshots and machine-readable evidence belong under `docs/reviews/`; build output does not.
- The Reviewer must not silently fix code. Findings go to the Orchestrator, which routes them.

## Documentation impact

TASK-004 makes documentation part of the definition of done:

1. Every feature spec includes `## 14. Documentation impact` with exact repository paths for the
   Game Codex, Engineering Manual, ADRs, templates/governance, root/project docs, historical records,
   and validation.
2. A spec without a complete section 14 is `BLOCKED`, not `READY`.
3. The Orchestrator copies the impact into the task record and includes the docs paths and
   `npx pnpm docs:check` in the Implementer brief.
4. The Implementer updates every listed document in the same change. Docs are not a follow-up task.
5. The Implementer runs `npx pnpm docs:check` and reports the exact result.
6. The Reviewer checks section 14, the metadata, the links, the current/prototype/future boundaries,
   and the docs-check result.
7. A task is not complete with a missing section 14, unupdated listed docs, or a failing docs check.

Editorial-only changes (typos, broken links, formatting) may skip the Specifier but still need a task
record entry, the docs check, formatting, and Reviewer verification. Any change to behavior, scope,
contracts, security, cost, ownership, or player-facing content needs a spec.

Full governance: [Documentation governance](documentation.md).

## Escalation

Stop and escalate to the Orchestrator/user before:

- adding a paid service, paid runner, paid dependency, or card-required trial;
- changing the stack (React, TypeScript, Vite, Three.js, R3F, Workers, Durable Objects, Supabase);
- reintroducing Oracle or Colyseus, or adding Redis preemptively;
- changing the visual direction, MVP scope, or multiplayer instance model;
- accepting a security trade-off, a destructive migration, or a secret rotation;
- exposing a service-role key or trusting browser-supplied ownership/economy data;
- making a decision that cannot be inferred safely from the handbook and repository.

The Orchestrator also owns the completion gate: tests, review, documentation, and the task record must
agree before work is reported done.

## Language and repository rules

- All agent prompts, specs, reports, code comments, tests, docs, and commit messages are English.
- Player-facing game copy is localizable through `@the-simsis/game-config`; Spanish is the default
  locale and English stays complete.
- Do not rewrite `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, or
  `docs/reference/**`. Link to them instead.
- Do not rewrite historical `docs/tasks`, `docs/specs`, or `docs/reviews` content.
- Do not let one agent implement and approve the same meaningful change. The Reviewer is independent.

## Verification

The workflow is verified by inspecting:

- [`AGENTS.md`](../../AGENTS.md) — the compact operating rules.
- [`CLAUDE.md`](../../CLAUDE.md) — the Claude Code import shim and Claude-only notes.
- [`docs/templates`](../templates) — spec, task, game, technical, and ADR templates.
- [`docs/tasks/TASK-004.md`](../tasks/TASK-004.md) — current documentation task record.
- A current task record and review — confirm the evidence matches the commands and the diff.

Run `npx pnpm docs:check` after changing this document or the workflow templates.

## Related sources

- [Architecture handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md) — canonical section 7 workflow and
  escalation rules.
- [AGENTS.md](../../AGENTS.md) — repository rules, commands, and module ownership.
- [CLAUDE.md](../../CLAUDE.md) — Claude Code entry point and import of `AGENTS.md`.
- [Documentation governance](documentation.md) — metadata, ownership, and documentation lifecycle.
- [TASK-004 spec](../specs/TASK-004-documentation-system.md) — documentation-impact contract.
- [TASK-037](../tasks/TASK-037.md) — retirement of the repository role prompts.
