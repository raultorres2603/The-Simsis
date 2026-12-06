# TASK-007 — Click-to-move and control preference

## 1. Title and task ID

- **Title:** TASK-007 — Click-to-move and control preference
- **Task ID:** TASK-007
- **Spec path:** `docs/specs/TASK-007-click-to-move.md`
- **Status:** READY for implementation
- **Inspected state:** 2026-12-05, commit 715cb1a on branch `animations-characters`
- **Dependencies:** TASK-003 (character runtime), TASK-004 (documentation system), TASK-005 (performance optimization)
- **Readiness:** No open decisions; all requirements resolved

## 2. Context

The current build uses WASD-only keyboard movement at 3.4 units/s. The user requested a click-to-move control scheme as the default, matching The Sims pattern, with WASD as a toggle option. Double-click should trigger running. The preference must persist across sessions without requiring login.

**Current state:**

- `PlayerAvatar` in `apps/web/src/game/scene/Characters.tsx` runs the WASD movement loop in `useFrame`
- `useKeyboard` hook in `apps/web/src/game/systems/useKeyboard.ts` tracks WASD state
- Camera is orthographic at offset `[23, 27, 23]` from the player, zoom 48
- Run animation triggers when `speed >= 4.2` units/s (`RUN_ANIMATION_SPEED` in `characterAnimation.ts`)
- Server validates move messages with `clampMoveStep` using `PLAYER_SPEED`
- Settings panel has a graphics tier selector using segmented buttons with `aria-pressed`
- i18n keys exist for `settings.controls.move/zoom/chat`
- `PROTOCOL_VERSION = 1`; the `move` message has `{ position, rotation, moving }`

**Problem:** Players expect click-to-move in isometric life simulators. The current keyboard-only scheme is unfamiliar to the target audience. Running is wired in the animation system but has no gameplay input.

## 3. Goal

Add a user-selectable control mode (click-to-move or keyboard) that defaults to click-to-move, persists in `the-simsis-preferences`, and enables running via double-click. The server validates the running flag and clamps step length to the appropriate speed. The implementation preserves server authority, the 10 Hz movement cadence, and the existing rate limits. Pathfinding and collision avoidance are deferred to TASK-008.

## 4. Functional requirements

### 4.1 Control mode preference

- **FR-01.** Add `ControlMode = 'click' | 'keyboard'` type in `apps/web/src/state/useGameStore.ts`.
- **FR-02.** Add `controlMode: ControlMode` field to `GameState`, default `'click'`.
- **FR-03.** Add `setControlMode(mode: ControlMode): void` action to `GameState`.
- **FR-04.** Include `controlMode` in the `partialize` function so it persists in `the-simsis-preferences`.
- **FR-05.** Validate `controlMode` in the `merge` function; fall back to `'click'` if the persisted value is not `'click'` or `'keyboard'`.

### 4.2 Settings panel UI

- **FR-06.** Add a new section in `apps/web/src/ui/panels/SettingsPanel.tsx` titled with `t('settings.controls.mode')`.
- **FR-07.** Render two segmented buttons: `Click` and `Keyboard`, using i18n keys `settings.controls.click` and `settings.controls.keyboard`.
- **FR-08.** Each button must have `aria-pressed={controlMode === mode}`, minimum 44 × 44 px touch target, and visible focus.
- **FR-09.** Clicking a button calls `setControlMode(mode)` and persists the choice.

### 4.3 i18n keys

- **FR-10.** Add to `packages/game-config/src/i18n.ts`:
  - `settings.controls.mode`: Spanish `"Modo de control"`, English `"Control mode"`
  - `settings.controls.click`: Spanish `"Clic"`, English `"Click"`
  - `settings.controls.keyboard`: Spanish `"Teclado"`, English `"Keyboard"`
  - `settings.controls.hint`: Spanish `"Clic para moverte · Doble clic para correr"`, English `"Click to move · Double-click to run"`
- **FR-11.** Update `settings.controls.move` to reflect the active mode: when `controlMode === 'click'`, show click instructions; when `controlMode === 'keyboard'`, show WASD instructions. Alternatively, keep both and let the Settings panel display the active mode's hint.

### 4.4 Screen-to-world conversion

- **FR-12.** Create a new module `apps/web/src/game/systems/clickToMove.ts` that exports:
  - `screenToWorld(screenX: number, screenY: number, camera: THREE.OrthographicCamera, canvas: HTMLCanvasElement): { x: number; z: number } | null`
- **FR-13.** The conversion must:
  1. Compute normalized device coordinates (NDC) from screen coordinates: `ndcX = (screenX / canvas.width) * 2 - 1`, `ndcY = -(screenY / canvas.height) * 2 + 1`.
  2. Create a `THREE.Vector3(ndcX, ndcY, 0)` in clip space.
  3. Call `vector.unproject(camera)` to convert to world space.
  4. Intersect the ray from `camera.position` through `vector` with the ground plane `y = 0`.
  5. Return the intersection point's `{ x, z }` or `null` if the ray is parallel to the ground.
- **FR-14.** The function must be pure and testable without React or R3F imports. It must use the camera's current `position` and `projectionMatrix` (which include the follow offset and zoom).
- **FR-15.** The click handler must only fire on the `<Canvas>` element, not on HUD overlays. The HUD is `pointer-events: none` over the canvas area, so a standard `onClick` on the canvas suffices.

### 4.5 Click target and movement execution

- **FR-16.** Add `clickTarget: { x: number; z: number } | null` and `running: boolean` to `localPlayerRuntime` in `apps/web/src/game/systems/localPlayer.ts`.
- **FR-17.** In `PlayerAvatar`'s `useFrame`, when `controlMode === 'click'` and `clickTarget` is not null:
  1. Compute the direction from `localPlayerRuntime.position` to `clickTarget`.
  2. If the distance is less than `STOP_THRESHOLD = 0.1` units, set `clickTarget = null`, `moving = false`, `speed = 0`, and stop.
  3. Otherwise, normalize the direction, set `moving = true`, `speed = running ? RUN_SPEED : PLAYER_SPEED`, and advance the position by `direction * speed * delta`.
  4. Apply `moveWithCollision` to the new position.
  5. Rotate the avatar toward the direction using the existing interpolation logic.
- **FR-18.** When `controlMode === 'keyboard'`, the existing WASD loop runs unchanged. The `clickTarget` is ignored.

### 4.6 Click and double-click handling

- **FR-19.** Attach an `onClick` handler to the `<Canvas>` element in `apps/web/src/game/GameCanvas.tsx` or a wrapper component.
- **FR-20.** On click:
  1. If `controlMode === 'keyboard'`, do nothing (WASD is active).
  2. Otherwise, call `screenToWorld` with the click coordinates and the current camera.
  3. If the result is valid, set `localPlayerRuntime.clickTarget = result`.
  4. Reset the double-click timer.
- **FR-21.** On double-click (detected via a `dblclick` event or a 300 ms timer):
  1. Set `localPlayerRuntime.running = true`.
  2. The next `useFrame` tick will use `RUN_SPEED` for movement.
- **FR-22.** A single click while `running === true` sets `running = false` (cancels the run).
- **FR-23.** When the avatar arrives at `clickTarget` (distance < 0.1), reset `running = false`.

### 4.7 Keyboard interaction with click mode

- **FR-24.** In `useKeyboard.ts`, when `controlMode === 'click'`, ignore all WASD/arrows key presses. Do not update the `keys` ref.
- **FR-25.** When a WASD key is pressed while `controlMode === 'click'`, cancel the current `clickTarget` (set it to null) so the keyboard takes over immediately.
- **FR-26.** When the user switches to `controlMode === 'keyboard'` in Settings, reset `clickTarget` and `running` to null/false.
- **FR-27.** When the user switches to `controlMode === 'click'` in Settings, reset the `keys` ref to all false so a held key does not keep moving.

### 4.8 Protocol extension

- **FR-28.** Add `RUN_SPEED = 5.8` to `packages/game-config/src/gameplay.ts` (a value between the suggested 5.5–6.0 range).
- **FR-29.** Update `ROOM_LIMITS.maxMoveStepPerSecond` to a comment noting that the server clamps to `PLAYER_SPEED` or `RUN_SPEED` based on the `running` flag.
- **FR-30.** Extend the `move` message type in `packages/game-types/src/index.ts`:
  ```typescript
  | {
      type: 'move';
      position: Vec2;
      rotation: number;
      moving: boolean;
      running?: boolean; // additive, optional
    }
  ```
- **FR-31.** Extend the `moveMessageSchema` in `packages/validation/src/index.ts`:
  ```typescript
  export const moveMessageSchema = z.strictObject({
    type: z.literal('move'),
    position: positionSchema,
    rotation: z.number().finite(),
    moving: z.boolean(),
    running: z.boolean().optional(), // additive, optional
  });
  ```
- **FR-32.** Keep `PROTOCOL_VERSION = 1`. The change is additive: old clients omit `running`, and the server treats it as `false`. New clients send `running: true/false`, and the server validates accordingly. This is the same pattern used for the `characterModel` extension in TASK-003.
- **FR-33.** Update `roomClient.sendPosition` in `apps/web/src/net/roomClient.ts` to accept an optional `running?: boolean` parameter and include it in the message when defined.

### 4.9 Server validation

- **FR-34.** In `PlazaRoom.ts`, when handling a `move` message:
  1. Extract `parsed.running ?? false`.
  2. Compute `maxSpeed = running ? RUN_SPEED : PLAYER_SPEED`.
  3. Pass `maxSpeed` to `clampMoveStep` instead of the hardcoded `ROOM_LIMITS.maxMoveStepPerSecond`.
  4. The rest of the validation (collision, bounds, rate limit) remains unchanged.
- **FR-35.** The server does not enforce that `running === true` implies a double-click; it only validates the step length. A malicious client could set `running: true` on every move, but the step clamp prevents teleporting.

### 4.10 Run animation integration

- **FR-36.** The existing `selectCharacterClip` in `characterAnimation.ts` already triggers Run when `speed >= RUN_ANIMATION_SPEED = 4.2`. Since `RUN_SPEED = 5.8 > 4.2`, setting `motion.current.speed = running ? RUN_SPEED : PLAYER_SPEED` in the click-to-move loop will automatically trigger the Run animation.
- **FR-37.** No changes to `CharacterModel.tsx` or `characterAnimation.ts` are required.

### 4.11 HUD hint update

- **FR-38.** Update `hud.hint` in `i18n.ts` to reflect the active control mode. When `controlMode === 'click'`, show `"Clic para moverte · Doble clic para correr"` / `"Click to move · Double-click to run"`. When `controlMode === 'keyboard'`, show the existing WASD hint.
- **FR-39.** Alternatively, keep `hud.hint` static and add a new dynamic hint that reads the control mode from the store. The implementer may choose the cleaner approach.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.** The implementation uses only Three.js, React, and the existing stack. No new npm packages.
- **No network.** The control mode preference is local-only. The server extension is additive and backward-compatible.
- **Performance.** The click-to-move logic runs in `useFrame` at 60 fps. The `screenToWorld` function is called only on click, not per frame. The movement loop is the same complexity as the existing WASD loop. No per-frame React state writes.
- **Reliability.** The server clamps step length to `PLAYER_SPEED` or `RUN_SPEED`, so a malicious client cannot teleport. The client predicts locally, and the server broadcasts the authoritative position.
- **Determinism.** The `screenToWorld` function is pure and deterministic given the same camera state. The movement loop uses the same `moveWithCollision` as WASD.
- **Cross-platform.** Paths use forward slashes. The i18n keys support both `es` and `en`.
- **Accuracy.** The spec reflects the current code at commit 715cb1a. Code wins if the spec drifts.
- **Accessibility.** Settings buttons have `aria-pressed`, 44 px targets, and visible focus. The click target is not keyboard-accessible; pathfinding (TASK-008) may add a "move to focused tile" shortcut in the future.
- **i18n.** All user-facing copy uses i18n keys. Spanish is the default locale. English translations are complete.
- **Security.** The server validates the `running` flag and clamps step length. The client cannot teleport by spoofing `running: true`. No secrets are introduced.
- **Maintainability.** The click-to-move logic is isolated in `clickToMove.ts` and `localPlayer.ts`. The Settings panel follows the existing graphics tier pattern.
- **Reviewability.** The implementer must provide test evidence for the pure functions (`screenToWorld`, double-click detection) and the server validation. The Reviewer verifies the docs update.

## 6. Out of scope

- **Pathfinding and collision avoidance.** TASK-008 will add A* pathfinding to avoid buildings and the fountain. TASK-007's click-to-move uses a straight-line follower with `moveWithCollision` as a safety net.
- **Mobile touch gestures.** The spec covers mouse click and double-click. Touch events are deferred to a future task.
- **Camera changes.** The camera follow logic, zoom, and reset are unchanged.
- **Emotes.** The wave emote from TASK-006 is independent. No new emotes are added.
- **Accounts or login.** The control mode preference is local-only, persisted in `localStorage` via `useGameStore`.
- **HUD redesign.** Only the Settings panel gains a new section. The rest of the HUD is unchanged.

## 7. Affected modules and files

### New files

| Path                                            | Purpose                                                   |
| ----------------------------------------------- | --------------------------------------------------------- |
| `apps/web/src/game/systems/clickToMove.ts`      | Pure `screenToWorld` function for orthographic unproject. |
| `apps/web/src/game/systems/clickToMove.test.ts` | Unit tests for `screenToWorld`.                           |

### Modified files

| Path                                       | Change                                                                                                           |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `packages/game-config/src/gameplay.ts`     | Add `RUN_SPEED = 5.8`.                                                                                           |
| `packages/game-types/src/index.ts`         | Extend `move` message with optional `running?: boolean`.                                                         |
| `packages/validation/src/index.ts`         | Extend `moveMessageSchema` with `running: z.boolean().optional()`.                                               |
| `apps/game-server/src/rooms/PlazaRoom.ts`  | Validate `running` flag and clamp step to `PLAYER_SPEED` or `RUN_SPEED`.                                         |
| `apps/web/src/game/systems/localPlayer.ts` | Add `clickTarget: { x, z }                                                                                       | null`and`running: boolean`to`localPlayerRuntime`. |
| `apps/web/src/game/systems/useKeyboard.ts` | Ignore WASD when `controlMode === 'click'`; cancel `clickTarget` on key press.                                   |
| `apps/web/src/game/scene/Characters.tsx`   | Integrate click-to-move follower in `PlayerAvatar`'s `useFrame`.                                                 |
| `apps/web/src/game/GameCanvas.tsx`         | Attach `onClick` and `onDoubleClick` handlers to the `<Canvas>`.                                                 |
| `apps/web/src/state/useGameStore.ts`       | Add `controlMode`, `setControlMode`, persist and merge.                                                          |
| `apps/web/src/ui/panels/SettingsPanel.tsx` | Add control mode section with segmented buttons.                                                                 |
| `apps/web/src/net/roomClient.ts`           | Extend `sendPosition` to accept `running?: boolean`.                                                             |
| `packages/game-config/src/i18n.ts`         | Add `settings.controls.mode`, `settings.controls.click`, `settings.controls.keyboard`, `settings.controls.hint`. |

### Explicitly untouched

| Path / area                                     | Reason                                                                                                      |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `apps/web/src/game/scene/CharacterModel.tsx`    | The run animation is already wired; no changes needed. TASK-008 may touch this for path visualization.      |
| `apps/web/src/game/scene/characterAnimation.ts` | The `selectCharacterClip` logic is unchanged; `RUN_SPEED > RUN_ANIMATION_SPEED` triggers Run automatically. |
| `apps/web/src/game/scene/Avatar.tsx`            | The `MotionState` interface is unchanged.                                                                   |
| `apps/web/src/game/systems/CameraRig.tsx`       | Camera follow and zoom are unchanged.                                                                       |
| `supabase/migrations/**`                        | No database changes.                                                                                        |
| `apps/api/**`                                   | No API changes.                                                                                             |
| `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`        | Canonical handbook; not modified.                                                                           |
| `docs/art-direction.md`                         | Visual direction; not modified.                                                                             |

## 8. Data and API contracts

### WebSocket protocol extension

The `move` client message gains an optional `running` field:

```typescript
// packages/game-types/src/index.ts
export type ClientMessage =
  | {
      type: 'move';
      position: Vec2;
      rotation: number;
      moving: boolean;
      running?: boolean; // additive, optional
    }
  | ...;
```

```typescript
// packages/validation/src/index.ts
export const moveMessageSchema = z.strictObject({
  type: z.literal('move'),
  position: positionSchema,
  rotation: z.number().finite(),
  moving: z.boolean(),
  running: z.boolean().optional(), // additive, optional
});
```

**Backward compatibility:** Old clients omit `running`; the server treats it as `false`. New clients send `running: true/false`. The server clamps step length to `PLAYER_SPEED` or `RUN_SPEED` accordingly. `PROTOCOL_VERSION` stays `1`.

### Server validation

In `PlazaRoom.ts`, the `move` handler:

```typescript
case 'move': {
  const running = parsed.running ?? false;
  const maxSpeed = running ? RUN_SPEED : PLAYER_SPEED;
  const current = attachment.player.position;
  const elapsed = moveBudgetSeconds(attachment.lastMoveAt, now);
  const target = clampMoveStep(current, parsed.position, elapsed, maxSpeed);
  const next = moveWithCollision(current, target.x - current.x, target.z - current.z);
  // ... rest unchanged
}
```

The `clampMoveStep` function already accepts an optional `maxSpeed` parameter (line 42 of `gameplay.ts`).

### Client network call

`roomClient.sendPosition` gains an optional `running` parameter:

```typescript
sendPosition(position: Vec2, rotation: number, moving: boolean, running?: boolean): void {
  if (!this.joined || !this.socket || this.socket.readyState !== WebSocket.OPEN) return;
  if (this.socket.bufferedAmount > 64 * 1024) return;

  this.send({ type: 'move', position, rotation, moving, ...(running !== undefined && { running }) });
}
```

### Persistence

The `controlMode` field is added to `useGameStore`'s `partialize` and `merge`:

```typescript
partialize: (state) => ({
  locale: state.locale,
  playerName: state.playerName,
  appearance: state.appearance,
  graphics: state.graphics,
  controlMode: state.controlMode, // new
}),
merge: (persisted, current) => {
  const saved = persisted as Partial<GameState> | undefined;
  return {
    ...current,
    // ... existing merges
    controlMode: isControlMode(saved?.controlMode) ? saved.controlMode : current.controlMode,
  };
},
```

Where `isControlMode` is a type guard:

```typescript
function isControlMode(value: unknown): value is ControlMode {
  return value === 'click' || value === 'keyboard';
}
```

### Runtime state

`localPlayerRuntime` gains two fields:

```typescript
export const localPlayerRuntime: {
  position: Vec2;
  rotation: number;
  moving: boolean;
  clickTarget: { x: number; z: number } | null; // new
  running: boolean; // new
} = {
  position: { x: PLAYER_START.x, z: PLAYER_START.z },
  rotation: 0.35,
  moving: false,
  clickTarget: null,
  running: false,
};
```

## 9. Security considerations

- **Server authority.** The server validates the `running` flag and clamps step length to `PLAYER_SPEED` or `RUN_SPEED`. A malicious client cannot teleport by spoofing `running: true`.
- **No secrets.** The control mode preference is local-only. No new environment variables or secrets are introduced.
- **Input validation.** The `running` field is validated by the Zod schema as an optional boolean. The server defaults to `false` if omitted.
- **Rate limits.** The existing 25 moves/s token bucket and 0.5 s elapsed cap remain unchanged. The `running` flag does not affect rate limits.
- **Wire size.** The `running` field adds at most 14 bytes (`"running":true`) to the JSON payload, well within the 8 KiB cap.

## 10. Free-tier and deployment impact

| Area               | Task use               | Free-tier / deployment impact | Guardrail               |
| ------------------ | ---------------------- | ----------------------------- | ----------------------- |
| Cloudflare Workers | No change              | None                          | Existing limits apply   |
| Durable Objects    | No change              | None                          | Existing limits apply   |
| Supabase           | No change              | None                          | No database changes     |
| Cloudflare CDN     | No change              | None                          | Static assets unchanged |
| localStorage       | Persists `controlMode` | None                          | Local-only, no cost     |

The task does not introduce new dependencies, services, or costs. The protocol extension is additive and backward-compatible.

## 11. Acceptance criteria (testable)

- [ ] **AC-01 — Control mode preference.** The `useGameStore` has a `controlMode` field defaulting to `'click'`, a `setControlMode` action, and the field is persisted in `the-simsis-preferences`.
- [ ] **AC-02 — Settings panel UI.** The Settings panel displays a "Control mode" section with two segmented buttons ("Click" and "Keyboard") using i18n keys. Each button has `aria-pressed`, 44 px targets, and visible focus.
- [ ] **AC-03 — i18n keys.** The i18n dictionary contains `settings.controls.mode`, `settings.controls.click`, `settings.controls.keyboard`, and `settings.controls.hint` in both `es` and `en`.
- [ ] **AC-04 — Screen-to-world conversion.** The `screenToWorld` function in `clickToMove.ts` correctly unprojects screen coordinates to world coordinates on the ground plane (y=0) for the orthographic camera. Unit tests verify the math with known camera states.
- [ ] **AC-05 — Click-to-move.** In `click` mode, clicking the canvas sets `localPlayerRuntime.clickTarget` and the avatar moves toward it at `PLAYER_SPEED`. The avatar stops when the distance is < 0.1 units.
- [ ] **AC-06 — Double-click to run.** Double-clicking sets `localPlayerRuntime.running = true` and the avatar moves at `RUN_SPEED = 5.8`. A single click while running sets `running = false`. Arriving at the target resets `running = false`.
- [ ] **AC-07 — Keyboard mode.** In `keyboard` mode, WASD works exactly as today. Clicking the canvas does nothing.
- [ ] **AC-08 — Mode switching.** Switching to `keyboard` mode resets `clickTarget` and `running`. Switching to `click` mode resets the `keys` ref.
- [ ] **AC-09 — Protocol extension.** The `move` message type includes an optional `running?: boolean` field. The validation schema accepts it. `PROTOCOL_VERSION` remains `1`.
- [ ] **AC-10 — Server validation.** The server validates the `running` flag and clamps step length to `PLAYER_SPEED` or `RUN_SPEED` accordingly. A unit test or integration test verifies the clamp.
- [ ] **AC-11 — Run animation.** Setting `motion.current.speed = RUN_SPEED` triggers the Run animation (speed >= 4.2). The existing `selectCharacterClip` logic handles this automatically.
- [ ] **AC-12 — Documentation.** The spec's §14 documentation impact is satisfied: `docs/game/controls.md`, `docs/game/systems.md`, `docs/technical/networking.md`, and `docs/tasks/TASK-007.md` are updated. `npx pnpm docs:check` passes.
- [ ] **AC-13 — No regressions.** The existing WASD movement, camera follow, zoom, and chat functionality are unchanged. The full quality gate (`npx pnpm check`) passes.

## 12. Test scenarios

### TS-01 — Screen-to-world conversion

1. Create a mock orthographic camera at position `[23, 27, 23]` with zoom 48 and a known projection matrix.
2. Call `screenToWorld(canvas.width / 2, canvas.height / 2, camera, canvas)`.
3. Expected: The result is the world position directly below the camera (approximately `[23, 0, 23]` minus the follow offset).
4. Call `screenToWorld(0, 0, camera, canvas)`.
5. Expected: The result is a world position in the upper-left corner of the viewport.

### TS-02 — Double-click detection

1. Simulate a click at time `t=0`.
2. Simulate a second click at `t=200ms`.
3. Expected: The double-click handler fires, `localPlayerRuntime.running = true`.
4. Simulate a click at `t=0` and a second click at `t=400ms`.
5. Expected: The double-click handler does not fire; two single clicks are registered.

### TS-03 — Control mode persistence

1. Set `controlMode = 'keyboard'` in the store.
2. Reload the page.
3. Expected: `controlMode` is still `'keyboard'`.
4. Corrupt the persisted value to `'invalid'`.
5. Reload the page.
6. Expected: `controlMode` falls back to `'click'`.

### TS-04 — Server running validation

1. Connect a WebSocket client to the room.
2. Send a `move` message with `running: true` and a position 6.0 units away (exceeding `PLAYER_SPEED * 0.1s = 0.34` but within `RUN_SPEED * 0.1s = 0.58`).
3. Expected: The server accepts the move and broadcasts the new position.
4. Send a `move` message with `running: false` and the same position.
5. Expected: The server clamps the position to `PLAYER_SPEED * elapsed` and broadcasts the clamped position.

### TS-05 — Click-to-move integration

1. Set `controlMode = 'click'`.
2. Click the canvas at a screen position corresponding to world position `[5, 0, 5]`.
3. Expected: `localPlayerRuntime.clickTarget = { x: 5, z: 5 }`.
4. Wait for the avatar to arrive (distance < 0.1).
5. Expected: `localPlayerRuntime.clickTarget = null`, `moving = false`.

### TS-06 — Keyboard mode ignores clicks

1. Set `controlMode = 'keyboard'`.
2. Click the canvas.
3. Expected: `localPlayerRuntime.clickTarget` remains `null`.
4. Press WASD.
5. Expected: The avatar moves as before.

## 13. Open questions and assumptions

### Open questions

None blocking. The user explicitly approved the requirements.

### Assumptions

- **ASSUMPTION-01.** The orthographic camera's `projectionMatrix` and `position` are up-to-date when `screenToWorld` is called. The camera rig updates these in `useFrame`, so a click event (which fires between frames) sees the latest state.
- **ASSUMPTION-02.** The `moveWithCollision` function is sufficient for click-to-move in TASK-007. TASK-008 will add pathfinding to avoid colliders more gracefully.
- **ASSUMPTION-03.** The double-click window of 300 ms is comfortable for users. This is a common default; if users report issues, it can be tuned.
- **ASSUMPTION-04.** The `RUN_SPEED = 5.8` value is a good balance between visible speed-up and not breaking the animation blend. The run animation triggers at 4.2, so 5.8 is well above the threshold.
- **ASSUMPTION-05.** The click target is not keyboard-accessible in TASK-007. TASK-008 or a future accessibility task may add a "move to focused tile" shortcut.

### Risks and mitigations

| Risk                                                      | Mitigation                                                                                                                                                                       |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Click-to-move feels unresponsive if the camera is moving. | The `screenToWorld` function uses the camera's current position, which includes the follow offset. The camera smoothing is fast enough (3.2 factor) that the target is accurate. |
| Double-click is hard to trigger on slow devices.          | The 300 ms window is generous. If users report issues, the window can be increased to 400 ms.                                                                                    |
| A malicious client spoofs `running: true` to move faster. | The server clamps step length to `RUN_SPEED`, so the client cannot exceed 5.8 units/s. This is a 70% speed increase over walking, which is acceptable for a prototype.           |
| The click target is unreachable (inside a collider).      | `moveWithCollision` slides the avatar along the collider. TASK-008 will add pathfinding to avoid this.                                                                           |
| The Settings panel becomes too crowded.                   | The control mode section is compact (two buttons). If more options are added in the future, the panel can be reorganized.                                                        |

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** The task adds a new control mode, extends the protocol, and changes the player-facing controls. The Game Codex and Engineering Manual must reflect the new behavior.
- **Game Codex:** `docs/game/controls.md` — update the "Controls at a glance" table to include click-to-move and double-click run. Add a new section "Control modes" explaining click vs. keyboard. Update the "Mobile and small screens" section to note that click-to-move is not yet touch-enabled. `docs/game/systems.md` — update the "Limits and cadence" table to include `RUN_SPEED = 5.8`. Update the "Server authority" table to note that the server validates the `running` flag. Update the "Character animation" section to note that Run is now playable via double-click.
- **Engineering Manual:** `docs/technical/networking.md` — update the "Protocol v1" section to document the optional `running` field on the `move` message. Explain the backward-compatibility reasoning (additive extension, no version bump). `docs/technical/testing.md` — note that the click-to-move logic has pure-function tests (`screenToWorld`) and integration tests (server validation).
- **ADRs:** `none` — The protocol extension follows the same pattern as TASK-003 (additive field, no version bump). No durable decision is needed.
- **Templates/governance:** `none` — No changes to templates or governance.
- **Root/project docs:** `none` — No changes to `README.md` or `THIRD_PARTY_NOTICES.md`.
- **Historical records:** `docs/tasks/TASK-007.md` — the Orchestrator updates the task record with the spec path, implementation status, review result, and verification evidence. `docs/specs/TASK-007-click-to-move.md` — this spec. `docs/reviews/TASK-007/evidence.md` — the Reviewer's evidence (created during review).
- **Validation:** `npx pnpm docs:check`; manual checks: confirm the new i18n keys are quoted in `docs/game/controls.md`, confirm the protocol extension is documented in `docs/technical/networking.md`, confirm the `RUN_SPEED` value is in the "Limits and cadence" table in `docs/game/systems.md`.
