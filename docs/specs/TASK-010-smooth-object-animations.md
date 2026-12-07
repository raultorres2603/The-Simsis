# TASK-010: Smooth Object Animation Transitions

## Problem Statement

The current implementation has two related animation bugs when interacting with objects:

1. **Sit-down teleport/collision:** When the character approaches a bench to sit, it instantly teleports onto the bench and plays the sit-down animation while colliding with the bench geometry. The character sits ON the bench, but the transition is abrupt and visually jarring.

2. **Stand-up teleport:** When the player clicks elsewhere to stand up and move, the character instantly teleports away from the bench before the stand-up animation completes. The character should finish standing up before starting to walk.

Both bugs stem from the "instantaneous approach-to-seat lock" limitation documented in TASK-009. The animations have positional changes (root motion or keyframed positions), but we're snapping the character to the target position before the animation plays, causing visual glitches.

## Goals

- Smooth position interpolation during sit-down and stand-up animations.
- No visual collision with the bench during sit-down.
- Character completes stand-up animation before starting to walk.
- No teleportation when standing up and moving.
- Natural easing on position changes.
- Graceful handling of interruptions (player moves during transition).

## Technical Approach

### State Machine Extension

Add transition states between the current states:

**Current states:**

- `none` (walking/standing)
- `sitting` (idle sitting)
- `talking` (standing or sitting)
- `wave` (standing)

**New states:**

- `sitting-down` (transitioning from approach to sitting)
- `standing-up` (transitioning from sitting to standing/walking)

### Transition Flow

**Sit transition:**

1. Character walks to approach point (existing behavior).
2. Enter `sitting-down` state.
3. Start sit-down animation.
4. Over the animation duration, interpolate position from approach point to seat position.
5. When animation completes, enter `sitting` state.

**Stand transition:**

1. Player requests stand (click elsewhere, press movement key).
2. Enter `standing-up` state.
3. Clear any pending movement target temporarily.
4. Start stand-up animation.
5. Over the animation duration, interpolate position from seat to a "stand completion position" (near the approach point or slightly forward).
6. When animation completes, apply the pending movement target and start walking.

### Position Interpolation

During transitions:

- Track `transitionStart` (position), `transitionEnd` (position), `transitionStartTime`, `transitionDuration`.
- In the animation loop, compute `progress = (now - transitionStartTime) / transitionDuration`.
- Apply easing: `easedProgress = easeInOutCubic(progress)`.
- Interpolate position: `currentPosition = lerp(transitionStart, transitionEnd, easedProgress)`.
- When `progress >= 1.0`, transition is complete.

### Easing Function

Use ease-in-out cubic for natural motion:

```typescript
function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
```

This gives a smooth acceleration and deceleration, avoiding mechanical linear motion.

### Animation Duration

Query the animation clip duration from the GLB:

```typescript
const sitDownClip = getAnimationClip('sitDown');
const standUpClip = getAnimationClip('standUp');
const sitDownDuration = sitDownClip.duration; // seconds
const standUpDuration = standUpClip.duration; // seconds
```

If the clip duration is unavailable or unreasonable, use a fallback (e.g., 1.5 seconds).

### Interruption Handling

If the player requests movement during a transition:

- If `sitting-down`: cancel the transition, resume walking to the original movement target (or no target if none was set).
- If `standing-up`: queue the movement request, complete the stand-up transition, then apply the movement.

This prevents the character from getting stuck in an invalid state.

## Implementation Details

### Files to Modify

#### `packages/game-config/src/actionStateMachine.ts`

Add transition states and logic:

```typescript
export type ActionState =
  | { type: 'none' }
  | { type: 'sitting'; objectId: string; seatIndex: number }
  | {
      type: 'sitting-down';
      objectId: string;
      seatIndex: number;
      progress: number;
      startPosition: Vec2;
      endPosition: Vec2;
      startTime: number;
      duration: number;
    }
  | {
      type: 'standing-up';
      progress: number;
      startPosition: Vec2;
      endPosition: Vec2;
      startTime: number;
      duration: number;
      pendingMovement?: { target: Vec2; running: boolean };
    }
  | { type: 'talking'; clip: 'standing' | 'sitting'; endTime: number };

export function startSitDown(
  state: ActionState,
  objectId: string,
  seatIndex: number,
  startPosition: Vec2,
  endPosition: Vec2,
  duration: number,
): ActionState {
  return {
    type: 'sitting-down',
    objectId,
    seatIndex,
    progress: 0,
    startPosition,
    endPosition,
    startTime: performance.now(),
    duration,
  };
}

export function startStandUp(
  state: ActionState,
  startPosition: Vec2,
  endPosition: Vec2,
  duration: number,
  pendingMovement?: { target: Vec2; running: boolean },
): ActionState {
  return {
    type: 'standing-up',
    progress: 0,
    startPosition,
    endPosition,
    startTime: performance.now(),
    duration,
    pendingMovement,
  };
}

export function updateTransition(state: ActionState, now: number): ActionState {
  if (state.type === 'sitting-down') {
    const progress = Math.min(1, (now - state.startTime) / state.duration);
    if (progress >= 1) {
      return { type: 'sitting', objectId: state.objectId, seatIndex: state.seatIndex };
    }
    return { ...state, progress };
  }
  if (state.type === 'standing-up') {
    const progress = Math.min(1, (now - state.startTime) / state.duration);
    if (progress >= 1) {
      return { type: 'none' };
    }
    return { ...state, progress };
  }
  return state;
}

export function cancelTransition(state: ActionState): ActionState {
  if (state.type === 'sitting-down') {
    return { type: 'none' };
  }
  // Don't cancel standing-up; let it complete.
  return state;
}
```

#### `apps/web/src/game/scene/CharacterActionOverlay.tsx`

Implement position interpolation during transitions:

```typescript
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

useFrame(() => {
  const state = actionStateRef.current;
  const now = performance.now();
  const updatedState = updateTransition(state, now);
  actionStateRef.current = updatedState;

  if (updatedState.type === 'sitting-down') {
    const easedProgress = easeInOutCubic(updatedState.progress);
    const x = lerp(updatedState.startPosition.x, updatedState.endPosition.x, easedProgress);
    const z = lerp(updatedState.startPosition.z, updatedState.endPosition.z, easedProgress);
    localPlayerRuntime.position = { x, z };
  } else if (updatedState.type === 'standing-up') {
    const easedProgress = easeInOutCubic(updatedState.progress);
    const x = lerp(updatedState.startPosition.x, updatedState.endPosition.x, easedProgress);
    const z = lerp(updatedState.startPosition.z, updatedState.endPosition.z, easedProgress);
    localPlayerRuntime.position = { x, z };

    if (updatedState.progress >= 1 && updatedState.pendingMovement) {
      // Apply the pending movement after stand-up completes.
      localPlayerRuntime.clickTarget = updatedState.pendingMovement.target;
      localPlayerRuntime.running = updatedState.pendingMovement.running;
    }
  }
});
```

#### `apps/web/src/game/interactions/actionExecutor.ts`

Update the sit/stand execution to use transition states:

```typescript
async function executeSit(objectId: string, seatIndex: number): Promise<void> {
  const object = getInteractable(objectId);
  if (!object) return;

  const seat = object.seats[seatIndex];
  const approachPoint = computeApproachPoint(object, seat);

  // Walk to approach point.
  await walkTo(approachPoint);

  // Get animation duration.
  const sitDownClip = getAnimationClip('sitDown');
  const duration = sitDownClip?.duration ?? 1.5;

  // Start the transition.
  const startPosition = localPlayerRuntime.position;
  const endPosition = seat.position;
  actionStateRef.current = startSitDown(
    actionStateRef.current,
    objectId,
    seatIndex,
    startPosition,
    endPosition,
    duration,
  );

  // Start the sit-down animation.
  playAnimation('sitDown');

  // Wait for the animation to complete.
  await waitForAnimation('sitDown', duration);
}

async function executeStand(): Promise<void> {
  if (actionStateRef.current.type !== 'sitting') return;

  // Get animation duration.
  const standUpClip = getAnimationClip('standUp');
  const duration = standUpClip?.duration ?? 1.5;

  // Get pending movement target (if any).
  const pendingMovement = localPlayerRuntime.clickTarget
    ? { target: localPlayerRuntime.clickTarget, running: localPlayerRuntime.running }
    : undefined;

  // Clear the movement target temporarily.
  localPlayerRuntime.clickTarget = null;
  localPlayerRuntime.running = false;

  // Start the transition.
  const startPosition = localPlayerRuntime.position;
  const endPosition = computeStandPosition(actionStateRef.current); // Near the approach point.
  actionStateRef.current = startStandUp(
    actionStateRef.current,
    startPosition,
    endPosition,
    duration,
    pendingMovement,
  );

  // Start the stand-up animation.
  playAnimation('standUp');

  // Wait for the animation to complete.
  await waitForAnimation('standUp', duration);
}
```

#### `apps/web/src/game/systems/localPlayer.ts`

Track the action state:

```typescript
export const localPlayerRuntime = {
  // ... existing fields
  actionState: { type: 'none' } as ActionState,
};
```

#### Tests

Add tests to verify:

- Transition states are entered correctly.
- Position interpolation produces smooth motion.
- Easing function works as expected.
- Interruptions are handled gracefully.
- Animation durations are queried correctly.

## Acceptance Criteria

- Character walks to the approach point, then smoothly transitions to the sitting position during the sit-down animation.
- No visual collision with the bench during sit-down.
- Character completes the stand-up animation before starting to walk.
- No teleportation when standing up and moving.
- Smooth easing on position changes (ease-in-out cubic).
- Interruptions handled gracefully (cancel sit-down, queue stand-up movement).
- Transition duration matches the animation clip duration.
- Fallback duration (1.5s) used if clip duration is unavailable.

## Documentation

- Update `docs/game/characters.md` — describe smooth transitions.
- Update `docs/game/controls.md` — note the improved UX.
- Update `docs/technical/architecture.md` — describe transition states and interpolation.

## Open Questions

- What is the "stand completion position"? Options:
  - The approach point (where the character walked to before sitting).
  - A point slightly forward from the bench (more natural for standing up).
  - The current seat position (no movement, just stand up in place).

  **Recommendation:** Use the approach point, as it's the most natural and consistent with the sit-down transition.

- Should the character face the bench during sit-down/stand-up, or face the movement direction?

  **Recommendation:** Face the bench during sit-down (more natural), then rotate to face the movement direction during stand-up.

- What happens if the player clicks a different bench while transitioning?

  **Recommendation:** Queue the action. Complete the current transition, then execute the new sit action.

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** This task fixes animation transition bugs that affect the user experience. The changes to the action state machine and position interpolation need to be documented so future developers understand the smooth transition system.
- **Game Codex:**
  - `docs/game/characters.md` — **update.** Add a "Smooth Transitions" section explaining how the character smoothly interpolates position during sit-down and stand-up animations to avoid teleportation and visual collisions.
  - `docs/game/controls.md` — **update.** Add a note about the improved UX when sitting/standing, explaining that transitions are now smooth and natural.
- **Engineering Manual:**
  - `docs/technical/architecture.md` — **update.** Add a "Smooth Object Transitions" subsection explaining the transition states (sitting-down, standing-up), position interpolation with easing, and interruption handling.
  - `docs/technical/testing.md` — **update.** Add test coverage for transition states, position interpolation, and easing functions.
- **ADRs:** None required. This is a UX improvement, not an architectural decision.
