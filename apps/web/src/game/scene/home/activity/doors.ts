import * as THREE from 'three';
import { ramp } from '../delivery/jobTimeline';
import type { ArticulatedPiece } from './articulated';
import type { Workbench } from './Workbench';

/** Opening and closing with the hands (TASK-087). Times are shares of the act. */

export interface DoorTimes {
  readonly opens: readonly [number, number];
  readonly closes: readonly [number, number];
}

/** How open a door is at a moment. */
export const openness = (t: number, { opens, closes }: DoorTimes): number =>
  ramp(t, ...opens) * (1 - ramp(t, ...closes));

/** Whether a hand is on the door: from the arrival until it is open, and to close it. */
const isOnDoor = (t: number, { opens, closes }: DoorTimes): 'open' | 'close' | null => {
  if (t <= 0) return null;
  if (t < opens[1]) return 'open';
  return t > closes[0] - 0.05 && t < closes[1] ? 'close' : null;
};

const point = new THREE.Vector3();

/** One door, with the right hand. Returns whether that hand is busy with it. */
export function workDoor(
  bench: Workbench,
  piece: ArticulatedPiece,
  t: number,
  times: DoorTimes,
  id = 'door',
): boolean {
  piece.open(id, openness(t, times));
  const isBusy = isOnDoor(t, times) !== null;
  if (isBusy) bench.grip('right', piece.handle(id, point));
  return isBusy;
}

/** The two doors of a cabinet: with both hands to open, and with the free one to close. */
export function workCabinet(
  bench: Workbench,
  piece: ArticulatedPiece,
  t: number,
  times: DoorTimes,
): 'open' | 'close' | null {
  const amount = openness(t, times);
  // The first door is on the left of who opens it.
  piece.open('door-0', amount);
  piece.open('door-1', amount);
  const hand = isOnDoor(t, times);
  if (hand) bench.grip('right', piece.handle('door-1', point));
  if (hand === 'open') bench.grip('left', piece.handle('door-0', point));
  return hand;
}
