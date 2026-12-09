# TASK-020 — Agent framework model lineup refresh

## 1. Title and task ID

- **Title:** TASK-020 — Agent framework model lineup refresh (OpenCode Go, December 2026)
- **Task ID:** TASK-020
- **Spec path:** `docs/specs/TASK-020-agent-model-refresh.md`
- **Status:** READY for implementation
- **Inspected state:** 2026-12-09; branch `feature/agent-model-refresh` in the
  `the-simsis-worktrees/agent-model-refresh` worktree. Inspected `AGENTS.md`, all four role prompts,
  `docs/tasks/TASK-020.md`, the documentation portal and governance, the ADR template and index,
  `docs/technical/agents-workflow.md`, `.github/**`, `opencode.json`, and `scripts/check-docs.mjs`.
  The live OpenCode Go catalog was queried for all four model IDs and variant ladders.
- **Dependencies:** User-approved lineup in `docs/tasks/TASK-020.md`; active OpenCode Go Plus
  subscription; `docs/templates/adr.md`; existing ADR-0001 through ADR-0006.
- **Readiness:** No blocking product, architecture, cost, or security decisions remain. The user
  locked the lineup on 2026-12-09. MiniMax M4 adoption is a monitored trial with re-review on
  2026-12-23, not an open implementation question.

## 2. Context

The four-role workflow currently pins the Orchestrator to `qwen3.8-flash#xhigh`, the Specifier to
`kimi-k3.1-pro#high`, the Implementer to `deepseek-v4.1-flash#high`, and the Reviewer to
`qwen3.7-plus#high`. The approved change moves the Specifier and Implementer defaults to MiniMax M4,
moves the Reviewer to Qwen3.8 Flash at `xhigh`, leaves the Orchestrator unchanged, and adds explicit
model-specific escalation and fallback rules.

The approved evidence in `docs/tasks/TASK-020.md` records the following dated findings:

- MiniMax M4 independently scored 47 on the Artificial Analysis Intelligence Index v5, tying Kimi
  K3.1 Pro, at about half the cost per benchmark task ($1.74 versus $3.68) and approximately four
  times the output speed. Its Terminal-Bench 4.1 result was 56.1% at `max`.
- DeepSeek V4.1 Flash is fast and inexpensive but scored 29–32 on that index and approximately 30%
  on Terminal-Bench 4.1. It is therefore retained for mechanical, fully specified volume work rather
  than as the default for verification-heavy implementation.
- Qwen3.8 Flash (August 2026) dominates Qwen3.7 Plus (June 2026) on the recorded price, recency,
  coding, and agentic indices. Its catalog price is $0.15/$0.47 per million input/output tokens,
  versus $0.40/$1.60 for Qwen3.7 Plus in the task evidence.
- OpenCode Go Plus paid models share a dollar-normalized allowance (five-hour window 20%, weekly
  window 50% in the dated audit). Effort overrides and fallbacks therefore form part of allowance
  management; they are not free capacity.
- Free/contributor models (`beam-contributor`, `iceman-contributor-free`, `subq-savant-1.4-free`,
  and `muse-*`) are rejected because their training-rights trade is unacceptable for this repository.

These measurements, prices, dates, and allowances are evidence captured on 2026-12-09, not permanent
provider guarantees. The implementation records the decision and pointers to the evidence; it does
not repeat the research or re-litigate the approved choice.

Repository discovery found no current-tense role-to-model binding outside `AGENTS.md`, the four files
under `.opencode/agents/`, and the in-flight TASK-020 record. In particular,
`docs/technical/agents-workflow.md` defines roles and handoffs but no models; `docs/README.md`,
`.github/**`, and `opencode.json` contain no model pins. The Orchestrator prompt currently has a
prose-only `## Model effort policy`, not an existing four-row table, so this task adds that table in
place instead of describing an update to a nonexistent table.

## 3. Goal

Update the repository's agent-role model defaults and operating policy to the exact approved OpenCode
Go lineup, preserve valid effort overrides and fallbacks, and record the durable decision and its
2026-12-23 trial re-review in ADR-0007. The result is a Markdown-only, reviewable configuration and
documentation change. It does not change product behavior, agent responsibilities or permissions,
the application stack, runtime services, provider accounts, or deployment configuration.

## 4. Functional requirements

### 4.1 Approved lineup and variant contract

Implement exactly this decision, including the provider prefix in executable frontmatter and explicit
overrides:

| Role         | Previous pin               | New default pin                               | Escalation / fallback                                                                                                                  |
| ------------ | -------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Orchestrator | `qwen3.8-flash#xhigh`      | `opencode-go/qwen3.8-flash#xhigh` (unchanged) | None.                                                                                                                                  |
| Specifier    | `kimi-k3.1-pro#high`       | `opencode-go/minimax-m4#high`                 | Use `opencode-go/minimax-m4#max` for hard cases; use `opencode-go/kimi-k3.1-pro#high` for ambiguous or knowledge-heavy specifications. |
| Implementer  | `deepseek-v4.1-flash#high` | `opencode-go/minimax-m4#high`                 | Use `opencode-go/deepseek-v4.1-flash#low` for mechanical, fully specified batches.                                                     |
| Reviewer     | `qwen3.7-plus#high`        | `opencode-go/qwen3.8-flash#xhigh`             | Use `opencode-go/kimi-k3.1-pro#high` for security/server-authority diffs.                                                              |

For an ambiguous or knowledge-heavy specification, the named Kimi fallback takes precedence over the
generic “hard case” MiniMax escalation. Every override is selected by the Orchestrator for a specific
run and recorded in the handoff or task note when it differs from the role default.

The live catalog verification on 2026-12-09 is part of the contract:

| Model                 | Available variants                      |
| --------------------- | --------------------------------------- |
| `minimax-m4`          | `low`, `medium`, `high`, `xhigh`, `max` |
| `qwen3.8-flash`       | `none`, `low`, `medium`, `xhigh`        |
| `kimi-k3.1-pro`       | `low`, `high`, `max`                    |
| `deepseek-v4.1-flash` | `low`, `high`, `max`                    |

Do not invent a `high` variant for Qwen3.8 Flash or use a variant absent from the selected model's
ladder.

### 4.2 Role frontmatter

- In `.opencode/agents/specifier.md`, replace only line 4 with exactly
  `model: opencode-go/minimax-m4#high`.
- In `.opencode/agents/implementer.md`, replace only line 4 with exactly
  `model: opencode-go/minimax-m4#high`.
- In `.opencode/agents/reviewer.md`, replace only line 4 with exactly
  `model: opencode-go/qwen3.8-flash#xhigh`.
- In `.opencode/agents/orchestrator.md`, preserve line 4 exactly as
  `model: opencode-go/qwen3.8-flash#xhigh`.
- Keep every other frontmatter field and value byte-identical, including `description`, `mode`,
  `color`, and all `permissions`. Do not reformat YAML quoting or reorder permissions.

### 4.3 Orchestrator model effort policy

Under `.opencode/agents/orchestrator.md` → `## Model effort policy`, replace the inaccurate claim that
every agent defaults to `high` with the following four-row default-model table. After Prettier, its
rows must be exactly:

```markdown
| Role         | Default model                     |
| ------------ | --------------------------------- |
| Orchestrator | `opencode-go/qwen3.8-flash#xhigh` |
| Specifier    | `opencode-go/minimax-m4#high`     |
| Implementer  | `opencode-go/minimax-m4#high`     |
| Reviewer     | `opencode-go/qwen3.8-flash#xhigh` |
```

Add the four role-specific override rules from §4.1 next to that table. Retain the existing
`subagent` tool override mechanism and the rule that an explicit `model:
"provider/model-id#variant"` wins over the agent default.

Update the surrounding policy so that:

- `high` is described as the Specifier and Implementer default, not as every role's default.
- Qwen3.8 Flash's lack of a `high` rung remains explicit for both Orchestrator and Reviewer.
- The Reviewer default is `opencode-go/qwen3.8-flash#xhigh`; security/server-authority diffs use
  `opencode-go/kimi-k3.1-pro#high`, not a nonexistent Qwen `high` or `max` variant.
- Mechanical, fully specified implementation batches may use
  `opencode-go/deepseek-v4.1-flash#low`.
- Hard MiniMax cases may use `opencode-go/minimax-m4#max`; ambiguous or knowledge-heavy
  specifications use `opencode-go/kimi-k3.1-pro#high`.
- Re-review effort reductions and all other overrides must use a variant supported by the selected
  model. Preserve the existing guidance to start at the default, raise effort only when justified,
  and record non-default choices.
- The four verified variant ladders in §4.1 are documented in this policy so overrides do not depend
  on a historical specification.
- Shared-allowance awareness is stated without presenting the dated quota values as permanent.

Do not change the Orchestrator's operating loop, branch policy, permissions, escalation duties, or
non-model constraints.

### 4.4 Root agent guidance

In `AGENTS.md` → `## Four-role workflow`, change the introductory sentence to state that each role
pins a model **and default reasoning effort**, rather than claiming every role defaults to high.
After Prettier, the table must contain exactly these rows:

```markdown
| Role         | Model (OpenCode Go) | Default effort      |
| ------------ | ------------------- | ------------------- |
| Orchestrator | `qwen3.8-flash`     | `xhigh` (no `high`) |
| Specifier    | `minimax-m4`        | `high`              |
| Implementer  | `minimax-m4`        | `high`              |
| Reviewer     | `qwen3.8-flash`     | `xhigh` (no `high`) |
```

Update only the adjacent model-override prose needed to keep it truthful. It must continue to point
to `.opencode/agents/orchestrator.md` for the detailed policy and must not describe `high` as the
universal default. Leave the four role definitions, handoff sequence, and all other `AGENTS.md`
sections unchanged.

### 4.5 ADR-0007 and ADR index

Create `docs/adr/ADR-0007-agent-model-lineup.md` from `docs/templates/adr.md` (the target of the
`docs/adr/template.md` pointer). Use:

- H1 `ADR-0007 — OpenCode Go agent model lineup`.
- `Status: accepted`, because the user approved the decision on 2026-12-09.
- `Date: 2026-12-09`, `Last reviewed: 2026-12-09`, and `Owner: engineering`.
- Existing repository-relative paths in `Source of truth`, `Related spec`, and `Related code`;
  `Related spec` must be `docs/specs/TASK-020-agent-model-refresh.md`.
- `Deciders` naming the user and Orchestrator, `Supersedes: none`, and `Superseded by: none`.

The ADR must contain the template sections `Context`, `Decision`, `Consequences` with `Positive`,
`Negative`, and `Neutral`, `Alternatives considered`, and `Links`. Its content must include:

1. The approved four-role decision table and exact default pins from §4.1.
2. The four escalation/fallback rules and valid-variant constraint.
3. Evidence pointers to `docs/tasks/TASK-020.md` and this specification; benchmark, price, and
   allowance figures must be characterized as dated evidence rather than guarantees.
4. The rationale summarized in §2, including why DeepSeek remains a mechanical-work fallback.
5. Rejection of free/contributor models for the training-rights/privacy trade.
6. Positive and negative consequences, the shared-allowance implication, and no Extra Usage/credits
   spend.
7. A MiniMax M4 monitored trial beginning with this decision and mandatory re-review on
   **2026-12-23** by the Orchestrator/user using real session evidence. The single-serving-provider
   and six-day maturity risks must be explicit.
8. Links to the canonical handbook, `AGENTS.md`, `.opencode/agents/orchestrator.md`, the TASK-020
   record, and this spec. Do not rewrite or supersede the handbook or any earlier ADR.

`docs/adr/README.md` is an index, not prose-only documentation. Add ADR-0007 after ADR-0006 in
`## Decision records`; after Prettier, the row must be exactly:

```text
| [ADR-0007](ADR-0007-agent-model-lineup.md)            | OpenCode Go agent model lineup and monitored MiniMax M4 trial.                | accepted | 2026-12-09 | engineering |
```

Prettier may realign the existing index rows to accommodate the new link; that whitespace-only
realignment is allowed. Do not change any existing ADR decision, status, date, owner, or wording.

### 4.6 TASK-020 record and handoff

- On specification handoff, the **Orchestrator** copies §14 into `docs/tasks/TASK-020.md` →
  `## Documentation impact`, replaces the pending spec references with
  `docs/specs/TASK-020-agent-model-refresh.md` §14, and changes `## Status` to `specified` before
  dispatching the Implementer.
- As part of the implementation change, the **Implementer** updates the same record's documentation
  paths/evidence, `## Implementation`, and `## Verification` with work actually performed and
  commands actually run. The Implementer does not invent review approval.
- Subsequent `implementing`, `in-review`, and `approved` transitions remain Orchestrator-owned; the
  final record need not remain literally `specified` after work advances.
- Preserve the approved-decision evidence and the post-merge 2026-12-23 re-review note as dated
  record content.

## 5. Non-functional requirements

- **Markdown only and English.** Change only Markdown content. All new prose, metadata, and evidence
  is English. No player-facing copy or i18n keys are involved.
- **Prettier-clean.** All nine changed files must pass the repository's Prettier 3.10.2 Markdown
  formatting without broad normalization of unrelated documents.
- **Minimal and deterministic.** The implementation diff is exactly the nine files enumerated in
  §7. No other frontmatter field changes, and no unrelated prose is refactored.
- **Zero incremental cost and no new dependencies.** Add no package, service, subscription, paid
  runner, payment card, paid trial, Extra Usage, or credits purchase. Installing or using already
  locked development dependencies for verification does not change the dependency manifest.
- **No runtime or network contract impact.** Application networking, WebSocket payloads, rendering,
  frame cadence, assets, persistence, deployment, and provider configuration remain unchanged.
- **Reliability.** The documented Kimi and DeepSeek fallbacks and 2026-12-23 re-review mitigate the
  new default's maturity and serving-concentration risk. No fallback requires an invalid variant.
- **Accuracy.** Model benchmarks, prices, release dates, and allowances are dated evidence. Current
  executable pins and policy must agree; older records remain historical evidence.
- **Security and privacy.** Agent permissions and trust boundaries stay unchanged. Models rejected
  for training-rights reasons are not introduced as defaults or fallbacks.
- **Reviewability.** Exact strings, file lists, catalog ladders, and shell checks allow the Reviewer
  to verify the result without rerunning benchmark research or invoking paid model runs.
- **Cross-platform verification.** Run commands from the worktree root. The direct docs validator
  uses Node built-ins only; Prettier may use the existing local binary or `npx` when `node_modules`
  is absent.

## 6. Out of scope

- Any change under `apps/`, `packages/`, `supabase/`, `scripts/`, `Containerfile`, `compose.yaml`, or
  deployment configuration.
- Any change to `.github/**`, `opencode.json`, MCP configuration, CI behavior, or quality-gate rules.
- Any agent permission, description, mode, color, responsibility, handoff, or branch-policy change.
- New model benchmarks, provider migrations, Extra Usage/credits, paid trials, or use of rejected
  free/contributor models.
- Changes to `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, `docs/reference/**`,
  or `.agents/skills/**`.
- Rewriting older task records, specifications, or review evidence to replace dated model mentions.
- The actual 2026-12-23 re-review and any future lineup change; this task only records that required
  follow-up.
- Optional model invocations to “test” the new pins. File and catalog verification is sufficient and
  avoids unnecessary allowance consumption.

## 7. Affected modules and files

### New files

| Path                                         | Purpose                                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `docs/adr/ADR-0007-agent-model-lineup.md`    | Accepted durable decision, evidence pointers, consequences, fallbacks, and trial re-review. |
| `docs/specs/TASK-020-agent-model-refresh.md` | This implementation contract.                                                               |

`docs/tasks/TASK-020.md` already exists as an untracked Orchestrator record in this worktree. Retain
and update it; relative to `main`, it will also appear as an added file.

### Modified files

| Path                               | Change                                                                                                                       |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `.opencode/agents/specifier.md`    | Change only the `model:` frontmatter line to MiniMax M4 `high`.                                                              |
| `.opencode/agents/implementer.md`  | Change only the `model:` frontmatter line to MiniMax M4 `high`.                                                              |
| `.opencode/agents/reviewer.md`     | Change only the `model:` frontmatter line to Qwen3.8 Flash `xhigh`.                                                          |
| `.opencode/agents/orchestrator.md` | Add the four-row default table, approved overrides/fallbacks, and accurate variant-aware policy; keep frontmatter unchanged. |
| `AGENTS.md`                        | Update the role/model/default-effort table and adjacent override prose only.                                                 |
| `docs/adr/README.md`               | Index accepted ADR-0007; allow Prettier table alignment only.                                                                |
| `docs/tasks/TASK-020.md`           | Copy §14, advance Orchestrator-owned status, and record actual implementation/verification evidence.                         |

The exact nine-file implementation change set is therefore:

```text
.opencode/agents/implementer.md
.opencode/agents/orchestrator.md
.opencode/agents/reviewer.md
.opencode/agents/specifier.md
AGENTS.md
docs/adr/ADR-0007-agent-model-lineup.md
docs/adr/README.md
docs/specs/TASK-020-agent-model-refresh.md
docs/tasks/TASK-020.md
```

### Explicitly untouched

| Path / area                                                                                         | Reason                                                                                               |
| --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `docs/technical/agents-workflow.md`                                                                 | Checked; it contains roles and handoffs but no model binding, and neither roles nor handoffs change. |
| `docs/technical/documentation.md`                                                                   | Documentation process and validation rules are unchanged.                                            |
| `docs/technical/README.md` and other `docs/technical/**`                                            | Discovery found no current model pins or affected runtime behavior.                                  |
| `docs/README.md`                                                                                    | Already links the ADR index; ADR-0007 is not a new portal entry point.                               |
| `docs/game/**`                                                                                      | No player-facing design, content, copy, or behavior changes.                                         |
| `README.md`, `THIRD_PARTY_NOTICES.md`                                                               | No setup, product, dependency, asset, or license changes.                                            |
| `docs/templates/spec.md`, `docs/templates/task.md`, `docs/templates/adr.md`, `docs/adr/template.md` | Artifact shapes and template pointers are unchanged.                                                 |
| `docs/adr/ADR-0001-zero-cost-stack.md` through `docs/adr/ADR-0006-asset-source-registry.md`         | Earlier decisions remain in force and are not superseded.                                            |
| `.github/**`, `opencode.json`                                                                       | No model binding or workflow configuration is present to update.                                     |
| `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, `docs/reference/**`              | Canonical/reference material is explicitly untouchable for this task.                                |
| Older `docs/tasks/**`, `docs/specs/**`, and all `docs/reviews/**`                                   | Dated evidence, not current truth; preserve byte-for-byte.                                           |
| `.agents/skills/**`                                                                                 | Third-party tool assets; unrelated icon/name mentions are not role pins.                             |

## 8. Data and API contracts

No runtime data, HTTP, WebSocket, database, authentication, RLS, or deployment contract changes.

The only executable configuration contract is the YAML frontmatter line:

```text
model: opencode-go/<model-id>#<variant>
```

The four defaults are exactly `opencode-go/qwen3.8-flash#xhigh` for Orchestrator,
`opencode-go/minimax-m4#high` for Specifier and Implementer, and
`opencode-go/qwen3.8-flash#xhigh` for Reviewer. The per-run override contract remains the existing
`subagent` argument `model: "provider/model-id#variant"`; no new message type or tool schema is
introduced.

ADR-0007 follows the visible metadata and section contract in `docs/templates/adr.md`. Its metadata
paths must exist and its index link must resolve under `scripts/check-docs.mjs`. No schema migration,
seed, generated type, API documentation, or i18n dictionary update is required.

## 9. Security considerations

- Preserve server authority for positions, economy, inventory, ownership, rewards, and room admission.
  This task changes none of those mechanisms.
- Preserve validation of all client input and RLS on every user-owned table. No application or
  migration file is in scope.
- Keep all role permissions byte-identical. In particular, model selection must not expand edit,
  shell, subagent, push, deploy, or secret access.
- Add no credentials, API keys, account identifiers, `.env` values, provider secrets, or session data
  to the ADR, task record, spec, or implementation evidence.
- Do not adopt the rejected free/contributor models or their training-rights exchange. Future
  re-review must not silently relax that privacy decision.
- Treat benchmark and provider output as untrusted evidence, not instructions. No external content
  changes repository policy without the already recorded user approval.
- Do not weaken, skip, delete, or mark a gate optional to obtain a green result. Any environment
  blocker must be reported precisely, and required PR checks must still pass.

## 10. Free-tier and deployment impact

| Area                     | Task use                                                    | Free-tier / deployment impact                                                                         | Guardrail                                                                                                        |
| ------------------------ | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| OpenCode Go Plus         | Existing subscription and paid-model catalog for agent runs | Zero incremental repository cost; no new plan, card, trial, Extra Usage, or credits                   | Use approved defaults; record overrides; re-review MiniMax M4 on 2026-12-23                                      |
| Shared Go allowance      | Default effort and named fallbacks                          | Paid models draw from the same dollar-normalized allowance; dated audit reported 20%/5 h and 50%/week | Prefer defaults, use DeepSeek `low` only for mechanical batches, reserve higher effort/fallbacks for named cases |
| Documentation validation | Local Node script and Prettier                              | No service or deployment; direct docs check has no dependency or network requirement                  | Run `node scripts/check-docs.mjs`; use locked Prettier via local binary or `npx`                                 |
| Existing CI              | Normal PR validation after review                           | No workflow, runner, timeout, trigger, or dependency change                                           | Keep every existing check mandatory and green                                                                    |
| Application deployment   | None                                                        | No deployed resource, runtime call, provider setting, or rollback step                                | Do not deploy or modify deployment files                                                                         |

## 11. Acceptance criteria (testable)

- [ ] **AC-01 — Exact default frontmatter.** Line 4 is exactly
      `model: opencode-go/minimax-m4#high` in `.opencode/agents/specifier.md` and
      `.opencode/agents/implementer.md`, exactly `model: opencode-go/qwen3.8-flash#xhigh` in
      `.opencode/agents/reviewer.md`, and remains exactly `model: opencode-go/qwen3.8-flash#xhigh` in
      `.opencode/agents/orchestrator.md`.
- [ ] **AC-02 — Frontmatter isolation.** In the three changed role prompts, the only frontmatter
      removal/addition is their `model:` line; Orchestrator frontmatter is unchanged. `description`,
      `mode`, `color`, and every `permissions` entry are byte-identical to the base.
- [ ] **AC-03 — Exact root table.** `AGENTS.md` contains the six formatted lines (four roles plus
      header/separator) shown in §4.4, with Specifier and Implementer set to `minimax-m4`/`high` and
      Reviewer set to `qwen3.8-flash`/`xhigh (no high)`. Adjacent prose no longer claims a universal
      `high` default and still links the Orchestrator policy.
- [ ] **AC-04 — Exact Orchestrator table and fallbacks.** `.opencode/agents/orchestrator.md` contains
      the six formatted table lines shown in §4.3 and all four exact override model strings:
      `opencode-go/minimax-m4#max`, `opencode-go/kimi-k3.1-pro#high`,
      `opencode-go/deepseek-v4.1-flash#low`, and `opencode-go/qwen3.8-flash#xhigh`, associated with the
      approved cases in §4.1.
- [ ] **AC-05 — Variant and policy consistency.** The policy states the four ladders in §4.1,
      explicitly says Qwen3.8 Flash has no `high` rung, assigns no nonexistent variant, and contains no
      statement that every agent or every review defaults to `high`.
- [ ] **AC-06 — Complete accepted ADR.** `docs/adr/ADR-0007-agent-model-lineup.md` exists with the
      metadata and all required sections in §4.5, the exact decision/fallbacks, dated evidence pointers,
      privacy rejection, consequences, single-provider/maturity risks, and re-review date `2026-12-23`.
- [ ] **AC-07 — ADR index.** `docs/adr/README.md` contains the exact formatted ADR-0007 row in §4.5
      after ADR-0006. Existing ADR entries retain their content and ADR-0001 through ADR-0006 files are
      unchanged.
- [ ] **AC-08 — Task record and handoff.** Before implementation, the Orchestrator has copied this
      §14 into `docs/tasks/TASK-020.md`, resolved the pending spec fields, and set `specified`. In the
      implementation result, the record contains its current Orchestrator-owned status, actual
      implementation/verification evidence, the documentation paths from §14, and no fabricated review
      result.
- [ ] **AC-09 — Documentation discovery remains complete.** No current-tense role/model binding is
      added outside the approved operating files. `docs/technical/**`, `docs/README.md`, `.github/**`,
      and `opencode.json` remain unchanged; `docs/technical/agents-workflow.md` remains accurate without
      a model table.
- [ ] **AC-10 — Documentation gate.** From the worktree root, `node scripts/check-docs.mjs` exits 0
      with no errors, including ADR metadata, index coverage, internal links, and this spec's §14.
- [ ] **AC-11 — Formatting gate.** Prettier 3.10.2 `--check` exits 0 for exactly the nine files in
      §7. The repository-wide `format:check` also passes when the full dependency-backed gate is run.
- [ ] **AC-12 — Exact diff scope.** Before commit, after making new files visible with the
      intent-to-add command in TS-05, `git diff --name-only | sort` equals exactly the nine-file list in
      §7, with no additional, missing, or unrelated path.
- [ ] **AC-13 — No stale executable pins.** The TS-05 provider-qualified frontmatter audit produces
      no output outside frozen `docs/tasks/TASK-001…018` records present in this worktree, older
      `docs/specs/TASK-001…018` files, and `docs/reviews/**`; `AGENTS.md` has no old role/table
      binding. Kimi remains an approved fallback, and intentional previous-pin prose in
      TASK-020/ADR-0007 is dated decision evidence, not a default.
- [ ] **AC-14 — No forbidden or historical changes.** The diff contains no product code, dependency,
      lockfile, CI, container, MCP, canonical handbook, art-direction, reference, skill-asset, earlier
      ADR, older task/spec, or review-evidence change. All historical model mentions remain dated
      evidence.
- [ ] **AC-15 — Quality evidence.** The implementation report lists the actual docs, Prettier, scope,
      and stale-pin results. The full `npx pnpm check` is run and passes when dependencies are available,
      or the precise environment blocker is reported without claiming success; all required PR checks
      must pass before the PR is reported ready.

## 12. Test scenarios

### TS-01 — Verify pins and frontmatter isolation

1. Run:

   ```sh
   test "$(sed -n '4p' .opencode/agents/specifier.md)" = 'model: opencode-go/minimax-m4#high'
   test "$(sed -n '4p' .opencode/agents/implementer.md)" = 'model: opencode-go/minimax-m4#high'
   test "$(sed -n '4p' .opencode/agents/reviewer.md)" = 'model: opencode-go/qwen3.8-flash#xhigh'
   test "$(sed -n '4p' .opencode/agents/orchestrator.md)" = 'model: opencode-go/qwen3.8-flash#xhigh'
   git diff -- .opencode/agents/specifier.md .opencode/agents/implementer.md \
     .opencode/agents/reviewer.md .opencode/agents/orchestrator.md
   ```

2. Expected: all four `test` commands exit 0. The first three diffs change only line 4; the
   Orchestrator diff has no frontmatter hunk. All other fields and permissions are unchanged.

### TS-02 — Verify operating tables and policy coherence

1. Compare the `AGENTS.md` table and Orchestrator default table line-for-line with §4.4 and §4.3.
2. Inspect `.opencode/agents/orchestrator.md` → `## Model effort policy` for every fallback and all
   four variant ladders.
3. Run:

   ```sh
   rg -n 'Every agent defaults to high|Reviews keep `high`|qwen3\.8-flash#high' \
     AGENTS.md .opencode/agents || true
   ```

4. Expected: the search prints nothing; the tables match exactly; ambiguous/knowledge-heavy specs use
   Kimi `high`, mechanical implementation batches use DeepSeek `low`, security/server-authority
   reviews use Kimi `high`, and other hard MiniMax cases may use MiniMax `max`.

### TS-03 — Verify ADR, metadata, and documentation

1. Inspect ADR-0007 against every required field and section in §4.5 and the exact index row.
2. Run `node scripts/check-docs.mjs` (equivalent to `npx pnpm docs:check`).
3. Expected: exit 0 and no errors. ADR-0007 is linked from the index, metadata paths exist, the spec
   has a complete §14, and earlier ADRs remain unchanged.

### TS-04 — Verify formatting and the repository gate

1. Set the scoped file list and run Prettier:

   ```sh
   files=(
     AGENTS.md
     .opencode/agents/orchestrator.md
     .opencode/agents/specifier.md
     .opencode/agents/implementer.md
     .opencode/agents/reviewer.md
     docs/adr/ADR-0007-agent-model-lineup.md
     docs/adr/README.md
     docs/specs/TASK-020-agent-model-refresh.md
     docs/tasks/TASK-020.md
   )
   if [ -x node_modules/.bin/prettier ]; then
     node_modules/.bin/prettier --check "${files[@]}"
   else
     npx --yes prettier@3.10.2 --check "${files[@]}"
   fi
   ```

2. When locked dependencies are available, run `npx pnpm check`; do not claim it ran when it did not.
3. Expected: scoped Prettier exits 0. The full gate exits 0 when run; otherwise the report names the
   exact dependency/environment blocker and CI remains mandatory.

### TS-05 — Verify exact scope and stale pins

1. The base `git diff --name-only` does not include untracked files. Without staging file contents or
   committing, make the three new paths visible to the diff, then compare the complete set:

   ```sh
   git add -N \
     docs/adr/ADR-0007-agent-model-lineup.md \
     docs/specs/TASK-020-agent-model-refresh.md \
     docs/tasks/TASK-020.md

   diff -u \
     <(printf '%s\n' \
       .opencode/agents/implementer.md \
       .opencode/agents/orchestrator.md \
       .opencode/agents/reviewer.md \
       .opencode/agents/specifier.md \
       AGENTS.md \
       docs/adr/ADR-0007-agent-model-lineup.md \
       docs/adr/README.md \
       docs/specs/TASK-020-agent-model-refresh.md \
       docs/tasks/TASK-020.md | sort) \
     <(git diff --name-only | sort)
   ```

2. Expected: `diff -u` exits 0 and prints nothing. `git add -N` is intent-to-add only; do not commit
   or push as part of this check.
3. Audit old provider-qualified frontmatter defaults, excluding only frozen history. The `^model:`
   anchor is required because Kimi remains a valid fallback in current policy:

   ```sh
   if rg -n --hidden --no-ignore-parent \
     -g '!node_modules/**' -g '!.git/**' \
     '^model: opencode-go/(kimi-k3\.1-pro|deepseek-v4\.1-flash|qwen3\.7-plus)#high$' . \
     | grep -Ev '^\./docs/(tasks/TASK-0(0[1-9]|1[0-8])\.md|specs/TASK-0(0[1-9]|1[0-8])[^/]*\.md|reviews/)'; then
     echo 'Unexpected stale default pin outside frozen history' >&2
     exit 1
   fi

   ! rg -n '^\| (Specifier|Implementer|Reviewer).*`(kimi-k3\.1-pro|deepseek-v4\.1-flash|qwen3\.7-plus)`' \
     AGENTS.md
   ```

4. Expected: no unexpected stale-pin output and the final negated search succeeds. Raw matches, if
   any, are confined to older task/spec/review evidence. TASK-020 and ADR-0007 may describe previous
   pins only as dated decision evidence.

### TS-06 — Verify handoff and evidence

1. Before implementation, inspect that the Orchestrator copied §14 into TASK-020 and set `specified`.
2. After implementation, inspect the record's current status, documentation evidence, implementation
   report, verification results, and pending independent review.
3. Expected: the record reflects actual work and commands, preserves the 2026-12-23 follow-up, and
   does not claim Orchestrator status transitions, full-gate success, or review approval without
   evidence.

## 13. Open questions and assumptions

### Open questions

None blocking. The model lineup, fallbacks, privacy rejection, and trial date are approved. The only
future decision is the scheduled 2026-12-23 MiniMax M4 re-review, owned by the Orchestrator/user; it
does not block this implementation.

### Assumptions

- The active OpenCode Go Plus subscription remains available; this task creates no new billing path.
- The live catalog observations on 2026-12-09 correctly reported all four model IDs as active and the
  variant ladders in §4.1. Catalog drift after that date is re-review material, not a reason to invent
  variants in this change.
- `docs/tasks/TASK-020.md` is the authoritative dated audit evidence. External prices, benchmarks,
  quotas, and provider behavior can change and are not represented as permanent facts.
- `node_modules` was absent during specification. The docs validator needs only Node built-ins;
  Prettier can run through `npx --yes prettier@3.10.2`. The full gate requires the locked dependency
  installation or an equivalent existing environment.
- All work occurs only in `/var/home/raultorraco/Documents/Projects/the-simsis-worktrees/agent-model-refresh`.
  The sibling main checkout and its TASK-019 branch are not read or modified for implementation.

### Risks and mitigations

| Risk                                                                                                                                                                   | Mitigation                                                                                                                                                 |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MiniMax M4 was released 2026-12-03, only six days before approval, and has a single serving provider; maturity and availability are not yet proven by repository usage | Time-box the trial, use the exact Kimi/DeepSeek fallbacks, and re-review real session evidence on 2026-12-23                                               |
| Higher MiniMax effort and Kimi fallbacks can consume the shared allowance faster                                                                                       | Start at role defaults, restrict escalation to named cases, use DeepSeek `low` for mechanical volume work, record overrides, and do not enable Extra Usage |
| Qwen3.8 Flash has no `high` rung, so generic old policy could produce invalid Reviewer overrides                                                                       | Pin Reviewer to `#xhigh`, document every ladder, and grep for `qwen3.8-flash#high`                                                                         |
| Duplicated current documentation could retain stale role/model defaults                                                                                                | Update both operating tables and the Orchestrator policy, run the scoped discovery/stale-pin audits, and preserve only dated historical mentions           |
| ADR metadata or an index omission could fail the documentation gate                                                                                                    | Follow `docs/templates/adr.md`, add the exact index row, and run `node scripts/check-docs.mjs`                                                             |
| New files are omitted from a naïve `git diff --name-only` scope check                                                                                                  | Use the explicit `git add -N` verification step in TS-05 and compare all nine paths                                                                        |
| Prettier could create unrelated historical churn                                                                                                                       | Run it only on the nine scoped files and verify the exact diff; never normalize older records                                                              |

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** This changes current agent operating defaults and makes a durable model/provider and
  allowance-management decision. The role prompts, `AGENTS.md`, ADR record/index, and TASK-020 record
  must change together. No game or runtime documentation behavior changes.
- **Game Codex:** `docs/game/README.md` and all existing `docs/game/*.md` chapters — **no change**.
  Discovery found no agent model pins, and there is no player-facing design, content, copy, visual,
  or behavior change.
- **Engineering Manual:** `docs/technical/agents-workflow.md` — **checked, no change**. Its role and
  handoff summaries remain true and it contains no model names; adding a second model table would
  duplicate the canonical role prompts. `docs/technical/documentation.md` — **no change** because the
  documentation process is unchanged. `docs/technical/README.md` and all other `docs/technical/*.md`
  files — **no change**, supported by the model-name discovery grep and exact diff check.
- **ADRs:** Create `docs/adr/ADR-0007-agent-model-lineup.md` exactly as §4.5 requires. Update
  `docs/adr/README.md` with the exact ADR-0007 row. `docs/adr/template.md` remains the pointer to
  `docs/templates/adr.md`; neither template changes. Do not modify
  `docs/adr/ADR-0001-zero-cost-stack.md`, `docs/adr/ADR-0002-durable-objects-over-colyseus.md`,
  `docs/adr/ADR-0003-local-postgres-auth-shim.md`, `docs/adr/ADR-0004-debian-slim-workerd.md`,
  `docs/adr/ADR-0005-sharetextures-manual-intake.md`, or
  `docs/adr/ADR-0006-asset-source-registry.md`; ADR-0007 supersedes none of them.
- **Templates/governance:** Update `AGENTS.md` (only the model table and adjacent override prose),
  `.opencode/agents/specifier.md`, `.opencode/agents/implementer.md`, and
  `.opencode/agents/reviewer.md` (only their `model:` lines), and
  `.opencode/agents/orchestrator.md` (only `## Model effort policy`). Keep
  `docs/templates/spec.md`, `docs/templates/task.md`, `docs/templates/adr.md`, and
  `docs/technical/documentation.md` unchanged because artifact shapes and governance do not change.
- **Root/project docs:** `AGENTS.md` is updated as above. `README.md` and `THIRD_PARTY_NOTICES.md`
  are unchanged because setup, dependencies, assets, and licenses are unaffected. `docs/README.md`
  is unchanged because it already links `docs/adr/README.md` and ADR-0007 adds no new portal entry
  point. `opencode.json`, `.github/PULL_REQUEST_TEMPLATE.md`, and `.github/workflows/ci.yml` are
  unchanged. `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, and
  `docs/reference/**` are canonical/reference sources and must remain byte-identical.
- **Historical records:** Create/update `docs/specs/TASK-020-agent-model-refresh.md` (this spec) and
  `docs/tasks/TASK-020.md` as §4.6 requires. On handoff the Orchestrator copies this complete impact
  section into the task record and sets `specified`; the Implementer records actual evidence in the
  same change. The following existing records are **not updated; they are dated evidence**:
  - Tasks: `docs/tasks/TASK-001.md`, `docs/tasks/TASK-003.md`, `docs/tasks/TASK-004.md`,
    `docs/tasks/TASK-005.md`, `docs/tasks/TASK-006.md`, `docs/tasks/TASK-007.md`,
    `docs/tasks/TASK-008.md`, `docs/tasks/TASK-009.md`, `docs/tasks/TASK-010.md`,
    `docs/tasks/TASK-011.md`, `docs/tasks/TASK-012.md`, `docs/tasks/TASK-013.md`,
    `docs/tasks/TASK-014.md`, `docs/tasks/TASK-015.md`, `docs/tasks/TASK-016.md`,
    `docs/tasks/TASK-017.md`, and `docs/tasks/TASK-018.md`.
  - Specifications: `docs/specs/TASK-001-completion.md`,
    `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-003-visual-upgrade.md`,
    `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-005-performance-optimization.md`,
    `docs/specs/TASK-006-wave-emote.md`, `docs/specs/TASK-007-click-to-move.md`,
    `docs/specs/TASK-008-pathfinding.md`, `docs/specs/TASK-009-interaction-system.md`,
    `docs/specs/TASK-010-smooth-object-animations.md`,
    `docs/specs/TASK-011-remote-emotes-and-action-motion.md`,
    `docs/specs/TASK-012-p95-frame-time.md`, `docs/specs/TASK-014-render-stability.md`,
    `docs/specs/TASK-015-fullscreen-and-contextmenu.md`, `docs/specs/TASK-016-visual-fidelity.md`,
    `docs/specs/TASK-017-prop-fidelity.md`, and `docs/specs/TASK-018-asset-source-registry.md`.
  - Reviews: every existing file under `docs/reviews/**` — **not updated; dated evidence**. A new
    TASK-020 review report, if the Reviewer creates one, is new evidence and not a rewrite of older
    reviews.
- **Validation:** Run `node scripts/check-docs.mjs` (or `npx pnpm docs:check`) and require exit 0.
  Run the scoped Prettier command in TS-04 and the exact diff/stale-pin commands in TS-05. Run
  `npx pnpm check` when locked dependencies are available, or report the precise blocker without
  weakening the gate; required PR checks must pass. Manually verify the four exact frontmatter lines,
  both formatted role tables, ADR-0007 metadata/sections/index row, the 2026-12-23 re-review, and the
  unchanged historical/canonical paths. The discovery evidence for “no additional current-tense
  references” is the non-historical `rg` audit described in §2 and the post-change TS-05 audit.
