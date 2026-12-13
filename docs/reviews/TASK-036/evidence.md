# TASK-036 evidence

Documentation and agent-config adaptation for Claude Code. No application code, migrations,
behaviour, or schema changed.

- Branch: `docs/claude-code-adaptation`, cut from `origin/main` at `4e985f7`.
- Scope: root `CLAUDE.md`, `.claude/agents/**`, `.claude/settings.json`, `AGENTS.md`, current-facing
  docs, and the container/test plumbing needed to keep `.claude` out of the runtime image.

## Changed files

| Path                                                 | Change                                                                 |
| ---------------------------------------------------- | ---------------------------------------------------------------------- |
| `CLAUDE.md`                                          | New Claude Code entry point; first line imports `@AGENTS.md`.          |
| `.claude/agents/orchestrator.md`                     | Port of the Orchestrator role with Claude Code frontmatter.            |
| `.claude/agents/specifier.md`                        | Port of the Specifier role with Claude Code frontmatter.               |
| `.claude/agents/implementer.md`                      | Port of the Implementer role with Claude Code frontmatter.             |
| `.claude/agents/reviewer.md`                         | Port of the Reviewer role with Claude Code frontmatter.                |
| `.claude/settings.json`                              | Least-privilege deny rules for secret files and an ask rule for push.  |
| `AGENTS.md`                                          | Account-only wording; tool-neutral roles; harness-config model note.   |
| `README.md`                                          | Account-only rooms and “other players” wording.                        |
| `docs/README.md`                                     | Account-only wording and routing rows for `CLAUDE.md` and agent roles. |
| `docs/game/vision.md`                                | Current-prototype table corrected to account-only sessions.            |
| `docs/game/README.md`, `systems.md`, `characters.md` | “Other guests” changed to “other players”.                             |
| `docs/technical/agents-workflow.md`                  | Instruction-file table, harness links, switching-harnesses section.    |
| `docs/technical/documentation.md`                    | Ownership rows and change-impact matrix include the Claude files.      |
| `docs/technical/development.md`                      | Authenticated room note, MCP setup, container exclusion note.          |
| `.containerignore`                                   | Excludes `.claude` from the application build context.                 |
| `compose.yaml`                                       | Test-only `check` service mounts `.claude` read-only.                  |

## Format verification

Checked with Context7 before writing:

- `https://code.claude.com/docs/en/memory` — `CLAUDE.md`, `@path` imports, and the rule that a
  present `CLAUDE.md` makes Claude ignore a sibling `AGENTS.md`; the documented fix is
  `@AGENTS.md` at the top of `CLAUDE.md`.
- `https://code.claude.com/docs/en/sub-agents` — subagent frontmatter (`name`, `description`,
  `tools`, `model`), `Agent(agent_type)` restrictions, and the note that `Task` is now `Agent`.
- `https://code.claude.com/docs/en/settings-reference` — `permissions.allow`, `ask`, `deny` rule
  syntax and `Edit(path)` rule scope.
- `https://code.claude.com/docs/en/mcp-quickstart` — `.mcp.json` project scope and `claude mcp add`.

The four Claude roles omit `model`: the OpenCode pins (`qwen3.8-flash`, `minimax-m4`, variant
suffixes) have no verified Claude alias mapping, so each role inherits the session model. The role
boundaries and “must not” rules are copied from `.opencode/agents/`; `.opencode/` is unchanged.

## Commands and results

```text
$ pnpm docs:check
docs:check: OK (144 docs, 1006 internal links, 27 external links skipped, 0 warnings)
```

```text
$ pnpm format:check
Checking formatting...
All matched files use Prettier code style!
```

Every changed or new internal link was also resolved locally; no missing targets.

## Known harness differences

- OpenCode's declarative permission rules scope edits to `docs/**` and `AGENTS.md` for the
  Orchestrator and to `docs/specs/**` for the Specifier. Claude Code subagent frontmatter has no
  path-scoped edit field, so those limits are stated in the role prompts; the enforced layers are the
  `tools` allowlist and `.claude/settings.json` secret-file rules. A Reviewer with `Bash` can still
  write through the shell, as the official docs note, so the “must not edit” rule remains a role
  boundary rather than a sandbox.
- The Claude roles omit `model`; the OpenCode model pins and effort variants have no verified Claude
  alias mapping.

## Unverified at runtime

- The `claude` CLI is not installed in this environment, so Claude Code loading `CLAUDE.md`,
  `.claude/agents/*.md`, and `.claude/settings.json` is **not** proven at runtime. Format validity is
  based on the official documentation above, not a live load.
- The container was not rebuilt: this change is docs and agent config only. The claim that
  `.containerignore` excludes `.claude` and that `CLAUDE.md` is baked by `COPY . .` follows the
  current `Containerfile`, `.containerignore`, and `compose.yaml`, not a new image build.
- No application gate (`pnpm check`) was run because no application code changed; `docs:check` and
  `format:check` are the relevant gates.

## Teardown

No containers, browsers, or servers were started. One `npx pnpm docs:check` invocation was killed
after `npm exec` stalled before reaching the script; the check was rerun with the installed
`pnpm docs:check`. No task process remains.
