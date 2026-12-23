# TASK-072 — Promotions bought with gems

## 1. Title and task ID

- **Title:** TASK-072 — Promotions bought with gems
- **Task ID:** TASK-072
- **Spec path:** `docs/specs/TASK-072-gem-promotions.md`
- **Status:** implemented on branch `feature/task-072-073-gem-promotions-and-homes`, not merged, not deployed.
- **Dependencies:** TASK-071 (jobs), TASK-033 (wallets).
- **Readiness:** how players get gems is open (section 13).

## 2. Context

TASK-071 promoted a character automatically after some paid months. On 2026-12-22 the owner decided that a promotion
can only be bought with gems, the premium currency, before phase 2 starts.

## 3. Goal

A promotion costs gems and there is no other way to get one. This task does not add a way to get gems.

## 4. Functional requirements

- Working never changes the position; a payday only pays.
- The Work panel shows the next position, its salary and its price, and asks for confirmation before charging.
- A purchase moves the character up exactly one position at once. The hours towards the payday are kept, and that
  payday pays the new salary.
- Without enough gems the button is disabled and the panel says how many are missing.
- Switching careers still returns to the first position. The confirmation now says that paid promotions are lost.
- Positions reached before this change are kept.

| Career       | To 2 | To 3 | To 4 | To 5 | Total |
| ------------ | ---- | ---- | ---- | ---- | ----- |
| Hospitality  | 10   | 10   | 20   | 30   | 70    |
| Retail       | 10   | 20   | 20   | 30   | 80    |
| Construction | 10   | 20   | 30   | 40   | 100   |
| Health       | 20   | 30   | 40   | 60   | 150   |
| Education    | 20   | 30   | 40   | 50   | 140   |
| Technology   | 20   | 30   | 50   | 70   | 170   |

The price is ten gems per month the promotion used to take, so the careers keep the balance of TASK-071.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.** No payment provider.
- **Reliability.** The request names the position it buys, so repeating it cannot charge twice. After any failure the
  client reads the job and the gems again.
- **Accessibility.** Native buttons, 44 px targets, focus on Cancel when the confirmation opens.
- **i18n.** Spanish and English complete.

## 6. Out of scope

Earning, buying or giving gems, refunds, and keeping paid positions when switching careers.

## 7. Affected modules and files

| Path                                                                              | Change                                   |
| --------------------------------------------------------------------------------- | ---------------------------------------- |
| `supabase/migrations/20261223000100_gem_promotions.sql`                           | Prices, `job_promotions`, `promote_job`  |
| `supabase/local/verify.sql`, `scripts/verify-local-supabase.sh`                   | Checks                                   |
| `packages/game-config/src/jobs.ts`, `i18n.ts`                                     | Prices, copy                             |
| `packages/game-types`, `packages/validation`, `apps/game-server`                  | Protocol 8: `payslip` without `newLevel` |
| `apps/web/src/jobs/jobsApi.ts`, `ui/panels/JobsPanel.tsx`, `ui/PayslipDialog.tsx` | Interface                                |

The notification that promised 320 starter gems, which never existed, now mentions the starting 2,000 €.

## 8. Data and API contracts

See [Persistence](../technical/persistence.md#jobs-and-payslips-task-071).

## 9. Security considerations

- `promote_job` derives the account from `auth.uid()`, takes the price from the database and debits with a condition.
- `wallets` stays `SELECT`-only: the browser cannot give itself gems. `job_promotions` keeps a receipt of every debit.

## 10. Free-tier and deployment impact

One row per promotion. Protocol 7 → 8: open tabs must reload. Migrate, then deploy the server and the web.

## 11. Acceptance criteria (testable)

- [x] **AC-01 — Only gems.** Paid months never promote (`verify.sql`).
- [x] **AC-02 — Purchase.** One position, the right price, once, even with four simultaneous requests.
- [x] **AC-03 — Refusals.** No gems, skipped position, stale price, top position and no job change nothing
      (`verify.sql`, `verify-local-supabase.sh`).
- [x] **AC-04 — Prices.** Database and client prices match (`jobs.test.ts`).
- [x] **AC-05 — Interface.** Buying and the disabled state work on desktop and mobile
      ([evidence](../reviews/TASK-073/evidence.md)).

## 12. Test scenarios

1. In a test database, give the account 75 gems and accept Hospitality.
2. Buy the promotion. Expected: waiting staff, 65 gems, the same money and the same hours.

## 13. Open questions and assumptions

- **Open, for the owner:** how players get gems. Accounts start with 0 and nothing credits them, so nobody can be
  promoted until this is decided. Selling them for real money needs a payment provider, which the zero-cost rule in
  `AGENTS.md` does not allow without explicit approval.
- **Assumption:** the gem prices are a first proposal; changing them is one migration and one line per career.

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** `docs/game/systems.md`, `hud.md`, `content-voice.md`, `roadmap.md` — updated.
- **Engineering Manual:** `docs/technical/persistence.md`, `networking.md` — updated.
- **ADRs:** none — the authority model is unchanged.
- **Templates/governance:** `AGENTS.md` — economy tables and functions.
- **Root/project docs:** none — no new command or asset.
- **Historical records:** `docs/tasks/TASK-072.md` — created; TASK-071 stays as the record of the previous rule.
- **Validation:** `npx pnpm docs:check`.
