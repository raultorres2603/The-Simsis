# TASK-072 and TASK-073 evidence — gem promotions, starter flats and rent

Date: 2026-12-22. Baseline: `main` at `26cc3b7`.

## Automated checks

| Check                                                                     | Result |
| ------------------------------------------------------------------------- | ------ |
| `pnpm check` (format, docs, lint, types, tests, builds)                   | Pass   |
| `scripts/verify-local-supabase.sh` against the local Supabase stack       | Pass   |
| `pnpm local:up` images and `podman compose --profile test run --rm smoke` | Pass   |

The pathfinding speed test of `worlds.test.ts` (limit 5 ms) failed in two runs of the whole suite, at 5.9 and 6.4 ms, the
first one before the new maps existed. It passed in every run of its package alone. The code it measures did not change.

## Database

In a throwaway PostgreSQL 17.6 with the local shim.

| Check                                                                                         | Result |
| --------------------------------------------------------------------------------------------- | ------ |
| Clean bootstrap, and `verify.sql` again over a database with players                          | Pass   |
| Upgrade of an account in position 3 with a payslip: position, hours and payslip kept          | Pass   |
| Four simultaneous `promote_job` calls: one promotion, 50 gems charged once                    | Pass   |
| Upgrade of seven accounts: flats 1-1 to 2-2, oldest first; the next payday pays 1,560 − 890 € | Pass   |
| Twenty simultaneous sign-ups: 27 accounts in 27 different flats, five per building            | Pass   |

## Game

Local stack, new confirmed accounts, headless Chromium through the Playwright MCP. The payday came from moving
`month_seconds` and `last_seen_at`, and the gems from an update in the local database: the game has no way to get them.

| Check                                                                                                             | Result |
| ----------------------------------------------------------------------------------------------------------------- | ------ |
| Plaza gate → street → the other building's door is refused with the own number → own door → flat → street → plaza | Pass   |
| Sleep in the bed, sit on the sofa and on both chairs, and stand up again                                          | Pass   |
| Payday: 2,000 + 1,500 − 890 = 2,610 €, in the dialog, the list and the HUD                                        | Pass   |
| Promotions with 25 gems: 10 and 10 charged, money unchanged, the third disabled with "Te faltan 15"               | Pass   |
| Two accounts, buildings 1 and 2, see each other on `street:001`                                                   | Pass   |
| One account opening the other's `house` room: `403`; its own: `101`                                               | Pass   |
| First sign-in of a new account: the home is known at once                                                         | Pass   |

- [Street with two players](screenshots/desktop-street.jpg) and [the flat](screenshots/desktop-flat.jpg)
- [Home, payslip and promotion panels](screenshots/desktop-panels.jpg)
- [Mobile (390 × 844): street, flat, home, work, payslip, and home in English](screenshots/mobile.jpg)
- [Street and flat on Low, Medium, High and Ultra](screenshots/tiers.jpg), from the no-login probe

Found and fixed on the way: a new account read its home before its profile existed; the street gate was hidden behind the
plaza building; the mirror rendered black; pale façades and black shutters; the map title over the rooms; the promotion
row squeezed on a phone; "left the plaza" in the chat of other maps; and a check of `verify.sql` that failed when the
database had other players.

Seen and not changed: one `removeChild` error in the console the first time a player leaves the plaza, also when going to
the shopping centre, with no visible effect. It comes with the "synchronously unmount a root" messages recorded since
TASK-006.

## Frame rate

Production builds, `?adaptive=0`, `--no-blur`, 1440 × 900 at DPR 1, 4 s warm-up, Intel Raptor Lake-S iGPU, Chrome 153
headless. Three interleaved repeats with 10 s samples; for the plaza on High and Ultra, six more with 15 s. Medians, FPS /
p50 ms / p95 ms. Raw files in `bench/`.

| Tier   | Plaza before       | Plaza after        | Street             | Flat               |
| ------ | ------------------ | ------------------ | ------------------ | ------------------ |
| Low    | 44.9 / 22.4 / 23.4 | 45.1 / 22.2 / 23.3 | 60.1 / 16.7 / 17.1 | 60.0 / 16.7 / 17.5 |
| Medium | 36.9 / 25.9 / 38.4 | 36.2 / 26.9 / 34.6 | 49.9 / 20.5 / 23.6 | 59.2 / 16.8 / 18.3 |
| High   | 36.7 / 25.5 / 46.8 | 37.7 / 25.2 / 42.1 | 48.9 / 21.0 / 23.4 | 58.5 / 16.8 / 19.2 |
| Ultra  | 28.1 / 35.2 / 43.0 | 27.2 / 35.3 / 48.4 | 41.9 / 23.9 / 24.9 | 46.6 / 21.7 / 22.7 |

- **New maps:** both are lighter than the plaza on every tier.
- **Plaza:** its only change is one more gate. Low, Medium and High stay within 5 % of FPS. **Ultra is inconclusive:** over nine
  repeats the median loses 3 % of FPS and its p95 rises 13 %, above the usual 10 % limit, but the longer six repeats
  alone gain 1 % and lower the p95 by 5 %, and the p95 of the baseline itself goes from 38 to 69 ms.
- The harness uses the login camera, which does not come closer in the flat as the game does.

## Not run

- Discrete GPU, browsers other than Chromium, and screen readers.
- A full street of ten players.
- The five-minute work check in real time.
- An independent review.
