---
name: project-docs-bootstrap
description: Use at the start of any repo task, or when its docs, agent instructions, or run, test, and deploy tools are missing or stale. Read the docs first, then add the smallest in-repo fix.
example-prompt: "Make this team project-agnostic: read the repo docs first, add missing instructions or tools in the repo, and keep the docs updated."
---

# Project docs bootstrap

## Outcome
Work starts from the repo's own documentation, gaps are filled once inside the repo (not in chat memory), and the docs stay accurate for the next task.

## Workflow
1. Inventory before planning, coding, deploying or reviewing: `README*`, `AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING*`, `docs/`, `.github/`, build, package and CI scripts, config examples, and any skill convention (`.agents/`, `.claude/skills/`, `.opencode/skills/`). Read only what the task needs.
2. Classify: accurate, missing, stale or contradictory. When docs and code disagree, trust code and tests, run a check if possible, and name the conflict.
3. Make the smallest in-repo fix:
   - update an existing doc rather than adding a file;
   - create `AGENTS.md` only if the repo has no agent instructions; follow the repo's own convention;
   - cover only what a teammate needs: how to run, test, verify and deploy, env variable names (never values), where things live.
4. Tools: prefer existing scripts, CLIs and MCP servers. If a repeatable run, test, verify or deploy command is missing and the task needs it, add the smallest script in the repo, document it and run it once. One-off checks do not become tools.
5. Repo-specific instructions and tools live in the repo (`.agents/repo-skills/`). A global skill is created only when the workflow is no longer project-specific and the user asks.
6. Update docs in the same change as the behavior, command, config or deploy change. If nothing needs updating, report "docs checked, no update needed".
7. Never invent a command. Verify each documented command by running it, a help or dry-run form, or a test; otherwise label it unverified.

## Constraints
- Smallest sufficient change; do not rewrite a README for a small change.
- No secrets in docs, instructions or scripts; env names only.
- Do not commit, push or deploy beyond the delegated scope and approvals.
- Stay project-agnostic: never carry one project's commands, paths or hosts into another.

## Verify
Report docs read, gaps found, files changed, commands verified (and how), and what was not checked. Done means the next agent can run, test and verify the repo from its docs alone.
