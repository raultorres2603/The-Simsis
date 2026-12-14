# TASK-040 — Shopping Center, Fitting Room, and Cosmetic Purchases

## Status

Slice 40A (shop data layer) in review: implemented on `feat/shop-data`, all local gates and database
checks pass. Slice 40B (mall map) is PR #30 and slice 40C (cosmetic rendering and wardrobe) is on
`feature/task-040-cosmetics`; slice 40D (fitting room, cart, receipt, pay) is on
`feature/task-040-fitting-room`. Merge, deploy and slices 40D to 40G remain with Lead.

## Goal

Let a signed-in player buy cosmetic items (clothes, accessories, hair colours and hairstyles) with
coins in a mall, wear them, and keep them across sessions. The full plan and slice order are in
[`docs/specs/TASK-040-shopping-center.md`](../specs/TASK-040-shopping-center.md).

## Slice 40A scope (this record)

- Migration `supabase/migrations/20261213000100_shop_catalog_and_purchases.sql`: `shop_items`
  (30 seeded items, 150 to 900 coins), `purchases`, `purchase_lines`, `owned_items`,
  `character_equipment`, RLS and `SELECT`-only grants, and the `SECURITY DEFINER` functions
  `purchase_items` (idempotency key, expected-total guard, conditional wallet debit, ownership,
  optional equip in one transaction) and `set_equipment` (ownership and slot checks).
- `packages/game-config/src/shop.ts`: shared shop ids, slots, catalog and cart limit, with
  `shop.test.ts` guarding drift against the migration seed and a real-brand denylist.
- `shop.*` i18n keys (es and en): shop names, 30 item names and the error messages.
- `apps/web/src/shop/shopApi.ts`: typed RPC wrappers, receipt validation and error-to-i18n mapping.
- `supabase/local/verify.sql` and `scripts/verify-local-supabase.sh`: schema contract and the
  purchase, replay, refusal and equipment behavior matrix.
- `AGENTS.md` "Security and migrations" lists every user-owned table (it omitted `wallets`) and the
  RPC-only economy write rule.

## Slice 40B scope (multi-map foundation, mall, shop dialog)

Branch `feature/task-040-mall-map`, based on `feat/shop-data`. Two commits: first the plaza is
parameterised by world geometry with no behaviour change, then the mall is added.

- `packages/game-config`: `maps.ts` (`MAP_IDS`, `mapIdForRoom`, `roomIdForMap`), `worlds/` (plaza and
  mall `WorldDefinition`, shop table, `resolveShopExit`), world-geometry parameters on `world.ts` and
  `pathfinding.ts`, es and en keys for portals, loading, travel and the shop dialog.
- Protocol v2: `join.entry?`, client message `shop-exit {shopId}`, authoritative self `player-moved`,
  error codes `shop-too-far` and `invalid-shop`; the game server picks the world from the room-id prefix
  and accepts `mall:NNN`.
- Web: world store and runtime map switch through the loading screen with a fade (instant under reduced
  motion), `MallScene` (procedural, no assets), portal gates, per-map NPCs, lighting, camera and
  pathfinding, and the `ShopDialog` (the try-on buttons are disabled until slice 40D).
- Brand names for the five shops: Kinetik, Stride Lab, Atelier Norte, Ola Street and Barbería Marea (all
  invented). Evidence: `docs/reviews/TASK-040/40B.md`.

## Slice 40C scope

Branch `feature/task-040-cosmetics`, evidence [`docs/reviews/TASK-040/40C.md`](../reviews/TASK-040/40C.md).

- `apps/web/src/game/cosmetics/`: `cosmeticVisuals.ts` (item id to look: material colour/pattern
  variants for top, bottom and shoes, hair dyes, rigid procedural accessories for head, face and
  bag, rigid hairpieces) and `applyCosmetics.ts` (the cosmetic layer that runs after the creator
  tint, with cached variant materials, shared geometry and a restore handle).
- `CharacterModel` applies the layer to the local player and to the Avatar studio preview; remote
  players and NPCs get no equipment until slice 40G.
- Store: `ownedItems` and `equipment` in `useGameStore` (not persisted to the local key), loaded
  with the account in `accountPersistence.ts` and cleared on sign-out.
- Wardrobe: `WardrobeTab.tsx` ("Mi armario") in the Avatar panel lists owned items per slot and
  equips or unequips through `set_equipment`. It applies at once and is not part of the creator's
  Save/Discard draft.
- Scope addition: the studio no longer limits the orbit azimuth, so every accessory (bags) can be
  inspected from behind.
- Parts are procedural placeholders; slice 40E swaps in CC0 meshes under the same item ids.

## Out of scope

- Slices 40B to 40G: the mall map, cosmetic rendering, wardrobe, fitting room and cart UI, assets,
  the barber UI and multiplayer outfit visibility (40C added rendering and the wardrobe tab; the
  purchase RPC still has no UI before 40D).
- Gems, real-money purchases, a currency ledger, selling or trading, and rigged garments.
- Hosted deployment of the migration and any push to `main`.

## Decisions

- User decisions that override the plan defaults: the barber sells hair colours and new hairstyles
  (so `hairColor` and `hairStyle` are ordinary equipment slots from the start); clothing v1 is
  material variants on existing meshes plus rigid accessories; v1 is four clothing shops and one
  barber, about 30 items, coins only, 150 to 900 per item, invented brand names only.
- Shop ids use the plan's placeholder names (`kinetik`, `strideLab`, `atelierNorte`, `olaStreet`,
  `barber`). They are invented, and `shop.test.ts` fails on a list of real brand names.
- Beyond the plan's error list the RPCs add `missing_idempotency_key`, `no_character` and
  `invalid_payload`, so a null key, equipping with no saved character, or a malformed payload each
  return a stable code instead of a raw database error.
- `purchase_items` with `p_equip = true` and no `characters` row refuses with `no_character` and
  charges nothing; without `p_equip` an account with no character can still buy.
- `character_equipment` references `characters`, so deleting a character clears what it wore while
  `owned_items` stay with the account.

## Constraints

- No INSERT, UPDATE or DELETE grant or policy on any shop table; `purchase_items` is the only code
  that debits a wallet.
- The seed is the price authority; the client total is only a guard.
- No secrets or key-shaped values in committed files. One local stack, stopped afterwards.

## Dependencies

TASK-028 auth and own-row RLS, TASK-031/032 character persistence, TASK-033 wallet.

## Documentation impact

- Required: yes
- Docs updated: `docs/technical/persistence.md` (tables, RPCs, error codes, grant and RLS matrix,
  idempotency, verification), `docs/technical/testing.md`, `AGENTS.md`, `docs/game/systems.md`,
  `docs/game/roadmap.md`, `supabase/local/README.md`, the spec status, this record and
  `docs/reviews/TASK-040/40A.md`. Slice 40B: `docs/game/world.md`, `docs/game/systems.md`,
  `docs/technical/architecture.md`, `docs/technical/networking.md`,
  `docs/technical/rendering-performance.md`, the spec status and `docs/reviews/TASK-040/40B.md`
- Evidence: [`docs/reviews/TASK-040/40A.md`](../reviews/TASK-040/40A.md)
- Reviewer result: pending (wallet and data migration; Reviewer verifies independently)
