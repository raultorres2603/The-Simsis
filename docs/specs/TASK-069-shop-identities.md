# TASK-069 — A distinct identity for each ground-floor shop

## 1. Title and task ID

- **Title:** TASK-069 — A distinct identity for each ground-floor shop
- **Task ID:** TASK-069
- **Spec path:** `docs/specs/TASK-069-shop-identities.md`
- **Status:** implemented on branch `feature/shop-identities`, not merged, not deployed.
- **Dependencies:** TASK-040 (shopping center), TASK-041 (realism ladder), TASK-044 (shop floors).

## 2. Context

The five ground-floor shops (Kinetik, Stride Lab, Atelier Norte, Ola Street, Barbería Marea) were one
fit-out repeated: the same oak floor, the same three shelf bays, two side rails and two plinths, the same
cloth colours and no drawn counter. The project owner asked for each shop to have its own touch: a different
layout and different colours.

## 3. Goal

Every shop reads as its own place from the concourse and from inside, with a different floor plan, colour
story, floor, back wall and lighting, without changing how any shop is used.

## 4. Requirements

1. **Floor plans are shared data.** `packages/game-config/src/worlds/shopLayouts.ts` lists the pieces of each
   shop (counter, rails, tables, plinths, benches, cabins, chairs, gondolas, basin, pole, ramp, crates) with
   footprint and facing. The mall colliders (client and server) and the rendered fit-out derive from it, so a
   piece that is drawn blocks.
2. **Unchanged contracts.** Counter anchor, clerk position, approach point, exit anchor, interaction radius,
   click radius and the shop dialog do not change. The entrance lane (x ±1.2, z −14.9 to −12) and the clerk
   spot stay clear in every plan, and the doorway reaches the approach point.
3. **Five different plans.** Counter widths differ pairwise (2.2, 1.5, 1.8, 2.0 and 1.1 half widths) and so does
   the multiset of piece kinds.
4. **Colour story per shop** (`apps/web/src/game/scene/mall/shopPalette.ts`): back wall paint, trim, frame,
   accent, upholstery, four cloth colours and the sign background. A shop renders with tinted copies of nine
   material slots (`shopMaterials.ts`) that share the mall's textures and programs; they are freed with the
   shop and never touch the shared materials.
5. **Floor per shop:** rubber with lane lines (Kinetik), white resin with a blue runway (Stride Lab), the
   original oak with a woven runner (Atelier Norte), concrete with colour blocks (Ola Street) and a black and
   white chequer (Barbería Marea). Overlays are flat colour at every tier.
6. **Back wall and lighting per shop:** painted wall with wainscot; sport orange lines, backlit shoe wall,
   tailor mirror and pictures, deck row and neon bolt, lit barber mirrors; track lights, LED panels, brass
   pendants, bare bulbs and globe pendants.
7. **Storefront:** the lit header line and the door-frame tubes use the shop's accent; the sign background and
   accent come from the same palette. The warm header line is removed from the shared shell.
8. **Tiers:** Low keeps every piece and colour on flat Lambert materials; Medium and up keep the mall's PBR
   look. No new asset, dependency, texture file or i18n copy. Brand names stay invented; signs are proper
   nouns.
9. `PartBuilder.group` models a piece around its own origin and facing and places it with one transform.

## 5. Verification

- `shopLayouts.test.ts`: unit bounds, no overlaps, entrance lane and clerk spot, one main counter on the
  anchor, distinct plans, collider parity, doorway reachability and body fit at the approach point.
- `shopIdentity.test.ts`: distinct palettes, distinct deterministic fit-outs at all four detail levels, tinted
  slots only, shared materials untouched and flat floor overlays on all three material qualities.
- Existing `worlds.test.ts`, `mallPathing.test.ts` and `mallGeometry.test.ts` (unit footprint) still pass.
- `pnpm check`, `pnpm docs:check`, `node scripts/verify-assets.mjs`.
- Visual: the mall probe (`?mallProbe=1&map=mall`) at desktop and mobile viewports on Low, High and Ultra, per
  shop, top and isometric views.
- FPS: matched before/after on the mall map (see the task record).

## 6. Limits

- Only the five ground-floor shops. The first-floor storefronts and the window shops keep their look.
- The party walls between units stay undrawn (as before) so the isometric camera can see in.
- The shop floor overlays do not receive Ultra's planar reflection.

## 7. Affected modules and files

- `packages/game-config/src/worlds/shopLayouts.ts` (+ test), `mall.ts`, `index.ts`.
- `apps/web/src/game/scene/mall/shopGeometry.ts`, `shopMaterials.ts`, `shopPalette.ts`,
  `MallFurnishing.tsx`, `MallShell.tsx`, `MallSigns.tsx`, `geometryKit.ts` (+ tests).

## 8. Data and API contracts

No network, database or protocol change. The server colliders change because the plans do: the shop pieces
are new rectangles in `MALL_WORLD.geometry.colliders`; the old `counter-`, `plinth-` and `rack-` labels become
`shop-<id>-<piece>`. `SHOP_PLINTH_OFFSET_X` and `SHOP_PLINTH_Z` are removed from game-config.

## 9. Security considerations

None. Movement stays validated by the Durable Object against the same collider list.

## 10. Free-tier and deployment impact

None.

## 11. Acceptance criteria

- [x] Each shop has a different floor plan, palette, floor, back wall and lighting.
- [x] The doorway, approach point, exit and clerk spot are unchanged and reachable.
- [x] Colliders come from the same plans that are drawn.
- [x] Low, Medium, High and Ultra build every shop.
- [x] No new dependency, asset or copy.

## 12. Test scenarios

See section 5. Visual inspection covered top and isometric views of each shop and the street-level storefront.

## 13. Open questions and assumptions

No blocking questions. Assumed: the owner wanted visible identity (layout and colour) rather than new
interaction, so shops keep the same catalogue, clerks and dialog. Party walls were left undrawn on purpose.

## 14. Documentation impact

- **Documentation required:** yes — player-visible shop layouts, colours and a new shared plan module.
- **Game Codex:** update `docs/game/world.md` and `docs/game/art-bible.md`.
- **Engineering Manual:** update `docs/technical/rendering-performance.md` and `docs/technical/testing.md`.
- **ADRs:** none — no stack, cost or security-model change.
- **Templates/governance:** none.
- **Historical records:** `docs/tasks/TASK-069.md` and this spec.
- **Validation:** `npx pnpm docs:check`.
