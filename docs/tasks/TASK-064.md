# TASK-064 — Pi agent workflow

- [Specification](../specs/TASK-064-pi-agent-workflow.md)
- [Agent workflow and Pi setup](../technical/agents-workflow.md#pi-development-entry-point)

Pi 1.10.0 is installed for the local user. The project imports eleven portable skills and keeps the
existing React guidance and repository-specific skills in place. The pinned project subagent
package loads alongside the repository's workflow extension after project trust. Pi keeps the
project's existing operating rules and review and merge boundaries. The local plugin configuration
disables automatic resumption, default background execution and scheduled runs.

## Verification

- `pi --version` reported 1.10.0. `pi list --approve` resolved `pi-subagents@0.90.0` from the
  project installation.
- Offline RPC command discovery confirmed the imported skills, the existing repository-only
  skills, two prompts, the status command and the subagent command. With `--no-approve`, Pi
  omitted those project resources.
- An offline Pi smoke test exercised the real extension's Git status handler and ran the docs and
  assets checks from the model tool. It also checked that an unknown check was rejected.
- `pnpm check` passed all 1,150 tests, documentation checks and builds.
- A model-backed agent or subagent run requires the operator's provider sign-in and was not
  exercised. This integration configures no remote MCP server.
