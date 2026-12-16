# TASK-055 — Life-Simulation Needs System

## 1. Title and task ID

- **Title:** TASK-055 — Life-Simulation Needs System
- **Task ID:** TASK-055
- **Spec path:** `docs/specs/TASK-055-needs-system.md`
- **Status:** READY for implementation (implemented on `feature/task-055-needs-system`)
- **Inspected state:** 2026-12-15, `main` at `b541246`; the action catalog, `PlazaRoom`, the café
  `order_drink` flow, the held-drink store, the HUD stack, and the local Supabase stack.
- **Dependencies:** TASK-009 (interaction system), TASK-011 (remote action motion), TASK-028
  (Supabase auth and persistence), TASK-040 (maps and shops), TASK-041 (cafés and drinks).
- **Readiness:** decided with the user on 2026-12-15. Storage is Supabase with a server-side key;
  the bed lives in a mall furniture showroom; animations stay procedural until the user adds licensed
  Mixamo clips.

## 2. Context

The build had seats, overlays, and café drinks that were presentation only: a bought cup was held for
three minutes and then vanished, with no effect. There was no stat, no bed, and no food. The room
server (`PlazaRoom`, a hibernating Durable Object) already owns seat occupancy, positions, and the
action rate limits in the socket attachment; the browser holds only a publishable Supabase key.

## 3. Goal

A signed-in player has three private needs (Hunger, Thirst, Energy) that drain during active play,
recover by sitting, sleeping in a bed, eating, and drinking, survive map travel, reconnects, reloads,
and sign-out/sign-in, and show in a compact accessible HUD. The server is the only authority for the
values. This is not an NPC simulation, a buff/debuff system, a penalty for an empty bar, or offline
decay.

## 4. Functional requirements

### 4.1 Model

- Three needs in `[0, 100]`, starting at 100. Full-to-empty takes 90 active minutes for Hunger, 60
  for Thirst, and 120 for Energy (`NEEDS_BALANCE` in `packages/game-config/src/needs.ts`).
- Activity `sitting` gives a net +6 Energy per minute; `sleeping` gives a net +24 per minute.
  Hunger and Thirst keep decaying while sitting or asleep.
- Eating restores +35 Hunger; drinking restores +40 Thirst (`CONSUMABLE_RESTORE`).
- The model is pure: a piecewise-linear advance with a constant rate per interval, clamped, with
  non-finite and negative input sanitized and one step capped at 15 minutes. A future NPC can reuse
  it unchanged.
- Status bands: Normal above 50, Low 25–50, Critical below 25, Empty at 0.

### 4.2 Time

- Decay counts active connected time only. A loaded row resumes at its saved values; offline time
  never drains a bar.
- Values advance only on server events (join, activity change, consume, ping, close) from server
  timestamps. There is no global loop and no per-frame state.

### 4.3 Actions

- **Sit/rest:** every existing anchored seat action counts as `sitting`; recovery stops on stand,
  leave, or disconnect.
- **Sleep:** the new anchored `sleep` action exists only on beds (three single beds in the Casa
  Lumbre showroom, mall floor 1). One sleeper per bed. Walk to the bed, lie down, loop, wake up.
  Movement is locked while asleep; every other action is refused with `action-busy`; Wake reuses the
  `stand` release.
- **Drink:** the existing `order_drink` purchase is unchanged. The bought drink is held (now up to
  ten minutes). Drink sends `{ actionId: 'drink', orderId }`; the server marks the owned, unconsumed,
  unexpired order consumed exactly once and only then restores Thirst.
- **Eat:** new café food (sandwich 80, croissant 45, salad 90 coins) with the same flow through
  `order_food` and `eat`.
- The action menu and HUD are state-aware: a full bed is disabled with a reason; Eat/Drink is
  disabled offline, asleep, or busy; Wake shows only while lying.

### 4.4 Presentation and privacy

- Remote players see the action (sit, lie down, sleep loop, wake, hand-to-mouth) but never the
  values or the order id.
- The HUD shows three bars with an icon, a number, colour, and text status (never colour alone),
  compact by default and expandable, Spanish-first with English copy.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.** Uses the existing Supabase project and Cloudflare Worker.
- **No network.** Tests and the docs check run offline.
- **Performance.** No per-frame React state; the HUD repaints every 2 s only while needs exist and
  the client is online. The owner snapshot is a few hundred bytes (well under the 8 KiB frame cap).
  Database writes are throttled to one checkpoint per minute plus release, consume, and close.
- **Reliability.** A missing server key or a failed load leaves needs `unavailable`: no writes, no
  consumes, and the HUD says so. The game keeps working.
- **Determinism.** Advancing by `a` then `b` equals advancing by `a + b` up to clamping.
- **Cross-platform.** No path or line-ending assumptions.
- **Accuracy.** Animations are procedural until licensed clips arrive; docs say so.
- **Accessibility.** WCAG 2.2 AA: `role="meter"` with text values, a visible focus ring, 44 px
  targets, a polite live region for Critical/Empty, and reduced motion.
- **i18n.** Every new string is an i18n key with Spanish and English values.
- **Security.** The service-role key stays server-side; the browser never sends amounts, items,
  ownership, or results; RLS gives each user SELECT on their own row only.
- **Maintainability.** Balance lives in one config file; actions are catalog data.
- **Reviewability.** Each acceptance criterion maps to a named test or SQL block.

## 6. Out of scope

- NPC needs or AI, buffs, debuffs, death, or forced sleep at 0.
- Offline decay, a global tick, or a cron.
- Licensed sleep/eat/drink clips (the user adds Mixamo FBX later).
- Production deployment, the production secret, and the production migration (DevOps, with user
  approval).

## 7. Affected modules and files

### New files

| Path                                                                   | Purpose                                                           |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `packages/game-config/src/needs.ts`                                    | Balance, thresholds, sync cadence, and the pure model.            |
| `supabase/migrations/20261216000100_character_needs_and_cafe_food.sql` | `character_needs`, café food, `consumed_at`, the RPCs and grants. |
| `apps/game-server/src/needs/needsSession.ts`                           | Per-socket needs state in the attachment.                         |
| `apps/game-server/src/needs/needsStore.ts`                             | Service-role PostgREST client for the three needs functions.      |
| `apps/web/src/ui/hud/NeedsHud.tsx`, `needsDisplay.ts`                  | The HUD and its pure display helpers.                             |
| `apps/web/src/ui/hud/CareButtons.tsx`, `actionIcons.ts`                | Wake and Eat/Drink buttons; shared action icons.                  |
| `apps/web/src/game/world/heldItem.ts`                                  | Held drink or food with its order id (replaces `heldDrink.ts`).   |
| `apps/web/src/game/scene/proceduralPose.ts`                            | Lying transform and hand-to-mouth arm aim.                        |
| `apps/web/src/game/cosmetics/heldFoodMesh.ts`                          | Procedural sandwich, croissant, and salad bowl.                   |

### Modified files

| Path                                                         | Change                                                        |
| ------------------------------------------------------------ | ------------------------------------------------------------- |
| `packages/game-config/src/actions.ts`, `seating.ts`          | `sleep`, `eat`, `drink`; the `bed` seat kind and lying inset. |
| `packages/game-config/src/cafe.ts`, `i18n.ts`                | Food, restore table, ten-minute hold; new es/en keys.         |
| `packages/game-config/src/worlds/mall1.ts`, `fixtures.ts`    | The Casa Lumbre showroom and three beds.                      |
| `packages/game-types/src/index.ts`, `validation/src/…`       | Protocol v3, `action.orderId`, the `needs` server message.    |
| `apps/game-server/src/rooms/PlazaRoom.ts`, `attachment.ts`   | Needs lifecycle, sleep guard, consume, checkpoints.           |
| `apps/web/src/net/roomClient.ts`, `state/useRoomStore.ts`    | Needs snapshot, consume confirmation and errors.              |
| `apps/web/src/ui/cafe/CafeDialog.tsx`, `shop/cafeApi.ts`     | Drinks/Food tabs, `orderFood`, hands-full guard.              |
| `apps/web/src/game/scene/**` (overlay, model, mall builders) | Sleep clips, lying pose, gesture, bed and showroom geometry.  |
| `scripts/local-stack.mjs`, `compose.yaml`, `.env.example`    | `SUPABASE_REST_URL`; opt-in local server key.                 |

### Explicitly untouched

| Path / area                              | Reason                                     |
| ---------------------------------------- | ------------------------------------------ |
| `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md` | Canonical; needs no change.                |
| Existing migrations                      | Never edited; one new versioned migration. |
| `assets/**`, `THIRD_PARTY_NOTICES.md`    | No new asset files.                        |

## 8. Data and API contracts

- **Protocol v3.** `action` gains `orderId?` (UUID). New server message
  `{ type: 'needs', needs: { hunger, thirst, energy } | null, activity, at }`, sent only to the owner.
  New error codes: `order-not-found`, `order-consumed`, `order-expired`, `needs-unavailable`,
  `action-busy`. `player-action` for `eat`/`drink` carries no order id.
- **Database.** `character_needs (user_id pk, hunger, thirst, energy, observed_at, updated_at)`,
  `cafe_foods`, `food_orders`, and `drink_orders.consumed_at` / `food_orders.consumed_at`.
  `order_food(p_cafe_id, p_food_id, p_expected_price, p_idempotency_key)` for `authenticated`.
  `needs_load(p_user)`, `needs_save(p_user, …, p_observed_at)` (ignores an older `observed_at`), and
  `consume_order(p_user, p_kind, p_order_id)` for `service_role` only.
- **Config.** `NEEDS_BALANCE`, `NEED_THRESHOLDS`, `NEEDS_SYNC`, `CONSUMABLE_RESTORE`,
  `CONSUMABLE_HOLD_MS` (600 s, mirrored by `consume_order`).

## 9. Security considerations

- The browser never submits an amount, an item, a value, or a result. An order id is only a lookup
  key; the database checks owner, kind, consumed flag, and the hold window atomically.
- `SUPABASE_SERVICE_ROLE_KEY` is a Worker secret (`.dev.vars` or a shell export locally); it is never
  `VITE_`-prefixed, logged, committed, or sent to a browser.
- `character_needs`, `cafe_foods`, and `food_orders` enable RLS, revoke `anon`, and grant
  `authenticated` SELECT only, scoped by `auth.uid()`. All functions are `SECURITY DEFINER` with
  `search_path = ''`.
- The room takes the user id from the verified socket attachment, never from a message.

## 10. Free-tier and deployment impact

| Area               | Task use                                    | Free-tier / deployment impact     | Guardrail                                     |
| ------------------ | ------------------------------------------- | --------------------------------- | --------------------------------------------- |
| Supabase database  | One row per account, two small order tables | Negligible rows and storage       | Checkpoints at most once a minute per user.   |
| Supabase REST      | Load on join, save on checkpoints, consume  | A few requests per player-minute  | 5 s timeout; failures degrade to unavailable. |
| Cloudflare Worker  | Attachment-only state, no alarms            | No new Durable Object or alarm    | Values move only on existing events.          |
| Production rollout | Migration plus one Worker secret            | Requires DevOps and user approval | Without the secret, needs stay unavailable.   |

## 11. Acceptance criteria (testable)

- [ ] **AC-01 — Balance.** Decay and recovery rates match section 4.1 and live in one config.
- [ ] **AC-02 — Pure model.** Splitting an interval gives the same values; NaN, infinity, and
      negative elapsed time are sanitized; values stay in `[0, 100]`.
- [ ] **AC-03 — Server authority.** Values change only on the server; the client never sends values
      or amounts; extra message keys fail validation.
- [ ] **AC-04 — Active time only.** A reload or reconnect resumes the saved values with no offline
      decay; a map transition never resets needs.
- [ ] **AC-05 — Sleep.** Only a bed accepts `sleep`; one sleeper per bed; movement and other actions
      are refused while asleep; stand wakes; Energy recovers at the sleep rate.
- [ ] **AC-06 — Consume once.** Eat/Drink require an owned, unconsumed, unexpired order of the right
      kind; a replay, a foreign order, and an expired order are refused and restore nothing.
- [ ] **AC-07 — Privacy.** Only the owner receives `needs`; `player-action` for eat/drink has no order
      id; RLS returns only the caller's row; the browser cannot write needs or call the service
      functions.
- [ ] **AC-08 — HUD.** Three bars with icon, number, colour, and status text; compact and expanded;
      es/en; repaint every 2 s only; meters and live region for assistive technology.
- [ ] **AC-09 — Regressions.** Sit, stand, talk, wave, cheer, clap, and the drink purchase keep
      working; the existing suites pass.
- [ ] **AC-10 — Gates.** `pnpm check`, the container check, and the local Supabase verification
      pass, or the report says which did not run.

## 12. Test scenarios

### TS-01 — Model determinism

1. `packages/game-config/src/needs.test.ts`.
2. Expected: rates, clamping, split intervals, sanitizing, and status bands pass.

### TS-02 — Room lifecycle

1. `apps/game-server/src/rooms/needs.test.ts` with a fake store.
2. Expected: owner-only snapshots, sit and sleep recovery, the bed guard, consume once, errors, and
   checkpoints on release and close.

### TS-03 — Database

1. `supabase/local/verify.sql` TASK-055 block on the migration container.
2. Expected: grants, RLS, `order_food` refusals, `needs_save` ordering, and `consume_order`
   ownership, replay, and expiry.

### TS-04 — Client

1. `apps/web` vitest: `needsDisplay`, `heldItem`, `proceduralPose`, `actionStateMachine`,
   `remoteActionTriggers`, `useRoomStore`, `actionExecutor`, `cafeApi`.
2. Expected: interpolation without offline decay, held-item lifetime, lying and gesture math, state
   machine sleep, full-bed messages, and food RPC parsing.

### TS-05 — Manual

1. Sign in on the local stack with the server key exported; buy and drink, buy and eat, sleep and
   wake, travel plaza to mall and back, reload.
2. Expected: the bars move as described; another browser sees the gestures only.

## 13. Open questions and assumptions

### Open questions

None blocking.

Update 2026-12-16: the licensed Mixamo clips arrived. `lie-down.glb`, `sleeping.glb`, `wake-up.glb`,
`drink.glb` and `sitting-drink.glb` now drive sleep and Eat/Drink (standing Eat uses the Mesh2Motion `eat.glb`, see
`docs/technical/mesh2motion-workflow.md`; seated Eat keeps the seated sip). The procedural poses remain as the fallback when a clip is missing. See
`docs/technical/assets-licensing.md`.

### Assumptions

- A drink or food held for longer than ten minutes is gone; the database mirrors the same window.
- Hunger and Thirst decay at the waking rate while asleep (`sleepDecayMultiplier = 1`).

### Risks and mitigations

| Risk                                                                      | Mitigation                                                                                                  |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| A map transition can race the old room's close-save against the new load. | `needs_save` ignores older observations; at most about a minute is lost.                                    |
| A disconnect between consume and restore loses the restore.               | The order is consumed first (no double use); documented as a known limit.                                   |
| Production without the secret.                                            | Needs degrade to `unavailable`; the game and purchases still work.                                          |
| Two tabs of one account in different rooms each keep their own needs.     | Last save wins; same-room tabs share consume restores. Known limit.                                         |
| A consume call times out after the database committed it.                 | The player sees `needs-unavailable`; a retry reports `order-consumed` and the restore is lost. Known limit. |
| Leaving a shop does not clear a seat (pre-existing, not TASK-055).        | Out of scope here; left unchanged and noted for a follow-up.                                                |

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** new player system, protocol v3, new tables and RPCs, a new Worker secret.
- **Game Codex:** `docs/game/systems.md`, `docs/game/hud.md`, `docs/game/world.md` — update.
- **Engineering Manual:** `docs/technical/networking.md`, `docs/technical/persistence.md`,
  `docs/technical/development.md`, `docs/technical/testing.md`,
  `docs/technical/assets-licensing.md` — update.
- **ADRs:** none — no durable architecture decision beyond the existing server-authority policy.
- **Templates/governance:** none — no process change.
- **Root/project docs:** none — no new asset or command.
- **Historical records:** `docs/tasks/TASK-055.md`, `docs/specs/TASK-055-needs-system.md` — create.
- **Validation:** `pnpm docs:check`; manual checks: TS-05.
