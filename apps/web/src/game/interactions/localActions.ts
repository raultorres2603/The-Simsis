import {
  ACTIONS,
  CONTACT_STEP_MAX,
  getSeatStaging,
  getAnchoredExecution,
  getInteractableById,
  getSeatPose,
  isInsideInteractableFootprint,
  type ActionId,
  type ResolvedActionAnchor,
} from '@the-simsis/game-config';
import type { Vec2 } from '@the-simsis/game-types';
import { localPlayerRuntime } from '../systems/localPlayer';
import type { CharacterActionPhase } from '../scene/characterAnimation';
import type { CharacterActionTransition, PendingMovement } from '../transitions';

export interface LocalActionTrigger {
  readonly actionId: ActionId;
  readonly phase: CharacterActionPhase;
  readonly revision: number;
  /** Client observation time; drives the Wave guard and Talk freshness. */
  readonly receivedAt: number;
  /** Positional payload for an anchored enter/exit. */
  readonly transition?: CharacterActionTransition;
  /** Occupied anchor for a resume without a positional payload. */
  readonly anchor?: ResolvedActionAnchor;
}

export interface LocalActionSeat {
  readonly objectId: string;
  readonly seatIndex: number;
  readonly actionId: ActionId;
}

export interface LocalActionSnapshot {
  readonly trigger: LocalActionTrigger | null;
  readonly seated: LocalActionSeat | null;
  /** True while a seat or an anchored/overlay action owns the body. */
  readonly blocked: boolean;
}

const listeners = new Set<() => void>();
let blockTimer: ReturnType<typeof setTimeout> | null = null;

let snapshot: LocalActionSnapshot = {
  trigger: localPlayerRuntime.actionTrigger,
  seated: localPlayerRuntime.seated,
  blocked: false,
};

/** How long the Wave button stays unavailable after a trigger. */
export function actionBlockDurationMs(actionId: ActionId, seated: boolean): number {
  if (seated) return Infinity;
  const execution = ACTIONS[actionId]?.execution;
  return execution ? execution.waveGuardMs : 0;
}

export function isActionBlocked(
  trigger: LocalActionTrigger | null,
  seated: boolean,
  now: number,
): boolean {
  if (seated) return true;
  if (!trigger) return false;
  const duration = actionBlockDurationMs(trigger.actionId, false);
  return Number.isFinite(duration) && now < trigger.receivedAt + duration;
}

function publish(): void {
  if (blockTimer !== null) {
    clearTimeout(blockTimer);
    blockTimer = null;
  }

  const trigger = localPlayerRuntime.actionTrigger;
  const seated = localPlayerRuntime.seated;
  const blocked = isActionBlocked(trigger, seated !== null, Date.now());

  snapshot = { trigger, seated, blocked };

  if (blocked && !seated && trigger) {
    const remaining =
      trigger.receivedAt + actionBlockDurationMs(trigger.actionId, false) - Date.now();
    const timer = setTimeout(() => publish(), Math.max(0, remaining) + 5);
    (timer as { unref?: () => void }).unref?.();
    blockTimer = timer;
  }

  for (const listener of listeners) listener();
}

export function subscribeLocalAction(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Stable snapshot for `useSyncExternalStore`; never allocates per frame. */
export function getLocalActionSnapshot(): LocalActionSnapshot {
  return snapshot;
}

function nextRevision(): number {
  return (localPlayerRuntime.actionTrigger?.revision ?? 0) + 1;
}

function anchorFromPose(pose: NonNullable<ReturnType<typeof getSeatPose>>): ResolvedActionAnchor {
  return {
    actionId: pose.actionId,
    objectId: pose.objectId,
    seatIndex: pose.seatIndex,
    surfaceHeight: pose.surfaceHeight,
    hipClearance: pose.hipClearance,
    collisionExemption: pose.collisionExemption,
    lyingInset: pose.lyingInset,
  };
}

/**
 * Stores the walk-to-anchor request. The avatar follower moves to `approach`; on
 * arrival `beginAnchored` locks the character to the seat.
 */
export function setPendingAction(
  objectId: string,
  seatIndex: number,
  actionId: ActionId,
  approach: { x: number; z: number },
): void {
  localPlayerRuntime.pendingSit = {
    objectId,
    seatIndex,
    actionId,
    approach: { x: approach.x, z: approach.z },
  };
}

export function cancelPendingSit(): void {
  localPlayerRuntime.pendingSit = null;
}

/**
 * Marks the seat held and starts the source-clip-aligned enter transition. The
 * character stays at the approach point until the overlay begins; the overlay
 * holds XZ until the clip's settle window. The server accepts the seat
 * immediately, so the local seat flag is set here.
 */
export function beginAnchored(objectId: string, seatIndex: number, actionId: ActionId): boolean {
  const object = getInteractableById(objectId);
  const execution = getAnchoredExecution(actionId);
  if (!object || !execution) {
    cancelPendingSit();
    return false;
  }

  const pose = getSeatPose(object, seatIndex, actionId);
  if (!pose) {
    cancelPendingSit();
    return false;
  }

  localPlayerRuntime.seated = { objectId, seatIndex, actionId };
  localPlayerRuntime.transition = 'sitting-down';
  localPlayerRuntime.pendingSit = null;
  localPlayerRuntime.clickTarget = null;
  localPlayerRuntime.activePath = null;
  localPlayerRuntime.recovery = null;
  localPlayerRuntime.running = false;
  localPlayerRuntime.moving = false;
  localPlayerRuntime.visualOffsetY = 0;
  localPlayerRuntime.pendingStandMovement = null;
  localPlayerRuntime.actionTrigger = {
    actionId,
    phase: 'enter',
    revision: nextRevision(),
    receivedAt: Date.now(),
    transition: {
      actionId,
      phase: 'enter',
      startPosition: { ...localPlayerRuntime.position },
      endPosition: { x: pose.position.x, z: pose.position.z },
      startRotation: localPlayerRuntime.rotation,
      endRotation: pose.rotation,
      clipPhase: execution.enterPhase,
      anchor: anchorFromPose(pose),
    },
  };
  publish();
  return true;
}

export interface CancelAnchoredOptions {
  readonly target?: Vec2;
  readonly running?: boolean;
}

/**
 * Cancels an anchored enter before it reaches the seat. The current XZ is
 * frozen exactly where it is; when that point is inside the target footprint,
 * a catalog recovery segment walks to the approach before any new destination
 * is applied. No backward or forward teleport occurs. The caller sends the
 * release action to free the server seat.
 *
 * @returns the release action id, or null when there was nothing to cancel.
 */
export function cancelAnchoredEntry(options: CancelAnchoredOptions = {}): ActionId | null {
  if (localPlayerRuntime.transition !== 'sitting-down') return null;
  const seated = localPlayerRuntime.seated;
  if (!seated) return null;

  const execution = getAnchoredExecution(seated.actionId);
  const releaseActionId = execution?.releaseActionId ?? 'stand';
  const object = getInteractableById(seated.objectId);
  const pose = object ? getSeatPose(object, seated.seatIndex, seated.actionId) : null;
  const current = { ...localPlayerRuntime.position };

  localPlayerRuntime.transition = null;
  localPlayerRuntime.seated = null;
  localPlayerRuntime.visualOffsetY = 0;
  localPlayerRuntime.pendingSit = null;
  localPlayerRuntime.pendingStandMovement = null;
  localPlayerRuntime.clickTarget = null;
  localPlayerRuntime.activePath = null;
  localPlayerRuntime.running = false;
  localPlayerRuntime.moving = false;
  localPlayerRuntime.position = current;

  if (object && pose && isInsideInteractableFootprint(object.id, current)) {
    // Scripted catalog segment: walk out to the approach at normal speed, then
    // apply the latest requested destination. Normal collision resumes after.
    localPlayerRuntime.recovery = {
      approach: { x: pose.approach.x, z: pose.approach.z },
      destination: options.target ? { x: options.target.x, z: options.target.z } : null,
      running: options.running ?? false,
    };
  } else if (options.target) {
    localPlayerRuntime.clickTarget = { x: options.target.x, z: options.target.z };
    localPlayerRuntime.running = options.running ?? false;
  }

  publish();
  return releaseActionId;
}

/**
 * Compatibility wrapper for callers that only need to cancel an in-flight
 * anchored enter. It uses the same freeze/recovery behavior and returns true
 * when a transition was actually cancelled.
 */
export function cancelSittingDown(): boolean {
  return cancelAnchoredEntry() !== null;
}

/**
 * Starts the source-clip-aligned exit transition. The server release is sent by
 * the caller at the same time; this function owns the local visual sampling and
 * the movement queued for after completion.
 */
export function standUpLocal(pendingMovement?: PendingMovement): boolean {
  const seated = localPlayerRuntime.seated;
  if (!seated || localPlayerRuntime.transition !== null) return false;

  const execution = getAnchoredExecution(seated.actionId);
  if (!execution) return false;

  const object = getInteractableById(seated.objectId);
  const pose = object ? getSeatPose(object, seated.seatIndex, seated.actionId) : null;
  const startPosition = { ...localPlayerRuntime.position };
  const startRotation = localPlayerRuntime.rotation;

  localPlayerRuntime.seated = null;
  localPlayerRuntime.transition = 'standing-up';
  localPlayerRuntime.pendingSit = null;
  localPlayerRuntime.pendingStandMovement = pendingMovement ?? null;
  localPlayerRuntime.clickTarget = null;
  localPlayerRuntime.activePath = null;
  localPlayerRuntime.recovery = null;
  localPlayerRuntime.running = false;
  localPlayerRuntime.moving = false;
  // A seat reached without the scripted step (a resume) still needs a way out.
  const exit = localPlayerRuntime.seatExit;
  if (
    object &&
    pose &&
    (!exit || Math.hypot(exit.x - pose.approach.x, exit.z - pose.approach.z) > CONTACT_STEP_MAX)
  ) {
    localPlayerRuntime.seatExit = getSeatStaging(object, seated.seatIndex)[0] ?? null;
  }
  localPlayerRuntime.actionTrigger = pose
    ? {
        actionId: seated.actionId,
        phase: 'exit',
        revision: nextRevision(),
        receivedAt: Date.now(),
        transition: {
          actionId: seated.actionId,
          phase: 'exit',
          startPosition,
          endPosition: { ...pose.approach },
          startRotation,
          endRotation: pose.approachRotation,
          clipPhase: execution.exitPhase,
          anchor: anchorFromPose(pose),
          ...(pendingMovement ? { pendingMovement } : {}),
        },
      }
    : {
        actionId: seated.actionId,
        phase: 'exit',
        revision: nextRevision(),
        receivedAt: Date.now(),
        anchor: {
          actionId: seated.actionId,
          objectId: seated.objectId,
          seatIndex: seated.seatIndex,
          surfaceHeight: 0,
          hipClearance: 0,
          collisionExemption: execution.collisionExemption,
        },
      };
  publish();
  return true;
}

/** Chat-triggered three-second talk overlay for the local character. */
export function triggerLocalTalk(): void {
  // A chat during a positional transition must not replace the transition
  // trigger; the bubble still shows, and the talk overlay starts only after the
  // character is seated or standing and the freshness remains.
  if (localPlayerRuntime.transition !== null) return;
  localPlayerRuntime.actionTrigger = {
    actionId: 'talk',
    phase: 'overlay',
    revision: nextRevision(),
    receivedAt: Date.now(),
  };
  publish();
}

/**
 * Plays a confirmed procedural gesture (eat/drink) on the local character. It is
 * triggered only after the room confirms the consumption, never optimistically.
 */
export function triggerLocalGesture(actionId: ActionId): void {
  if (localPlayerRuntime.transition !== null) return;
  if (!ACTIONS[actionId] || ACTIONS[actionId].execution.mode !== 'overlay') return;
  localPlayerRuntime.actionTrigger = {
    actionId,
    phase: 'overlay',
    revision: nextRevision(),
    receivedAt: Date.now(),
  };
  publish();
}

/**
 * Clears seats and overlays when the room connection ends. A reconnect has no
 * durable player identity, so the next session must start standing; if the
 * player was seated, they are placed on the walkable approach point.
 */
export function resetLocalActionState(): void {
  if (
    !localPlayerRuntime.seated &&
    !localPlayerRuntime.pendingSit &&
    !localPlayerRuntime.actionTrigger &&
    !localPlayerRuntime.recovery
  ) {
    return;
  }

  const seated = localPlayerRuntime.seated;
  if (seated) {
    const object = getInteractableById(seated.objectId);
    const pose = object ? getSeatPose(object, seated.seatIndex, seated.actionId) : null;
    if (object && pose) {
      const clear = getSeatStaging(object, seated.seatIndex)[0] ?? pose.approach;
      localPlayerRuntime.position = { x: clear.x, z: clear.z };
      localPlayerRuntime.rotation = pose.approachRotation;
    }
  }

  localPlayerRuntime.seated = null;
  localPlayerRuntime.transition = null;
  localPlayerRuntime.visualOffsetY = 0;
  localPlayerRuntime.pendingSit = null;
  localPlayerRuntime.pendingStandMovement = null;
  localPlayerRuntime.clickTarget = null;
  localPlayerRuntime.activePath = null;
  localPlayerRuntime.recovery = null;
  localPlayerRuntime.seatExit = null;
  localPlayerRuntime.running = false;
  localPlayerRuntime.moving = false;
  localPlayerRuntime.actionTrigger = null;
  publish();
}
