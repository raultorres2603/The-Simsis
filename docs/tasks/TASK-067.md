# TASK-067 — Pi agent profile selection

## Scope

Add [profile selection guidance](../specs/TASK-067-pi-agent-profile-routing.md) for Pi's actual
subagents while preserving the operator's Claude or ChatGPT provider settings.

## Evidence

- `subagent` capability listing identified `scout`, `worker`, `reviewer`, and the two project
  specialist profiles. `explore` was absent. External Claude Code and Codex CLI runners were listed
  as missing in this environment.
- `subagent` model listing reported that those native roles inherit this session's
  `openai-codex/gpt-6.1-terra` model. The installed extension documentation describes inheritance
  and user/project overrides. A live Anthropic request was not made.
- Pi RPC with the new skill explicitly loaded listed `skill:pi-agent-profile-routing` successfully.
- `simsis_check` full passed, with cached Turbo package results. The first standalone docs check
  found three missing section-14 fields; those fields were added before the successful full check.
- Review: self-review only; no independent review was performed.

## Limitations

The skill guides selection but does not enforce it in code. User or project overrides can change
models; model registry listings do not establish authentication or cost. `/reload` or a restart is
needed to discover the new skill in an existing session.
