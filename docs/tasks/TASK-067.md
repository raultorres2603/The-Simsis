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
- Follow-up: project settings explicitly allow only inspection and supervisor tools for `scout`
  and `reviewer`; `scout` no longer writes a default output file. The `worker` tools are unchanged.
- `subagent` management inspection confirmed both effective allowlists and unchanged worker tools.
  The initial settings attempt used a string for `tools`; management rejected it. It was corrected to
  arrays before successful inspection.
- `node --test scripts/pi-agent-profile-routing.test.mjs`: 2 passed. The host-side CI quality job
  also runs this test; the container excludes `.pi` and cannot run it there.
- Independent review found the test was missing from the quality gate. Added it to the CI quality
  job. A final independent review found no issues; neither reviewer ran commands or independently
  verified a launched child's effective tools.

## Limitations

The skill guides selection; project settings enforce the tool allowlists, not filesystem isolation.
User or project overrides can change models; model registry listings do not establish authentication or cost. `/reload` or a restart is
needed to discover the new skill in an existing session.
