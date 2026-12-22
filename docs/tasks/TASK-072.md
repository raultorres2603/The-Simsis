# TASK-072 — Promotions bought with gems

## Status

in-review

## Scope

Promotions cost gems and there is no other way to get them, as specified in
[TASK-072](../specs/TASK-072-gem-promotions.md). Requested by the owner before phase 2.

## What changed

- **Added:** `job_promotions`, `promote_job`, the promotion purchase in the Work panel.
- **Changed:** `job_levels` prices promotions in gems; the career switch warns about losing them; protocol 8.
- **Removed:** automatic promotions, `months_at_level`, `payslips.new_level`, `payslip.newLevel`.

## Evidence

See [the evidence file](../reviews/TASK-073/evidence.md), shared with TASK-073.

## Review and limitations

Self-reviewed by the author against the diff. No independent review.

- Nothing gives gems yet, so nobody can be promoted until the owner decides where they come from.

## Documentation impact

Required: yes. Updated the pages listed in section 14 of the spec.
