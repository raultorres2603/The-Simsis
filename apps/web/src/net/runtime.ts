import type { ActionId, ResolvedActionAnchor } from '@the-simsis/game-config';
import { seatedObstacleCircles } from '@the-simsis/game-config';
import type { Vec2 } from '@the-simsis/game-types';
import type { CharacterActionTransition } from '../game/transitions';

export interface RemoteRuntime {
  position: Vec2;
  rotation: number;
  moving: boolean;
  /** True while the player is locked to a seat. */
  seated: boolean;
  /** Seat centre for server-parity collision, even while visually transitioning. */
  seatedPosition: Vec2 | null;
  /** Visual-only Y offset applied while seated. */
  visualOffsetY: number;
  /** Active smooth anchored enter/exit transition owned by the character overlay. */
  transition: 'sitting-down' | 'standing-up' | null;
  /** Payload copied onto the character action trigger. */
  actionTransition: CharacterActionTransition | null;
  /** Resolved seat geometry that survives after an exit clears occupancy. */
  anchor: ResolvedActionAnchor | null;
  /** Anchored action that owns the current pose. */
  actionId: ActionId | null;
}

/** High-frequency positions live outside React and are read inside useFrame. */
export const remoteRuntime = new Map<string, RemoteRuntime>();

export function setRemoteRuntime(
  id: string,
  runtime: Omit<
    RemoteRuntime,
    | 'seated'
    | 'seatedPosition'
    | 'visualOffsetY'
    | 'transition'
    | 'actionTransition'
    | 'anchor'
    | 'actionId'
  > & { seated?: boolean; actionId?: ActionId },
): void {
  const seated = runtime.seated ?? false;
  remoteRuntime.set(id, {
    ...runtime,
    seated,
    seatedPosition: seated ? { ...runtime.position } : null,
    visualOffsetY: 0,
    transition: null,
    actionTransition: null,
    anchor: null,
    actionId: runtime.actionId ?? null,
  });
}

export function updateRemoteRuntime(
  id: string,
  position: Vec2,
  rotation: number,
  moving: boolean,
): void {
  const current = remoteRuntime.get(id);
  if (current) {
    // The server ignores movement while seated, and the exit transition owns
    // the visual position until it completes. Ignore early move frames rather
    // than breaking the interpolation.
    if (current.seated || current.transition) return;
    current.position = position;
    current.rotation = rotation;
    current.moving = moving;
  } else {
    setRemoteRuntime(id, { position, rotation, moving });
  }
}

/**
 * Starts the same positional interpolation on a remote avatar. The resolved
 * transition already carries the source phase profile and anchor, so this
 * runtime record only tracks the current position and the server-parity seat
 * circle.
 */
export function beginRemoteTransition(
  id: string,
  transition: CharacterActionTransition,
  seated: boolean,
): void {
  const current = remoteRuntime.get(id);
  const next = {
    position: { x: transition.startPosition.x, z: transition.startPosition.z },
    rotation: transition.startRotation,
    moving: false,
    seated,
    seatedPosition: seated ? { x: transition.endPosition.x, z: transition.endPosition.z } : null,
    visualOffsetY: current?.visualOffsetY ?? 0,
    transition: transition.phase === 'enter' ? ('sitting-down' as const) : ('standing-up' as const),
    actionTransition: transition,
    anchor: transition.anchor,
    actionId: transition.actionId,
  };

  if (!current) {
    remoteRuntime.set(id, next);
    return;
  }

  Object.assign(current, next);
}

/** Frees a player who left before sitting down: they are still upright, so nothing plays. */
export function cancelRemoteTransition(id: string): void {
  const current = remoteRuntime.get(id);
  if (!current) return;
  Object.assign(current, {
    seated: false,
    seatedPosition: null,
    visualOffsetY: 0,
    transition: null,
    actionTransition: null,
    anchor: null,
    actionId: null,
  });
}

export function getSeatedRemoteCircles(): { x: number; z: number; radius: number }[] {
  const circles: { x: number; z: number; radius: number }[] = [];
  for (const runtime of remoteRuntime.values()) {
    if (!runtime.seated) continue;
    const seat = runtime.seatedPosition ?? runtime.position;
    circles.push(...seatedObstacleCircles(seat, runtime.rotation));
  }
  return circles;
}

export function removeRemoteRuntime(id: string): void {
  remoteRuntime.delete(id);
}

export function clearRemoteRuntime(): void {
  remoteRuntime.clear();
}
