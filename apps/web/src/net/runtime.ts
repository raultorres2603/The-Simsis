import type { Vec2 } from '@the-simsis/game-types';

export interface RemoteRuntime {
  position: Vec2;
  rotation: number;
  moving: boolean;
}

/** High-frequency positions live outside React and are read inside useFrame. */
export const remoteRuntime = new Map<string, RemoteRuntime>();

export function setRemoteRuntime(id: string, runtime: RemoteRuntime): void {
  remoteRuntime.set(id, runtime);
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
  } else {
    remoteRuntime.set(id, { position, rotation, moving });
  }
}

export function removeRemoteRuntime(id: string): void {
  remoteRuntime.delete(id);
}

export function clearRemoteRuntime(): void {
  remoteRuntime.clear();
}
