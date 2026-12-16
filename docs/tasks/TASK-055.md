# TASK-055 — Life-Simulation Needs System

## Status

Implemented on `feature/task-055-needs-system`, not merged. Production rollout (migration and the
game-server secret) waits for user approval.

## Goal

Hunger, Thirst, and Energy for signed-in players: server-authoritative, private to the owner,
persisted in Supabase, restored by sitting, sleeping in a bed, eating, and drinking. Spec:
[TASK-055 spec](../specs/TASK-055-needs-system.md).

## Scope

- Pure needs model and balance in `packages/game-config`.
- Migration `20261216000100_character_needs_and_cafe_food.sql`: needs table, café food, consumed
  orders, service-role-only functions.
- `PlazaRoom` needs lifecycle, sleep, Eat/Drink consume; protocol v3.
- Casa Lumbre bed showroom on mall floor 1; café food tab.
- HUD needs panel, Wake and Eat/Drink buttons; procedural lying and hand-to-mouth poses.

## Documentation impact

- Required: yes
- Docs updated/verified: `docs/game/systems.md`, `docs/game/hud.md`, `docs/game/world.md`,
  `docs/technical/networking.md`, `docs/technical/persistence.md`, `docs/technical/development.md`,
  `docs/technical/testing.md`, `docs/technical/assets-licensing.md`, this record, the spec.
- Reviewer result: independent fresh-context review done, no blockers. Fixed: same-room multi-tab
  restore, 44 px needs toggle, release-checkpoint throttle, wave refused while asleep, HUD freeze
  after reconnect, status band follows the shown number, doc corrections. Documented as limits:
  cross-room multi-tab last-save-wins, consume timeout after commit, chat allowed while asleep.
