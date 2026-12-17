# TASK-059 — Realistic Character Clothing, Hair and Secondary Motion

## Status

in-review

## Goal

Remy and Kate wear real garments with fabric materials and construction details, can pick a
hairstyle with hair-card motion, and their hair, bag, hood strings and skirt react to movement,
scaled by the graphics presets and adaptive quality. Spec:
[TASK-059 spec](../specs/TASK-059-character-realism.md).

## Scope

- Runtime garment builds skinned to each character's own skeleton for every existing top, bottom and
  shoe item and the default outfit; eight CC0 fabric map sets.
- Hair cards with spring chains; the hairstyle picker in the Avatar panel (5 styles, index 1 keeps
  the preset's own hair); barber cuts as cards.
- Spring bones (hair, ponytail, bag, hood strings) and Verlet skirt cloth with a seated lap drape.
- Per-tier budgets, a secondary-motion scheduler, adaptive lowering only.
- DEV character probe and capture script for evidence.

## Out of scope

Equipped outfits on remote players and NPCs, facial hair (both [TASK-060](TASK-060.md)), jewellery,
watches and dresses (no catalog items), a new shop or economy, protocol, schema or server changes,
photorealistic faces or bodies.

## Constraints

- No new dependency, no physics engine, no change to the network protocol, persistence schema or
  server.
- Remy and Kate keep their identity, proportions and rig.
- Per-tier bounds: average FPS ≤ 10 % lower, p95 ≤ 15 % higher than `main`.

## Dependencies

TASK-003, TASK-040, TASK-046, TASK-049, TASK-057.

## Spec

- `docs/specs/TASK-059-character-realism.md`

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-059-character-realism.md` §14
- Docs updated/verified: `docs/game/characters.md`, `docs/game/README.md`, `docs/game/art-bible.md`,
  `docs/game/hud.md`, `docs/technical/character-animation.md`,
  `docs/technical/rendering-performance.md`, `docs/technical/assets-licensing.md`,
  `docs/technical/testing.md`, this record, the spec, the TASK-060 record.
- Evidence: [`docs/reviews/TASK-059/evidence.md`](../reviews/TASK-059/evidence.md).
- Reviewer result: see Review.

## Implementation

| Area      | Change                                                                                                                       |
| --------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Wardrobe  | New `apps/web/src/game/wardrobe/` (body analysis, garment builder, catalog, fabrics, hair cards, springs, Verlet, scheduler) |
| Character | `CharacterModel.tsx` runs the wardrobe after the tint and before the warm compile; motion steps after the mixer              |
| Cosmetics | `applyCosmetics.ts` wardrobe mode (garment slots skipped, hair dye kept), bag pivot bone; `characterTint.ts` skips wardrobe  |
| Creator   | `AvatarPanel.tsx` hairstyle picker; `palette.ts` labels, 38 selectable options; i18n es and en                               |
| Assets    | 21 fabric WebP maps, manifest entries, notices, `verify-assets.mjs`, `scripts/prepare-character-fabrics.py`                  |
| Tooling   | DEV `?characterProbe=1` (`dev/CharacterProbe.tsx`), `scripts/capture-character.mjs`                                          |

## Review

Fresh-context review (review checklist, separate agent): tests, typecheck, docs check and asset
verification pass; evidence numbers recomputed and match; no personal data in evidence. Fixed from
its findings: a NaN frame time no longer breaks springs or cloth (regression tests added); the
motion scheduler re-registers when the character scene changes (Remy/Kate switch); per-frame
allocations removed from the scheduler, spring list, swing limit and bag-pivot lookup; a broken
`hairStyle` value falls back to Original; doc overclaims corrected (tier captures, linen source,
Ultra benchmark cost, NPC hair change).

## Verification

- See [evidence](../reviews/TASK-059/evidence.md) for screenshots, render statistics, motion
  statistics and the interleaved benchmark.
- `npx pnpm check` passes (format, docs check, lint, typecheck, all tests, build).
- NPC look change: Laura, Marta, Sofía and Diego now show hair cards from their existing presets.
- Not run: the discrete GPU, a phone, a signed-in multiplayer session with real remote players.

## Open questions / blockers

- None.
