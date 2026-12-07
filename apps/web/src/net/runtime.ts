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
  /** Active smooth sit/stand transition owned by the character overlay. */
  transition: 'sitting-down' | 'standing-up' | null;
  /** Payload copied onto the character action trigger. */
  actionTransition: CharacterActionTransition | null;
}

/** High-frequency positions live outside React and are read inside useFrame. */
export const remoteRuntime = new Map<string, RemoteRuntime>();

export function setRemoteRuntime(
  id: string,
  runtime: Omit<
    RemoteRuntime,
    'seated' | 'seatedPosition' | 'visualOffsetY' | 'transition' | 'actionTransition'
  > & { seated?: boolean },
): void {
  const seated = runtime.seated ?? false;
  remoteRuntime.set(id, {
    ...runtime,
    seated,
    seatedPosition: seated ? { ...runtime.position } : null,
    visualOffsetY: 0,
    transition: null,
    actionTransition: null,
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
    // The server ignores movement while seated, and the stand-up transition
    // owns the visual position until it completes. Ignore early move frames
    // rather than breaking the interpolation.
    if (current.seated || current.transition) return;
    current.position = position;
    current.rotation = rotation;
    current.moving = moving;
  } else {
    setRemoteRuntime(id, { position, rotation, moving });
  }
}

/**
 * Starts the same positional interpolation on a remote avatar. The character
 * overlay consumes `actionTransition` through the action trigger; this runtime
 * record keeps the current position and the server-parity seat circle.
 */
export function beginRemoteTransition(
  id: string,
  kind: 'sit' | 'stand',
  startPosition: Vec2,
  startRotation: number,
  endPosition: Vec2,
  endRotation: number,
  durationMs: number,
  seated: boolean,
): void {
  const transition: CharacterActionTransition = {
    startPosition: { x: startPosition.x, z: startPosition.z },
    endPosition: { x: endPosition.x, z: endPosition.z },
    startRotation,
    endRotation,
    durationMs,
  };

  const current = remoteRuntime.get(id);
  if (!current) {
    remoteRuntime.set(id, {
      position: { x: startPosition.x, z: startPosition.z },
      rotation: startRotation,
      moving: false,
      seated,
      seatedPosition: seated ? { x: endPosition.x, z: endPosition.z } : null,
      visualOffsetY: 0,
      transition: kind === 'sit' ? 'sitting-down' : 'standing-up',
      actionTransition: transition,
    });
    return;
  }

  current.position = { x: startPosition.x, z: startPosition.z };
  current.rotation = startRotation;
  current.moving = false;
  current.seated = seated;
  current.seatedPosition = seated ? { x: endPosition.x, z: endPosition.z } : null;
  current.transition = kind === 'sit' ? 'sitting-down' : 'standing-up';
  current.actionTransition = transition;
}

export function getSeatedRemoteCircles(): { x: number; z: number }[] {
  const circles: { x: number; z: number }[] = [];
  for (const runtime of remoteRuntime.values()) {
    if (runtime.seated) circles.push(runtime.seatedPosition ?? runtime.position);
  }
  return circles;
}

export function removeRemoteRuntime(id: string): void {
  remoteRuntime.delete(id);
}

export function clearRemoteRuntime(): void {
  remoteRuntime.clear();
}
