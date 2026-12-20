# TASK-067 — Pi agent profile selection

## Goal

Make Pi delegation use actual available profiles and the active Claude or ChatGPT provider, avoiding
invented agent names and unrequested provider switches.

## Scope and design

Add a repository skill that instructs the parent to inspect `subagent` discovery and capabilities
before delegating. Map codebase investigation to the available `scout`, implementation to `worker`,
review to `reviewer`, and specialist tasks to their existing project profiles only when discovery
confirms them. Agent names and model providers are separate concepts. External CLI adapters are not
interchangeable with native provider sessions and require their own availability and authentication.

Keep the current model-inheritance behavior. Do not pin models, change provider credentials, install
CLIs, disable profiles, or assume a registry entry proves authenticated access. If selection or launch
fails, follow the host's failure rules and report the actual error. Delegation remains optional and
subject to authorization.

## Acceptance scenarios

- Given Pi delegation is authorized, the skill asks for current profile discovery before selecting a
  role and does not invent an `explore` profile.
- Given a parent using Anthropic or OpenAI Codex, an in-process child without a model override
  inherits the parent's current model rather than silently switching providers.
- The skill distinguishes native profiles from external CLI adapters and does not assert that a
  listed model is authenticated.
- Existing project specialist skills and user-level provider settings remain unchanged.

## Verification

Inspect `subagent` capability listing and model resolution for the current session; compare the skill
against those results. Check discovery of the new skill with Pi's RPC command listing. Run the docs
and full quality gates. Do not launch paid requests merely to test provider availability. Claude
inheritance is documented by the installed extension; a live Claude request is not required or
claimed.

## 14. Documentation impact

- Documentation required: yes.
- Engineering Manual: update `docs/technical/agents-workflow.md` with the role/provider distinction.
- Game Codex: no player-facing change.
- Other: add the skill to `AGENTS.md`'s repository skills list.
- Validation: run `npx pnpm docs:check`.
