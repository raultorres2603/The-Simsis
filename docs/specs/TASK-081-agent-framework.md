# TASK-081 — Agent framework that acts by itself

## 1. Title and task ID

- **Title:** TASK-081 — Agent framework that acts by itself
- **Task ID:** TASK-081
- **Spec path:** `docs/specs/TASK-081-agent-framework.md`
- **Status:** implemented on branch `feature/task-081-agent-framework`, not merged.
- **Dependencies:** TASK-064.
- **Readiness:** no open decision.

## 2. Context

The owner asked (2026-12-24) whether the skills, instructions, hooks and prompts are used when somebody asks for something in the
chat. The session logs say that hooks are and skills mostly are not. In the last nine development sessions the FPS benchmark skill,
which `AGENTS.md` demands, was read in eight; `safe-code-change` in two; `threejs-rendering`, `supabase-postgres`, `feature-plan`,
`project-docs-bootstrap`, `webapp-testing`, `no-orphan-processes` and `pr-branch-cleanup` in none. `AGENTS.md` did not name them.

The approval hook let through a merge by MCP, a forced push, `git -C . reset --hard`, `rm -rf ~` and secrets read from the shell, and
stopped a push to `feature/main-menu`.

The owner also asked for a free vulnerability scan by a trusted provider in CI, and as a mandatory step of the agent before each pull
request.

## 3. Goal

The skills a task needs are named before the work and checked after it, and the operations that need the user stop for the user.

## 4. Functional requirements

- **Routing:** `AGENTS.md` lists the skills for each kind of work. The reminder hook names the skills that the changed files call for
  and nobody read, once per session.
- **Approval:** the hook covers the shell, the file tools and the GitHub MCP, also behind the `mcp` gateway. The list is in
  [Agents workflow](../technical/agents-workflow.md#what-runs-by-itself).
- **Ordinary work does not stop:** text inside quotes, documents and comments is not a command.
- **Manual skills:** `design-taste-frontend`, `openai-docs` and `find-skills` are loaded only by name.
- **Vulnerabilities:** `pnpm security:scan` checks dependencies (OSV-Scanner, Google) and code (Semgrep). CI runs it, and a hook runs it
  before a pull request is opened and refuses without a clean result.
- **CI** runs the tests of the hooks, and names its actions by commit.
- **`AGENTS.md`** keeps the rules; the lists of tables and functions go to the Engineering Manual.
- **`opencode.json`** has no path of a machine.

## 5. Non-functional requirements

- No new dependency of the project, no account and no cost. The scanners are public images.
- The hooks add no model call beyond the reminder that already existed.

## 6. Out of scope

CodeQL, a stricter policy of installation in pnpm, and user configuration: tokens, MCP servers and their versions, and the rules of the repository on GitHub.

## 7. Affected modules and files

| Path                                                   | Change                                   |
| ------------------------------------------------------ | ---------------------------------------- |
| `.agents/pi/commandRisk.ts`, `skillRouting.ts`         | New: the decisions, without side effects |
| `.agents/pi/securityGate.ts`                           | New: the scan before a pull request      |
| `.agents/pi/guardrails.ts`, `workflow.ts`              | Register them                            |
| `scripts/security-scan.mjs`                            | New: the scan                            |
| `scripts/*.test.mjs`                                   | Tests of all of it                       |
| `.github/workflows/ci.yml`, `PULL_REQUEST_TEMPLATE.md` | Scan, tests, actions by commit           |
| `AGENTS.md`                                            | List of skills, scan, shorter text       |
| `.agents/skills/` (three skills)                       | Manual                                   |
| `opencode.json`                                        | Without the Mixamo server                |
| `apps/api/src/index.ts` and four scripts               | Comments on false positives              |

## 8. Data and API contracts

None.

## 9. Security considerations

The approval hook is a net for mistakes, not a sandbox. The rules of the `main` branch on GitHub remain the barrier.

## 10. Free-tier and deployment impact

One more CI job, free for a public repository. Nothing is deployed.

## 11. Acceptance criteria (testable)

- [x] **AC-01 — Approval.** Every command listed in the test asks, and the ordinary ones do not.
- [x] **AC-02 — Real commands.** Over the shell commands of the past sessions, only justified ones ask.
- [x] **AC-03 — Routing.** The reminder names the unread skills once, and `AGENTS.md` names every skill of the hook.
- [x] **AC-04 — Rules kept.** What left `AGENTS.md` is in the Engineering Manual.
- [x] **AC-05 — Vulnerabilities.** The scan passes on the branch, and fails with a planted `eval` and with an old `lodash`. The hook
      refuses a finding, a scan that cannot run, uncommitted changes and another branch.

## 12. Test scenarios

### TS-01 — Hooks

1. Run `node --test scripts/pi-workflow-hooks.test.mjs scripts/skill-routing.test.mjs`. Expected: all pass.

### TS-02 — In a session

1. Run `/reload` in Pi and ask for a change in a migration. Expected: `supabase-postgres` is read before, or named at the end.

## 13. Open questions and assumptions

- Whether the list is enough to have skills read before the work can only be seen in the next sessions.

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** none.
- **Engineering Manual:** `docs/technical/agents-workflow.md`, `persistence.md`, `testing.md` — updated.
- **ADRs:** none; `opencode.json` keeps the server approved in ADR-0006.
- **Templates/governance:** `AGENTS.md` — updated.
- **Root/project docs:** none.
- **Historical records:** `docs/tasks/TASK-081.md` — created.
- **Validation:** `npx pnpm docs:check`.
