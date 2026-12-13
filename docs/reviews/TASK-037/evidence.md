# TASK-037 evidence

Retirement of the repository CLI agent role prompts. Docs and config only; no application code,
migrations, behavior, or schema changed.

- Branch: `docs/retire-harness-agent-roles`, cut from `origin/main` at `880776d`.
- Approval: the user approved deleting the two role-prompt folders ("Approved, proceed").

## Removed

| Path                | Files | Lines                                          |
| ------------------- | ----- | ---------------------------------------------- |
| `.opencode/agents/` | 4     | 457                                            |
| `.claude/agents/`   | 4     | 326                                            |
| `opencode.json`     | —     | removed `default_agent` only; MCP entries kept |

The 4 OpenBot agents now own the role definitions and model choices. The repository keeps the shared
contract: `AGENTS.md`, `CLAUDE.md`, and `docs/`.

## Rewritten

| Path                                      | Change                                                                  |
| ----------------------------------------- | ----------------------------------------------------------------------- |
| `AGENTS.md`                               | Four-role workflow says OpenBot agents; no prompt paths or model ids.   |
| `CLAUDE.md`                               | Kept the `@AGENTS.md` import; removed stale role-folder references.     |
| `docs/technical/agents-workflow.md`       | Instruction-file table and executing-team contract; dead links gone.    |
| `docs/technical/documentation.md`         | Ownership and change-impact rows no longer name role-prompt folders.    |
| `docs/technical/development.md`           | Removed the dead `.opencode` check-service mount reference.             |
| `docs/technical/README.md`                | “Role prompt” replaced with the task record as the supporting artefact. |
| `docs/templates/spec.md`                  | Removed the `.opencode/agents` template path.                           |
| `.containerignore`                        | Removed the `.opencode` ignore entry only.                              |
| `compose.yaml`                            | Removed the test-only `.opencode` mount only.                           |
| `docs/adr/ADR-0007-agent-model-lineup.md` | Marked superseded; added the OpenBot note; dead links replaced.         |
| `docs/adr/README.md`                      | ADR-0007 status changed to `superseded`.                                |

`.claude/settings.json`, `.agents/skills/`, `skills-lock.json`, and `CLAUDE.md` are retained.

## Intentional history

- `ADR-0007` keeps its original decision body, including the dated `opencode-go` model identifiers.
  The superseded note explains that it no longer governs model choices; rewriting the body would
  destroy the decision record.
- `docs/tasks`, `docs/specs`, and `docs/reviews` older records were not rewritten.

## Commands and results

```text
$ rg -n "\.opencode/agents|\.claude/agents|default_agent" -g '!node_modules' -g '!.git' .
NO NON-HISTORY HITS
```

```text
$ pnpm docs:check
docs:check: OK (146 docs, 993 internal links, 27 external links skipped, 0 warnings)
```

```text
$ pnpm format:check
Checking formatting...
All matched files use Prettier code style!
```

The `opencode-go` search still finds only the preserved ADR-0007 decision body; that is intentional
history, not live configuration. No application gate was run because no application code changed.

## Unverified at runtime

- No container was rebuilt. The `.opencode` mount and ignore changes follow `compose.yaml` and
  `.containerignore`; they are not runtime-tested.
- No PR was opened and no merge was performed.

## Teardown

No containers, servers, or browsers were started. No task process or task port remains.
