# TASK-041 — Life-Simulator Realism: Shopping Center, Cafés, Wearables and Tiered Graphics

## 1. Title and task ID

- **Title:** TASK-041 — Life-Simulator Realism: Shopping Center, Cafés, Wearables and Tiered Graphics
- **Task ID:** TASK-041
- **Spec path:** `docs/specs/TASK-041-life-sim-realism.md`
- **Status:** implemented on branch `feature/task-041-life-sim-realism`, not merged and not deployed.
- **Inspected state:** 2026-12-14, `main` after TASK-040 (PR #35) plus its review follow-up.
- **Dependencies:** TASK-040 (shop, mall, cosmetics layer), TASK-033 (wallet), TASK-016/017 (materials).
- **Readiness:** the owner's request is the approval for the visual-direction change in section 4.1.

## 2. Context

The TASK-040 mall was one flat room with five counters, a kiosk and two planters. Bags and hats were
boxes, the neighbourhood map always showed the plaza, and the clothes were flat tinted colours. The
owner's brief: The Simsis is a **real-life simulator**, so scenarios, graphics and items should be as
realistic as the player's hardware allows, adapting by graphics tier (realistic on High and Ultra,
stylized and cheap on Low and Medium). The reference for the mall is a real two-storey Barcelona
shopping centre (Gran Via 2): several floors, soft lounge seating, gardens to rest in, and cafés
where a person buys a coffee and sits to drink it.

## 3. Goal

A believable shopping centre (two floors joined by an escalator, lounges, rest gardens, two cafés
where a bought drink is carried and drunk at a table), realistic wearables (modelled bags, hats and
glasses; woven, sheen and leather-grain clothes), a neighbourhood map that follows the player into
the mall, and a graphics system whose tiers trade realism for cost. It is not a photoreal engine,
not a new economy beyond coffee, and not a change to the stack, networking protocol or costs.

## 4. Functional requirements

### 4.1 Realism policy (visual direction)

- Realism is **tier based**. Low is the stylized baseline described by `docs/art-direction.md`.
  Medium adds PBR detail. High and Ultra aim for believable, physically based surfaces.
- `GraphicsConfig` gains `materialQuality` (`basic`, `standard`, `physical`) and `detail`
  (`low`, `medium`, `high`, `ultra`); scenes and cosmetics read them. Nothing renders realism that
  the Low tier cannot fall back from.
- `docs/art-direction.md` receives a tier-based realism addendum (reported to the owner).

### 4.2 Maps

- `MAP_IDS` = `plaza`, `mall` (ground floor), `mall1` (first floor). Room ids `mall:NNN`,
  `mall1:NNN`; the server derives the world from the prefix.
- Both floors share one 72 × 40 footprint (`mallLayout.ts`) so the escalators align.
- Ground floor: five clothing shops, Café Mercat (west wing), a garden atrium, two sofa lounges, a
  rest garden and the escalator hall. First floor: Café Terraza, five display-only storefronts,
  lounges around the open atrium, the roof garden "Jardín Mirador" and the escalator back down.
- The escalator and the exit gate are portals; travel is a reconnect with the shared fade.

### 4.3 Furniture and seating

- Seats come from one shared catalog (`seating.ts`): `sofa`, `softBench`, `armchair`, `chair`,
  `gardenBench`. The same specs drive the scene, the colliders and the interactables, so what you
  see is what you can sit on. The server only accepts a seat on the map that owns it.
- Non-seat props are `WorldFixture` entries (`fixtures.ts`): café tables, coffee tables, planters,
  garden beds, the atrium void, display units, the escalator, café counters and rugs.

### 4.4 Cafés and drinks

- Two cafés (`mercat`, `terraza`) sell eight drinks (35 to 75 coins). The click on a café counter
  walks the player to it and opens a menu dialog.
- Paying calls the `order_drink` RPC (idempotency key per attempt, expected-price guard). The
  receipt updates the wallet. The drink is then held in the avatar's hand for three minutes
  (`DRINK_HOLD_MS`) and the avatar can sit at a terrace table with it. The held cup is client-side
  presentation only; it grants nothing.

### 4.5 Wearables

- Six accessories are modelled in body metres (`accessoryModels.ts`): gym sack, crossbody bag,
  leather satchel, sport cap, felt hat and round glasses. They have straps over the shoulders,
  stitching, buckles, hardware and tier-dependent detail. The four CC0 GLB accessories from
  TASK-040 keep their meshes and ids.
- Clothes gain a woven normal map and a smoothed pattern on Medium and above, and fabric sheen
  (shoes: clearcoat) on High and Ultra. Low keeps the TASK-040 look.
- Attachment is bone-anchored through the existing `captureAttachmentFrames` frame, so every
  animation keeps the item on the body.

### 4.6 Neighbourhood map

- The map panel shows the floor plan of the map the player is on (`mapPlan.ts`, `MallPlan.tsx`) with
  a "you are here" marker that follows the player and a floor label; the plaza keeps its drawing.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.** Only existing three.js addons are used. No new asset
  files; everything new is procedural geometry and procedural textures.
- **Performance.** Static mall geometry is merged by material slot and instanced per kind. Detail
  levels cap triangles per tier (asserted in tests). No per-frame React state.
- **Determinism.** Procedural textures use a seeded hash; geometry is a pure function of
  (kind, detail).
- **Accessibility.** Reduced motion keeps the instant travel fade. The map marker has a text label.
- **i18n.** Every new string is a `MessageKey` in es and en (cafés, drinks, map labels, portals).
- **Security.** `order_drink` is `SECURITY DEFINER`, `search_path = ''`, SELECT-only grants; the
  browser cannot write wallets or receipts. See section 9.
- **Reviewability.** Sections 11 and 12 list commands; the geometry and layout have unit tests.

## 6. Out of scope

- Cosmetics on remote players and NPCs (TASK-040 slice 40G).
- Any change to protocol version or the message set.
- Photographic assets, new GLBs, new dependencies, ray tracing or custom shaders.
- Hosted deployment of the migration (DevOps, owner approval).
- Rigged or cloth-simulated garments, hair meshes.

## 7. Affected modules and files

### New files

| Path                                                                                           | Purpose                                                                                      |
| ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `packages/game-config/src/{cafe.ts,worlds/{mall1,mallLayout,seating,fixtures}.ts}`             | Café catalog, first floor, shared layout, seating and fixture catalogs                       |
| `apps/web/src/game/scene/mall/*`                                                               | Procedural mall: geometry kit, furniture, fixtures, shops, textures, materials, shell, signs |
| `apps/web/src/game/cosmetics/{accessoryGeometry,accessoryModels,surfaceMaps,heldDrinkMesh}.ts` | Modelled accessories, cloth maps, held cup                                                   |
| `apps/web/src/shop/cafeApi.ts`, `apps/web/src/ui/cafe/CafeDialog.tsx`                          | Café RPC wrapper and dialog                                                                  |
| `apps/web/src/ui/illustrations/{mapPlan.ts,MallPlan.tsx}`                                      | Map-aware neighbourhood plan                                                                 |
| `apps/web/src/game/world/heldDrink.ts`                                                         | Held-drink state                                                                             |
| `supabase/migrations/20261215000100_cafe_drinks.sql`                                           | Menu, receipts, `order_drink`                                                                |

### Modified files

| Path                                                                                                                                              | Change                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `packages/game-config/src/{maps,interactables,i18n,index}.ts`, `worlds/{mall,types,index,plaza}.ts`                                               | Maps, seat catalog, strings, world definition               |
| `apps/game-server/src/{index.ts,rooms/PlazaRoom.ts}`                                                                                              | Accept `mall1` rooms; seats validated against their own map |
| `apps/web/src/game/settings/GraphicsConfig.ts`                                                                                                    | `materialQuality`, `detail`                                 |
| `apps/web/src/game/cosmetics/{applyCosmetics,cosmeticVisuals}.ts`, `scene/CharacterModel.tsx`                                                     | Modelled accessories and tiered cloth materials             |
| `apps/web/src/game/scene/{Lighting,Characters,WorldScene}.tsx`, `maps/*`, `net/roomClient.ts`, `state/useWorldStore.ts`, `ui/panels/MapPanel.tsx` | Indoor lighting, map registry, map panel                    |
| `supabase/local/verify.sql`                                                                                                                       | Café checks                                                 |

### Explicitly untouched

| Path / area                                             | Reason                                               |
| ------------------------------------------------------- | ---------------------------------------------------- |
| `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`                | Canonical handbook; owner decides whether it changes |
| `docs/reference/**`                                     | Protected art reference                              |
| Wire protocol and `PROTOCOL_VERSION`                    | No new messages                                      |
| The four CC0 GLB accessories, mini-backpack, sunglasses | Keep their approved meshes                           |

## 8. Data and API contracts

- Database: `cafe_drinks` (reference), `drink_orders` (own-row receipts), RPC
  `order_drink(p_cafe_id, p_drink_id, p_expected_price, p_idempotency_key)`; error codes in
  `docs/technical/persistence.md`.
- Shared config: `CAFE_IDS`, `DRINKS` (display prices; `cafe.test.ts` fails when the migration seed
  differs), `MapId` now includes `mall1`.
- Network: unchanged protocol; `join.entry` accepts the new escalator entries.

## 9. Security considerations

- `order_drink` is the second code path that debits `public.wallets` (after `purchase_items`). It uses
  a conditional `update ... where coins >= price`, an idempotency key unique per user, and a price
  guard; refusals roll back the receipt.
- The client never supplies a price that is trusted; the held cup and its timer are presentation.
- No secrets in files. No key-shaped values in tests.
- **Independent review is required** (payments). Status: see the task record.

## 10. Free-tier and deployment impact

| Area            | Task use                       | Free-tier / deployment impact          | Guardrail                        |
| --------------- | ------------------------------ | -------------------------------------- | -------------------------------- |
| Supabase        | Two small tables, one RPC      | Negligible rows; one RPC per coffee    | Migration applied by DevOps only |
| Durable Objects | One more map prefix            | Same rooms per player; no new messages | Idle rooms hibernate             |
| Web bundle      | Procedural code, no new assets | Code only; no new payload              | `verify-assets` unchanged        |

## 11. Acceptance criteria (testable)

- [x] **AC-01 — Maps.** `mall` and `mall1` resolve from room ids, have bounds, entries, portals and a
      walkable path from every entry to every shop counter, café counter and seat approach.
- [x] **AC-02 — Seating.** Every seat has a collider, an approach and a sit pose; the server rejects
      a seat id from another map.
- [x] **AC-03 — Café.** The café catalog matches the migration seed; the dialog orders through the RPC.
- [x] **AC-04 — Wearables.** Each model stays inside its body envelope, has more triangles on higher
      detail, and finite attributes; clothes materials gain normal maps and sheen by tier.
- [x] **AC-05 — Tiers.** `GraphicsConfig` exposes `materialQuality` and `detail`, monotonic per tier.
- [x] **AC-06 — Map.** The plan shown follows `mapId`; the marker is inside the plan.
- [x] **AC-07 — Docs.** `pnpm docs:check` passes.
- [ ] **AC-08 — FPS.** Per-tier frame-time evidence on target hardware (not collected in this change).
- [ ] **AC-09 — Independent review** of `order_drink` and the migration.
- [x] **AC-10 — Local Supabase verify.** The `verify.sql` café block passed on the migration-container
      (shim) path on 2026-12-14 (`podman compose run --rm migrate`, "Café verification passed."). The
      Supabase CLI stack and `verify-local-supabase.sh` HTTP checks were not run for the café.

## 12. Test scenarios

### TS-01 — Buy a coffee

1. Sign in, walk to the mall, click the Café Mercat counter.
2. Pick a drink and pay. Expected: wallet drops by the price, the cup appears in hand, a terrace chair
   can be sat in with the cup.

### TS-02 — Upstairs and the map

1. Ride the escalator. Expected: the neighbourhood map shows the first-floor plan and the marker.

### TS-03 — Tiers

1. Switch Settings from Low to Ultra with a bag and a felt hat worn. Expected: Low is flat and cheap,
   Ultra shows stitching, grain, sheen and clearcoat.

## 13. Open questions and assumptions

### Open questions

None blocking.

### Assumptions

- A real shopping centre layout is a reference for feel, not for copying; names are invented.
- Browsers with software WebGL still render Low and Medium at an acceptable rate.

### Risks and mitigations

| Risk                                | Mitigation                                                               |
| ----------------------------------- | ------------------------------------------------------------------------ |
| Ultra frame time on integrated GPUs | Tiered detail; `detail` and `materialQuality` default down on Low/Medium |
| Wearables mis-fit on a custom rig   | Bone-anchored frames; fallback to the box parts                          |
| Wallet debit bug in `order_drink`   | Conditional update, own-row receipts, local verify, independent review   |

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** the product direction becomes "realistic life simulator"; maps, graphics tiers, a new
  RPC and new items change behaviour that the codex and manual describe.
- **Game Codex:** `docs/game/vision.md`, `world.md`, `systems.md`, `art-bible.md`, `roadmap.md`, `hud.md` — update
- **Engineering Manual:** `docs/technical/rendering-performance.md`, `assets-licensing.md`, `testing.md`, `persistence.md`, `networking.md` — update
- **ADRs:** none — no stack, cost or security-model change
- **Templates/governance:** `AGENTS.md` project purpose — update; `docs/art-direction.md` tier addendum — update (owner request)
- **Root/project docs:** `README.md` — update
- **Historical records:** `docs/tasks/TASK-041.md` — create
- **Validation:** `pnpm docs:check`; manual check that `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md` is unchanged
