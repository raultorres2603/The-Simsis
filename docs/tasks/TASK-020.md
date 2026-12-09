<<<<<<< HEAD
# TASK-020: Agent framework model lineup refresh (OpenCode Go, December 2026)

## Status

approved — Reviewer round 1 **APPROVED** (2026-12-09, `opencode-go/qwen3.8-flash#xhigh` — the new
Reviewer pin itself; `docs/reviews/TASK-020/review.md`): all 15 ACs independently reproduced, zero
Critical/High/Medium, three advisory Lows (wording nits) folded into the 2026-12-23 re-review by the
review's own direction; documentation impact verified accurate. Full `npx pnpm check` could not run
locally (dependency-free worktree, recorded AC-15 blocker) and **passed in PR CI**: `Quality gates`,
`Container build validation`, and GitGuardian all green. **PR #8 open against `main`, MERGEABLE,
awaiting user final review and merge** (`https://github.com/raultorres2603/The-Simsis/pull/8`).

Previously: Orchestrator audit completed 2026-12-09 against the live OpenCode Go catalog (31 chat
models), the official Go Plus allowance mechanics, and independent benchmark data. User approved the
recommended lineup in-session. Spec approved by the Orchestrator 2026-12-09:
`docs/specs/TASK-020-agent-model-refresh.md` (15 acceptance criteria, 6 test scenarios, §14
complete; Specifier verified `check-docs.mjs` and Prettier pass in the clean worktree, and repo-wide
discovery found no current-tense role/model bindings beyond the nine-file scope). Implementer
assigned with `opencode-go/minimax-m4#high` (dogfoods the new pin ahead of the frontmatter change
landing).

Implementation evidence (Implementer, 2026-12-09): the nine-file change set from spec §7 is applied
on `feature/agent-model-refresh`; see `## Implementation` and `## Verification` for the work
performed and the exact commands with results. Transitions to `implementing`, `in-review`, and
`approved` remain Orchestrator-owned, and no review result is recorded here.

## Goal

Align the four agent-role model pins with the best intelligence-per-allowance models currently on
OpenCode Go, for daily coding work on the **Go Plus** plan, and record the decision durably in
**ADR-0007**. No product code changes.

## Approved decision (2026-12-09)

| Role         | Current pin                | New pin               | Escalation / fallback                                             |
| ------------ | -------------------------- | --------------------- | ----------------------------------------------------------------- |
| Orchestrator | `qwen3.8-flash#xhigh`      | unchanged             | —                                                                 |
| Specifier    | `kimi-k3.1-pro#high`       | `minimax-m4#high`     | `#max`; `kimi-k3.1-pro#high` for ambiguous/knowledge-heavy specs  |
| Implementer  | `deepseek-v4.1-flash#high` | `minimax-m4#high`     | `deepseek-v4.1-flash#low` for mechanical, fully specified batches |
| Reviewer     | `qwen3.7-plus#high`        | `qwen3.8-flash#xhigh` | `kimi-k3.1-pro#high` for security/server-authority diffs          |

(`minimax-m4` = `opencode-go/minimax-m4`; all pins keep the `opencode-go/` provider prefix.)

Audit evidence (independent unless labeled vendor; AA = Artificial Analysis):

- `minimax-m4`: AA Intelligence Index 47 (ties `kimi-k3.1-pro`), $1.74 per AA index task vs Kimi's
  $3.68; ~149 tok/s vs Kimi's ~34; Terminal-Bench 4.1 56.1% (AA, max) vs DeepSeek V4.1 Flash
  29.8–32.3%. Released 2026-12-03, single serving provider — the prior generation M3 scored 19, so
  adoption runs as a 2-week monitored trial with the documented fallbacks above.
- `deepseek-v4.1-flash`: AA index 29–32 (high/max), very fast (220 tok/s) and cheap ($0.46/task,
  $200 Plus pool); strong DeepSWE 77.0 (measured) but weak agentic-terminal scores; reported weekday
  UTC peak-hour price doubling. Retained for mechanical volume work.
- `qwen3.8-flash`: AA (v4.x) Coding index 73.1, Agentic index 53.6, $0.37/task, $90 Plus pool.
  Dominates `qwen3.7-plus` (June 2026; AA v4.x Coding 55.9, DeepSWE 16.5 vendor-reported) on price,
  recency, and code metrics. No `high` rung: ladder is `none/low/medium/xhigh`, so the Reviewer pin
  uses `#xhigh`.
- Rejected: `qwen4-max` (43, verbose, $3.27/task), `glm-5.4` (42, "marathon thinking" token burn),
  `gemini-4-argon` ($4/$20 in a $60 pool), `gpt-6-luna`/`claude-haiku-5-5` (weak agentic coding),
  free/contributor models (`beam-contributor`, `iceman-contributor-free`, `subq-savant-1.4-free`,
  `muse-*`) — training-rights data trade-offs are unacceptable for this repo.
- Go Plus mechanics: all paid models share one dollar-normalized allowance (5 h = 20%, week = 50%);
  monthly pools relevant here — Kimi K3.1 Pro $120, MiniMax M4 $60, Qwen3.8 Flash $90, DeepSeek
  V4.1 Flash $200.

## Scope

- `.opencode/agents/specifier.md`, `.opencode/agents/implementer.md`, `.opencode/agents/reviewer.md`:
  update only the `model:` frontmatter line to the approved pins.
- `.opencode/agents/orchestrator.md`: update the role/model table and the model effort policy text
  (Reviewer `#xhigh` has no `high` rung; escalation notes for `minimax-m4` and `qwen3.8-flash`).
- `AGENTS.md`: Four-role workflow table (models + default effort column) and any adjacent prose.
- New `docs/adr/ADR-0007-agent-model-lineup.md` (per `docs/adr/template.md`) recording the decision,
  evidence, trial window, fallback rules, and re-review date; link it from the ADR index/README.
- This task record, with documentation impact copied from spec §14.

## Out of scope

- Any change under `apps/`, `packages/`, `supabase/`, `scripts/`, container, CI, or MCP config.
- Historical records: `docs/tasks/TASK-001…019.md` and `docs/reviews/**` model mentions are dated
  evidence and are not rewritten.
- Agent frontmatter fields other than `model:` (permissions, description, color);
  `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`; `docs/art-direction.md`; `.agents/skills/**`.
- No new dependencies, services, or paid resources of any kind.

## Constraints

- Zero cost; the Go Plus subscription is already paid — no Extra Usage/credits spend.
- Every pin must name a model+variant that exists in the live catalog (`minimax-m4` rungs:
  `low/medium/high/xhigh/max`; `qwen3.8-flash`: `none/low/medium/xhigh`; `kimi-k3.1-pro`:
  `low/high/max`; `deepseek-v4.1-flash`: `low/high/max`).
- English artifacts; Prettier-clean Markdown; `node scripts/check-docs.mjs` (i.e.
  `npx pnpm docs:check`) must pass — it runs without `node_modules`, so the clean worktree is fine.
- Branch `feature/agent-model-refresh`, cut from `main` (`84855a8`), in the worktree
  `the-simsis-worktrees/agent-model-refresh`. The sibling main checkout has in-flight TASK-019 work
  on `feature/glb-foliage-props` and must not be touched.

## Dependencies

- OpenCode Go Plus subscription (active); live catalog verified 2026-12-09.
- `docs/adr/template.md` exists; ADR-0001…0006 exist, so ADR-0007 is the next free number.

## Spec

- Path: `docs/specs/TASK-020-agent-model-refresh.md`
- §14 Documentation impact: complete; approved by the Orchestrator 2026-12-09.
=======
# TASK-020 — Realistic ground and road modules (visual realism, phase 2 of 3)

## Status

draft — queued behind TASK-019 (spec not yet written).

## Goal

Second phase of the user-approved 2026-12-09 visual-realism direction: replace flat plane-based
ground detailing (grass plane, plaza discs/rings, `PathSegment` strips, ±19.2 roads in
`DistantScene.tsx`) with realistic curated modules — kerbed road sections, sidewalks, paving
tiles with real curbs/level breaks — from the 3dassets.dev CC0 catalogue, keeping photographic
WebP tiling where planes stay.

## Scope

- Curated GLB ground/road/sidewalk modules (example candidates from discovery: Japanese Street
  Road Section 512 tris / 4×8 m, with-gully variant, park path/lawn tiles 72–180 tris) with the
  same intake pipeline established in TASK-019.
- Plaza apron, curb lines, sidewalk ring, and the two roads rebuilt from validated modules;
  UV/tiling and decal rules for seams; drainage/gully details where visible.
- Walkability unchanged: colliders and `isWalkable()` semantics must not change; visual level
  breaks are cosmetic unless the spec proves otherwise.

## Out of scope

- Building replacement and plaza re-layout (TASK-021). Terrain heightmap/displacement (none —
  the plaza stays flat). Characters, props, foliage (TASK-019).

## Constraints

- Zero cost; same intake/license/verifier rules as TASK-019 (`agent-api` class, per-asset CC0,
  published-only, quantization/webp extensions only, same-origin derivatives).
- Shipped-asset budget: shares the TASK-019 raised cap family — this task must record its own
  +4 MiB request or run inside TASK-019 leftover headroom; the spec decides with measurements.
- Ground is the largest on-screen surface: texture steady/transient caps re-derived; draw calls
  must not grow linearly with tile count (batching/merging required).
- All artifacts in English; no gameplay/protocol changes.

## Dependencies

- TASK-019 (intake utility, verifier support for quantized GLBs, LOD/benchmark methodology).

## Spec

- `docs/specs/TASK-020-ground-modules.md` — not yet written.
>>>>>>> 7b7096d3c8bb784a68aa1a3a74c569c447abbe24

## Documentation impact

- Required: yes
<<<<<<< HEAD
- Spec section: `docs/specs/TASK-020-agent-model-refresh.md` §14
- Docs updated/verified (per §14; changed files in this task):
  - `AGENTS.md` — Four-role workflow table + adjacent override prose only.
  - `.opencode/agents/specifier.md`, `.opencode/agents/implementer.md`,
    `.opencode/agents/reviewer.md` — the `model:` frontmatter line only.
  - `.opencode/agents/orchestrator.md` — `## Model effort policy` gains the four-row default-model
    table, the approved overrides/fallbacks, and the four verified variant ladders; frontmatter and
    all other sections unchanged.
  - `docs/adr/ADR-0007-agent-model-lineup.md` — new accepted ADR (per `docs/templates/adr.md`) with
    the decision, dated evidence pointers, fallbacks, privacy rejection of contributor models, the
    MiniMax M4 monitored trial, and mandatory re-review 2026-12-23.
  - `docs/adr/README.md` — ADR-0007 index row (Prettier alignment of existing rows allowed).
  - `docs/specs/TASK-020-agent-model-refresh.md` — the spec itself (new).
  - `docs/tasks/TASK-020.md` — this record (status transitions + actual evidence).
- Verified unchanged (current-tense docs checked by §14/§2 discovery):
  `docs/technical/agents-workflow.md` (roles/handoffs, no model names), `docs/technical/**` otherwise,
  `docs/README.md`, `README.md`, `THIRD_PARTY_NOTICES.md`, `opencode.json`, `.github/**`,
  templates, ADR-0001…0006, canonical handbook and art direction.
- Dated evidence, not rewritten: `docs/tasks/TASK-001…018.md`, `docs/specs/TASK-001…018*.md`,
  all `docs/reviews/**`.
- Evidence: `node scripts/check-docs.mjs` (equivalent to `npx pnpm docs:check`) exit 0 —
  `docs:check: OK (102 docs, 826 internal links, 27 external links skipped, 0 warnings)` after the
  change. Prettier 3.10.2 `--check` on the nine scoped files exits 0. The full `npx pnpm check` was
  **not** run: this worktree has no `node_modules` and no locked dependency installation, so the
  dependency-backed gate runs in PR CI instead (AC-15 blocker, recorded below). — CI resolution
  2026-12-09: PR #8 opened against `main` (`https://github.com/raultorres2603/The-Simsis/pull/8`);
  `Quality gates` (full `pnpm check` equivalent), `Container build validation`, and GitGuardian all
  **pass**; PR is OPEN and MERGEABLE. Awaiting user final review and merge (agents do not merge).
- Reviewer result: **approved** — round 1 APPROVED (2026-12-09, `opencode-go/qwen3.8-flash#xhigh`),
  `docs/reviews/TASK-020/review.md`; all 15 ACs independently reproduced; documentation impact claims
  verified accurate; zero Critical/High/Medium; three advisory Lows folded into the 2026-12-23
  re-review.

## Implementation

- Role: Implementer. Model: `opencode-go/minimax-m4#high` (the approved new Implementer pin, landed
  by this same change). Markdown-only; exactly the nine files in spec §7.
- `.opencode/agents/specifier.md` — line 4 only, now `model: opencode-go/minimax-m4#high`.
- `.opencode/agents/implementer.md` — line 4 only, now `model: opencode-go/minimax-m4#high`.
- `.opencode/agents/reviewer.md` — line 4 only, now `model: opencode-go/qwen3.8-flash#xhigh`.
- `.opencode/agents/orchestrator.md` — frontmatter and every other section byte-identical;
  `## Model effort policy` now carries the four-row default-model table from §4.3, the four
  role-specific override/fallback rules from §4.1 (including Kimi precedence for ambiguous or
  knowledge-heavy specifications), the four verified variant ladders, the explicit note that
  `qwen3.8-flash` has no `high` rung, and a dated shared-allowance sentence. The `subagent` override
  mechanism and the "explicit model wins over the agent default" rule are retained.
- `AGENTS.md` — `## Four-role workflow` only: intro sentence now states that each role pins a model
  **and** default reasoning effort, the table is the exact six lines from §4.4, and the adjacent
  override prose no longer claims a universal `high` default while still linking
  `.opencode/agents/orchestrator.md`.
- `docs/adr/ADR-0007-agent-model-lineup.md` — new accepted ADR from `docs/templates/adr.md` with the
  decision table, fallbacks, valid-variant constraint, dated evidence pointers, privacy rejection of
  free/contributor models, consequences, single-serving-provider and six-day maturity risks, the
  MiniMax M4 monitored trial, and the mandatory 2026-12-23 re-review.
- `docs/adr/README.md` — exact ADR-0007 index row added after ADR-0006; no existing ADR content
  changed.
- `docs/specs/TASK-020-agent-model-refresh.md` — the approved spec; not edited by the Implementer.
- `docs/tasks/TASK-020.md` — this record.
- No dependency, manifest, lockfile, product-code, CI, container, MCP, canonical-handbook,
  art-direction, reference, skill-asset, earlier-ADR, older task/spec, or review file was touched.
  No model was invoked to "test" the new pins (spec §6).

## Review

- Round 1 — **APPROVED** 2026-12-09 by the Reviewer subagent running `opencode-go/qwen3.8-flash#xhigh`
  (the new Reviewer pin itself; independent of the Implementer's `minimax-m4#high`). Report:
  `docs/reviews/TASK-020/review.md`. The Reviewer independently re-ran TS-01…TS-06, md5-proved
  frontmatter isolation, byte-compared both role tables and the ADR index row, reproduced
  `docs:check` and scoped Prettier, and confirmed the AC-15 blocker. Zero Critical/High/Medium.
  Advisory findings folded into the 2026-12-23 re-review: Low-1 rewording of the "drop to
  `high`/`low`" guideline in `orchestrator.md`, Low-2 `qwen3.7-plus` "high rung" phrasing in ADR-0007,
  Low-3 cosmetic line wrap in this record's status paragraph.

## Verification

Commands run from the worktree root on 2026-12-09, with exact results:

- TS-01 pins — `test "$(sed -n '4p' .opencode/agents/specifier.md)" = 'model: opencode-go/minimax-m4#high'`
  and the same for `implementer.md`, `reviewer.md`, and `orchestrator.md`: all four exit 0.
- TS-01 isolation — `git diff -- .opencode/agents/*.md`: the three changed role prompts show a single
  line-4 `model:` hunk each; the Orchestrator diff starts at the `## Model effort policy` heading and
  has no frontmatter hunk. `description`, `mode`, `color`, and every `permissions` entry are
  unchanged.
- TS-02 tables — a Node comparison against the literal §4.3 and §4.4 table lines reports
  `AGENTS table exact: true` and `Orchestrator table exact: true`, and all four required override
  strings (`opencode-go/minimax-m4#max`, `opencode-go/kimi-k3.1-pro#high`,
  `opencode-go/deepseek-v4.1-flash#low`, `opencode-go/qwen3.8-flash#xhigh`) are present in
  `.opencode/agents/orchestrator.md`.
- TS-02 stale policy claims — the spec's TS-02 search for `Every agent defaults to high`, for the
  "Reviews keep high" sentence, and for `qwen3.8-flash#high` across `AGENTS.md` and `.opencode/agents`
  prints nothing (`rg` exit 1, no matches).
- TS-03 documentation gate — `node scripts/check-docs.mjs` exits 0:
  `docs:check: OK (102 docs, 826 internal links, 27 external links skipped, 0 warnings)`.
- TS-04 formatting — `npx --yes prettier@3.10.2 --check` on the nine scoped files exits 0 (no local
  `node_modules/.bin/prettier` exists in this worktree).
- TS-04 full gate — `npx pnpm check` was **not** run: this worktree has no `node_modules` and no
  locked dependency installation, so `format:check`, `lint`, `typecheck`, `test`, and `build` cannot
  execute here. This is the AC-15 environment blocker; the full gate runs in PR CI and must be green
  before the PR is reported ready.
- TS-05 scope — after `git add -N` on the three new paths, `diff -u` between the sorted nine-file
  list and `git diff --name-only | sort` exits 0 and prints nothing; `git status --short` lists only
  the nine in-scope paths.
- TS-05 stale pins — the provider-qualified `^model:` audit outside frozen `docs/tasks/TASK-001…018`,
  `docs/specs/TASK-001…018*`, and `docs/reviews/**` prints nothing, and the negated
  `AGENTS.md` role/table search succeeds.
- TS-06 handoff — this record kept the Orchestrator-owned `specified` status plus the implementation
  evidence above at `da249e0`; `84971b7` advanced it to `in-review` before Reviewer dispatch, and the
  Reviewer's APPROVED round-1 report was persisted to `docs/reviews/TASK-020/review.md` with this
  record then advanced to `approved`.
- Reviewer reproduction (round 1) — all commands above re-run independently by the Reviewer with
  identical results, including `node scripts/check-docs.mjs` exit 0 (102 docs, 0 warnings) and
  `npx --yes prettier@3.10.2 --check` exit 0 on the nine files.

## Open questions / blockers

- Blocker (environment, AC-15): the full `npx pnpm check` could not run in this dependency-free
  worktree. **Resolved on PR #8 CI 2026-12-09**: `Quality gates` and `Container build validation`
  both pass.
- None blocking. Post-merge: 2026-12-23 re-review of `minimax-m4` with real session data (owner:
  Orchestrator/user). Carry the Reviewer's advisory Low-1/Low-2/Low-3 wording fixes and a live-catalog
  re-check (prices, variant ladders, allowance tiers; Reviewer "could not verify" item 3) into that
  re-review.
=======
- Spec section: `docs/specs/TASK-020-ground-modules.md` §14 (pending)
- Docs updated/verified: pending
- Evidence: pending
- Reviewer result: pending

## Implementation

Pending assignment.

## Review

Pending.

## Verification

Pending.

## Open questions / blockers

- Whether curb height breaks conflict with the existing pathfinding grid (±13.5 bounds, 54×54) —
  spec decision.
>>>>>>> 7b7096d3c8bb784a68aa1a3a74c569c447abbe24
