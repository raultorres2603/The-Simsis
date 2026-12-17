import type { Vec2 } from '@the-simsis/game-types';
import { useGameStore } from '../../state/useGameStore';
import { localPlayerRuntime } from '../systems/localPlayer';
import { cancelPendingPlace } from './placeState';

/** Puts the local avatar at a spot chosen by the world rules and stops it. */
export function placeLocalPlayer(position: Vec2, rotation: number): void {
  cancelPendingPlace();
  localPlayerRuntime.position = { x: position.x, z: position.z };
  localPlayerRuntime.rotation = rotation;
  localPlayerRuntime.clickTarget = null;
  localPlayerRuntime.activePath = null;
  localPlayerRuntime.running = false;
  localPlayerRuntime.moving = false;
  localPlayerRuntime.pendingSit = null;
  localPlayerRuntime.recovery = null;
  localPlayerRuntime.seatExit = null;
  useGameStore.getState().setLocalPosition({ x: position.x, z: position.z });
}
