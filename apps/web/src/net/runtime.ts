import type { Vec2 } from '@the-simsis/game-types';

export interface RemoteRuntime {
  position: Vec2;
  rotation: number;
  moving: boolean;
  /** True while the player is locked to a seat. */
  seated: boolean;
}

/** High-frequency positions live outside React and are read inside useFrame. */
export const remoteRuntime = new Map<string, RemoteRuntime>();

export function setRemoteRuntime(
  id: string,
  runtime: Omit<RemoteRuntime, 'seated'> & { seated?: boolean },
): void {
  remoteRuntime.set(id, { ...runtime, seated: runtime.seated ?? false });
}

export function updateRemoteRuntime(
  id: string,
  position: Vec2,
  rotation: number,
  moving: boolean,
): void {
  const current = remoteRuntime.get(id);
  if (current) {
    current.position = position;
    current.rotation = rotation;
    current.moving = moving;
    current.seated = false;
  } else {
    remoteRuntime.set(id, { position, rotation, moving, seated: false });
  }
}

export function setRemoteSeated(
  id: string,
  seated: boolean,
  position?: Vec2,
  rotation?: number,
): void {
  const current = remoteRuntime.get(id);
  if (current) {
    if (position) current.position = position;
    if (numberIsFinite(rotation)) current.rotation = rotation;
    current.moving = false;
    current.seated = seated;
    return;
  }
  if (!position) return;
  remoteRuntime.set(id, {
    position,
    rotation: numberIsFinite(rotation) ? rotation : 0,
    moving: false,
    seated,
  });
}

export function getSeatedRemoteCircles(): { x: number; z: number }[] {
  const circles: { x: number; z: number }[] = [];
  for (const runtime of remoteRuntime.values()) {
    if (runtime.seated) circles.push(runtime.position);
  }
  return circles;
}

export function removeRemoteRuntime(id: string): void {
  remoteRuntime.delete(id);
}

export function clearRemoteRuntime(): void {
  remoteRuntime.clear();
}

function numberIsFinite(value: number | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
