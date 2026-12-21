# TASK-068 — Skill routing and workflow alignment

## Scope

Align skill selection, project precedence and workflow guidance as specified in
[TASK-068](../specs/TASK-068-skill-routing.md), preserving all existing skill names and locations.
No skill was added, removed or renamed. Existing generic assets remain shared in the checkout;
future generic additions remain global unless the user approves sharing them.

## Evidence

- Before edits, `npx pnpm check` stopped at formatting because the ignored pre-existing file
  `.playwright-mcp/page-2026-12-21T11-26-32-399Z.yml` fails Prettier. The file was not modified.
  After edits, `pnpm check` stopped at the same file. The full gate is therefore blocked locally.
- `pnpm docs:check` passed: 232 documents, 1,249 internal links, 33 external links skipped and no
  warnings. The exact `npx pnpm docs:check` invocation timed out while npm attempted to resolve
  pnpm; the installed pnpm 12.26.0 executed the same project script successfully.
- `node --test scripts/skill-routing.test.mjs scripts/pi-agent-profile-routing.test.mjs` passed
  seven tests after the final test adjustment. Prettier passed on the changed non-skill files.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` passed. Turbo replayed cached
  typecheck, test and build results; these are not fresh executions of package suites.
- Pi RPC `get_commands` found the changed design, workflow and rendering skill names and the Pi
  routing skill; the process exited successfully without a model request.
- Context7 served current Three.js documentation because version 0.187.0 was not indexed. The
  older r186 reference bundle has not been exhaustively verified against r187; the mismatch is
  explicitly documented rather than treated as compatible.

## Review and limitations

Self-review only; no independent review was authorized or performed. Skill tests check routing
metadata and instructions, not whether an LLM consistently selects or follows them. No visual or
runtime behavior changed, so visual and FPS checks are not applicable. The required local full gate
remains blocked by the pre-existing ignored Playwright artifact.

## Documentation impact

Required: yes. Spec section 14 identifies `AGENTS.md`, `docs/technical/agents-workflow.md`, this
record and the specification. The manual describes routing and distribution; the instruction file
clarifies existing shared assets and future additions. Documentation-check evidence is recorded above.
