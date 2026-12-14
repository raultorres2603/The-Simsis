# TASK-040 — Shopping Center, Fitting Room, and Cosmetic Purchases

## Status

Slices 40A to 40F (shop data, mall map, cosmetic rendering and wardrobe, fitting room with cart,
receipt and pay, four CC0 accessory GLBs, barber) shipped together in PR #35 (squash `223b5ae`),
which replaced the stacked PRs #29 to #34. An independent review of the merged feature found no
blockers; its medium findings are fixed in the follow-up `fix/task-040-review-findings` (idempotency
key bound to its cart, offline error mapping, ownership refresh after `already_owned`, shop-exit
rate-limit notice). Deploy (migrations first, then game-server and web together) and slice 40G
(cosmetics on remote players and NPCs) remain open.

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

## Slice 40D scope

Branch `feature/task-040-fitting-room`, cut from `feature/task-040-mall-map` with
`feature/task-040-cosmetics` merged in; evidence [`docs/reviews/TASK-040/40D.md`](../reviews/TASK-040/40D.md).

- `apps/web/src/shop/fittingRoom.ts`: pure preview, cart, receipt and Pay logic. One item per slot,
  a cart cap, a total and balance-after receipt, a Pay block reason (empty, signed out, short), and
  one idempotency key per cart signature (a retry after a lost reply cannot charge twice).
- `apps/web/src/ui/shop/FittingRoom.tsx`: full-screen modal studio opened by "Try on clothes". It
  reuses the creator preview stage with the draft equipment, lists the shop's categories and items,
  previews a chosen item, builds the cart and receipt, pays through `purchase_items` with
  `equip=true`, applies the returned receipt to the wallet and wardrobe, and shows the server's
  localized refusal without changing anything. "Go out" and Escape close it and run the existing
  server-validated `shop-exit` teleport; the fades are cut under reduced motion.
- Entry: `enterFittingRoom(shopId)` in `travel.ts` fades to black and opens the room; `leaveShop`
  closes it behind the cover. `useWorldStore` gains `fittingShopId`. The barber's "Try on
  hairstyles" is enabled in slice 40F.
- i18n: es and en keys for the fitting room, cart, receipt, Pay reasons and paid state.
- Tests: `fittingRoom.test.ts` covers catalogue grouping, preview, one-per-slot cart, receipt and
  block reasons, idempotency, receipt application and the refused-purchase case.
- Not in this slice: the barber flow (40F), outfit visibility for other players (40G), and any
  change to the RPC, the catalog, the mall or the cosmetics layer.

## Slice 40E scope

Branch `feature/task-040-assets` (cut from the 40C branch), evidence
[`docs/reviews/TASK-040/40E.md`](../reviews/TASK-040/40E.md).

- Four CC0 accessory GLBs (beanie, bucket hat, sport sunglasses, skate backpack; 135,816 B, cap 6 MB)
  through the registry's `agent-api` route, converted by `scripts/prepare-accessory-glbs.mjs`,
  registered in `assetManifest.ts`, `THIRD_PARTY_NOTICES.md` and `scripts/verify-assets.mjs`.
- `cosmeticVisuals.ts` points those four item ids at the meshes; `accessoryMeshes.ts` loads and
  caches the geometry and `applyCosmetics.ts` uses it in place of the procedural parts once loaded.
- Hair meshes: not done. No CC0 rigid hair mesh passed intake, so the barber hairstyles stay procedural.
- The brand-name denylist test (`shop.test.ts`) still covers every item and label.

## Slice 40F scope

Branch `feature/task-040-barber`, cut from `feature/task-040-fitting-room` (40D) with
`feature/task-040-assets` (40E) merged in; evidence
[`docs/reviews/TASK-040/40F.md`](../reviews/TASK-040/40F.md).

- The clerk dialog no longer disables the barber: "Probar pelo" / "Try hair" opens the same fitting
  room, titled "Peluquería" / "Salon" for that shop. The "coming soon" note and its i18n key are gone.
- `groupBySlot` in `shop/fittingRoom.ts` splits the barber's single "Pelo" category into
  "Color de pelo" / "Peinado" sections in catalog order; the item rows are shared with the clothing
  shops.
- Hair colours and hairstyles use the existing `hairColor` and `hairStyle` equipment slots, so a
  player can preview and buy one of each in the same cart and payment. Hairstyles stay the
  procedural hairpieces from 40C: no CC0 rigid hair mesh passed intake in 40E.
- Tests: `fittingRoom.test.ts` gains the barber catalogue grouping and a colour-plus-style cart and
  preview case.
- Not in this slice: multiplayer outfit visibility (40G), new hair meshes, new catalog items or RPC
  changes.

## Out of scope

- Slice 40G: multiplayer outfit visibility.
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
  `docs/technical/rendering-performance.md`, the spec status and `docs/reviews/TASK-040/40B.md`.
  Slice 40C: `docs/game/hud.md`, `docs/technical/persistence.md`, this record and
  `docs/reviews/TASK-040/40C.md`. Slice 40D: `docs/game/world.md`, `docs/game/hud.md`, this
  record and `docs/reviews/TASK-040/40D.md`.
- Evidence: [`docs/reviews/TASK-040/40A.md`](../reviews/TASK-040/40A.md)
- Reviewer result: 40A approved; 40B approved with follow-ups (done); 40D touches the wallet, so
  Reviewer verifies it independently.
