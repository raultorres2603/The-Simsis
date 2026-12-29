# 09 — Roadmap

> **Status:** living
> **Owner:** product
> **Last reviewed:** 2026-12-14
> **Source of truth:** `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/tasks/TASK-003.md`
> **Related spec:** `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-009-interaction-system.md`, `docs/specs/TASK-010-smooth-object-animations.md`, `docs/specs/TASK-011-remote-emotes-and-action-motion.md`, `docs/specs/TASK-019-glb-foliage-props.md`, `docs/specs/TASK-041-life-sim-realism.md`
> **Related code:** `apps/web/src/game/scene/PlazaScene.tsx`, `apps/web/src/game/scene/Characters.tsx`, `apps/web/src/game/interactions/actionExecutor.ts`, `apps/game-server/src/rooms/PlazaRoom.ts`, `apps/web/src/game/scene/GLBFoliage.tsx`, `apps/web/src/game/scene/GLBProps.tsx`

> **Player question:** What is shipped, what is next, and what is not promised?

> **In this build:** TASK-001 is approved. TASK-003 Phases 3.1–3.5 approved. TASK-004 approved.
> TASK-005 approved: tier retune, graphics-adapter preference, renderer detection, benchmark harness.
> TASK-006 approved: networked Wave emote with 2s server-authoritative cooldown.
> TASK-007 approved: click-to-move (default) + double-click to run (a jog since TASK-090), WASD toggle, persisted preference.
> TASK-008 approved: A* pathfinding on a 54×54 grid, client-side follower with re-pathing.
> TASK-009 approved: interaction menu, sit/stand/talk animations, prop collision, seated-player
> collision, and chat speech bubbles.
> TASK-010 approved: smooth eased sit/stand transitions with no teleport and no bench intersection.
> TASK-011 approved: remote Wave/Talk rendering freshness, contact-based sit/stand motion, and
> declarative anchored action/interactable profiles.
> TASK-016/017 approved: photographic PBR surfaces and prop fidelity. TASK-018 approved: asset-source
> registry and the 3DAssets.dev read-only route. TASK-019 is implemented: seven validated CC0 GLBs
> now provide the realistic near-LOD trees, bushes, lamps, flower beds, swing set, and seesaw, with
> procedural fallbacks and a procedural-only Low tier. TASK-021 (ground/roads) and TASK-022
> (buildings/re-layout) are later visual phases, not completed here.

## Where the build stands

| Area                        | Current state                                                                                                                                                                                                                                                                                                                   | Evidence                                                                                                                                                                                                                                                                                     |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Foundation and plaza        | Approved. Local Podman stack, HUD, shared room, tests, and gates were green at review.                                                                                                                                                                                                                                          | [TASK-001 record](../tasks/TASK-001.md), [round-2 review](../reviews/TASK-001-review-round-2.md)                                                                                                                                                                                             |
| Asset pipeline              | Phase 3.1 approved; TASK-019 shipped seven CC0 GLB foliage/park models and TASK-024 retires the paddock model in favour of the olive/fig trunk models with a composite leaf-card canopy, leaving **76 files / 16,750,970 bytes** with the TASK-016 CC0 texture set, the TASK-017 prop surfaces, and the Wave/interaction clips. | [TASK-003 Phase 3.1 review](../reviews/TASK-003/phase-3.1-review.md), [TASK-016 evidence](../reviews/TASK-016/evidence.md), [TASK-017 evidence](../reviews/TASK-017/evidence.md), [TASK-019 evidence](../reviews/TASK-019/evidence.md), [TASK-024 evidence](../reviews/TASK-024/evidence.md) |
| Foliage pipeline            | TASK-023 (intake tooling, probe, and pre-screen; `BLOCKED` twice on candidate selection) and TASK-024 (hybrid foliage: olive/fig trunk GLBs with a composite leaf-card canopy, paddock retired) land as one grouped pull request. The close-up gate, drills, and lifecycle evidence are in the TASK-024 evidence and review.    | [TASK-023 record](../tasks/TASK-023.md), [TASK-024 record](../tasks/TASK-024.md), [TASK-024 evidence](../reviews/TASK-024/evidence.md), [TASK-024 review](../reviews/TASK-024/review.md)                                                                                                     |
| Mixamo characters           | Superseded by the MakeHuman bodies of TASK-062; the clips still ship. Was: Remy/Kate, separate idle/walk/run, and shared sit/stand/talk clips; raw FBX excluded from Git and containers.                                                                                                                                        | [Character-selection evidence](../reviews/TASK-003/character-selection-evidence.md)                                                                                                                                                                                                          |
| Scene rebuild               | Implemented. PBR grass/pavement, 1K HDRI, tiered lighting/shadows, benches, flowers, 160 grass tufts.                                                                                                                                                                                                                           | [Phase 3.2 evidence](../reviews/TASK-003/phase-3.2-evidence.md)                                                                                                                                                                                                                              |
| Graphics settings           | Implemented. Low/Medium/High/Ultra config, persisted setting, Settings block, post-processing.                                                                                                                                                                                                                                  | [Phase 3.4 evidence](../reviews/TASK-003/phase-3.4-evidence.md)                                                                                                                                                                                                                              |
| Performance work            | Implemented. Tier LOD/count caps, nearest-first selection, dev-only FPS overlay.                                                                                                                                                                                                                                                | [Phase 3.5 evidence](../reviews/TASK-003/phase-3.5-evidence.md)                                                                                                                                                                                                                              |
| Performance optimization    | Approved. Tier retune, adapter preference, renderer detection, benchmark harness. Measured 2026-12-07: Intel Low passes, Medium meets the 30 fps average but not p95, High/Ultra are below 30, RTX averages 60 fps but misses p95.                                                                                              | [TASK-005 evidence](../reviews/TASK-005/evidence.md)                                                                                                                                                                                                                                         |
| Networked Wave emote        | Approved. Additive protocol extension, server cooldown, HUD button, animation override.                                                                                                                                                                                                                                         | [TASK-006 evidence](../reviews/TASK-006/evidence.md)                                                                                                                                                                                                                                         |
| Click-to-move + run         | Approved. Default click-to-move, double-click run, WASD toggle, persisted preference.                                                                                                                                                                                                                                           | [TASK-007 task record](../tasks/TASK-007.md)                                                                                                                                                                                                                                                 |
| Pathfinding (A*)            | Approved. 54×54 grid, octile heuristic, client follower with re-pathing, debug overlay behind ?debugPath.                                                                                                                                                                                                                       | [TASK-008 task record](../tasks/TASK-008.md)                                                                                                                                                                                                                                                 |
| Interaction system          | Approved. Radial bench menu, sit/stand/talk, prop collision, seated-player collision, speech bubbles.                                                                                                                                                                                                                           | [TASK-009 evidence](../reviews/TASK-009/evidence.md)                                                                                                                                                                                                                                         |
| Smooth transitions          | Approved. Eased sit/stand position interpolation, queued stand movement, seated pose fix.                                                                                                                                                                                                                                       | [TASK-010 evidence](../reviews/TASK-010/evidence.md)                                                                                                                                                                                                                                         |
| Remote emotes and motion    | Approved. Fresh remote Wave/Talk rendering, contact-based settle (0.35 m travel), measured collider with seated leg blocking, declarative profiles.                                                                                                                                                                             | [TASK-011 evidence](../reviews/TASK-011/evidence.md)                                                                                                                                                                                                                                         |
| Accounts and persistence    | Implemented locally. Signed-in name, locale, and appearance persist in `profiles` and `characters`; first sign-in migrates guest values.                                                                                                                                                                                        | [TASK-031 task record](../tasks/TASK-031.md)                                                                                                                                                                                                                                                 |
| Character creator           | Implemented locally. Split window with the real 3D character in a light/dark studio, draft-isolated live preview, grouped controls, and Save/Discard; Save uses the account persistence path.                                                                                                                                   | [TASK-032 task record](../tasks/TASK-032.md)                                                                                                                                                                                                                                                 |
| Economy and jobs            | Playable. Money is in euros; shops, barber and cafés spend it and jobs pay a salary every 72 hours, all server-side (TASK-071). Missions are still fixtures. Everyone rents a flat (TASK-073) and can furnish it (TASK-076) and alter it (TASK-077); homes cannot be bought yet.                                                | [TASK-071 task record](../tasks/TASK-071.md), [04 — Systems](systems.md)                                                                                                                                                                                                                     |
| Shopping center and realism | Implemented locally (TASK-041, branch `feature/task-041-life-sim-realism`, not merged). Two-floor mall with cafés, lounges and gardens, modelled accessories, tier-based materials and a map that follows the player. Frame rate per tier is not yet measured.                                                                  | [TASK-041 spec](../specs/TASK-041-life-sim-realism.md)                                                                                                                                                                                                                                       |
| Deployment                  | Not deployed. A published release will deploy it; the accounts of the providers are still to be set up.                                                                                                                                                                                                                         | [Deployment reference](../technical/deployment.md)                                                                                                                                                                                                                                           |
| Documentation system        | Approved. TASK-004 delivered the codex, manual, ADRs, templates, and validator.                                                                                                                                                                                                                                                 | [TASK-004 record](../tasks/TASK-004.md)                                                                                                                                                                                                                                                      |

TASK-004 is process work, not a gameplay season. It is listed here because it gates the next feature
phases: new specs must name their documentation impact and keep the codex and manual current.

## Season and phase map

The project uses two related maps. The **handbook phases** describe the long-term product sequence.
The **TASK-003 phases** describe the visual upgrade work. They are not the same numbering, so a phase
number should always name its source.

| Planning label                      | Scope                                                                                                              | Status                        |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| Current build                       | TASK-001 foundation plus TASK-003 Phases 3.1–3.5 and the Remy/Kate extension.                                      | Implemented locally; approved |
| TASK-003 Phase 3.1                  | CC0 asset pipeline, loaders, manifest, attribution, verifier, dev probe.                                           | Approved                      |
| TASK-003 Phase 3.2                  | PBR ground, buildings, props, vegetation, HDRI lighting, flower beds.                                              | Implemented; approved         |
| TASK-003 Phase 3.3                  | Remy/Kate presets, validated appearance extension, animation, tinting, NPC/remote integration, LOD, fallback.      | Implemented; approved         |
| TASK-003 Phase 3.4                  | Post-processing, Low/Medium/High/Ultra graphics settings, persistence, dynamic switching.                          | Implemented; approved         |
| TASK-003 Phase 3.5                  | Tier LOD/count caps, nearest-first selection, dev FPS counter, production exclusion.                               | Implemented; approved         |
| TASK-005 — Performance              | Tier retune, adapter preference, renderer detection, benchmark harness, measured evidence.                         | Approved                      |
| TASK-006 — Wave emote               | Networked Wave emote, 2s cooldown, HUD button, animation override.                                                 | Approved                      |
| TASK-007 — Click-to-move            | Default click-to-move, double-click run (5.8 units/s), WASD toggle, persisted preference.                          | Approved                      |
| TASK-008 — Pathfinding              | 54×54 A* grid, octile heuristic, client follower, re-path on pushback/deviation, debug overlay.                    | Approved                      |
| TASK-009 — Interaction system       | Radial bench menu, sit/stand network actions, talk overlays, prop collision, seated collision, speech bubbles.     | Approved                      |
| TASK-010 — Smooth transitions       | Eased sit/stand interpolation, queued stand-up movement, seated pose fix, remote parity.                           | Approved                      |
| TASK-011 — Remote emotes and motion | Fresh remote Wave/Talk rendering, contact-based sit/stand windows, accurate collider, declarative anchor profiles. | Approved                      |
| TASK-032 — Character creator        | Split creator window, 3D studio preview with light/dark stage, draft isolation, grouped controls, Save/Discard.    | Implemented; awaiting review  |
| TASK-019 — GLB foliage and props    | Seven CC0 GLB hero/conditional models, near-LOD partition, staged fallbacks, Low zero-GLB contract.                | Implemented; awaiting review  |
| Future season — handbook Phase 4    | Supabase accounts, profile, character persistence, JWT validation, RLS.                                            | Implemented locally           |
| Future season — handbook Phase 5    | Public/private rooms, travel, reconnection, presence, chat, server-authoritative checks.                           | Partly scaffolded             |
| Future season — handbook Phase 6    | Home instances, invitations, permissions, furniture placement and persistence.                                     | Not implemented               |
| Future season — handbook Phase 7    | Inventory, currency ledger, shop, clothing/accessories, missions/rewards, activities.                              | Not implemented               |
| Future season — handbook Phase 8    | Deployment, multi-browser testing, load tests, monitoring, free-tier rechecks.                                     | Not implemented               |

The handbook is the canonical description of Phases 4–8. This table is a navigation aid, not a new
commitment or a reordering of that roadmap.

## Current review and next steps

TASK-003 Phases 3.1–3.5 are approved. TASK-005 through TASK-010 are all approved by independent
review. The branch `animations-characters` contains:

- Graphics tier retune and adapter preference (TASK-005)
- Networked Wave emote with 2s server-authoritative cooldown (TASK-006)
- Click-to-move with double-click to run, WASD toggle, persisted preference (TASK-007)
- A* pathfinding on a 54×54 grid with client-side follower (TASK-008)
- Radial interaction menu, sit/stand network actions, talk overlays, prop collision, seated-player
  collision, and speech bubbles (TASK-009)
- Smooth eased sit/stand transitions with queued movement and no teleportation (TASK-010)
- Remote Wave/Talk rendering freshness, contact-based sit/stand windows, accurate character
  collider, and declarative anchored action profiles (TASK-011)

TASK-011 user decisions (2026-12-07):

1. **Bench-2 seat 2** — the flower bed will be **moved** so all three seats are usable again. Tracked as
   a follow-up visual/geometry change; until then bench-2 seat 2 fails with a typed error.
2. **Walking collider depth** — the measured shin plane (0.09) is **approved** as-is; a slightly wider
   Box3-based torso plane was rejected because it re-opens the gap between the character and furniture.

The batch branch `animations-characters` (TASK-003–TASK-011) is open as pull request
[#1](https://github.com/raultorres2603/The-Simsis/pull/1) against `main` for final human review and
merge. TASK-012 and TASK-013 start on their own branches cut from `main` after that merge.

Next steps:

1. **Manual browser verification.** Two-tab Wave emote broadcast, click-to-move pathfinding, bench
   actions on desktop/mobile viewports, speech bubbles, and GPU adapter selection on reference
   hardware.
2. **Follow-ups from Phase 3.1.** Keep the recorded cache-disposal and provenance notes tracked.
3. **Branch merge.** Merge `animations-characters` into the main branch after manual verification.

Extra character content, additional emotes, and water animations are not part of this batch. They
require new approved scopes.

> **Next season:** The Chromium benchmark harness (`scripts/benchmark-fps.mjs`) now runs on the
> reference hardware and the measured Intel iGPU / NVIDIA RTX matrices are recorded in
> [TASK-005 evidence](../reviews/TASK-005/evidence.md). Intel Low, the Intel Medium average, and the
> RTX average meet their targets; the Intel Medium and RTX p95 tails do not. Frame-rate claims apply
> only to the renderer strings in that evidence; do not extrapolate them to unmeasured GPUs.

## Character content and animations

The live runtime ships Idle, Walk, Run, Wave, SitDown, Sitting, StandUp, Talking, and
SittingTalking for Remy and Kate. The remaining Mixamo inventory is planning input, not delivered
gameplay:

| Priority  | Animation need                     | Status                                  |
| --------- | ---------------------------------- | --------------------------------------- |
| Delivered | Idle, Walk, Run                    | Live on the player, NPCs, and remotes   |
| Delivered | Waving (networked Wave emote)      | Player and remote guests; 2 s cooldown  |
| Delivered | Sitting Down, Sitting, Standing Up | Bench action and stand-up flow          |
| Delivered | Talking; seated talking            | Chat-triggered three-second overlays    |
| Deferred  | Idle variants; cheer, clap, dance  | Catalog placeholders, no clips yet      |
| Deferred  | Swimming                           | Deferred until water interaction exists |

Additional hairstyles, outfits, faces, body types, accessories, and NPC schedules are also future
content. They are not part of the approved character-selection scope.

## Neighbourhoods and homes

Owner-approved direction (2026-12-22). Each phase is its own task and pull request, in this order:

| Phase | Scope                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Status                                           |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| 1     | Euro economy, jobs and monthly pay ([TASK-071](../specs/TASK-071-euro-economy-and-jobs.md)); promotions cost gems ([TASK-072](../specs/TASK-072-gem-promotions.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Done; TASK-072 not merged                        |
| 2     | Apartment buildings with up to five players, a 65 m² rented starter flat at a fixed address, rent ([TASK-073](../specs/TASK-073-starter-flats-and-rent.md)); doors and the view of the inner walls ([TASK-074](../specs/TASK-074-wall-view.md)).                                                                                                                                                                                                                                                                                                                                                                                            | Implemented, not merged                          |
| 3     | Interior editor, in four deliveries: furniture and appliances with a grid and a ticket ([TASK-076](../specs/TASK-076-home-editor.md)); then walls, paint and floors ([TASK-077](../specs/TASK-077-walls-and-finishes.md)), and the street, the neighbours and the courtyard around the flat ([TASK-078](../specs/TASK-078-flat-surroundings.md)); then delivery by workers ([TASK-082](../specs/TASK-082-home-delivery.md)); then assembly piece by piece and the rest of the catalog ([TASK-084](../specs/TASK-084-furniture-assembly.md)). Furniture sells at once for 95 % of the price paid; there is no trade between players for now. | First three done; fourth implemented, not merged |
| 4     | Bank map: loans and mortgages (10 % deposit, payments up to 30 % of net salary) and buying flats.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Not started                                      |
| 5     | Neighbourhoods with plots of different sizes and house building: walls, floors and several storeys, where the floor of one is the ceiling of the one below, and a roof over the last one.                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Not started                                      |
| 6     | Visits with the owner's permission and neighbourhood life.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Not started                                      |

A player has one home, a flat or a house, and it always stays at the same place among the same neighbours.

## Future seasons

- **Accounts and persistence:** Supabase Auth, a real profile row, a saved character, and RLS-enforced
  ownership. Replace the local-storage convenience with a server-owned identity.
- **More public spaces:** A café, park, and additional plaza instances with matchmaking and travel,
  instead of the current single `plaza:001` client path.
- **Homes:** Private instances, visit permissions, furniture placement, and persistence.
- **Progression:** Missions with server-validated rewards, a currency ledger, inventory, and a shop
  that cannot be manipulated from the browser.
- **Deployment:** A free-tier-hosted build with origin allowlists, migrations, smoke tests, load
  testing, and a rollback plan. No provider is configured today.
- **Polish:** Audio, weather, day/night, mobile touch controls, accessibility depth, and more
  customization are possible later directions, not approved scope.

## What is not promised

| Not promised                                      | Why                                                                                  |
| ------------------------------------------------- | ------------------------------------------------------------------------------------ |
| A launch date or season calendar                  | The roadmap is a dependency order, not a schedule.                                   |
| A guaranteed player count, uptime, or capacity    | Free tiers are quotas, not guarantees; capacity needs measurement.                   |
| Permanent free-tier availability                  | Provider terms can change; verify before any deployment decision.                    |
| Microtransactions, paid currency, or a store      | The zero-cost, no-card boundary excludes payment providers. Gems have no source yet. |
| A complete Sims-like feature set                  | The prototype is a foundation; many long-term features are unapproved or unbuilt.    |
| A production-grade security or moderation service | The room is account-gated but has no bans, report queue, or live moderation.         |
| Copied assets, characters, or UI                  | The art direction explicitly forbids using protected material from other games.      |

> **Future season:** “Future season” in this codex means later or unscheduled work. It does not mean
> a date, a pre-order, or a promise that the feature will ship.

## How to follow the work

- Task records: [`docs/tasks`](../tasks) — status, scope, implementation, review, and blockers.
- Specifications: [`docs/specs`](../specs) — testable scope and acceptance criteria.
- Reviews: [`docs/reviews`](../reviews) — evidence and independent findings.
- Architecture handbook: [`LIFE_SIMULATOR_AI_ARCHITECTURE.md`](../LIFE_SIMULATOR_AI_ARCHITECTURE.md) —
  canonical long-term phases and constraints.
- Engineering companion: [`docs/technical`](../technical/README.md) — current executable references.

## Related sources

- [Architecture handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md) — canonical roadmap Phases 1–8.
- [TASK-001 task record](../tasks/TASK-001.md) and
  [round-2 approval](../reviews/TASK-001-review-round-2.md) — approved foundation.
- [TASK-003 task record](../tasks/TASK-003.md), [visual upgrade spec](../specs/TASK-003-visual-upgrade.md),
  [character-selection spec](../specs/TASK-003-character-selection.md), and
  [Phase 3.1 review](../reviews/TASK-003/phase-3.1-review.md) — visual work and phase boundary.
- [Character-selection evidence](../reviews/TASK-003/character-selection-evidence.md),
  [Phase 3.2 evidence](../reviews/TASK-003/phase-3.2-evidence.md),
  [Phase 3.4 evidence](../reviews/TASK-003/phase-3.4-evidence.md), and
  [Phase 3.5 evidence](../reviews/TASK-003/phase-3.5-evidence.md) — implementation evidence.
- [TASK-004 spec](../specs/TASK-004-documentation-system.md) — documentation system and process gate.
- [Persistence](../technical/persistence.md), [deployment](../technical/deployment.md), and
  [networking](../technical/networking.md) — current technical boundaries.
