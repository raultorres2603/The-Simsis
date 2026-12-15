# TASK-041 — Life-Simulator Realism: Shopping Center, Cafés, Wearables and Tiered Graphics

## Status

Implemented and committed (`0c8d0bd`) on branch `feature/task-041-life-sim-realism`. Not
merged, not deployed. The ground-floor layout was reworked by [TASK-042](TASK-042.md). Spec: [`docs/specs/TASK-041-life-sim-realism.md`](../specs/TASK-041-life-sim-realism.md).

## Goal

Make The Simsis read as a real-life simulator: a believable multi-floor shopping centre with rest
areas and coffee shops, modelled accessories and fabric detail, a neighbourhood map that follows
the player, and graphics tiers that trade realism for cost.

## Scope delivered

- Two-floor shopping centre (`mall`, `mall1`), escalator, atrium void, lounges, rest gardens, two
  cafés, shared seating and fixture catalogs, procedural geometry and textures by tier.
- `order_drink` RPC and migration, café dialog, held cup.
- Six modelled accessories and tiered cloth materials; `GraphicsConfig.materialQuality` and `detail`.
- Map-aware neighbourhood plan and floor label.
- Game server accepts `mall1` rooms and checks seats against their own map.

## Decisions

- Realism is tier-based; `docs/art-direction.md` gets an addendum. The owner asked for it.
- No new dependency and no new asset file. The four CC0 GLB accessories stay as they are.
- The TASK-040 kiosk guard tests were removed because the kiosk no longer exists. The mall pathfinding
  benchmark uses new worst-case coordinates (x ±21.2).

## Not verified here

Frame rate per tier, the café interior and held cup on a real GPU, the escalator ride, the map UI
at runtime, the café HTTP checks on the Supabase CLI stack (the `verify.sql` café block passed on
the migration container), and an independent review of `order_drink`.

## Documentation impact

- Required: yes
- Docs updated: `README.md`, `AGENTS.md`, `docs/art-direction.md`, `docs/game/{vision,world,systems,art-bible,roadmap,hud}.md`,
  `docs/technical/{rendering-performance,assets-licensing,testing,persistence,networking}.md`,
  the spec and this record.
- Not changed: `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md` (owner-controlled handbook; it may need an
  owner-approved update for the new direction).
