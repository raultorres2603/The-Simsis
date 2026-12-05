# 09 — Roadmap

> **Status:** living
> **Owner:** product
> **Last reviewed:** 2026-12-05
> **Source of truth:** `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/tasks/TASK-003.md`
> **Related spec:** `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-004-documentation-system.md`
> **Related code:** `apps/web/src/game/scene/PlazaScene.tsx`, `apps/game-server/src/rooms/PlazaRoom.ts`

> **Player question:** What is shipped, what is next, and what is not promised?

> **In this build:** TASK-001 is approved: a procedural plaza, a local avatar, five NPCs, a guest
> room, chat, and a Spanish-first HUD. TASK-003 Phase 3.1 is approved: the CC0 asset pipeline,
> loaders, attribution, and a dev-only probe. The live plaza is still procedural.

## Where the build stands

| Area                     | Current state                                                                         | Evidence                                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Foundation and plaza     | Approved. Local Podman stack, HUD, guest room, tests, and gates were green at review. | [TASK-001 record](../tasks/TASK-001.md), [round-2 review](../reviews/TASK-001-review-round-2.md) |
| Asset pipeline           | Approved. Six CC0 files, 4.53 MiB, loaders, manifest, notices, verifier.              | [TASK-003 Phase 3.1 review](../reviews/TASK-003/phase-3.1-review.md)                             |
| Visual upgrade           | Phases 3.2–3.5 are not implemented.                                                   | [TASK-003 spec](../specs/TASK-003-visual-upgrade.md)                                             |
| Accounts and persistence | Not implemented. The migration exists; the app does not use Supabase Auth.            | [Persistence reference](../technical/persistence.md)                                             |
| Economy and homes        | Not implemented. Missions, shop, home, map, and currency are fixtures.                | [04 — Systems](systems.md)                                                                       |
| Deployment               | Not deployed. Local containers only; no production credentials or workflow.           | [Deployment reference](../technical/deployment.md)                                               |
| Documentation system     | In progress. TASK-004 creates the codex, manual, ADRs, templates, and validator.      | [TASK-004 spec](../specs/TASK-004-documentation-system.md)                                       |

TASK-004 is process work, not a gameplay season. It is listed here because it gates the next feature
phases: new specs must name their documentation impact and keep the codex and manual current.

## Season and phase map

The project uses two related maps. The **handbook phases** describe the long-term product sequence.
The **TASK-003 phases** describe the visual upgrade inside the current cycle. They are not the same
numbering, so a phase number should always name its source.

| Planning label                   | Scope                                                                                      | Status                                                                 |
| -------------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| Current build                    | TASK-001 foundation plus TASK-003 Phase 3.1 asset pipeline.                                | Shipped locally                                                        |
| Next season — Phase 3.2          | PBR ground, buildings, props, vegetation, HDRI lighting, flower beds.                      | Not implemented                                                        |
| Next season — Phase 3.3          | Rigged humanoid, idle/walk/run, tinting, LOD, procedural fallback, NPC/remote integration. | Not implemented; Mixamo sources received, conversion/selection pending |
| Next season — Phase 3.4          | Post-processing, Low/Medium/High/Ultra graphics settings, persistence, dynamic switching.  | Not implemented                                                        |
| Next season — Phase 3.5          | Profiling, LOD tuning, instancing, texture memory, frame budgets, dev FPS counter.         | Not implemented                                                        |
| Future season — handbook Phase 4 | Supabase accounts, profile, character persistence, JWT validation, RLS.                    | Not implemented                                                        |
| Future season — handbook Phase 5 | Public/private rooms, travel, reconnection, presence, chat, server-authoritative checks.   | Partly scaffolded                                                      |
| Future season — handbook Phase 6 | Home instances, invitations, permissions, furniture placement and persistence.             | Not implemented                                                        |
| Future season — handbook Phase 7 | Inventory, currency ledger, shop, clothing/accessories, missions/rewards, activities.      | Not implemented                                                        |
| Future season — handbook Phase 8 | Deployment, multi-browser testing, load tests, monitoring, free-tier rechecks.             | Not implemented                                                        |

The handbook is the canonical description of Phases 4–8. This table is a navigation aid, not a new
commitment or a reordering of that roadmap.

## Next season

The next player-visible work is the TASK-003 scene and character upgrade. Phase 3.2 follows the
Phase 3.1 review follow-ups: suspense-cache disposal, phase-aware asset budgets, provenance notes, and
the documented character decision.

1. **Phase 3.2 — Scene rebuild.** Replace or enhance the ground, fountain, café, residence, house,
   playground, street furniture, and vegetation with PBR materials or suitable CC0 assets. Add the
   HDR environment and improved shadows. Keep every existing collider.
2. **Phase 3.3 — Character system.** Ship a rigged humanoid with idle, walk, and run clips, tint the
   existing six appearance fields, add character LOD, and keep the procedural avatar as a fallback.
   The user-provided Mixamo FBX sources still need conversion/retargeting, optimized GLBs, and a
   character-selection decision.
3. **Phase 3.4 — Post-processing and settings.** Add the effects pipeline and the four graphics tiers
   in the settings panel, with immediate switching and persistence.
4. **Phase 3.5 — Performance.** Profile the tiers, tune LOD and instancing, and verify frame and
   memory budgets.

> **Next season:** The visual upgrade is not complete. The dev probe proves the pipeline, not the
> plaza. The normal scene keeps the procedural avatar and materials until Phases 3.2–3.3 land.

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

| Not promised                                      | Why                                                                               |
| ------------------------------------------------- | --------------------------------------------------------------------------------- |
| A launch date or season calendar                  | The roadmap is a dependency order, not a schedule.                                |
| A guaranteed player count, uptime, or capacity    | Free tiers are quotas, not guarantees; capacity needs measurement.                |
| Permanent free-tier availability                  | Provider terms can change; verify before any deployment decision.                 |
| Microtransactions, paid currency, or a store      | The zero-cost, no-card boundary excludes paid services and card-required trials.  |
| A complete Sims-like feature set                  | The prototype is a foundation; many long-term features are unapproved or unbuilt. |
| A production-grade security or moderation service | The room is guest-only and has no accounts, bans, or moderation.                  |
| Copied assets, characters, or UI                  | The art direction explicitly forbids using protected material from other games.   |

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
  and [Phase 3.1 review](../reviews/TASK-003/phase-3.1-review.md) — current visual work.
- [Mixamo asset review](../reviews/TASK-003/mixamo-assets-review.md) — character sources and pending
  conversion decisions.
- [TASK-004 spec](../specs/TASK-004-documentation-system.md) — documentation system and process gate.
- [Persistence](../technical/persistence.md), [deployment](../technical/deployment.md), and
  [networking](../technical/networking.md) — current technical boundaries.
