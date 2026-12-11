# TASK-033 — Account Wallet (Coins and Gems, Read-Only)

## Status

in progress — implementation, database checks and the live window are complete on
`feature/task-033-account-wallet`. The reviewer's duplicate-save regression is fixed and reverified on
the same branch; PR and merge remain with Lead.

## Goal

Give every account a persistent, server-owned balance: 2000 coins and 0 gems on a fresh account.
The browser reads the balance but cannot change it. Spending and grants stay out of this slice.

## Scope

- New `public.wallets` table: one row per profile, non-negative `coins` (bigint) and `gems` (integer).
- An `after insert` trigger on `profiles` seeds the wallet, plus an idempotent backfill for existing
  profiles.
- RLS with one own-row SELECT policy. No wallet INSERT, UPDATE or DELETE policy and no such grant for
  authenticated; anon gets nothing.
- Shared `STARTING_COINS = 2000` and `STARTING_GEMS = 0` in `game-config`.
- Store-held balances, HUD chips read the store, account sign-in hydrates and sign-out resets.
- Balances stay out of `the-simsis-preferences`, so the guest key remains byte-identical.
- Unit tests, DB/RLS checks, one live window, docs and evidence.

## Out of scope

- Spending, gems purchase, mission rewards, shop prices, a ledger or balance mutation of any kind.
- XP and level, which remain fixtures.
- Hosted deployment, PR merge, or push to `main`.

## Constraints

- The browser must never be able to change a balance through a table write.
- A missing wallet row (an old account) shows the starting values and never inserts from the client.
- Guest mode writes nothing and sees 2000/0.
- One local stack window; stop everything afterwards and keep the named volume.

## Dependencies

TASK-028 auth/persistence, TASK-031 character persistence and the TASK-032 creator.

## Spec

- `docs/specs/TASK-028-supabase-auth-persistence.md` for the account session and own-row RLS pattern.
- TASK-001's deferral of economy tables to separately reviewed policies.

## Documentation impact

- Required: yes
- Docs updated: `docs/technical/persistence.md`, `docs/technical/testing.md`, `docs/game/hud.md`,
  `docs/game/systems.md`, `docs/game/roadmap.md`, this record,
  `docs/reviews/TASK-033/evidence.md`
- Evidence: unit tests, `verify.sql` and `verify-local-supabase.sh` results, live HUD screenshots,
  refused PATCH, `pnpm check` and `pnpm docs:check` logs
- Reviewer result: pending

## Implementation

- `supabase/migrations/20261211000100_account_wallets.sql` creates `wallets`, the non-negative checks,
  the `updated_at` trigger, the security-definer profile seed trigger, the backfill, RLS and the
  read-only grant contract.
- `packages/game-config/src/gameplay.ts` exposes `STARTING_COINS` and `STARTING_GEMS`; the SQL defaults
  must match them.
- `apps/web/src/state/useGameStore.ts` holds `coins` and `gems`, `setWallet` and `resetWallet`. They are
  intentionally absent from `partialize`.
- `apps/web/src/account/accountPersistence.ts` loads the wallet with the account, applies it on
  sign-in, falls back to the starting values when the row is missing or malformed, and resets on
  sign-out without a write. Wallet hydration and reset run inside the no-save guard, and the
  observed character key is baselined before the async account load, so a wallet-only or movement
  store update cannot arm a character save.
- `apps/web/src/ui/hud/TopBar.tsx` reads the store while keeping Intl formatting, labels and the
  existing XP/level fixtures.
- `supabase/local/verify.sql` now checks the wallet schema plus behavioral defaults, trigger seed,
  backfill idempotency, own-row SELECT, refused writes, anon denial and negative-balance rejection.
- `scripts/verify-local-supabase.sh` extends the live HTTP matrix with wallet read, RLS isolation,
  refused PATCH/INSERT/DELETE, anon denial and grant assertions.

## Review fix: duplicate character save

Reviewer found an identical-value `profiles` + `characters` PATCH pair about 1.5 s after the first
sign-in adoption and after every signed-in reload. Two paths could arm a save while
`AccountPersistence.lastObserved` was still empty:

1. wallet hydration ran before `applyAccount`, outside the existing `applying` guard;
2. any unrelated store write during the async account load, in practice the game loop's
   `setLocalPosition`, reached `gameChanged` with an empty baseline.

The fix wraps wallet hydration and reset in `runWithoutGameChanges`, and baselines `lastObserved`
from the current character snapshot before `loadAccount` starts. A real character edit after the
baseline still differs from the key and saves normally. Regression tests use a harness whose wallet
callbacks fire `gameChanged` like the real store setter, plus a deferred account load with an
unrelated store write in flight.

## Verification

Recorded in `docs/reviews/TASK-033/evidence.md`: fresh-account 2000/0, reload, second browser,
guest at 2000/0 with zero wallet REST requests, a signed-in raw PATCH refused with the DB unchanged,
and the migration/verification logs. The review window adds timestamped request logs proving
adoption POSTs only and zero character PATCH pairs through sign-in, two 20 s quiet periods, reload,
sign-out and sign-in again.
