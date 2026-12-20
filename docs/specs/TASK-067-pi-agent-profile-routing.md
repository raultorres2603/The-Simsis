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

Keep model inheritance as the default. Choose a cheaper suitable model only when an authenticated,
user-approved option and its cost or quota are known; never silently change providers. Do not pin
models, change credentials, install CLIs, or assume a registry entry proves authenticated access.

Add project-level explicit tool allowlists to the builtin `scout` and `reviewer`: no shell, file
mutation tools, or arbitrary extension tools. A scout returns findings in its response, not a file;
reviewers can inspect the working-tree diff using `watchdog_diff`. This limits exposed tools, not
filesystem permissions or a sandbox. If tests or commands are needed, the parent runs them. Other
profiles, including `worker`, remain unchanged. If launch fails, follow the host's failure rules.
Delegation remains optional and subject to authorization.

## Acceptance scenarios

- Given Pi delegation is authorized, the skill asks for current profile discovery before selecting a
  role and does not invent an `explore` profile.
- Given a parent using Anthropic or OpenAI Codex, an in-process child without a model override
  inherits the parent's current model rather than silently switching providers.
- The skill distinguishes native profiles from external CLI adapters and does not assert that a
  listed model is authenticated.
- An authorized scout or reviewer receives only its explicit inspection and supervisor tools; neither
  is granted shell, edit, or write tools. Worker and user-level provider settings remain unchanged.
- Direct work is preferred for small, dependent, or same-file tasks. Delegation is bounded to
  independent work whose benefit justifies the overhead.
- Each delegation brief carries goal, scope, paths/ref, decisions, boundaries, expected evidence and
  output, and stop conditions. A reviewer uses fresh context.
- Lighter models are considered by task, not by role name alone, without silently switching providers
  or assuming authentication or price from the registry.

## Verification

Inspect `subagent` capability listing and model resolution for the current session; verify effective
scout and reviewer tool allowlists and compare the skill against those results. Check discovery of the
new skill with Pi's RPC command listing. Run `node --test scripts/pi-agent-profile-routing.test.mjs`
on the host; the CI quality job runs it on the checkout because the container excludes `.pi`. Run
the docs and full quality gates. Do not launch paid requests merely to test provider availability. Claude
inheritance is documented by the installed extension; a live Claude request is not required or
claimed.

## 14. Documentation impact

- Documentation required: yes.
- Engineering Manual: update `docs/technical/agents-workflow.md` with the role/provider distinction.
- Game Codex: no player-facing change.
- Other: add the skill to `AGENTS.md`'s repository skills list.
- Validation: run `npx pnpm docs:check`.
