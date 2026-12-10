# TASK-026 — Investigate pre-existing per-swap resource growth (tier remount churn)

## Status

draft — queued, discovered during the TASK-024 review-fix round (2026-12-10) and disclosed
in `docs/reviews/TASK-024/evidence.md`.

## Goal

Characterize and eliminate the measured per-Low/Ultra-swap whole-frame growth: +3/+5 draw
calls, +1,456/+2,208 triangles, +1 texture per swap, traced to duplicate lamp batches from
the tier-keyed prop remount. Confirmed pre-existing (reproduced identically at base
`6a1991e` with a plain harness), meaning TASK-019's committed lifecycle.json no longer
reproduces its own zero-growth claim — so this is either an environment drift or a latent
regression from TASK-019/024-era changes; investigation must say which.

## Scope

- Reproduction harness + measurement at `main`, bisect against TASK-016/017/019 lifecycle
  baselines.
- Fix candidate: stable batching across tier remounts (props keyed by geometry+material+role
  rather than tier) and disposal on remount.
- Lifecycle gate update so monotonic-growth detection covers the duplicate-batch signature.

## Out of scope

Any foliage/hybrid behavior change; budget increases; TASK-021/022 work.

## Constraints

- Zero cost; no dependencies; must not raise steady-state counters above TASK-024 §16 caps.
- Server authority and world contracts untouched.

## Dependencies

- TASK-024 merged (its lifecycle evidence is the baseline dataset).

## Spec

- Not yet written.

## Documentation impact

- Required: yes
- Spec section: pending
- Docs updated/verified: pending
- Evidence: pending
- Reviewer result: pending

## Implementation

Pending.

## Review

Pending.

## Verification

Pending.

## Open questions / blockers

- Whether TASK-019-era zero-growth results were measured with different harness state.
