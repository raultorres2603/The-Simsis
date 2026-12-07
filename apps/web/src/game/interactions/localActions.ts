import { ACTIONS, getInteractableById, getSeatPose } from '@the-simsis/game-config';
import { localPlayerRuntime } from '../systems/localPlayer';

export interface LocalActionTrigger {
  readonly kind: 'sit' | 'stand' | 'talk' | 'sitting';
  readonly revision: number;
  /** When the trigger was created, used to keep the Wave button blocked. */
  readonly at: number;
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

/** Locks the character to the seat and starts the sit-down animation. */
export function beginSit(objectId: string, seatIndex: number): boolean {
  const object = getInteractableById(objectId);
  const pose = object ? getSeatPose(object, seatIndex) : null;
  if (!pose) {
    cancelPendingSit();
    return false;
  }

  localPlayerRuntime.position = { x: pose.position.x, z: pose.position.z };
  localPlayerRuntime.rotation = pose.rotation;
  localPlayerRuntime.seated = { objectId, seatIndex };
  localPlayerRuntime.pendingSit = null;
  localPlayerRuntime.clickTarget = null;
  localPlayerRuntime.activePath = null;
  localPlayerRuntime.running = false;
  localPlayerRuntime.moving = false;
  localPlayerRuntime.actionTrigger = { kind: 'sit', revision: nextRevision(), at: Date.now() };
  publish();
  return true;
}

/**
 * Clears the seat and places the character on the catalog's walkable approach
 * point. Returns false when the player was not seated.
 */
export function standUpLocal(): boolean {
  const seated = localPlayerRuntime.seated;
  if (!seated) return false;

  const object = getInteractableById(seated.objectId);
  const pose = object ? getSeatPose(object, seated.seatIndex) : null;
  if (pose) {
    localPlayerRuntime.position = { x: pose.approach.x, z: pose.approach.z };
    localPlayerRuntime.rotation = pose.approachRotation;
  }

  localPlayerRuntime.seated = null;
  localPlayerRuntime.pendingSit = null;
  localPlayerRuntime.clickTarget = null;
  localPlayerRuntime.activePath = null;
  localPlayerRuntime.running = false;
  localPlayerRuntime.moving = false;
  localPlayerRuntime.standLockUntil = Date.now() + 600;
  localPlayerRuntime.actionTrigger = { kind: 'stand', revision: nextRevision(), at: Date.now() };
  publish();
  return true;
}

/** Chat-triggered three-second talk overlay for the local character. */
export function triggerLocalTalk(): void {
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
  localPlayerRuntime.pendingSit = null;
  localPlayerRuntime.clickTarget = null;
  localPlayerRuntime.activePath = null;
  localPlayerRuntime.running = false;
  localPlayerRuntime.moving = false;
  localPlayerRuntime.actionTrigger = null;
  publish();
}
