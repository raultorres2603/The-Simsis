# Unified avatar customization and wardrobe

## Problem and scope

The avatar panel still separates Creator and My Wardrobe. On open it forces the studio to ignore equipped barber styles and tints, even though the same items are visible in the world. Fix the panel only; do not change the renderer, inventory, database, or equipment API.

## Acceptance

- Opening customization shows character settings, hair, and owned clothing/accessories in one scrollable panel with no Creator/Wardrobe tabs. The appearance Save/Discard footer remains available on desktop and mobile.
- When the Viking Hairstyle is equipped, opening the panel previews the fitted Viking asset and the Hair section lists the item as worn. Owned barber styles and tints appear under Hair, not again under clothes and accessories.
- An equipped barber style or tint overrides only its corresponding base control. Taking it off via the existing wardrobe action restores the draft's base style or tint without clearing the other equipment slot. With no override, the corresponding base control remains editable.
- Equipping/taking off any item still applies the server's returned equipment immediately. Saving or discarding an appearance draft does not revert those equipment changes.

## Verification

- The targeted panel, draft, and wardrobe suites passed (21 tests); `pnpm check` passed format,
  docs, lint, type checks, all 1,161 tests, and build. The initial gate run missed the existing
  mall pathfinding p95 limit (5.30 ms vs 5 ms); the final full gate passed without changes to that test.
- At 1280×900 and 390×844, an isolated Chromium fixture rendered the production panel and actual
  avatar assets with a mock equipment RPC. Opening showed the Viking asset and Worn badge;
  taking it off restored the short base style. Applying dye and re-equipping worked independently,
  and Discard reset the name draft without reverting equipment. Screenshots of hair equipped,
  unequipped, and owned clothing were visually inspected. The header and footer stayed in view,
  with no horizontal scrolling. The local browser and fixture server were stopped after the run.
- Playwright MCP could not initialize because `/opt/google/chrome/chrome` was missing; the fallback
  was the installed Chromium via CDP. This did not test a real signed-in account or live Supabase.
  The rendering pipeline and world scene were unchanged.

## 14. Documentation impact

Update the Avatar panel section of [HUD](../game/hud.md) with the unified layout and the distinction between live equipment and the appearance draft.
