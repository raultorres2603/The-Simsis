# Persistence

> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-29
> **Source of truth:** `supabase/migrations/`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-028-supabase-auth-persistence.md`, `docs/specs/TASK-040-shopping-center.md`, `docs/specs/TASK-041-life-sim-realism.md`, `docs/specs/TASK-055-needs-system.md`
> **Related code:** `packages/game-config/src/shop.ts`, `apps/web/src/shop/shopApi.ts`, `apps/web/src/auth/authSession.ts`, `apps/web/src/net/authProtocol.ts`, `apps/web/src/net/roomClient.ts`, `apps/web/src/account/accountPersistence.ts`, `supabase/config.jsonc`, `supabase/local/apply.sh`, `supabase/local/verify.sql`, `scripts/verify-local-supabase.sh`, `scripts/supabase-env.mjs`, `apps/game-server/src/needs/needsStore.ts`

## Purpose

Explain the production Supabase schema, its RLS and grants, the two local paths (the real Supabase
stack for auth work and the plain-Postgres shim for Compose/CI), and the current runtime gap. This
document does not reproduce the migration SQL; the migration is the source of truth.

## Current runtime state

The schema exists, accounts are wired, the game server verifies sessions, and a signed-in
character now persists:

- The web app has a Supabase browser client and an HUD account panel: email/password sign-up,
  sign-in, sign-out, and persisted sessions with automatic token refresh. Slice C2 keeps the
  signed-in account's display name, locale, wall view, and appearance in `profiles` and `characters`.
- There is no guest entry path. On boot the app reads the stored Supabase session; a valid session
  enters the plaza through the loading screen, and a missing, expired, or revoked session shows the
  login gate with the session-expired notice. The game socket never opens without a token.
- A first sign-in with no profile row migrates the browser's local character values into both tables
  without deleting `the-simsis-preferences`. An account that already has rows wins over the local
  values. Later changes save with a 1.5 s debounce and flush before a user-initiated sign-out.
- The browser keeps locale, display name, and appearance in local storage as the pre-account source
  for that first-sign-in adoption. Writes to the local key are paused while an account session owns
  the character, so signing out never leaks one account into another.
- The game server verifies the access token against the project's public JWKS before the WebSocket
  upgrade. A valid token records `authUid` on the socket attachment; a missing or invalid token is
  rejected and never downgraded to an anonymous connection. The room only sees a server-set
  `authUid`: the router strips any client-supplied identity header. The room identity stays the
  per-socket random `playerId`, so two tabs of one account remain two players.
- The room's copy of positions, appearance, chat, and roster is transient. It is lost when the room
  empties or the client reloads.
- A signed-in account also reads `public.wallets`: a fresh account starts at 200000 coins (2,000 €) and 0 gems
  from the database defaults. The browser has SELECT only; there is no client write path for a
  balance. A missing wallet row shows the starting values and never inserts from the browser.
  Wallet hydration and reset are applied inside the same no-save guard as account hydration, so a
  wallet-only store change never arms a character write at sign-in, reload or sign-out. The observed
  character snapshot is also baselined before the async account load, so movement or other
  non-character store updates during load do not arm a write.
- Wallet balances are deliberately absent from `the-simsis-preferences`; the local key stays
  byte-identical and no signed-out path writes a wallet.
- The HUD's level, XP, missions, shop, home, and notifications are fixtures, not database-backed data.

A signed-in account also has a server-owned needs row (TASK-055, see
[Needs and café food](#needs-and-café-food-task-055)); the browser reads its own row only through the
room snapshot.

The account, its character and a read-only wallet now exist locally; a second browser sees the
account values after sign-in. Signed-out browsing is limited to the login gate, while the local key
retains the values a first sign-in would adopt.

## Production schema

The initial migration is `20261204000100_initial_profiles_and_characters.sql`. It is written against
the real Supabase `auth` schema and must remain deployable there without the local shim.
`20261211000100_account_wallets.sql` adds the read-only wallet described below.
`20261213000100_shop_catalog_and_purchases.sql` (TASK-040 slice 40A) adds the shop catalog, ownership,
receipts, equipment and the two RPCs described in [Shop tables and RPCs](#shop-tables-and-rpcs).
`20261215000100_cafe_drinks.sql` (TASK-041) adds the café menu, drink receipts and the `order_drink`
RPC described in [Café drinks](#café-drinks).
`20261220000100_euro_economy.sql` (TASK-071) makes one coin one euro cent: it multiplies balances and stored receipts
by 100 and replaces every price of the shop and café seeds. `20261220000200_jobs_and_offline_pay.sql` and
`20261221000100_monthly_payslips.sql` add [Jobs and payslips](#jobs-and-payslips-task-071), and
`20261223000100_gem_promotions.sql` sells promotions for gems (TASK-072). `20261223000200_homes_and_rent.sql` adds
[Homes and rent](#homes-and-rent-task-073), `20261224000100_wall_view.sql` adds `profiles.wall_view` (TASK-074), and `20261225000100_home_editor.sql` the
[home furniture](#home-furniture-task-076). `20261229000100_home_delivery.sql` adds [Home delivery](#home-delivery-task-082).
`20261230000100_furniture_assembly.sql` adds [Furniture assembly](#furniture-assembly-task-084).

### `public.profiles`

| Column         | Type          | Rules                                                                                                                                                            |
| -------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`           | `uuid`        | Primary key; references `auth.users(id)` with `on delete cascade`.                                                                                               |
| `display_name` | `text`        | Not null; trimmed; 2–20 characters.                                                                                                                              |
| `locale`       | `text`        | Not null; default `'es'`; must be `es` or `en`.                                                                                                                  |
| `wall_view`    | `text`        | Not null; default `'half'`; must be `baseboard`, `half` or `full`. How the player sees the inner walls of their home; must match `WALL_VIEWS` (`homes.test.ts`). |
| `created_at`   | `timestamptz` | Not null; default `now()`.                                                                                                                                       |
| `updated_at`   | `timestamptz` | Not null; default `now()`; maintained by a trigger.                                                                                                              |

### `public.characters`

| Column       | Type          | Rules                                                                     |
| ------------ | ------------- | ------------------------------------------------------------------------- |
| `user_id`    | `uuid`        | Primary key; references `public.profiles(id)` with `on delete cascade`.   |
| `appearance` | `jsonb`       | Not null; default is the six-index default appearance; must be an object. |
| `created_at` | `timestamptz` | Not null; default `now()`.                                                |
| `updated_at` | `timestamptz` | Not null; default `now()`; maintained by a trigger.                       |

The default appearance mirrors the shared palette default. The schema checks that `appearance` is a
JSON object; it does not validate every index in the database. Server-side validation must do that
before a write.

### `public.wallets`

| Column       | Type          | Rules                                                                   |
| ------------ | ------------- | ----------------------------------------------------------------------- |
| `user_id`    | `uuid`        | Primary key; references `public.profiles(id)` with `on delete cascade`. |
| `coins`      | `bigint`      | Not null; euro cents; default `200000`; check `coins >= 0`.             |
| `gems`       | `integer`     | Not null; default `0`; check `gems >= 0`.                               |
| `created_at` | `timestamptz` | Not null; default `now()`.                                              |
| `updated_at` | `timestamptz` | Not null; default `now()`; maintained by a trigger.                     |

The SQL defaults are the account starting balances and must match `STARTING_COINS = 200_000` and
`STARTING_GEMS = 0` in `packages/game-config/src/gameplay.ts`. A profile insert seeds exactly one
wallet through a security-definer trigger, and the migration backfills existing profiles with
`on conflict (user_id) do nothing`. The trigger is owned by the migration role and has no runtime
EXECUTE grant for browser roles.

Wallets are intentionally server-only: authenticated has `SELECT` and a single own-row SELECT
policy. There is no INSERT, UPDATE or DELETE policy and no such grant, so a browser PATCH is refused
before RLS runs. Coins are debited only by the reviewed `SECURITY DEFINER` functions
`purchase_items`, `order_drink` and `order_food`, with a conditional `update ... where coins >= total`, and credited
only by `work_settle` and by `home_commit`, which also debits them. Gems are debited only by `promote_job`, and nothing credits them yet. Any
other spending, grants or balance mutation must likewise arrive through a reviewed
`SECURITY DEFINER` function with server-side authorization, never through a table write from the
client.

### Shop tables and RPCs

TASK-040 slice 40A. Every table is server-owned: `authenticated` has `SELECT` and nothing else, and
the only writers are the two RPCs below. The catalog prices in the migration seed are the price
authority; `packages/game-config/src/shop.ts` repeats them as display copy and `shop.test.ts` fails
when ids, shops, slots or prices drift.

| Table                 | Key                           | Columns                                                                                                                                                                                                                            |
| --------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shop_items`          | `id text`                     | `shop_id` (one of five invented shops), `slot` (one of eleven), `price_coins integer > 0`, `active boolean default true`. Checks: `id` starts with its `slot`. Seed: 402 items (30 original, 288 from TASK-062, 84 from TASK-063). |
| `purchases`           | `id uuid`                     | `user_id` → `profiles` cascade, `idempotency_key uuid`, `total_coins bigint >= 0`, `created_at`. `request_items text[]` (sorted ids the key first named; null on older rows). `unique (user_id, idempotency_key)`.                 |
| `purchase_lines`      | `(purchase_id, item_id)`      | `price_coins integer`: the price at purchase time, so a later catalog price change never rewrites a receipt. Cascades with its purchase.                                                                                           |
| `owned_items`         | `(user_id, item_id)`          | `purchase_id` → `purchases`, `acquired_at`. One row per owned item; a second purchase of the same item is impossible.                                                                                                              |
| `character_equipment` | `user_id` → `characters` (PK) | Nullable `top`, `bottom`, `shoes`, `head`, `face`, `bag`, `neck`, `ears`, `hands`, `hair_color`, `hair_style`, each → `shop_items`; `updated_at` trigger. Deleting a character clears equipment and keeps `owned_items`.           |

Slots are `top`, `bottom`, `shoes`, `head`, `face`, `bag`, `neck`, `ears`, `hands`, `hairColor`, `hairStyle`. The two hair
slots are ordinary slots, so hair colours and hairstyles are catalog items like clothes. RPC and
JSON slot names are camelCase; the equipment columns are snake_case.

| Table                 | anon | authenticated | Policy                                                            |
| --------------------- | ---- | ------------- | ----------------------------------------------------------------- |
| `shop_items`          | none | SELECT        | `shop_items_select_active`: `active` (reference data)             |
| `owned_items`         | none | SELECT        | `owned_items_select_own`: `(select auth.uid()) = user_id`         |
| `purchases`           | none | SELECT        | `purchases_select_own`: `(select auth.uid()) = user_id`           |
| `purchase_lines`      | none | SELECT        | `purchase_lines_select_own`: the parent purchase is own           |
| `character_equipment` | none | SELECT        | `character_equipment_select_own`: `(select auth.uid()) = user_id` |

`shop_items_select_active` is the only policy that is not an ownership check; it exists because the
catalog is shared reference data. There is no INSERT, UPDATE or DELETE grant or policy on any shop
table, so a direct PATCH, POST or DELETE answers HTTP `403`.

Both RPCs are `SECURITY DEFINER` with `set search_path = ''`, revoked from `public`, `anon` and
`authenticated`, and granted to `authenticated` only. They need `auth.uid()` (`not_authenticated`
otherwise); an anonymous call answers HTTP `401`. Two internal helpers
(`shop_equipment_json`, `shop_purchase_receipt`) have no browser EXECUTE at all.

**`purchase_items(p_item_ids text[], p_expected_total bigint, p_idempotency_key uuid, p_equip boolean)`**
returns `jsonb`: `{ purchase_id, total_coins, coins_after, items: [{ item_id, price_coins }], equipment, replayed }`.
In one transaction it:

1. rejects an empty cart or more than 10 ids, then claims the key with
   `insert into purchases ... on conflict (user_id, idempotency_key) do nothing`. A conflict means the
   purchase already ran (or is running in a concurrent call, which this insert waits for): the stored
   receipt returns with `replayed = true`, the current balance and no debit. The key is bound to the
   sorted item ids it first named (`purchases.request_items`): replaying it with a different cart
   raises `idempotency_key_reused`. Rows written before that column existed hold null and replay as
   before;
2. validates the ids (all exist and are active, at most one per slot, none already owned);
3. sums the database prices and compares with `p_expected_total` (`price_changed`);
4. debits with `update wallets set coins = coins - total where user_id = auth.uid() and coins >= total`;
   zero rows is `insufficient_funds`, so the balance can never go negative and a missing wallet row
   also refuses;
5. writes the lines and `owned_items`, and when `p_equip` is true upserts `character_equipment`
   (slots outside the cart keep their value).

Every refusal raises its stable code as the exception message (SQLSTATE `P0001`, HTTP `400` through
PostgREST) and rolls back everything, including the step-1 receipt row.

| Code                      | Cause                                                                               |
| ------------------------- | ----------------------------------------------------------------------------------- |
| `not_authenticated`       | No `auth.uid()`.                                                                    |
| `missing_idempotency_key` | `p_idempotency_key` is null.                                                        |
| `empty_cart`              | Null or empty id list.                                                              |
| `cart_too_large`          | More than 10 ids (`MAX_CART_ITEMS`).                                                |
| `unknown_item`            | An id is not in the catalog, or the list contains a null.                           |
| `inactive_item`           | An item exists but `active = false`.                                                |
| `duplicate_slot`          | Two items share a slot (a repeated id counts).                                      |
| `idempotency_key_reused`  | The key was already used for a different cart.                                      |
| `already_owned`           | The account owns an item already, including a concurrent purchase with another key. |
| `price_changed`           | `p_expected_total` differs from the database total (or is null).                    |
| `insufficient_funds`      | The wallet is below the total, or has no row.                                       |
| `no_character`            | `p_equip` is true but the account has no saved character row.                       |

Buying without `p_equip` works for an account that has no character yet; ownership survives.

**Server read for other players (TASK-060).** Migration `20261217000100_room_equipment_read.sql`
grants `service_role` EXECUTE on `shop_equipment_json(uuid)`; browser roles stay revoked. The game
server calls it with `SUPABASE_SERVICE_ROLE_KEY`
([`equipmentStore.ts`](../../apps/game-server/src/equipment/equipmentStore.ts)) for the verified
socket's user id. Facial hair and eye colour need no migration: they are keys inside `characters.appearance`.

**MakeHuman wardrobe (TASK-062).** Migration `20261218000100_makehuman_wardrobe_slots.sql` adds the
`neck`, `ears` and `hands` slots (columns, checks and the RPCs that read or write equipment);
`20261218000200_makehuman_catalog.sql` adds 288 catalogue rows and is generated by
`scripts/makehuman/build-catalog.mjs --seed`. Both only add, so existing purchases, prices and outfits
are unchanged. A dress or suit is one item in the `top` slot; that it also covers the legs is a display
rule of the web client. TASK-063 adds 12 shop rows through
`20261218000300_makehuman_wardrobe_expansion.sql`. The follow-up adds 50 rows through `20261218000400_makehuman_wardrobe_audit.sql`. The performance follow-up adds 22 rows through `20261219000100_makehuman_wardrobe_size.sql`. All use the same slots and purchase functions.

**`set_equipment(p_slots jsonb)`** returns the full equipment object (all eleven slots, `null` when
empty). Keys must be slot names; a value is `null` (unequip) or an owned item id of that slot; absent
slots keep their value. Errors: `not_authenticated`, `invalid_payload` (not an object, or a value
that is neither string nor null), `unknown_slot`, `not_owned` (including an unknown item id),
`wrong_slot`, `no_character`. One bad entry refuses the whole call and changes nothing.

An idempotency key belongs to its account: the same uuid used by two accounts is two purchases. The
key is generated once per checkout attempt on the client and reused for every retry of that attempt.
`apps/web/src/shop/shopApi.ts` wraps both RPCs, validates the receipt shape, and maps every code to a
`shop.error.*` i18n key.

### Café drinks

`20261215000100_cafe_drinks.sql` (TASK-041) is the second path that debits `wallets`.

- `public.cafe_drinks (id, price_coins, active)` is the menu, seeded with eight drinks, now 160 to 450
  coins (cents). `DRINKS` in `packages/game-config/src/cafe.ts` must match the seed; `cafe.test.ts` reads the
  migration as text and fails on drift.
- `public.drink_orders` is the receipt: user, idempotency key, café (`mercat` or `terraza`), drink and
  the price paid. A drink is a consumable, so nothing is added to `owned_items`.
- Both tables enable RLS with `SELECT` only for `authenticated`: the active menu for anyone signed in
  and the caller's own orders (`drink_orders_select_own`). No write grant or policy exists.

**`order_drink(p_cafe_id text, p_drink_id text, p_expected_price integer, p_idempotency_key uuid)`**
returns `jsonb` (order id, café, drink, price, `coins_after`, `replayed`). Like `purchase_items`, it
claims the idempotency key first, so a retry replays the stored receipt with no second debit, then
checks the price against the database (`price_changed`) and debits with
`update wallets set coins = coins - price where coins >= price`. Every refusal raises a stable code
and rolls the whole call back.

| Code                      | Cause                                                   |
| ------------------------- | ------------------------------------------------------- |
| `not_authenticated`       | No `auth.uid()`.                                        |
| `missing_idempotency_key` | `p_idempotency_key` is null.                            |
| `unknown_cafe`            | The café id is not `mercat` or `terraza`.               |
| `unknown_drink`           | The drink id is not on the menu.                        |
| `inactive_drink`          | The drink exists but `active = false`.                  |
| `idempotency_key_reused`  | The key was already used for a different café or drink. |
| `price_changed`           | `p_expected_price` differs from the database price.     |
| `insufficient_funds`      | The wallet is below the price, or has no row.           |

`apps/web/src/shop/cafeApi.ts` wraps the RPC, validates the receipt and maps each code to a
`cafe.error.*` i18n key. The held cup in the avatar's hand is presentation only and is not stored.
`supabase/local/verify.sql` carries a café block (purchase, replay, each refusal leaving the wallet
unchanged, direct-write denial). It passed on the migration-container path on 2026-12-14. The HTTP
checks of `verify-local-supabase.sh` do not cover the café yet.

### Needs and café food (TASK-055)

`20261216000100_character_needs_and_cafe_food.sql` adds the needs row, café food and one-time
consumption.

- `public.character_needs (user_id, hunger, thirst, energy, bladder, hygiene, observed_at, updated_at)`: one row per
  account, values checked to `[0, 100]`. RLS on; `authenticated` has `SELECT` on its own row
  (`character_needs_select_own`); no write grant or policy, so the browser cannot change a need.
- `public.cafe_foods` (sandwich 590, croissant 180, salad 950 cents) and `public.food_orders` mirror
  the drink tables with the same `SELECT`-only grants. `FOODS` in `packages/game-config/src/cafe.ts`
  must match the seed; `cafe.test.ts` fails on drift.
- `drink_orders.consumed_at` and `food_orders.consumed_at` record the single consumption.
- `order_food(p_cafe_id, p_food_id, p_expected_price, p_idempotency_key)` behaves like
  `order_drink`, with `unknown_food` and `inactive_food` instead of the drink codes.
- Three `SECURITY DEFINER` functions with `search_path = ''` are executable by `service_role` only
  (revoked from `public`, `anon` and `authenticated`): `needs_load(p_user)`,
  `needs_save(p_user, p_hunger, p_thirst, p_energy, p_observed_at, p_bladder, p_hygiene)` (clamps and ignores an older
  observation; the last two are optional and stay as they were when they are left out), and `consume_order(p_user, p_kind, p_order_id)` (owner, kind, unconsumed and the
  600 s hold window in one update; errors `order_not_found`, `already_consumed`, `order_expired`,
  `unknown_kind`).
- The game server calls them through PostgREST with `SUPABASE_SERVICE_ROLE_KEY`
  ([`needsStore.ts`](../../apps/game-server/src/needs/needsStore.ts)), using the user id from the
  verified socket, never from a message. Without the key, needs stay unavailable and nothing is
  written.
- `20270102000100_bathroom_needs.sql` (TASK-091) adds `bladder` and `hygiene`, full for the rows there are, and the price of the bathtub to
  `furniture_items`. A game server from before it saves three needs on the new schema, so the migration goes first.
- `supabase/local/verify.sql` has a TASK-055 block: grants and RLS, `order_food` refusals,
  `needs_save` ordering and clamping, and `consume_order` ownership, replay and expiry.
  `scripts/verify-local-supabase.sh` adds the HTTP side: `order_food` purchase, replay and refusals,
  the three service functions denied to `authenticated` and `anon`, `403` on browser writes to
  `character_needs` and `food_orders`, and own-row-only reads.

### Jobs and payslips (TASK-071)

- `public.job_levels (career_id, level, net_month_coins, promotion_gems)`: 30 rows of reference data. `CAREERS` in
  `packages/game-config/src/jobs.ts` must match; `jobs.test.ts` reads the migrations and fails on drift.
- `public.character_jobs (user_id, career_id, level, month_seconds, hired_at, last_seen_at)`: at most
  one job per account. `month_seconds` is the time towards the next payday, always below 259,200 (72 hours).
- `public.payslips (id, user_id, career_id, level, net_coins, rent_coins, created_at)`: one row per paid month.
  `net_coins` is the salary before the rent.
- `public.job_promotions (id, user_id, career_id, level, gems, created_at)`: one receipt per promotion (TASK-072).
- All four are `SELECT`-only for `authenticated`: every level, and the caller's own rows of the others.
- `take_job(p_career_id)` (authenticated) starts a career at level 1. The current career is left as it is; a switch
  keeps `month_seconds`. Errors: `not_authenticated`, `unknown_career`, `no_profile`.
- `promote_job(p_career_id, p_level, p_expected_gems)` (authenticated) buys the next position with gems, the only way
  to be promoted (TASK-072). The caller names the position, so a repeated request is refused instead of charged
  twice. Errors: `not_authenticated`, `no_job`, `position_changed`, `price_changed`, `insufficient_gems`.
- `work_settle(p_user)` (`service_role` only) locks the job, adds the time since `last_seen_at` by the database clock,
  at most 24 hours, and moves `last_seen_at` forward. When the total reaches 72 hours it credits the salary minus the rent, writes the
  payslip and returns the receipt; otherwise it returns `{ "paid": false }`. The room calls it on
  join and every five minutes, so the 24-hour limit only affects time away.

`supabase/local/verify.sql` covers accrual, the limit, the payday, promotions, switching, grants and RLS;
`scripts/verify-local-supabase.sh` proves over HTTP that the browser cannot settle or write any of it.

### Homes and rent (TASK-073)

- `public.homes (user_id, building, unit, square_metres, rent_coins, created_at)`: one home per account, one account per
  address (`unique (building, unit)`), `SELECT`-only for `authenticated` and own row only. Buildings have no table: they
  are numbers, and `unit` goes from 1 to 5.
- `assign_home(p_user)` (no runtime role may call it) gives the first free flat under an advisory lock: one left by a
  deleted account, or the next new one. The `profiles_assign_home` trigger calls it when a profile is created, and the
  migration called it for every earlier account, oldest first. Nobody ever moves.
- `street_residents()` (authenticated) returns building, unit and display name of the caller's street, and no account id.
- The rent is part of `work_settle`: it is taken from the salary in the same transaction, never more than the salary.
  Without a job there is no payday and no rent.
- `STARTER_FLAT`, `UNITS_PER_BUILDING` and `BUILDINGS_PER_STREET` in `packages/game-config/src/homes.ts` must match;
  `homes.test.ts` reads the migration and fails on drift.

### Home furniture (TASK-076)

- `public.furniture_items (sku, price_coins)`: the price authority, with no browser grant. `FURNITURE` in
  `packages/game-config/src/furniture.ts` repeats the prices and holds the shapes and rules; `furniture.test.ts` reads the
  migration and fails on drift of prices, starter furniture, resale share or piece limit.
- `public.home_items (id, user_id, sku, x, z, rotation, paid_coins)`: one row per piece. The place is in cells of 25 cm
  and quarter turns, all null while the piece is stored. `paid_coins` is null for the landlord's furniture, which cannot
  be sold.
- `public.home_orders (id, user_id, idempotency_key, request_hash, bought_coins, sold_coins, works_coins, created_at)`: one receipt per save.
- `homes.layout_revision` goes up with each save. Changes made on an older one are refused.
- `home_items` and `home_orders` are `SELECT`-only for `authenticated`, own rows only.
- `furnish_home(p_user)` (no runtime role may call it) leaves the starter furniture. The `homes_furnish` trigger calls it
  for each new home, and the migration called it for the earlier ones.
- `home_layout(p_user)` (`service_role` only) returns the revision and the pieces, as the room reads them.
- `home_commit(p_user, p_key, p_revision, p_expected_total, p_changes)` (`service_role` only) saves moves, sales and
  purchases at once or not at all. It takes prices from the table, gives back 95 % of `paid_coins` rounded down, and
  returns the new layout and balance. A repeated key returns the current state without a second charge; the same key with
  another request is refused. It does not check geometry: the room does, before calling it. Errors: `no_home`,
  `idempotency_key_reused`, `stale_layout`, `unknown_item`, `not_sellable`, `unknown_sku`, `too_many_items`, `price_changed`,
  `insufficient_funds`.

### Home structure (TASK-077)

- `homes.structure` keeps the inner walls and the finishes of a home in five strings of fixed length, one character per cell or
  per edge between two cells: `wallsX`, `wallsZ`, `floor`, `facesX` and `facesZ`.
  `packages/game-config/src/homeStructure.ts` gives their order. The owner reads it with the rest of the row; no browser role
  can write it. `starter_structure()` is the default and `is_home_structure()` the check constraint on the lengths.
- `public.home_works (surface, code, price_coins)`: the price authority of walls, doors and finishes, with no browser grant.
  `homeFinishes.test.ts` and `homeStructure.test.ts` read the migration and fail on drift of prices, areas or the starter flat.
  A finish code is stored in every home: never give it to another finish.
- `20261227000100_flats_without_ceilings.sql` (TASK-078) took away a sixth layer, `ceiling`, and its prices, and redefines
  `starter_structure`, `is_home_structure` and `home_works_cost` without it.
- `home_works_cost(old, new)` compares both structures cell by cell. Edges are charged when built or pulled down and doors one by
  one; finishes by the square metre, rounded per finish. It is never negative. `structureCost` in the shared package gives the
  ticket the same figure.
- `home_commit` takes `structure` in `p_changes`, encoded; `decode_home_layer` undoes it. It adds the cost to the total, stores
  the result and writes `home_orders.works_coins`. New errors: `invalid_structure` and `unknown_finish`.

### Home delivery (TASK-082)

- `home_items.installed_at`: null while the piece is on order, in the future while it is being unpacked, and in the past once it is
  installed. Nothing runs when the work ends: every state is a comparison with `now()`.
- `homes.delivery_arrives_at` and `delivery_started_at`: when the workers of the last order are at the door, and when the player
  opened to them (null until then).
- `home_commit` leaves purchases on order and sends the workers, 10 seconds after the last purchase. It refuses any save while they
  work (`delivery_running`). A piece stored on order stays so, and comes with the visit after it is placed.
- `home_delivery(p_user)` (`authenticated` and `service_role`, with the rights of the caller, so RLS applies) returns the visit in
  milliseconds from now, or null without one. `home_layout` includes it.
- `home_delivery_start(p_user, p_ready)` (`service_role` only) starts the work. `p_ready` says how many seconds each piece takes and
  must name exactly what is on order; the times come from `deliveryPlan` in `packages/game-config/src/homeDelivery.ts`. Starting
  twice changes nothing. Errors: `no_delivery`, `workers_on_the_way`, `wrong_items`. It moves no value.

### The terrace (TASK-086)

- The columns of the grid go on to the west of the flat: column −1 is the wall, and −8 to −2 are the terrace, in rows 2 to 23.
  `TERRACE` in `packages/game-config/src/homeTerrace.ts` has them, and `home_items_place_range` repeats them;
  `homeTerrace.test.ts` fails when they differ. That a piece is whole in one of both parts is checked by the room.
- `furnish_home` leaves the door to the terrace free. The migration moves the bed, the nightstand, its lamp and the wardrobe of the homes whose
  bedroom nobody had changed, neither its furniture nor its walls: `20261231000200_terrace_changed_walls.sql` puts back what the first one moved
  in homes with other walls. In the others the editor says what is in the way, and nothing can be saved until it is moved or taken down.
- The structure of a home does not change: the outer walls and their doors are not stored.

### Furniture assembly (TASK-084)

- `furniture_items.assembly_steps`: 0 for what comes whole. `furniture.test.ts` and `homeAssembly.test.ts` read the migration and fail on
  drift of products, prices, steps, fee or pace.
- `home_items.assembly_by`: `player`, `workers` (paid on the ticket) or `called-workers` (paid later); null for what comes whole and for
  what the player has finished. `assembly_done`: steps the player has finished. `assembly_started_at`: when the next one began, null while
  nobody is at it.
- A box is at home, for the player, when `assembly_by` is `player` and `installed_at` is past. With workers, `installed_at` is when they
  finish, so nothing runs then either.
- `assembly_fee(price)` (no runtime role may call it) is 15 % of the price, to the nearest cent, and 1,000 at least.
- `home_commit` takes `assembly` in `p_changes`, the positions in `buys` of what the workers build, adds the fees to the total and writes
  `home_orders.assembly_coins`. It stops whoever is building. New error: `nothing_to_assemble`.
- `home_assembly_start(p_user, p_item)` (`service_role` only) starts the clock of a box and stops any other; returns the steps done.
  Error: `nothing_to_assemble`.
- `home_assembly_save(p_user, p_item, p_done, p_working)` (`service_role` only) keeps the steps the room has counted. It refuses to go
  back or faster than 7.5 seconds a step by its own clock (`too_fast`), and a box nobody has started (`not_assembling`). With every step
  done the piece is like any other. It moves no value.
- `home_assembly_call(p_user, p_key, p_item, p_expected_coins)` (`service_role` only) charges the fee and puts the box on order again, for
  the visit on its way or another one. A repeated key charges nothing. Errors: `no_home`, `idempotency_key_reused`, `delivery_running`,
  `nothing_to_assemble`, `price_changed`, `insufficient_funds`.
- `home_layout` returns the boxes apart, in `assembly`, by id: a room from before this migration still reads every home.

### The kitchen (TASK-087)

`20270101000100_home_kitchen.sql`. The browser has no grant on any of it: the room of the home tells it what there is.

- `recipes`: price of a serving, seconds of work, seconds it keeps in the fridge and whether it leaves a plate. `recipes.test.ts` reads
  the migration and fails on drift, also of the limits below.
- `player_clocks`: how long each account has been connected, in any room. The rooms call `online_tick(p_user, p_leaving)` when the player comes, about
  once a minute and when they go. Of a room that ended without saying so it counts 3 minutes at most.
- `home_cook_orders`: what was paid. `home_cooking`: the dish not done yet, one a home. `home_dishes`: one on the worktop and 8 in the
  fridge at most; `goes_off_at_ms` is a time of `player_clocks`, so nothing runs for food to go off. `home_servings`: receipts,
  used once, as the orders of the cafés. `home_plates`: the dirty ones, 8 at most.
- `home_cook_start(p_user, p_key, p_recipe, p_servings, p_expected_coins)` debits the price of `recipes`. A repeated key charges nothing.
  Errors: `no_home`, `unknown_recipe`, `invalid_servings`, `idempotency_key_reused`, `busy`, `price_changed`, `insufficient_funds`.
- `home_cook_resume` and `home_cook_save` keep the time the room has counted; the second refuses more than has passed by its own clock
  (`too_fast`) and makes the dish when it is all there. `home_cook_discard` gives nothing back.
- `home_dish_serve`, `home_dish_store`, `home_dish_discard`, `home_plate_leave` and `home_plate_wash` do what they say. Errors: `gone`, `gone_off`,
  `fridge_full` and `no_plates`. `home_plate_leave` needs a serving that has been eaten, and leaves one plate for it.
- `consume_order` takes the servings too. `home_kitchen(p_user)` returns everything.

Which furniture is there is checked by the room, with `packages/game-config/src/kitchen.ts`.

### Triggers

`public.set_updated_at()` stamps `updated_at` on update. It uses a fixed empty `search_path` and no
dynamic SQL. Separate `before update` triggers on `profiles`, `characters`, `wallets` and
`character_equipment` call it.
`public.create_wallet_for_profile()` is an `after insert` trigger on `profiles` that inserts the
default wallet once, and `public.assign_home_for_profile()` the one that gives the home. `public.furnish_new_home()` is
the `after insert` trigger on `homes` that furnishes it.

## Who may move value

`AGENTS.md` has the rules; this is the current list. Update it in the change that adds a table or a function.

| Browser access                    | Tables                                                                                                                                                                                                                 |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SELECT`, own rows                | `wallets`, `owned_items`, `purchases`, `purchase_lines`, `character_equipment`, `character_needs`, `drink_orders`, `food_orders`, `character_jobs`, `payslips`, `job_promotions`, `homes`, `home_items`, `home_orders` |
| `SELECT`, reference data          | `shop_items`, `cafe_drinks`, `cafe_foods`, `job_levels`                                                                                                                                                                |
| None                              | `furniture_items`, `home_works`, `recipes`, `player_clocks`, `home_cook_orders`, `home_cooking`, `home_dishes`, `home_servings`, `home_plates`                                                                         |
| Writes own rows, no value in them | `profiles`, `characters`                                                                                                                                                                                               |

| Function                                             | Executed by     | Effect                                                                            |
| ---------------------------------------------------- | --------------- | --------------------------------------------------------------------------------- |
| `purchase_items`                                     | `authenticated` | Debits coins and grants items                                                     |
| `order_drink`, `order_food`                          | `authenticated` | Debit coins and leave a receipt                                                   |
| `set_equipment`                                      | `authenticated` | Changes the outfit                                                                |
| `take_job`                                           | `authenticated` | Starts a career; moves no value                                                   |
| `promote_job`                                        | `authenticated` | Debits gems, the only function that does; nothing credits them                    |
| `work_settle`                                        | `service_role`  | Credits the salary minus the rent                                                 |
| `home_commit`                                        | `service_role`  | Debits purchases, works and assembly; credits 95 % of the price paid when selling |
| `home_delivery_start`                                | `service_role`  | Says when what was bought can be used; moves no value                             |
| `home_assembly_call`                                 | `service_role`  | Debits the assembly of a box that is at home                                      |
| `home_assembly_start`, `home_assembly_save`          | `service_role`  | Keep how far the player is with a box; move no value                              |
| `home_cook_start`                                    | `service_role`  | Debits the ingredients of a recipe                                                |
| `home_cook_save`, `home_dish_serve`                  | `service_role`  | Turn what was paid into a dish, and a serving into a receipt                      |
| `online_tick` and the other functions of the kitchen | `service_role`  | Keep the clock, the food and the plates; move no value                            |

## RLS, grants, and ownership

All user-owned tables (`profiles`, `characters`, `wallets` and the four per-account shop tables) and
the `shop_items` catalog enable row-level security. Anonymous clients have no table privileges.
Only `authenticated` receives grants, and every policy derives ownership from `auth.uid()`.

`profiles` and `characters` are the only tables the browser writes, so what it writes is bounded (TASK-080): an appearance has 2 KB at
most, and a name has no control, invisible or direction characters nor `<` and `>`.

| Table            | Policy                      | Command | Rule                   |
| ---------------- | --------------------------- | ------- | ---------------------- |
| `profiles`       | `profiles_select_own`       | SELECT  | `auth.uid() = id`      |
| `profiles`       | `profiles_insert_own`       | INSERT  | `auth.uid() = id`      |
| `profiles`       | `profiles_update_own`       | UPDATE  | `auth.uid() = id`      |
| `characters`     | `characters_select_own`     | SELECT  | `auth.uid() = user_id` |
| `characters`     | `characters_insert_own`     | INSERT  | `auth.uid() = user_id` |
| `characters`     | `characters_update_own`     | UPDATE  | `auth.uid() = user_id` |
| `characters`     | `characters_delete_own`     | DELETE  | `auth.uid() = user_id` |
| `wallets`        | `wallets_select_own`        | SELECT  | `auth.uid() = user_id` |
| `character_jobs` | `character_jobs_select_own` | SELECT  | `auth.uid() = user_id` |
| `payslips`       | `payslips_select_own`       | SELECT  | `auth.uid() = user_id` |
| `job_promotions` | `job_promotions_select_own` | SELECT  | `auth.uid() = user_id` |
| `homes`          | `homes_select_own`          | SELECT  | `auth.uid() = user_id` |
| `job_levels`     | `job_levels_select_all`     | SELECT  | reference data         |

The migration:

- revokes all privileges on both tables from `anon`;
- grants select/insert/update on `profiles` to `authenticated`;
- grants select/insert/update/delete on `characters` to `authenticated`;
- grants select only on `wallets` to `authenticated` and revokes the platform default write set;
- does not create a public read policy;
- does not create a `profiles` or `wallets` write policy.

That list is not the complete privilege set that Supabase creates on its own. The initial
migration grants its list without revoking the platform defaults, so a stack with only
`20261204000100` leaves `authenticated` holding `DELETE`, `TRUNCATE`, `REFERENCES`, and `TRIGGER`
beyond the documented contract. `supabase/migrations/20261210000100_revoke_authenticated_default_grants.sql`
closes that gap: with both migrations applied, `authenticated` holds exactly
`SELECT, INSERT, UPDATE` on `public.profiles` and exactly `SELECT, INSERT, UPDATE, DELETE` on
`public.characters`, and `anon` holds nothing.

`scripts/verify-local-supabase.sh` asserts that matrix directly from the database catalog, together
with the seven profile/character policies, one wallet policy, four triggers, and the RLS flags. It
also proves the denial behavior: an authenticated `DELETE` on `profiles` answers HTTP `403` for own
and cross-user rows, a cross-user `DELETE` on `characters` matches zero rows under RLS, and wallet
PATCH, INSERT and DELETE answer HTTP `403` even for the owner. `supabase/local/verify.sql` checks the
wallet schema and default/backfill/denial behavior in the migration container.

For the shop (TASK-040 slice 40A) the same script also asserts, from the catalog and over HTTP: five
tables with RLS on and `SELECT` only, exactly five shop policies, both RPCs executable by
`authenticated` only (anon `401`), the atomic purchase, same-key replay (including two concurrent
calls that debit once), every refusal code leaving wallet, receipts, ownership and equipment
unchanged, `403` on direct writes, empty cross-user reads and the `set_equipment` authority checks.
`verify.sql` runs the same behavior matrix in the migration container, plus `no_character`,
`inactive_item`, receipt price history and the character and account delete cascades.

Do not add a public read policy, a `profiles` delete policy, or a browser service-role key to make a
prototype screen easier. Ownership must remain server-enforced.

## Migration policy

- Every schema change gets a new versioned migration under `supabase/migrations/`.
- Do not edit a migration that has already been applied locally; reset the local volume or add a
  newer migration.
- The production migration must not depend on `supabase/local/**`, the local roles, or the local
  migration ledger.
- Only a published release applies migrations to the hosted project. They add first and remove later, and a destructive one needs an
  approval in `supabase/destructive-migrations.json`: [Deployment](deployment.md#database-migrations).

## Real local Supabase stack (auth work)

The Compose path below runs a plain PostgreSQL container with an auth shim. That is enough to apply
and verify the schema, but it is not Supabase Auth. For sign-up, sign-in, JWT sessions, email
confirmation, and real `auth.users` rows, run the Supabase CLI stack. TASK-029 lets the Compose web
and game-server containers take the generated publishable values from `pnpm local:up`; plain
`podman compose up` still runs without accounts, so the login gate cannot authenticate and gameplay
stays closed.

Prerequisites: the Supabase CLI (`brew install supabase/tap/supabase`, verified with `3.6.0`) and
Podman. The stack is configured in `supabase/config.jsonc` (`project_id` `the-simsis`, experimental
parallel stack enabled). It keeps `auth`, `rest`, `database`, `studio`, and `mail`; it disables
realtime, storage, the edge runtime, analytics, and seeding.

### Start, inspect, reset, stop

The preferred one-command path is `pnpm local:up` (TASK-029). It reuses a running stack instead of
starting a second one, regenerates both gitignored env files, and starts the Compose app stack with
the publishable values. `pnpm local:down` stops both and keeps the database volume. The manual steps
remain:

```sh
supabase start --runtime podman --eager
pnpm supabase:env                 # write .env.local and apps/game-server/.dev.vars
supabase status --output-format json
supabase db reset                 # re-apply migrations; wipes local data
supabase stop                     # stop and remove project containers
supabase stack destroy --yes      # remove the stack and its local data
```

The stack allocates dynamic host ports per stack, so do not hand-edit or hardcode them. After every
start or reset, `pnpm supabase:env` reads `supabase status --output-format json` and writes the
gitignored root `.env.local` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`) and
`apps/game-server/.dev.vars` (`SUPABASE_URL`). It keeps unrelated keys, prints only a masked summary,
and fails with one clear line naming the start command when the stack is down. Read other endpoints
from status. A current example:

| Service           | URL                                                         |
| ----------------- | ----------------------------------------------------------- |
| API / REST / Auth | `http://127.0.0.1:23314`                                    |
| REST              | `http://127.0.0.1:23314/rest/v1`                            |
| Auth              | `http://127.0.0.1:23314/auth/v1`                            |
| Studio            | `http://127.0.0.1:23962`                                    |
| Mailpit           | `http://127.0.0.1:28110`                                    |
| Postgres          | `postgresql://postgres:<redacted>@127.0.0.1:32569/postgres` |

`supabase start` applies `supabase/migrations/**` through the normal Supabase migration ledger
(`supabase_migrations.schema_migrations`). The migration stays Supabase-native; the local shim is
not involved.

### SELinux on Fedora

Rootless Podman needs a label that lets the container write the CLI's bind-mounted data directory.
Without it, the first start fails with `chown: /var/lib/postgresql/data: Permission denied`. Run this
once per host:

```sh
chcon -R -t container_file_t "$HOME/.supabase/stacks"
```

### Verify auth and RLS

```sh
./scripts/verify-local-supabase.sh
```

The script signs up two throwaway users, confirms both through Mailpit, signs in with passwords,
inserts a profile and character for each, reads the owner rows, proves the second user cannot read or
update the first user's rows, and proves anonymous reads fail. It then asserts the post-revoke grant
matrix from the database catalog and the denial behavior described above. It prints one PASS line
per step and uses only the publishable key.

The read-only schema assertions in `supabase/local/verify.sql` can be reused against the real stack
if the local ledger check is replaced by a check for `supabase_migrations.schema_migrations`. The
full TASK-027 run and its deviation note are in
[`docs/reviews/TASK-027/local-supabase-stack.md`](../reviews/TASK-027/local-supabase-stack.md).

### Keys and secrets

- The local publishable and anon keys are safe development values and may be documented.
- The JWT secret, secret key, and service-role key are local-only. Do not commit them.
- The JWT secret lives in the CLI's private state directory. `pnpm supabase:env` copies only the API
  URL and publishable key into the gitignored `.env.local`, and only the API URL into the gitignored
  `apps/game-server/.dev.vars`.
- The game server receives only `SUPABASE_URL` and derives the issuer (`/auth/v1`) and JWKS URL
  (`/auth/v1/.well-known/jwks.json`) from it, reading `SUPABASE_URL` from the gitignored
  `apps/game-server/.dev.vars` locally and a plain Worker var when hosted. No JWT secret is shared.
  Inside Compose, `pnpm local:up` also exports `SUPABASE_JWKS_URL` at `host.containers.internal`
  because the public issuer stays on the host loopback; the issuer check still uses `SUPABASE_URL`.
  Without the override the derivation above is unchanged.
- The verifier supports the algorithms the local and hosted stacks publish (`ES256` locally on CLI
  3.6.0, `RS256` when configured) and enforces signature, `iss`, `aud: authenticated`, and `exp`.
- Never send the service-role key to the browser. The verification script does not use it.

### Footprint

The six enabled images use about 1.3 GB; a seeded data directory used about 66 MB in TASK-027. The
stack is stopped when idle; its images and data remain for the next start. Enabling storage,
realtime, functions, or analytics adds images and memory.

### Boundary rules for the real stack

- `supabase/config.jsonc` and `supabase/supabase.lock` are committed; `supabase/.temp/` and any
  secret file are local-only.
- The stack is local development only. Production uses a hosted Supabase project with the same
  migrations and RLS.
- Do not change the migration to read local-only files or settings.

## The local-only shim

The Compose and CI path uses a pinned plain PostgreSQL container, which has no Supabase Auth. It is
not the path for auth work; use the real local Supabase stack above for that. `supabase/local`
provides only the minimum prerequisites for the unmodified production migration:

| File               | Purpose                                                                                                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `00_auth_shim.sql` | Creates the local `auth` schema, a minimal `auth.users`, the anon/authenticated/service_role roles, `auth.uid()` from `request.jwt.claim.sub`, and the local migration ledger. |
| `apply.sh`         | Waits for Postgres, applies the shim, applies unapplied migrations in lexical order in one transaction each, then runs `verify.sql`.                                           |
| `verify.sql`       | Asserts tables, RLS, the seven own-row policies, triggers, grants, and `auth.uid()`. It seeds no user data.                                                                    |

### Boundary rules

- `supabase/local/**` is local-only. It is not Supabase Auth.
- It never issues or validates JWTs. It does not implement sign-up, login, email confirmation,
  sessions, or account recovery.
- Never deploy it, and never copy any file from it into `supabase/migrations/`.
- The migration in `supabase/migrations/` must remain Supabase-native.
- Local database credentials are development-only and must never be reused for a hosted database.

### Apply, verify, and reset

The Compose `migrate` service runs the bootstrap once:

```sh
podman compose run --rm migrate
```

Expected output includes the shim, the migration application (or an “already applied” skip), the
local schema/RLS verification, and “Local database bootstrap complete.” A non-zero exit fails the
stack startup.

Inspect the logs:

```sh
podman compose logs migrate
```

The local ledger is `public.local_schema_migrations`; an applied version is skipped on later runs.
The bootstrap is idempotent as long as the migration file is unchanged.

Reset the entire local database:

```sh
podman compose down -v
podman compose up --build -d
```

`down -v` removes the named database volume. Do not edit the ledger by hand.

## Verification

```sh
podman compose run --rm migrate
```

Then confirm the result in the local database through the Compose service:

```sh
podman compose exec db psql -U simsis -d the_simsis -c \
  "select relname, relrowsecurity from pg_class where relname in ('profiles','characters');"
```

The migration container already runs `verify.sql`, which checks the policies and grants. The
TASK-001 final verification recorded seven authenticated-only policies, RLS enabled on both tables,
the updated-at triggers, the migration marker, and the local `auth.uid()` function.

> **Security note:** Local credentials are published in `.env.example` and the Compose defaults only
> to make a clean checkout reproducible. They are not production secrets and must never be used for
> a hosted database.

## Related sources

- [Initial migration](../../supabase/migrations/20261204000100_initial_profiles_and_characters.sql) —
  canonical schema, grants, and policies.
- [`supabase/config.jsonc`](../../supabase/config.jsonc) — real local Supabase stack configuration.
- [`scripts/verify-local-supabase.sh`](../../scripts/verify-local-supabase.sh) — auth and RLS proof
  against the real local stack.
- [TASK-027 local stack](../reviews/TASK-027/local-supabase-stack.md) — runtime, ports, proof, and
  grant deviation.
- [`supabase/local/README.md`](../../supabase/local/README.md) — local shim boundary.
- [`apply.sh`](../../supabase/local/apply.sh) and [`verify.sql`](../../supabase/local/verify.sql) —
  bootstrap and assertions.
- [`compose.yaml`](../../compose.yaml) — database and one-shot migration services.
- [Architecture handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md) — persistence, Auth, and RLS rules.
- [Architecture](architecture.md) and [Networking](networking.md) — current runtime boundaries.
- [TASK-001 final verification](../reviews/TASK-001/final-verification.md) — RLS and migration evidence.
