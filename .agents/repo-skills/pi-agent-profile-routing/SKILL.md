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
   concurrency, review, failure, and cleanup rules. Direct work remains the default.
2. Before selecting roles, enable the subagent tool if needed and use
   `subagent({ action: "list", options: { capabilities: true } })` to inspect current names,
   capabilities, aliases, and runner availability. Check any specific role with `action: "get"`.
   If a role is absent, choose a listed suitable role before launch; never guess its name.
3. Where the discovered builtins are available, prefer `scout` for bounded code exploration,
   `worker` for implementation, and `reviewer` for independent review. `explore` is not a builtin
   in the version checked for this project; re-check discovery rather than assuming an alias. Use
   `browser-fps-benchmarks` or `local-supabase-dev-stack` as specialist profiles only when listed
   and appropriate. Give every child explicit scope and do not run multiple writers in one worktree.
4. For native Pi profiles, omit the model override unless the user or applicable settings explicitly
   requires one. The installed defaults inherit the parent session model, whether it uses
   `anthropic` (Claude) or `openai-codex` (ChatGPT/Codex). Check `subagent({ action: "models" })`
   for the effective model and actual overrides: user or project settings can change this behavior.
   A registry listing is not proof of authentication, subscription access, or cost.
5. Do not confuse `claude-code` or `codex-exec` external CLI profiles with native Pi model providers.
   They require their own installed CLI, authentication, and trusted configuration. A profile
   listed as missing is not executable. Do not install tools, switch providers, or change credentials
   merely to make delegation work.
6. If validation, launch, or runtime fails, stop and report the exact error and worktree state; follow
   the installed host's recovery rules. Never hide a failure by silently switching execution methods.

## Evidence

Report the discovered profile, provider/model when actually resolved, role scope, and whether a
review was independent. Do not claim a child ran or authenticated based only on discovery.
