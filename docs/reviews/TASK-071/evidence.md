# TASK-071 evidence — euro economy, jobs and monthly pay

Date: 2026-12-22. Baseline: `main` at `7b18a7a`.

## Database

| Check                                                                                              | Result |
| -------------------------------------------------------------------------------------------------- | ------ |
| Clean bootstrap and an existing volume: all migrations and `supabase/local/verify.sql`             | Pass   |
| Upgrade of an account that had paid 350 and 35: balance 1,615 → 1,615.00 €, receipts scaled by 100 | Pass   |
| Four simultaneous `work_settle` calls: one payment                                                 | Pass   |
| `scripts/verify-local-supabase.sh` against the local Supabase stack                                | Pass   |

## Game

Local stack, one confirmed account, headless Chromium through the Playwright MCP. Paydays were produced by moving
`month_seconds` and `last_seen_at` in the local database; the room, the message and the interface were real.

| Check                                                                                          | Result |
| ---------------------------------------------------------------------------------------------- | ------ |
| No job: badge on Work; accept Hospitality; position, salary and progress appear                | Pass   |
| Switch asks for confirmation with the focus on Cancel; Cancel keeps the job                    | Pass   |
| Payday at sign-in: +1,500 €, +1,620 € and promotions, 2 hours carried over, balance in the HUD | Pass   |
| Month without a promotion: +1,800 €, payslips 1 of 2                                           | Pass   |
| Space does not dismiss the payslip                                                             | Pass   |
| Espresso at Café Mercat: 8,720 € → 8,718.40 €                                                  | Pass   |
| Prices in the fitting room (1440 × 900), café and Work panel (390 × 844), English panel        | Pass   |

- [Work panel: switching, and English](screenshots/desktop-work.jpg)
- [Balance and fitting room prices](screenshots/desktop-money.jpg)
- [Mobile: HUD, Work, payslip and café](screenshots/mobile.jpg)

Found and fixed on screen: "0 of 1 months", a payslip as wide as a full panel, and a focus ring on its title. Found
in the diff: a wallet read that started before a payment could overwrite the new balance at sign-in.

The mobile payslip picture was opened with sample values through the store. The café menu board in the mall was
checked by measuring its text (at least 45 px free on each line), not by looking at the sign.

## Not run

- The five-minute check while playing was only tested with a fake clock (`work.test.ts`).
- Two accounts on screen, screen readers, and browsers other than Chromium.
- The FPS benchmark: no geometry, material or render loop changed; only the text of the café menu boards.
- An independent review.
