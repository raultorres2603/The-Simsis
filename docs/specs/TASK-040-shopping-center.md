# TASK-040 — Shopping Center, Fitting Room, and Cosmetic Purchases

## 1. Title and task ID

- **Title:** TASK-040 — Shopping Center, Fitting Room, and Cosmetic Purchases
- **Task ID:** TASK-040
- **Spec path:** `docs/specs/TASK-040-shopping-center.md`
- **Status:** draft (plan). Split into seven Builder slices (40A–40G). Slice 40A (shop data) is
  implemented on `feat/shop-data` (PR #29); slice 40B (multi-map foundation, mall, portals, shop dialog,
  `shop-exit`, protocol v2) is PR #30; slice 40C (cosmetic rendering and wardrobe tab) is PR #31;
  slice 40D (fitting room, cart, receipt, pay) is PR #33; slice 40E (CC0 accessory GLBs; no hair
  meshes passed intake) is PR #32; slice 40F (barber) is in progress; 40G is not started.
- **Inspected state:** 2026-12-13, `main` at `c66c63d`. Inspected `AGENTS.md`,
  `docs/technical/persistence.md`, `docs/technical/rendering-performance.md`,
  `docs/technical/assets-licensing.md`, `docs/game/systems.md`, `docs/game/roadmap.md`,
  `docs/templates/spec.md`, `docs/tasks/TASK-033.md`, `docs/tasks/TASK-039.md`,
  `supabase/migrations/20261211000100_account_wallets.sql`, `packages/game-types/src/index.ts`,
  `packages/game-config/src/{world,interactables,palette,characters}.ts`,
  `packages/validation/src/index.ts`, `apps/web/src/game/maps/{registry,plazaMap}.ts`,
  `apps/web/src/game/scene/{CharacterModel,Characters,characterTint}.tsx|ts`,
  `apps/web/src/ui/panels/ShopPanel.tsx`, `apps/web/src/net/roomClient.ts`,
  `apps/game-server/src/{index,env}.ts`, `apps/game-server/src/auth/socketAuth.ts`,
  `apps/game-server/src/rooms/PlazaRoom.ts`, `scripts/check-docs.mjs`.
- **Dependencies:** TASK-028 (accounts, JWKS), TASK-031/032 (character persistence and creator),
  TASK-033 (read-only wallet), TASK-034 (map preload registry).
- **Readiness:** slice 40A can start now with the recommended defaults in §13. Every open question
  has a default, so no slice is blocked on the user.

## 2. Context

Verified facts that shape the plan:

- **One world today.** `packages/game-config/src/world.ts` exports a single `WORLD_BOUNDS`
  (27 × 27 units), `COLLIDERS`, and bench transforms. `PlazaRoom` validates every move with
  `moveBodyWithCollision` against those globals. The router already accepts
  `plaza|cafe|park:NNN` and `house:<uuid>` room ids, but every id runs the plaza world, and the web
  client hardcodes `ROOM_ID = 'plaza:001'` (`apps/web/src/net/roomClient.ts:46`).
- **Map preload is ready for a second map.** `apps/web/src/game/maps/registry.ts` documents how to add
  a map descriptor; `?map=` already selects it at boot. Runtime map travel does not exist.
- **NPCs are plaza-only and decorative.** `NPCS` is a hardcoded array in
  `apps/web/src/game/scene/Characters.tsx`. The only interactable type is `bench` with action `sit`.
- **Appearance is six palette indexes plus a preset.** `AvatarAppearance` (`remy` | `kate`, skin,
  hair style, hair color, top, bottom, shoe colors). The creator already lets players pick top,
  bottom, shoe, and hair **colors** for free. `characterTint.ts` recolors five mesh buckets
  (`skin`, `hair`, `top`, `bottom`, `shoes`). Each preset ships one native hair mesh, so
  `hairStyle` has no selector. There are no garment or accessory meshes.
- **The wallet is read-only.** `public.wallets` (2000 coins / 0 gems) has SELECT only; the migration
  says spending must arrive "through a reviewed `SECURITY DEFINER` function with server-side
  authorization, never through a table write from the client".
- **The browser can write `characters.appearance`.** Authenticated holds UPDATE on `characters`, so
  equipped purchased items must not live there, or a client could equip items it does not own.
- **The game server never calls the database.** It verifies the JWT at the upgrade and forwards a
  server-set `authUid`; the token itself is not kept by the room.
- **The HUD Shop panel is a fixture** (`apps/web/src/ui/data.ts`, six items, no prices).
- **Asset policy:** CC0 by default, registry routes only, same-origin, manifest + notices +
  `scripts/verify-assets.mjs` must agree.

Docs/code disagreements found (trust code; fix in the slice that touches the area):

- `AGENTS.md` "Security and migrations" lists only `profiles` and `characters` as user-owned
  tables; `wallets` already exists and 40A adds four more.
- `AGENTS.md` and `CLAUDE.md` commands use `npx pnpm`, which in this environment resolves to a
  different pnpm and hangs; the repo-pinned `pnpm` on `PATH` (12.26.0) works. Builders must use
  `pnpm` directly. Fixing the docs is out of scope here; flag to Lead.

## 3. Goal

A signed-in player travels from the plaza to a large Shopping Center map, walks into one of several
fictional-brand shops, talks to the shop NPC, and enters a fitting room where they browse the shop's
items by category, preview each item on their own character, add items to a cart, review a receipt
(per-item price and total), and pay. Payment atomically debits coins on the server, grants
ownership, and equips the items; owned items persist on the account and can be re-equipped later
from the Avatar panel. "Go out" cancels and returns the character outside the shop. A barber shop
sells hair colors (and hair styles if assets allow).

It is **not**: a gem shop, real-money purchases, trading, gifting, resale/refunds, furniture or
homes, a currency ledger UI, rewards, or a change to the free base-color creator.

## 4. Functional requirements

### 4.1 Mall map and travel (40B)

- New map id `mall` in a shared `MAP_IDS` (game-config) with its own world definition: bounds,
  colliders, spawn points, interactables, NPCs, and portals. The plaza becomes one world
  definition among two; behavior of the plaza is unchanged.
- Room id prefix selects the world on the server (`plaza:NNN` → plaza, `mall:NNN` → mall). The
  router regex adds `mall`. Movement validation, pathfinding grid, and spawn use the room's world.
- A plaza portal (mall entrance sign/door) and a mall exit portal. Interacting with a portal plays
  a fade transition, closes the current socket, preloads the target map through the existing
  preload runner and loading screen, and joins `<map>:001` at the target spawn.
- Mall layout v1: about 60 × 40 units, a central concourse, 4 clothing shops plus 1 barber shop
  (recommended default, OQ-4), each with an open storefront, original signage, a counter, and one
  shop NPC.

### 4.2 Shop entry and NPC (40B)

- New interactable type `shop-counter` with action `shop-talk`, reusing the approach/pathfinding
  rules. Interacting walks the player to the counter and opens an NPC dialog (shop name, greeting,
  "Probar ropa" / "Try on clothes", "Salir" / "Leave").
- "Try on clothes" plays a fade transition and opens the fitting room for that `shopId`.
- "Go out" (from dialog or fitting room) plays a fade and moves the character to the shop's exit
  anchor through a new validated client message `{ type: 'shop-exit', shopId }`: the server checks
  the shop exists in the room's world and the player is within the shop's interaction radius, then
  sets the position to the anchor and broadcasts it. No client-chosen coordinates.

### 4.3 Fitting room, cart, checkout (40D)

- The fitting room is a full-screen modal stage that reuses the existing 3D character studio
  (`CharacterStudio`) with a fitting-room backdrop; the world keeps running underneath with the
  local avatar idle at the counter (OQ-6 default). Native dialog semantics, focus trap, Escape =
  "Go out".
- Category tabs: `Ropa` (top, bottom, shoes) and `Accesorios` (head, face, bag). Barber uses `Pelo`
  (hair color, hair style). Only the current shop's items are listed, each with price and an
  owned badge.
- Selecting an item previews it on the character immediately (draft outfit = equipped outfit with
  that slot replaced). One item per slot in the draft; the cart holds at most one item per slot and
  at most 10 items.
- "Add to cart" / remove from cart. Owned items cannot be added; they can be "Equip" directly
  (no payment).
- Checkout step shows a receipt: one line per item (localized name, price), the total, the current
  balance, and the balance after payment. "Pay" is disabled when the total exceeds the balance, with
  a visible reason.
- On Pay: call the purchase RPC with the cart item ids, the expected total, and a client-generated
  idempotency key (one per checkout attempt, reused on retry). On success: update the wallet from
  the RPC result, mark items owned, apply the returned equipment, show a success state, and keep the
  player in the fitting room until "Go out". On a typed error, show the localized message and keep
  the cart.
- "Go out" without paying discards the cart and draft and reverts the preview.

### 4.4 Ownership, equipment, wardrobe (40A, 40C)

- Equipped items persist in `character_equipment` and are restored on sign-in, reload, and on a
  second browser.
- Avatar panel gains a "Mi armario" / "My wardrobe" tab listing owned items per slot with Equip /
  Unequip. Unequip returns the slot to the free base color from the creator.
- Equip/unequip goes through the `set_equipment` RPC; the browser never writes the table.

### 4.5 Barber (40F)

- Barber shop with the same NPC → fitting-room flow and a `Pelo` category.
- v1 sells extra hair colors (unlocks beyond the free palette) and, only if CC0 rigid hair meshes
  pass intake, hair styles attached to the head bone (OQ-1 default).

### 4.6 Multiplayer visibility (40G)

- Other players see equipped items. The server, not the client, decides what others see: at the
  upgrade the router reads the player's `character_equipment` row through PostgREST with the
  verified token and forwards it as a server-set header (same pattern as `authUid`). After a purchase
  or equip, the client sends `{ type: 'outfit-refresh', accessToken }`; the room re-verifies the
  token (subject must equal the socket's `authUid`), re-reads the row, validates ids against the
  catalog, and broadcasts `player-outfit`. Rate limit: one refresh per 2 s.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.** Uses existing React/R3F/Three/Zustand/supabase-js/zod.
  No new npm package without approval.
- **Server authority.** Price, balance, ownership, equipment, and teleport positions are decided by
  the database or the Durable Object. The browser sends item ids, an expected total, an idempotency
  key, and a shop id only.
- **Performance.** See §5.1. No React state in `useFrame`; preview swaps reuse cached
  materials/meshes.
- **Reliability.** Purchase is one transaction; a retry with the same key never double-debits. Auth
  service down: the mall still renders and walks; fitting room shows "shop unavailable" and Pay is
  disabled.
- **Accessibility.** WCAG 2.2 AA as in `AGENTS.md`: 44 px targets, visible focus, live region for
  purchase result, reduced-motion replaces fades with an instant cut.
- **i18n.** All copy through `MessageKey`; `es` and `en` complete. Brand names are proper nouns
  (allowed exception). Prices use `Intl.NumberFormat` like the TopBar.
- **Legal/branding.** Brands evoke a style only. No real brand name, phonetic parody, logo, or trade
  dress (no swoosh, three-stripe, trefoil, or similar motifs). A unit test rejects catalog brand and
  item names that contain a denylist of real brands.

### 5.1 Performance budget (mall map, per graphics tier)

Targets come from the tier table in `docs/technical/rendering-performance.md`; the mall must meet
them on the reference integrated GPU, measured with `pnpm bench:fps --url
http://127.0.0.1:4173/?map=mall`.

| Budget                          | Low               | Medium         | High         | Ultra         |
| ------------------------------- | ----------------- | -------------- | ------------ | ------------- |
| Target FPS (avg, 30 s run)      | ≥ 30              | ≥ 30           | ≥ 60         | ≥ 60          |
| p95 frame time                  | ≤ 33.3 ms         | ≤ 33.3 ms      | ≤ 16.7 ms\*  | ≤ 16.7 ms\*   |
| Draw calls (frozen `?debugFps`) | ≤ plaza Low       | ≤ plaza Medium | ≤ plaza High | ≤ plaza Ultra |
| Point lights                    | 0                 | 0              | ≤ 4          | ≤ 4           |
| Shop interiors                  | baked/flat colors | 1K textures    | 1K textures  | 1K textures   |
| Accessory shadows               | off               | off            | cast         | cast          |
| Character cap / LOD             | unchanged         | unchanged      | unchanged    | unchanged     |

\* Or within the regression bounds already used (average ≤ 10%, p95 ≤ 15% worse than the plaza on
the same tier) if the plaza itself misses the absolute value on the reference host.

Rules: racks, shelves, mannequins, and benches are instanced; storefronts share one architecture
material set (existing PBR sets where possible); signage is generated text on a canvas texture, no
font files added; only one map's assets are resident (plaza assets parked on travel through the
existing texture-lifetime path). Nav grid for 60 × 40 must keep the < 5 ms p95 pathfinding budget.

### 5.2 Asset caps

| Asset kind                           | Cap                                             |
| ------------------------------------ | ----------------------------------------------- |
| Accessory GLB (hat, glasses, bag)    | ≤ 60 KB each, ≤ 3k triangles, ≤ 1 material      |
| Hair style GLB (barber, if any)      | ≤ 120 KB each, ≤ 6k triangles                   |
| Garment pattern texture              | WebP, ≤ 256 × 256, ≤ 40 KB                      |
| Mall props (rack, shelf, mannequin…) | ≤ 150 KB each                                   |
| New mall textures                    | WebP 512/1K variants only, no 2K                |
| Total new payload for TASK-040       | ≤ 6 MB, recorded in the verify-assets inventory |

All new assets are CC0 from registry routes (Poly Haven, ambientCG, Sketchfab CC0-only,
3DAssets.dev discovery). Procedural or in-repo generated assets are preferred where they meet the
art bible.

## 6. Out of scope

- Gems spending, real money, refunds, resale, trading, gifting, daily deals, sales, discounts.
- New garment geometry (rigged hoodies, skirts, jackets) in v1; see OQ-2.
- Furniture, homes, the HUD Shop panel fixture (stays as is; flagged in docs), missions/rewards.
- Hosted deployment or applying the migration to a hosted project.
- Changing the free base-color creator, character presets, or animation clips.

## 7. Affected modules and files

### New files

| Path                                                                | Slice | Purpose                                                         |
| ------------------------------------------------------------------- | ----- | --------------------------------------------------------------- |
| `supabase/migrations/<ts>_shop_catalog_and_purchases.sql`           | 40A   | Catalog, ownership, purchases, equipment, RPCs, RLS, grants     |
| `packages/game-config/src/shop.ts` (+ `shop.test.ts`)               | 40A   | Shops, slots, item ids, prices, label keys; drift + brand test  |
| `apps/web/src/shop/shopApi.ts` (+ test)                             | 40A   | Typed RPC wrappers and error mapping                            |
| `packages/game-config/src/maps.ts`                                  | 40B   | `MAP_IDS`, world-definition type, per-map lookup                |
| `packages/game-config/src/worlds/{plaza,mall}.ts`                   | 40B   | Per-map bounds, colliders, spawns, interactables, NPCs, portals |
| `apps/web/src/game/maps/mallMap.ts`                                 | 40B   | Mall preload descriptor                                         |
| `apps/web/src/game/scene/mall/*.tsx`                                | 40B   | Concourse, storefronts, signage, interiors                      |
| `apps/web/src/ui/shop/ShopDialog.tsx`                               | 40B   | NPC dialog                                                      |
| `apps/web/src/game/cosmetics/{cosmeticVisuals,applyCosmetics}.ts`   | 40C   | Item id → material variant / bone attachment                    |
| `apps/web/src/ui/panels/WardrobeTab.tsx`                            | 40C   | Owned items, equip/unequip                                      |
| `apps/web/src/ui/shop/{FittingRoom,Receipt}.tsx`, `cart.ts` (+test) | 40D   | Fitting room, pure cart reducer, receipt                        |
| `apps/web/public/assets/models/accessories/*`, `.../mall/*`         | 40E   | CC0 assets                                                      |
| `docs/tasks/TASK-040.md`, `docs/reviews/TASK-040/<slice>.md`        | all   | Task record and per-slice evidence                              |

### Modified files

| Path                                                                                                          | Slice    | Change                                                                     |
| ------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------- |
| `packages/game-config/src/{world,interactables,pathfinding}.ts`                                               | 40B      | Read from the active world definition instead of globals                   |
| `packages/game-config/src/i18n.ts`                                                                            | all      | Namespaced keys: `mall.*`, `shop.*`, `fitting.*`, `wardrobe.*`, `barber.*` |
| `packages/game-types/src/index.ts`, `packages/validation/src/index.ts`                                        | 40B, 40G | `shop-exit`, `outfit-refresh`, `player-outfit`, `Equipment` type           |
| `apps/game-server/src/index.ts`, `rooms/PlazaRoom.ts`, `env.ts`                                               | 40B, 40G | `mall` room ids, world per room, `shop-exit`; outfit read                  |
| `apps/web/src/net/roomClient.ts`, `RoomConnection.tsx`                                                        | 40B      | Room id from current map; travel reconnect                                 |
| `apps/web/src/game/maps/registry.ts`, `App.tsx`, `boot/*`                                                     | 40B      | Register `mall`; runtime map switch through the loading screen             |
| `apps/web/src/game/scene/{Characters,CharacterModel,characterTint}.tsx/ts`                                    | 40B, 40C | Per-map NPCs; cosmetic layer on top of the tint                            |
| `apps/web/src/state/useGameStore.ts`                                                                          | 40C      | `ownedItems`, `equipment` (not persisted to the local key)                 |
| `apps/web/src/account/accountPersistence.ts`                                                                  | 40C      | Load owned items and equipment with the account                            |
| `apps/web/src/ui/panels/AvatarPanel.tsx`                                                                      | 40C      | Wardrobe tab                                                               |
| `supabase/local/verify.sql`, `scripts/verify-local-supabase.sh`                                               | 40A      | New schema, grants, RPC behavior matrix                                    |
| `scripts/supabase-env.mjs`, `apps/game-server/wrangler.jsonc`                                                 | 40G      | `SUPABASE_PUBLISHABLE_KEY` for the game server (public value)              |
| `apps/web/src/game/loaders/assetManifest.ts`, `THIRD_PARTY_NOTICES.md`, `scripts/verify-assets.mjs` inventory | 40E      | New assets                                                                 |

### Explicitly untouched

| Path / area                                                        | Reason                                   |
| ------------------------------------------------------------------ | ---------------------------------------- |
| `supabase/migrations/20261211000100_account_wallets.sql` and older | Applied; never edit, add a new migration |
| `supabase/local/**` auth shim                                      | Shop tables are Supabase-native only     |
| `apps/web/src/ui/panels/ShopPanel.tsx`, `ui/data.ts`               | Fixture kept in v1                       |
| Free creator color options                                         | Remain free                              |

## 8. Data and API contracts

### 8.1 Shared catalog (`packages/game-config/src/shop.ts`)

```ts
export const SHOP_IDS = ['kinetik', 'strideLab', 'atelierNorte', 'olaStreet', 'barber'] as const; // example names, OQ-7
export const COSMETIC_SLOTS = [
  'top',
  'bottom',
  'shoes',
  'head',
  'face',
  'bag',
  'hairColor',
  'hairStyle',
] as const;
export interface ShopItem {
  id: string; // stable, e.g. 'top.kinetik.track-tee'; closed set, never a path
  shopId: ShopId;
  slot: CosmeticSlot;
  category: 'clothing' | 'accessory' | 'hair';
  priceCoins: number; // display copy only; the database price is authoritative
  nameKey: MessageKey;
}
```

The database seed is the price authority. `shop.test.ts` parses the migration seed and fails when
ids, slots, shops, or prices differ from `SHOP_ITEMS` (same idea as the wallet default ↔
`STARTING_COINS` rule). Visuals live only in the web app (`cosmeticVisuals.ts`, keyed by item id,
exhaustive by type).

v1 catalog default (OQ-5): about 6 items per clothing shop (2 tops, 1–2 bottoms, 1 shoes, 1–2
accessories) and about 6 barber items = about 30 items. Prices 150–900 coins, so a fresh 2000-coin
account can buy 3–5 items.

### 8.2 Database (`<ts>_shop_catalog_and_purchases.sql`)

| Table                        | Key                                 | Columns (all not null unless noted)                                                                                                   |
| ---------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `public.shop_items`          | `id text`                           | `shop_id text`, `slot text` (check in slots), `price_coins integer` (check > 0), `active boolean default true`                        |
| `public.owned_items`         | `(user_id, item_id)`                | `user_id` → `profiles` cascade, `item_id` → `shop_items`, `purchase_id` → `purchases`, `acquired_at`                                  |
| `public.purchases`           | `id uuid default gen_random_uuid()` | `user_id` → `profiles` cascade, `idempotency_key uuid`, `total_coins bigint` (≥ 0), `created_at`; unique `(user_id, idempotency_key)` |
| `public.purchase_lines`      | `(purchase_id, item_id)`            | `price_coins integer` (price at purchase time)                                                                                        |
| `public.character_equipment` | `user_id` → `characters` cascade    | nullable `top`, `bottom`, `shoes`, `head`, `face`, `bag`, `hair_color`, `hair_style` (each `text` → `shop_items`), `updated_at`       |

Grants and RLS (exact matrix asserted by `verify-local-supabase.sh`):

| Table                 | `anon` | `authenticated` | Policy                               |
| --------------------- | ------ | --------------- | ------------------------------------ |
| `shop_items`          | none   | SELECT          | `shop_items_select_active`: `active` |
| `owned_items`         | none   | SELECT          | own row: `auth.uid() = user_id`      |
| `purchases`           | none   | SELECT          | own row                              |
| `purchase_lines`      | none   | SELECT          | exists own parent purchase           |
| `character_equipment` | none   | SELECT          | own row                              |
| `wallets` (unchanged) | none   | SELECT          | own row                              |

`shop_items` is reference data, not user data; its read policy is the only non-ownership policy and
must be called out in review. Every new table revokes the Supabase default privilege set from
`anon` and `authenticated` first (the TASK-033 pattern). No INSERT/UPDATE/DELETE grant anywhere.

RPCs (`security definer`, `set search_path = ''`, `revoke all ... from public, anon`,
`grant execute ... to authenticated`, `auth.uid()` required, else `not_authenticated`):

```text
purchase_items(p_item_ids text[], p_expected_total bigint, p_idempotency_key uuid, p_equip boolean)
  returns jsonb { purchase_id, total_coins, coins_after, items[], equipment, replayed }
set_equipment(p_slots jsonb) returns jsonb equipment
```

`purchase_items`, in one transaction:

1. `insert into purchases (user_id, idempotency_key, total_coins) ... on conflict do nothing
returning id`. No row → a purchase with this key exists: return its stored receipt with
   `replayed = true` and the current balance. No debit. This also serializes concurrent retries.
2. Validate: 1–10 distinct ids, each exists and `active`, at most one per slot, none already owned.
3. Compute the total from `shop_items.price_coins`. If it differs from `p_expected_total` →
   `price_changed`.
4. `update wallets set coins = coins - total where user_id = uid and coins >= total`. Zero rows →
   `insufficient_funds` (a missing wallet row also fails here).
5. Insert `purchase_lines` and `owned_items`; when `p_equip`, upsert the slots in
   `character_equipment`.

Any error raises with a stable code (`not_authenticated`, `empty_cart`, `cart_too_large`,
`duplicate_slot`, `unknown_item`, `inactive_item`, `already_owned`, `price_changed`,
`insufficient_funds`) and rolls back everything, including the step-1 row. `shopApi.ts` maps each
code to an i18n key.

`set_equipment(p_slots)`: keys must be slot names; each value is null (unequip) or an item id with
that slot owned by the caller; else `not_owned` / `wrong_slot` / `unknown_slot`. Upserts the row.

### 8.3 Network

- `{ type: 'shop-exit', shopId }` (client) → server teleports to the shop's exit anchor and
  broadcasts a `player-moved` with the new position (no new server message type).
- 40G: `{ type: 'outfit-refresh', accessToken }` (client), `{ type: 'player-outfit', playerId,
equipment }` (server); `welcome`/`player-joined` include `equipment`. `Equipment` is a record of
  slot → catalog item id or null, validated against the closed catalog set; unknown ids are
  dropped. Wire size stays under the 8 KiB cap.
- Room ids: router accepts `mall:NNN`. Protocol version bumps once in 40B and once in 40G.

## 9. Security considerations

- Wallet mutation only inside `purchase_items`; still no wallet write grant (Reviewer trigger).
- SECURITY DEFINER functions: empty `search_path`, schema-qualified names, `auth.uid()` from the
  JWT, no dynamic SQL, EXECUTE revoked from `public` and `anon`.
- Ownership cannot be faked through `characters.appearance` because equipment is a separate,
  write-protected table.
- 40G passes the user's own access token to PostgREST with the publishable key only; no service-role
  key reaches the Worker. Tokens are verified again before use and never logged or stored in the
  socket attachment.
- Teleports use catalog anchors only; the server checks proximity to the shop.
- No trademarks: denylist test plus Reviewer visual check of signage.

## 10. Free-tier and deployment impact

| Area          | Task use                               | Free-tier / deployment impact   | Guardrail                    |
| ------------- | -------------------------------------- | ------------------------------- | ---------------------------- |
| Supabase DB   | 5 small tables, ~30 catalog rows       | Negligible rows/storage         | No hosted apply in this task |
| Supabase RPC  | One call per purchase/equip            | Negligible requests             | Client debounces equip       |
| Worker / DO   | New room id prefix; 40G REST read/join | One subrequest per join/refresh | 2 s refresh rate limit       |
| Static assets | ≤ 6 MB new                             | Bundle/asset size grows         | Caps in §5.2, verify-assets  |

## 11. Acceptance criteria (testable)

Run with the repo-pinned `pnpm` (not `npx pnpm`). Local stack: `pnpm local:up` / `pnpm local:down`.

- [ ] **AC-01 — Gates.** `pnpm check`, `pnpm docs:check`, `pnpm format:check`, and
      `node scripts/verify-assets.mjs` pass on every slice branch.
- [ ] **AC-02 — Schema contract.** `./scripts/verify-local-supabase.sh` prints PASS for: the five
      tables exist with RLS on; the exact grant matrix in §8.2 (authenticated SELECT only, anon none);
      the policy list; both RPCs executable by `authenticated` only (anon RPC call → 401).
- [ ] **AC-03 — Catalog drift.** `shop.test.ts` fails when a seed price or id is edited in only one
      of the migration and `shop.ts`; passes when both agree.
- [ ] **AC-04 — Atomic purchase.** Script: a fresh account (2000) buys two items totaling N →
      `coins_after = 2000 − N`, both rows in `owned_items`, one `purchases` row, two lines, slots
      equipped.
- [ ] **AC-05 — Idempotency.** Same call repeated with the same key returns `replayed = true`, the
      same `purchase_id`, and the balance is unchanged. Two concurrent calls with the same key debit
      once (script fires both with `&` and asserts one purchase row).
- [ ] **AC-06 — Refusals leave no trace.** `insufficient_funds`, `already_owned`, `price_changed`,
      `unknown_item`, `duplicate_slot`, `cart_too_large`, `empty_cart` each return their code and leave
      wallet, purchases, owned items, and equipment unchanged.
- [ ] **AC-07 — No direct writes.** Authenticated PATCH/POST/DELETE on `wallets`, `owned_items`,
      `purchases`, `purchase_lines`, `character_equipment`, `shop_items` → HTTP 403; cross-user SELECT
      of owned items/purchases/equipment → 0 rows.
- [ ] **AC-08 — Equip authority.** `set_equipment` with an unowned item → `not_owned`; with a wrong
      slot → `wrong_slot`; with null → slot cleared.
- [ ] **AC-09 — Plaza unchanged.** Plaza movement, benches, NPCs, and room join behave as on `main`
      (existing tests pass; manual walk + sit on `?map=plaza`).
- [ ] **AC-10 — Travel.** From the plaza, interacting with the mall portal shows the loading screen
      and joins `mall:001` at the mall spawn; the exit portal returns to `plaza:001`. Server logs show
      the room id; a move outside mall colliders is clamped by the server (unit test on `PlazaRoom`
      world selection).
- [ ] **AC-11 — Shop entry.** Clicking a shop counter walks to it and opens the NPC dialog with the
      shop name; "Try on clothes" fades into the fitting room listing only that shop's items.
- [ ] **AC-12 — Preview.** Selecting each catalog item changes the studio character visibly on the
      matching slot; switching category or item does not leak materials (renderer `info.memory`
      textures/geometries return to baseline after closing, recorded in evidence).
- [ ] **AC-13 — Cart and receipt.** Cart holds one item per slot, max 10; owned items show Equip
      instead of Add; receipt shows each line price, total, current and after balance; Pay disabled with
      a visible reason when the total exceeds the balance.
- [ ] **AC-14 — Pay.** Pay decreases the TopBar coins by exactly the total, the character wears the
      items in the studio and in the world, and a reload plus a second browser show the same balance,
      owned items, and outfit.
- [ ] **AC-15 — Go out.** "Go out" (button or Escape) reverts the preview, discards the cart, fades,
      and the server places the character at the shop exit anchor (position confirmed by a
      `player-moved` from the server). A `shop-exit` sent from far away is rejected (unit test).
- [ ] **AC-16 — Wardrobe.** Avatar panel → My wardrobe lists owned items; Equip/Unequip persists
      across reload; Unequip restores the free base color.
- [ ] **AC-17 — Barber.** The barber flow sells hair colors (and styles if shipped); purchase,
      equip, and persistence as AC-14.
- [ ] **AC-18 — Others see outfits (40G).** Two browsers, two accounts in `mall:001`: B sees A's
      equipped items within 2 s after A pays or equips; a forged `outfit-refresh` with B's token on
      A's socket is rejected; a client-sent unowned id never appears on B.
- [ ] **AC-19 — Performance.** `pnpm bench:fps --url http://127.0.0.1:4173/?map=mall` for each tier
      meets §5.1; draw-call counters recorded per tier; pathfinding p95 < 5 ms on the mall grid.
- [ ] **AC-20 — Assets and branding.** Every new asset is CC0 with manifest + notices entries and
      within §5.2 caps; the brand denylist test passes; signage screenshots reviewed.
- [ ] **AC-21 — i18n and a11y.** No hardcoded copy (lint/type check); es/en complete; keyboard-only
      run of the full purchase flow; reduced motion replaces fades with cuts.
- [ ] **AC-22 — Auth down.** With the Supabase stack stopped, the mall loads only if a session is
      still cached; the fitting room shows "shop unavailable" and Pay is disabled; no client crash.
- [ ] **AC-23 — Cleanup evidence.** Each slice report has `Processes:` (no orphan dev servers,
      Wrangler, or Supabase containers after `pnpm local:down`; `podman ps` empty for the project),
      `Branches:` (slice branch pushed, PR open, merged branches cleaned), and `Worktrees:` (every
      worktree created for a parallel slice removed; `git worktree list` shows only the main checkout).

## 12. Test scenarios

### TS-01 — First purchase end to end

1. `pnpm local:up`; sign up a fresh account through Mailpit; sign in (2000 coins).
2. Plaza → mall portal → walk to a clothing shop → talk → Try on clothes.
3. Preview a top and shoes, add both, checkout, Pay.
4. Expected: coins = 2000 − total; outfit visible in world; reload keeps it; second browser shows it.
5. `pnpm local:down`; `podman ps` shows no project containers.

### TS-02 — Retry and refusal

1. In devtools, replay the `purchase_items` request with the same key → `replayed`, no debit.
2. Build a cart above the balance → Pay disabled; call the RPC directly → `insufficient_funds`.

### TS-03 — Go out

1. Open the fitting room, preview items, press Escape.
2. Expected: preview reverted, cart empty, character at the shop exit anchor.

## 13. Open questions and assumptions

### Open questions (user decisions; each has a default so work is not blocked)

| #    | Question                                                          | Recommended default                                                                                                                                          |
| ---- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| OQ-1 | Barber scope: colors only, or styles too?                         | Hair colors in v1 (no asset risk); hair styles only if CC0 rigid hair meshes pass intake, else a later task.                                                 |
| OQ-2 | Clothing: real garment shapes (hoodie vs tee) or styled variants? | v1 = material variants (colors + small patterns) on the existing top/bottom/shoe meshes, plus rigid accessories. Rigged garments are a separate asset spike. |
| OQ-3 | Currency and prices                                               | Coins only, 150–900 per item; gems unused; no refunds.                                                                                                       |
| OQ-4 | How many shops in v1?                                             | 4 clothing/accessory shops + 1 barber.                                                                                                                       |
| OQ-5 | How many items?                                                   | ~6 per shop, ~30 total.                                                                                                                                      |
| OQ-6 | Fitting room: a dedicated screen or a walkable room?              | Dedicated full-screen studio stage with a fade transition; the world avatar waits at the counter.                                                            |
| OQ-7 | Fictional brand names                                             | Placeholders `Kinetik`, `Stride Lab`, `Atelier Norte`, `Ola Street`, barber `Corte Fino` (examples; user may rename before 40B signage).                     |
| OQ-8 | Do other players see outfits in v1?                               | Yes, as slice 40G (server-verified). If deferred, outfits are visible only to the owner until 40G ships.                                                     |
| OQ-9 | Do free creator colors stay free?                                 | Yes. Shop items layer over the base; unequip returns to the base.                                                                                            |

### Assumptions

- Mixamo-skeleton head/spine bones are stable across `remy` and `kate`, so one attachment offset
  table per preset is enough. If not, accessories need per-preset offsets (small table).
- `CharacterStudio` can host the fitting-room preview without a second always-on WebGL context
  cost; if it cannot, the world canvas pauses rendering (`frameloop="demand"`) while the fitting
  room is open.

### Risks and mitigations

| Risk                                                                    | Mitigation                                                                                                                                                       |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Wallet debit / migration bug** (money lost or duplicated)             | Single SECURITY DEFINER transaction, idempotency key with unique constraint, conditional debit, full SQL matrix (AC-04–08); **Reviewer trigger** on 40A and 40G. |
| **Multi-map refactor regresses the plaza** (globals used everywhere)    | 40B first converts the plaza to a world definition with zero behavior change and its own commit; existing tests must stay green before adding the mall.          |
| **Garment expectations vs tint-only visuals**                           | OQ-2 default stated up front; catalog names describe style/pattern honestly; geometry garments deferred.                                                         |
| **Trademark exposure**                                                  | Original names, no motifs, denylist test, Reviewer signage check.                                                                                                |
| **Big map perf on Low/iGPU and nav-grid cost**                          | Instancing, flat interiors on Low, §5.1 budget measured per tier, 60 × 40 cap.                                                                                   |
| **Asset scarcity for CC0 accessories/hair**                             | Procedural fallbacks (simple primitive caps/glasses) meet v1; asset slice can ship later without blocking others.                                                |
| **Parallel-branch conflicts** (`i18n.ts`, `game-types`, `useGameStore`) | Namespaced i18n keys per slice, rebase on `main` before PR, one owner per shared file per phase (see §15).                                                       |
| **Second WebGL context in fitting room**                                | Pause world rendering while open; measure memory (AC-12).                                                                                                        |

## 14. Documentation impact

- **Documentation required:** yes, per slice, in the same change as the code.
- **Reason:** new schema and economy write path, a second map and protocol messages, new player
  flows, cosmetic rendering, and new assets.
- **Game Codex:** update `docs/game/world.md` (40B mall layout and shops), `docs/game/systems.md`
  (40B–40D shop flow, economy status, fitting room), `docs/game/hud.md` (40C wardrobe tab, 40D
  fitting room), `docs/game/characters.md` (40C cosmetic slots), `docs/game/roadmap.md` (economy
  row).
- **Engineering Manual:** update `docs/technical/persistence.md` (40A tables, RPCs, grant/RLS
  matrix, idempotency; the read-only wallet paragraph names `purchase_items` as the only debit
  path), `docs/technical/testing.md` (40A verify steps), `docs/technical/architecture.md` and
  `docs/technical/networking.md` (40B/40G per-map worlds, room ids, `shop-exit`,
  `outfit-refresh`/`player-outfit`, protocol version), `docs/technical/rendering-performance.md`
  (40B/40C mall budget, measurements, cosmetic rendering rules),
  `docs/technical/assets-licensing.md` (40E every new asset).
- **ADRs:** none — the stack is unchanged; the RPC-only economy write path is recorded in
  `persistence.md` and `AGENTS.md`. Add an ADR only if the user rejects a §13 default in a way that
  changes architecture.
- **Templates/governance:** update `AGENTS.md` "Security and migrations" (40A) to list every
  user-owned table, the catalog read policy, and the RPC-only write rule.
- **Root/project docs:** update `THIRD_PARTY_NOTICES.md` (40E); `README.md` none — no new command.
- **Historical records:** create `docs/tasks/TASK-040.md` and `docs/reviews/TASK-040/<slice>.md`
  evidence per slice; this spec is updated with slice status.
- **Validation:** `pnpm docs:check` (repo-pinned pnpm); manual checks: the commands documented in
  each slice were actually run and match the evidence.

## 15. Slice plan, order, and parallelism

| Slice | Name                                                                    | Depends on                        | Branch                                   | Reviewer trigger |
| ----- | ----------------------------------------------------------------------- | --------------------------------- | ---------------------------------------- | ---------------- |
| 40A   | Shop data: catalog, purchases, equipment, RPCs, RLS                     | —                                 | `feat/shop-data` (in review)             | yes (wallet)     |
| 40B   | Multi-map foundation, mall map, portals, shop NPC + dialog, `shop-exit` | 40A catalog ids (shop ids only)   | `feature/task-040-mall-map` (in review)  | yes (protocol)   |
| 40C   | Cosmetic rendering + wardrobe tab                                       | 40A                               | `feature/task-040-cosmetics` (in review) | no               |
| 40D   | Fitting room, cart, receipt, pay                                        | 40A, 40C (40B for the real entry) | `feature/task-040-fitting-room`          | no               |
| 40E   | Assets intake (accessories, mall props/textures, patterns)              | 40A ids                           | `feature/task-040-assets`                | asset review     |
| 40F   | Barber shop                                                             | 40D (+40E if hair styles)         | `feature/task-040-barber`                | no               |
| 40G   | Multiplayer outfit visibility                                           | 40C, 40B                          | `feature/task-040-outfit-sync`           | yes (auth/token) |

Order:

1. **Phase 0:** 40A alone (smallest shippable; testable with SQL and the verify script).
2. **Phase 1 (parallel, separate worktrees):** 40B, 40C, 40E. Ownership of shared files in this
   phase: 40B owns `game-types`/`validation`/`world.ts`; 40C owns `useGameStore`/`characterTint`;
   all three only append namespaced i18n keys. 40C uses procedural placeholder visuals until 40E
   lands.
3. **Phase 2:** 40D after 40A + 40C merge (a DEV-only entry opens the fitting room for a `shopId`
   until 40B merges; remove it once wired).
4. **Phase 3 (parallel):** 40F and 40G.

Each slice: branch from current `main`, own worktree when run in parallel, remove the worktree
before reporting, PR with Added/Changed/Removed, evidence file under `docs/reviews/TASK-040/`.
