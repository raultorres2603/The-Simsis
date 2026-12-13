# ADR-0007 — OpenCode Go agent model lineup

> **Status:** superseded
> **Date:** 2026-12-09
> **Owner:** engineering
> **Last reviewed:** 2026-12-13
> **Source of truth:** `AGENTS.md`
> **Related spec:** `docs/specs/TASK-020-agent-model-refresh.md`
> **Related code:** `docs/tasks/TASK-037.md`
> **Deciders:** User (lineup approval, 2026-12-09), Orchestrator
> **Supersedes:** none
> **Superseded by:** none

> **Superseded 2026-12-13:** The OpenBot agent team replaced the repository role prompts and their
> model pins; see [TASK-037](../tasks/TASK-037.md). This record is kept as history and no longer
> governs model choices. No successor ADR exists, so the metadata field stays `none`.

## Context

The four-role workflow pins one model and reasoning-effort variant per role in agent frontmatter.
Until TASK-020 the pins were `qwen3.8-flash#xhigh` (Orchestrator), `kimi-k3.1-pro#high` (Specifier),
`deepseek-v4.1-flash#high` (Implementer), and `qwen3.7-plus#high` (Reviewer), and both `AGENTS.md`
and the Orchestrator prompt described `high` as every role's default.

The user asked for the best intelligence-per-allowance lineup available on the active OpenCode Go
Plus plan. The Orchestrator audited the live catalog on 2026-12-09 and the approved dated evidence
is recorded in [`docs/tasks/TASK-020.md`](../tasks/TASK-020.md). That evidence — not this ADR — is
the source for the measurements; the figures below are repeated only as dated evidence captured on
2026-12-09 and are not provider guarantees:

- `minimax-m4` independently scored 47 on the Artificial Analysis Intelligence Index v5, tying
  `kimi-k3.1-pro`, at about half the cost per benchmark task ($1.74 versus $3.68) and approximately
  four times the output speed. Its Terminal-Bench 4.1 result was 56.1% at `max`.
- `deepseek-v4.1-flash` is fast and inexpensive but scored 29–32 on that index and approximately 30%
  on Terminal-Bench 4.1, so it is retained for mechanical, fully specified volume work rather than as
  the default for verification-heavy implementation.
- `qwen3.8-flash` (August 2026) dominates `qwen3.7-plus` (June 2026) on the recorded price, recency,
  coding, and agentic indices. Its catalog price was $0.15/$0.47 per million input/output tokens
  versus $0.40/$1.60 for `qwen3.7-plus`.
- `qwen3.8-flash` has no `high` rung: its ladder is `none`, `low`, `medium`, `xhigh`. A generic
  "raise the review to `high`" policy would produce an invalid override.
- OpenCode Go Plus paid models share one dollar-normalized allowance (the dated audit reported a
  five-hour window of 20% and a weekly window of 50%), so effort overrides and fallbacks are
  allowance management, not free capacity.

Free and contributor models (`beam-contributor`, `iceman-contributor-free`, `subq-savant-1.4-free`,
and `muse-*`) were evaluated and rejected: their training-rights trade is unacceptable for this
repository's code and documentation.

The decision must stay inside the fixed stack and the zero-cost, no-card policy: it adds no
dependency, service, subscription, paid runner, Extra Usage, or credits purchase, and it changes no
agent permission, responsibility, handoff, or branch policy.

## Decision

1. **Adopt this four-role default lineup**, expressed in executable frontmatter as
   `model: opencode-go/<model-id>#<variant>`:

   | Role         | Previous pin               | New default pin                               | Escalation / fallback                                                                                                                  |
   | ------------ | -------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
   | Orchestrator | `qwen3.8-flash#xhigh`      | `opencode-go/qwen3.8-flash#xhigh` (unchanged) | None.                                                                                                                                  |
   | Specifier    | `kimi-k3.1-pro#high`       | `opencode-go/minimax-m4#high`                 | Use `opencode-go/minimax-m4#max` for hard cases; use `opencode-go/kimi-k3.1-pro#high` for ambiguous or knowledge-heavy specifications. |
   | Implementer  | `deepseek-v4.1-flash#high` | `opencode-go/minimax-m4#high`                 | Use `opencode-go/deepseek-v4.1-flash#low` for mechanical, fully specified batches.                                                     |
   | Reviewer     | `qwen3.7-plus#high`        | `opencode-go/qwen3.8-flash#xhigh`             | Use `opencode-go/kimi-k3.1-pro#high` for security/server-authority diffs.                                                              |

2. **Apply the four escalation and fallback rules.** For an ambiguous or knowledge-heavy
   specification the named Kimi fallback takes precedence over the generic "hard case" MiniMax
   escalation. Every override is selected by the Orchestrator for a specific run through the existing
   `subagent` argument `model: "provider/model-id#variant"` and recorded in the handoff or task note
   when it differs from the role default.
3. **Never assign a variant outside the selected model's verified ladder.** The catalog was checked
   on 2026-12-09:

   | Model                 | Available variants                      |
   | --------------------- | --------------------------------------- |
   | `minimax-m4`          | `low`, `medium`, `high`, `xhigh`, `max` |
   | `qwen3.8-flash`       | `none`, `low`, `medium`, `xhigh`        |
   | `kimi-k3.1-pro`       | `low`, `high`, `max`                    |
   | `deepseek-v4.1-flash` | `low`, `high`, `max`                    |

   `qwen3.8-flash` has no `high` rung, so the Reviewer default is `xhigh` and security or
   server-authority diffs use `opencode-go/kimi-k3.1-pro#high` instead of a nonexistent Qwen `high`
   or `max` variant.

4. **Keep `high` as the Specifier and Implementer default only.** `AGENTS.md` and the Orchestrator
   policy must not describe `high` as every role's default.
5. **Reject the free and contributor models** for the training-rights and privacy trade. They are not
   defaults, not fallbacks, and a future re-review may not silently relax this decision.
6. **Treat MiniMax M4 adoption as a monitored trial.** The trial starts with this decision and has a
   mandatory re-review on **2026-12-23** by the Orchestrator and user, using real session evidence
   from this repository. The re-review either confirms the defaults or records a new ADR.
7. **Rule out spending.** No Extra Usage, no credits purchase, no paid trial, no new plan, and no
   card. Escalation and fallbacks must be justified by a named case, not by habit.

### Scope of this decision

This ADR changes agent model defaults and the effort policy only. Role responsibilities,
permissions, handoff sequence, branch and pull-request policy, the application stack, runtime
services, network contracts, deployment configuration, and the canonical handbook are unchanged.
ADR-0001 through ADR-0006 remain in force and are not superseded.

## Consequences

### Positive

- The Specifier and Implementer defaults move to a model that tied the previous Specifier default on
  the dated intelligence index at roughly half the per-task cost and about four times the output
  speed, while the Reviewer moves to a cheaper, more recent model that dominates its predecessor on
  the recorded indices.
- The Reviewer pin and the fallback rules can no longer produce an invalid `qwen3.8-flash#high`
  override, because the verified ladders and the missing `high` rung are documented in the operating
  policy.
- DeepSeek V4.1 Flash is retained where it is strong — mechanical, fully specified volume work — at
  its cheapest supported rung, instead of being the default for verification-heavy implementation.
- Rejected free and contributor models are recorded with their reason, so a future agent cannot
  adopt them by accident.

### Negative

- `minimax-m4` was released on 2026-12-03, only six days before this decision, and has a single
  serving provider. Its maturity and availability are not yet proven by repository usage; the prior
  generation scored far lower on the same index.
- Higher MiniMax effort and the Kimi fallbacks consume the shared dollar-normalized allowance
  faster. The dated quota figures can drift and are not guarantees.
- The lineup concentrates the Specifier, Implementer, and Reviewer on a small set of OpenCode Go
  models, so a provider-side catalog or pricing change affects several roles at once.

### Neutral

- This decision is documentation and configuration only: it adds no dependency, no runtime behavior,
  no network contract, and no deployed resource.
- Rollback is a frontmatter and policy edit, followed by a new ADR if the durable decision changes.
- Benchmark scores, prices, release dates, and allowance windows are dated evidence from
  2026-12-09. Older task, specification, and review records keep their historical model mentions and
  are not rewritten.
- The 2026-12-23 re-review is scheduled follow-up owned by the Orchestrator and user; it is not part
  of this change.

## Alternatives considered

| Alternative                                           | Why rejected                                                                                                                                           |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Keep the previous pins                                | Leaves the Specifier and Reviewer on slower or more expensive models for the same dated evidence, and keeps the invalid "every role is `high`" policy. |
| `deepseek-v4.1-flash#high` as the Implementer default | Dated evidence showed 29–32 on the intelligence index and about 30% on Terminal-Bench 4.1; too weak for verification-heavy implementation.             |
| `qwen3.7-plus#high` as the Reviewer default           | Dominated by `qwen3.8-flash` on the recorded price, recency, coding, and agentic indices, and its `high` rung does not fit the new ladder policy.      |
| A generic `max` escalation for every role             | `qwen3.8-flash` has no `max` rung, and an unnamed escalation rule invites allowance burn without a named case.                                         |
| Free or contributor models                            | The training-rights data trade is unacceptable for this repository's code and documentation; rejected on privacy grounds.                              |
| Extra Usage or credits to remove allowance pressure   | Violates the zero-cost, no-card policy; the approved fallbacks and defaults already fit inside the existing subscription.                              |

## Links

- [Canonical handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md)
- [`AGENTS.md`](../../AGENTS.md)
- [TASK-020 record](../tasks/TASK-020.md)
- [TASK-020 specification](../specs/TASK-020-agent-model-refresh.md)
- [TASK-037 record](../tasks/TASK-037.md) — retirement of the repository role prompts
- [ADR index](README.md)
