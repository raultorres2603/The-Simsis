# TASK-071 — Euro economy, jobs and monthly pay

## Status

in-review

## Scope

Prices and balances in euros, six careers with promotions, and a salary every 72 hours, as specified in
[TASK-071](../specs/TASK-071-euro-economy-and-jobs.md). Phase 1 of the
[neighbourhoods and homes](../game/roadmap.md#neighbourhoods-and-homes) plan.

## What changed

- **Added:** `job_levels`, `character_jobs`, `payslips`, `take_job` and `work_settle`; `jobs.ts` and `money.ts`; the
  Work panel, the payslip dialog and the `payslip` message.
- **Changed:** one coin is one euro cent; 413 prices; the starting balance reads 2,000 €; protocol 7.
- **Removed:** nothing.

## Evidence

See [the evidence file](../reviews/TASK-071/evidence.md).

## Review and limitations

Self-reviewed by the author against the diff. No independent review.

- There is no fixed cost yet, so savings only grow until rent arrives in phase 2.
- An open tab keeps working without the 24-hour limit, because connected time counts.
- Salaries per position are design estimates; only the minimum wage and the median were checked against sources.

## Documentation impact

Required: yes. Updated the pages listed in section 14 of the spec.
