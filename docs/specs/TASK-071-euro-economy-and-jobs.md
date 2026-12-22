# TASK-071 — Euro economy, jobs and monthly pay

## 1. Title and task ID

- **Title:** TASK-071 — Euro economy, jobs and monthly pay
- **Task ID:** TASK-071
- **Spec path:** `docs/specs/TASK-071-euro-economy-and-jobs.md`
- **Status:** implemented on branch `feature/task-071-euro-economy-jobs`, not merged, not deployed.
- **Dependencies:** TASK-033 (wallets), TASK-040 (shops), TASK-041 and TASK-055 (cafés, server-side RPCs).
- **Readiness:** the owner answered the open decisions on 2026-12-22 (section 13).

## 2. Context

The owner wants residential neighbourhoods: homes that players rent, buy, build and furnish, paid for by a
job. That needs an income and believable prices first. Until now an account had 2,000 abstract coins, a
T-shirt cost 350, an espresso 35, and nothing could be earned. This is phase 1 of 6; the
[roadmap](../game/roadmap.md#neighbourhoods-and-homes) lists the rest.

## 3. Goal

Money reads as euros with realistic prices, and every character can hold a job that pays a monthly salary and
promotes over time. It is not rent, housing, a bank or a market.

## 4. Functional requirements

### 4.1 Money

- One coin is one euro cent. Column, parameter and field names keep the word "coins"; every amount is an integer.
- A new account starts with 2,000 €. Existing balances and stored receipts are multiplied by 100.
- The 402 shop items, 8 drinks and 3 foods get euro prices. The database stays the price authority.
- Every price and balance on screen uses `formatMoney` in the player's language.

### 4.2 Jobs

- Six careers with five positions each. A character has one job or none.
- Taking a job starts at the first position. Switching careers asks for confirmation, returns to the first
  position and keeps the hours towards the next payday, which is then paid at the new salary.
- A game month is 72 real hours. Time connected and time away both count; one absence adds at most 24 hours.
- Completing a month pays the full net salary of the position held, and time over 72 hours carries on.
- A promotion happens on a payday, after the number of paid months of the current position.

### 4.3 Interface

- A "Work" button in the left navigation, with a badge while the character has no job.
- The panel shows the position, the salary, progress to the payday and to the promotion, the rules, the six
  careers and the last five payslips.
- A payslip dialog shows the pay, the new balance and any promotion, at sign-in or while playing.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.** No cron or alarm: pay is computed when the room calls.
- **Performance.** One small RPC on join and one every five minutes per connected player. No scene change.
- **Reliability.** A failed call is made up for by the next one. A payslip lost with the connection stays in the
  history, and the wallet is read again at sign-in.
- **Accessibility.** Native dialogs and buttons, labelled progress bars, 44 px targets. The payslip dialog focuses
  its title, so a key typed in the game cannot dismiss it.
- **i18n.** Spanish and English complete.
- **Security.** Section 9.

## 6. Out of scope

Rent, homes, furniture, resale, bank, loans, missions that pay, taxes, working hours, and being fired.

## 7. Affected modules and files

| Path                                                                                                 | Change                                      |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `supabase/migrations/20261220000100_euro_economy.sql`                                                | Euro cents and new prices                   |
| `supabase/migrations/20261220000200_jobs_and_offline_pay.sql`, `20261221000100_monthly_payslips.sql` | Jobs, payslips, `take_job`, `work_settle`   |
| `supabase/local/verify.sql`, `scripts/verify-local-supabase.sh`                                      | New prices, job checks                      |
| `packages/game-config/src/money.ts`, `jobs.ts`, `shop.ts`, `cafe.ts`, `gameplay.ts`, `i18n.ts`       | Formatting, careers, prices, copy           |
| `scripts/makehuman/catalog.json`                                                                     | Source of the prices of the MakeHuman items |
| `packages/game-types`, `packages/validation`                                                         | Protocol 7, `payslip`                       |
| `apps/game-server/src/work/workStore.ts`, `rooms/PlazaRoom.ts`, `rooms/attachment.ts`                | Settling work                               |
| `apps/web/src/jobs/`, `ui/panels/JobsPanel.tsx`, `ui/PayslipDialog.tsx`, HUD, café and fitting room  | Interface                                   |

## 8. Data and API contracts

See [Persistence](../technical/persistence.md#jobs-and-payslips-task-071) and
[Networking](../technical/networking.md#payslip-message-task-071). The purchase RPCs keep their signatures.

The second job migration replaces the first one's rule (pay per absence). The first had already been applied to
local databases, so it was not edited.

### Prices

Clothes, accessories and hairstyles: `0.03 × old + old² / 11000` euros, rounded to end in .95. The curve keeps the
old order, brings basics to about 10–20 € and coats and leather to about 90–100 €. Hair dye is a quarter of the
old number. Seven items have a hand-set price: two diamond rings (1,290 € and 1,690 €), a wedding band, a watch,
two medical masks and medical gloves.

### Salaries

Net euros per month in 12 payments:

| Career       | 1     | 2     | 3     | 4     | 5     | Months to each promotion |
| ------------ | ----- | ----- | ----- | ----- | ----- | ------------------------ |
| Hospitality  | 1,500 | 1,620 | 1,800 | 2,100 | 2,500 | 1, 1, 2, 3               |
| Retail       | 1,450 | 1,560 | 1,750 | 2,150 | 2,700 | 1, 2, 2, 3               |
| Construction | 1,550 | 1,750 | 2,000 | 2,350 | 2,800 | 1, 2, 3, 4               |
| Health       | 1,450 | 1,600 | 2,200 | 2,700 | 3,500 | 2, 3, 4, 6               |
| Education    | 1,450 | 1,600 | 2,100 | 2,350 | 2,800 | 2, 3, 4, 5               |
| Technology   | 1,400 | 1,800 | 2,400 | 3,100 | 4,200 | 2, 3, 5, 7               |

Checked against two official figures: the 2026 minimum wage of 1,221 € in 14 payments
([RD 126/2026](https://www.boe.es/buscar/act.php?id=BOE-A-2026-3815)), about 1,330 € net a month in 12, is the
floor; the median gross salary was 24,497.17 € a year in 2024
([INE](https://www.ine.es/dyngs/Prensa/es/EAES2024.htm)). The figures per position are design estimates.

## 9. Security considerations

- The browser never sends time, pay or level. `take_job` accepts only a career id.
- `work_settle` is executable by `service_role` only, takes the verified account id and uses the database clock.
  A row lock stops two rooms of one account from counting the same time twice.
- `job_levels`, `character_jobs` and `payslips` are `SELECT`-only for `authenticated`, own rows for the last two.

## 10. Free-tier and deployment impact

| Area     | Task use                            | Impact                                    | Guardrail                           |
| -------- | ----------------------------------- | ----------------------------------------- | ----------------------------------- |
| Supabase | One row per job, one per payslip    | Bytes per player and game month           | No per-tick rows                    |
| Workers  | 12 calls per hour and online player | One subrequest and one small write a call | `WORK_CHECK_INTERVAL_MS`            |
| Release  | Protocol 6 → 7                      | Open tabs must reload                     | Migrate, then deploy server and web |

## 11. Acceptance criteria (testable)

- [x] **AC-01 — Prices.** Database and client prices match for all items (`shop.test.ts`, `cafe.test.ts`).
- [x] **AC-02 — Upgrade.** An account that paid 350 and 35 from 2,000 keeps 1,615 € and scaled receipts.
- [x] **AC-03 — Accrual.** Short checks and absences count, an absence adds at most 24 hours, and the same time
      never counts twice (`verify.sql`).
- [x] **AC-04 — Payday.** 72 hours pay one full month at the position held and keep the rest (`verify.sql`).
- [x] **AC-05 — Promotion.** It happens on the payday that completes the months, never past level 5 (`verify.sql`).
- [x] **AC-06 — Authority.** The browser cannot settle work or write jobs, payslips or wallets
      (`verify-local-supabase.sh`).
- [x] **AC-07 — Room.** Only the owner's socket receives the payslip; sockets without an account never settle
      (`work.test.ts`).
- [x] **AC-08 — Interface.** Hiring, switching and a payday work in the browser on desktop and mobile
      ([evidence](../reviews/TASK-071/evidence.md)).

## 12. Test scenarios

### TS-01 — First payday

1. Sign in, open Work and accept Hospitality.
2. Reach 72 hours (in a test database, set `month_seconds` close to 259,200 and `last_seen_at` in the past).
3. Expected: the dialog shows +1,500 € and the promotion to waiting staff; the balance rises by the same amount.

## 13. Open questions and assumptions

### Owner decisions (2026-12-22)

- A game month is 72 real hours, paid on completion. Hours playing and hours away both count, at most 24 hours per
  absence.
- For later phases: used goods go to other players, losing 5 % each time, or to the state for 90 % of the price
  paid; mortgages are the gentle option (10 % deposit); loan payments never exceed 30 % of net salary.

### Risks and mitigations

| Risk                                                  | Mitigation                                                                |
| ----------------------------------------------------- | ------------------------------------------------------------------------- |
| A tab left open earns without the 24-hour limit       | Accepted: connected time counts by decision. Pay is bounded by real time. |
| With no rent yet, savings grow without any fixed cost | Phase 2 adds rent, deducted on the payday.                                |

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** `docs/game/systems.md`, `hud.md`, `world.md`, `roadmap.md` — updated.
- **Engineering Manual:** `docs/technical/persistence.md`, `networking.md` — updated.
- **ADRs:** none — the stack and the authority model are unchanged.
- **Templates/governance:** `AGENTS.md` — economy tables, functions and reference-data policies.
- **Root/project docs:** none — no new asset or command.
- **Historical records:** `docs/tasks/TASK-071.md`, `docs/reviews/TASK-071/evidence.md` — created.
- **Validation:** `npx pnpm docs:check`.
