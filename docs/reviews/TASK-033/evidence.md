# TASK-033 - Account Wallet Evidence

> **Task:** TASK-033 - Account Wallet (Coins and Gems, Read-Only)
> **Branch:** `feature/task-033-account-wallet`
> **Base:** `main` at `517fcc9`
> **Window:** 2026-12-11, one `pnpm local:up` stack (Supabase CLI + Compose), stopped afterwards.
> **Head under test:** the commit that contains this file.

## Environment

| Item        | Value                                                                   |
| ----------- | ----------------------------------------------------------------------- |
| Start path  | `pnpm local:up`; the app image was rebuilt so the new migration applied |
| Web         | `http://localhost:5173/` (Vite dev server in Compose)                   |
| Auth / REST | Supabase CLI stack, publishable values only                             |
| Mail        | Mailpit                                                                 |
| Browser     | Playwright Chromium 1255, headless, SwiftShader                         |
| Viewports   | desktop 1440 x 900                                                      |
| Data safety | Synthetic `*.example.test` and `*.example.com` accounts only            |

## Migration contract

`supabase/migrations/20261211000100_account_wallets.sql`:

- creates `public.wallets` with `user_id uuid primary key references public.profiles(id) on delete
cascade`, `coins bigint not null default 2000 check (coins >= 0)`, `gems integer not null default 0
check (gems >= 0)`, `created_at` and `updated_at`;
- adds the existing `wallets_set_updated_at` before-update trigger;
- adds `public.create_wallet_for_profile()`, a `SECURITY DEFINER` after-insert trigger on `profiles`
  that inserts one default row `on conflict do nothing`;
- backfills existing profiles with the same idempotent insert;
- enables RLS and creates only `wallets_select_own` for `authenticated`;
- revokes all wallet privileges from `anon` and `authenticated`, then grants only `SELECT` to
  `authenticated`. There is no wallet INSERT, UPDATE or DELETE grant or policy.

The SQL defaults match `STARTING_COINS = 2000` and `STARTING_GEMS = 0` in
`packages/game-config/src/gameplay.ts`.

## Database checks

`supabase/local/verify.sql` runs in the migration container and now includes wallet schema checks and
a rolled-back behavioral transaction:

- an authenticated profile insert creates exactly one wallet at 2000/0 through the trigger;
- the backfill creates exactly one default wallet for a profile that has none, and a second run
  inserts 0 rows;
- authenticated own-row SELECT returns 2000/0;
- authenticated INSERT, UPDATE and DELETE on wallets raise `insufficient_privilege`;
- anon SELECT raises `insufficient_privilege`;
- negative coins and gems raise `check_violation`;
- the wallet defaults, non-negative checks, RLS flag, one SELECT policy, read-only grants and both
  wallet-related triggers are asserted from the catalog.

Result: [migrate-verify.log](evidence/migrate-verify.log) ends with `Wallet verification passed.`

`scripts/verify-local-supabase.sh` repeats the HTTP matrix against the real local Supabase stack:

- Alice's profile insert seeds a wallet; own read returns one row at 2000/0;
- Bob reads Alice's wallet as 0 rows under RLS;
- own and cross-user PATCH, plus own INSERT and DELETE, answer HTTP 403;
- Alice's wallet is still 2000/0 after the refused writes;
- anon wallet read answers HTTP 401;
- authenticated holds exactly `SELECT` on wallets and anon holds nothing.

Result: [verify-local-supabase.log](evidence/verify-local-supabase.log) ends with
`PASS local Supabase auth and RLS verified`.

## Live browser window

All checks printed `PASS`:

1. Guest HUD showed 2000 coins and 0 gems and made zero requests to `/rest/v1/wallets`.
2. A fresh confirmed account showed 2000/0 in the HUD after the first sign-in.
3. A reload kept 2000/0.
4. A signed-in raw REST PATCH of the user's own wallet row with `{"coins":999999}` was refused with
   HTTP 403 (`permission denied for table wallets`, code 42501).
5. The wallet stayed 2000/0 after the refused PATCH.
6. A second browser profile signed in and saw the same 2000/0.
7. No console errors beyond the intentional refused PATCH.

Result: [wallet-window.log](evidence/wallet-window.log), machine-readable
[wallet-result.json](evidence/wallet-result.json). The live database check after the window shows no
duplicate and no missing wallet rows, and the test account still at 2000/0:
[live-db-check.log](evidence/live-db-check.log).

## Screenshots

Guest HUD at the starting balances:

![Guest HUD](evidence/guest-hud-2000-0.png)

Fresh account after confirmation:

![Fresh account](evidence/account-fresh-hud-2000-0.png)

Reload keeps the balances:

![Reloaded account](evidence/account-reloaded-hud-2000-0.png)

Second browser profile, same account:

![Second profile](evidence/account-second-profile-hud-2000-0.png)

## Unit tests

- Web: **37 files / 393 tests passed**, including `accountPersistence.test.ts` wallet hydrate, missing
  row fallback, malformed value fallback, sign-out reset, no-write path, and
  `useGameStore.wallet.test.ts` starting values plus the guest-key exclusion. See
  [web-tests.log](evidence/web-tests.log).
- Game config: **8 files / 81 tests passed** (the removed fixture constants and existing exports type
  check). See [game-config-tests.log](evidence/game-config-tests.log).

## Gates

| Command           | Result                                              | Evidence                        |
| ----------------- | --------------------------------------------------- | ------------------------------- |
| `pnpm check`      | exit 0: format, docs, lint, typecheck, tests, build | [check.log](evidence/check.log) |
| `pnpm docs:check` | 139 docs, 998 internal links, 0 warnings            | [check.log](evidence/check.log) |

## Teardown

`pnpm local:down` stopped the Supabase CLI stack and the Compose app stack. The named volume
`the-simsis-db-data` was kept. After teardown: 0 containers, 0 Vite/Wrangler/workerd/Playwright/Chromium
processes, and ports 5173, 8787, 8788 and 5432 free.

- [teardown.log](evidence/teardown.log)

## Limitations

- The window used the local Supabase CLI stack and Mailpit, not hosted Supabase.
- There is no economy: no spend, grant, purchase, mission reward, ledger or balance mutation path.
- Guests see the starting balances from memory; they are not persisted and no wallet row exists for
  them.
- The local stack uses dynamic ports per run; the logs contain the ports from this window only.
- No PR, merge, `main` push or branch deletion was performed.

## Related sources

- [TASK-033 task record](../../tasks/TASK-033.md)
- [Persistence contract](../../technical/persistence.md)
- [Testing reference](../../technical/testing.md)
- [HUD reference](../../game/hud.md)
