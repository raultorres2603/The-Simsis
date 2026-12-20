---
name: pi-agent-profile-routing
description: Select available Pi subagent profiles and preserve the active Claude or ChatGPT provider when delegation is authorized. Use before selecting or launching Pi subagents.
---

# Pi agent profile routing

Pi skills are instructions; subagent profiles are separately discovered executable roles. A model
provider is neither a skill nor a role. Do not invent profile names, use a skill name as a profile
without discovery, or assume another machine has the same profiles.

## Procedure

1. Confirm delegation is authorized. Read the installed `pi-subagents` skill and obey its launch,
   concurrency, review, failure, and cleanup rules. Prefer direct work for small tasks, sequential
   dependencies, and same-file changes. Delegate only when bounded independent work, specialized
   evidence, or fresh-context review justifies the coordination and token overhead.
2. Before selecting roles, enable the subagent tool if needed and use
   `subagent({ action: "list", options: { capabilities: true } })` to inspect current names,
   capabilities, aliases, and runner availability. Check any specific role with `action: "get"`.
   If a role is absent, choose a listed suitable role before launch; never guess its name.
3. Where the discovered builtins are available, prefer `scout` for bounded code exploration,
   `worker` for implementation, and `reviewer` for independent review. `explore` is not a builtin
   in the version checked for this project; re-check discovery rather than assuming an alias. Use
   `browser-fps-benchmarks` or `local-supabase-dev-stack` as specialist profiles only when listed
   and appropriate. Do not run multiple writers in one worktree. The project allowlists for `scout`
   and `reviewer` exclude shell and file mutation tools: ask them to return findings in their reply,
   not to write a file or run tests. Use `watchdog_diff` for the working-tree review; it does not
   inspect committed ranges. The parent supplies a committed diff or reports that limitation. Check
   the effective allowlist with `action: "get"`; these restrictions are not an OS sandbox.
4. Give each child a complete, bounded brief: goal, repository/cwd and ref, exact scope and relevant
   paths, approved decisions and constraints, allowed actions, expected output and evidence,
   acceptance criteria, and when to stop or ask. Specify fresh context for independent review and
   distinct seams for parallel investigations. Run needed checks in the parent when the role cannot.
5. Match model capability to the actual task: consider a lighter model for bounded exploration and
   a capable model for difficult implementation or review, balancing quality, latency, and cost.
   Use an alternative only when the user has authorized it or configured it, it is authenticated,
   and its cost or quota is understood. Do not silently switch providers. Otherwise omit `model`;
   the installed defaults inherit the parent session model, whether `anthropic` (Claude) or
   `openai-codex` (ChatGPT/Codex). Check `subagent({ action: "models" })` for effective overrides.
   A registry listing is not proof of authentication, subscription access, suitability, or cost.
6. Do not confuse `claude-code` or `codex-exec` external CLI profiles with native Pi model providers.
   They require their own installed CLI, authentication, and trusted configuration. A profile
   listed as missing is not executable. Do not install tools, switch providers, or change credentials
   merely to make delegation work.
7. If validation, launch, or runtime fails, stop and report the exact error and worktree state; follow
   the installed host's recovery rules. Never hide a failure by silently switching execution methods.

## Evidence

Report the discovered profile, provider/model when actually resolved, role scope, and whether a
review was independent. Do not claim a child ran or authenticated based only on discovery.
