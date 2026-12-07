import {
  ACTIONS,
  SIT_DOWN_TRANSITION_SECONDS,
  STAND_UP_TRANSITION_SECONDS,
  getInteractableById,
  getSeatPose,
} from '@the-simsis/game-config';
import { localPlayerRuntime } from '../systems/localPlayer';
import type { CharacterActionTransition, PendingMovement } from '../transitions';

export interface LocalActionTrigger {
  readonly kind: 'sit' | 'stand' | 'talk' | 'sitting';
  readonly revision: number;
  /** When the trigger was created, used to keep the Wave button blocked. */
  readonly at: number;
  /** Positional payload for smooth sit/stand transitions. */
  readonly transition?: CharacterActionTransition;
}

export interface LocalActionSnapshot {
  readonly trigger: LocalActionTrigger | null;
  readonly seated: { readonly objectId: string; readonly seatIndex: number } | null;
  /** True while a seat or a sit/stand/talk overlay owns the body. */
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
export function actionBlockDurationMs(kind: LocalActionTrigger['kind'], seated: boolean): number {
  if (seated) return Infinity;
  if (kind === 'talk') return (ACTIONS.talk.duration ?? 3) * 1000 + 100;
  if (kind === 'stand') return 5000;
  if (kind === 'sit') return 600;
  return 0;
}

export function isActionBlocked(
  trigger: LocalActionTrigger | null,
  seated: boolean,
  now: number,
): boolean {
  if (seated) return true;
  if (!trigger) return false;
  const duration = actionBlockDurationMs(trigger.kind, false);
  return Number.isFinite(duration) && now < trigger.at + duration;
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
    const remaining = trigger.at + actionBlockDurationMs(trigger.kind, false) - Date.now();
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

/**
 * Stores the walk-to-seat request. The avatar follower moves to `approach`; on
 * arrival `beginSit` locks the character to the seat.
 */
export function setPendingSit(
  objectId: string,
  seatIndex: number,
  approach: { x: number; z: number },
): void {
  localPlayerRuntime.pendingSit = {
    objectId,
    seatIndex,
    approach: { x: approach.x, z: approach.z },
  };
}

export function cancelPendingSit(): void {
  localPlayerRuntime.pendingSit = null;
}

/**
 * Marks the seat held and starts a smooth approach → seat transition. The
 * character stays at the approach point until the overlay's first frame; the
 * overlay interpolates position and rotation from there. The server accepts
 * the seat immediately, so the local seat flag is set here.
 */
export function beginSit(objectId: string, seatIndex: number): boolean {
  const object = getInteractableById(objectId);
  const pose = object ? getSeatPose(object, seatIndex) : null;
  if (!pose) {
    cancelPendingSit();
    return false;
  }

  localPlayerRuntime.seated = { objectId, seatIndex };
  localPlayerRuntime.transition = 'sitting-down';
  localPlayerRuntime.pendingSit = null;
  localPlayerRuntime.clickTarget = null;
  localPlayerRuntime.activePath = null;
  localPlayerRuntime.running = false;
  localPlayerRuntime.moving = false;
  localPlayerRuntime.visualOffsetY = 0;
  localPlayerRuntime.pendingStandMovement = null;
  localPlayerRuntime.actionTrigger = {
    kind: 'sit',
    revision: nextRevision(),
    at: Date.now(),
    transition: {
      startPosition: { ...localPlayerRuntime.position },
      endPosition: { x: pose.position.x, z: pose.position.z },
      startRotation: localPlayerRuntime.rotation,
      endRotation: pose.rotation,
      durationMs: SIT_DOWN_TRANSITION_SECONDS * 1000,
    },
  };
  publish();
  return true;
}

/**
 * Cancels a sit-down before it reaches the seat. The caller is responsible for
 * sending `stand` to free the server seat and for choosing any new movement
 * target. The local position stays at the current interpolated point.
 */
export function cancelSittingDown(): boolean {
  if (localPlayerRuntime.transition !== 'sitting-down') return false;

  localPlayerRuntime.transition = null;
  localPlayerRuntime.seated = null;
  localPlayerRuntime.visualOffsetY = 0;
  localPlayerRuntime.pendingSit = null;
  localPlayerRuntime.pendingStandMovement = null;
  localPlayerRuntime.clickTarget = null;
  localPlayerRuntime.activePath = null;
  localPlayerRuntime.running = false;
  localPlayerRuntime.moving = false;
  publish();
  return true;
}

/**
 * Starts a smooth seat → approach transition. The server stand action is sent
 * by the caller at the same time; this function only owns the local visual
 * interpolation and the movement that should resume afterwards.
 */
export function standUpLocal(pendingMovement?: PendingMovement): boolean {
  const seated = localPlayerRuntime.seated;
  if (!seated || localPlayerRuntime.transition !== null) return false;

  const object = getInteractableById(seated.objectId);
  const pose = object ? getSeatPose(object, seated.seatIndex) : null;
  const startPosition = { ...localPlayerRuntime.position };
  const startRotation = localPlayerRuntime.rotation;

  localPlayerRuntime.seated = null;
  localPlayerRuntime.transition = 'standing-up';
  localPlayerRuntime.pendingSit = null;
  localPlayerRuntime.pendingStandMovement = pendingMovement ?? null;
  localPlayerRuntime.clickTarget = null;
  localPlayerRuntime.activePath = null;
  localPlayerRuntime.running = false;
  localPlayerRuntime.moving = false;
  localPlayerRuntime.actionTrigger = {
    kind: 'stand',
    revision: nextRevision(),
    at: Date.now(),
    transition: {
      startPosition,
      endPosition: pose ? { ...pose.approach } : startPosition,
      startRotation,
      endRotation: pose ? pose.approachRotation : startRotation,
      durationMs: STAND_UP_TRANSITION_SECONDS * 1000,
      ...(pendingMovement ? { pendingMovement } : {}),
    },
  };
  publish();
  return true;
}

/** Chat-triggered three-second talk overlay for the local character. */
export function triggerLocalTalk(): void {
  // A chat during a positional transition must not replace the transition
  // trigger; the bubble still shows, but the talk overlay waits for the next
  // chat after the character is seated or standing.
  if (localPlayerRuntime.transition !== null) return;
  localPlayerRuntime.actionTrigger = { kind: 'talk', revision: nextRevision(), at: Date.now() };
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
    !localPlayerRuntime.actionTrigger
  ) {
    return;
  }

  const seated = localPlayerRuntime.seated;
  if (seated) {
    const object = getInteractableById(seated.objectId);
    const pose = object ? getSeatPose(object, seated.seatIndex) : null;
    if (pose) {
      localPlayerRuntime.position = { x: pose.approach.x, z: pose.approach.z };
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
  localPlayerRuntime.running = false;
  localPlayerRuntime.moving = false;
  localPlayerRuntime.actionTrigger = null;
  publish();
}
