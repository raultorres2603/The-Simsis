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

/** What the hand needs to get back to an open door, as a share of the act. */
const BACK_TO_DOOR = 0.1;
/** How long the body takes to get up from a handle, as a share of the act. */
const UP_FROM_DOOR = 0.17;
/** A door that falls open by itself is let go when its handle is this low, in metres. */
const FALLS_FROM = 0.55;

/** Whether a hand is on the door: from just before the arrival until it is open, and to close it. */
const isOnDoor = (
  bench: Workbench,
  t: number,
  { opens, closes }: DoorTimes,
  height: number,
): 'open' | 'close' | null => {
  if (bench.arriving === 0) return null;
  if (t < opens[1]) return t > opens[0] && height < FALLS_FROM ? null : 'open';
  return t > closes[0] - BACK_TO_DOOR && t < closes[1] ? 'close' : null;
};

/** The body goes down to a handle with the hand, and up again. */
function bendTo(
  bench: Workbench,
  handle: THREE.Vector3,
  t: number,
  { opens, closes }: DoorTimes,
): void {
  const opening = bench.arriving * (1 - ramp(t, opens[1], opens[1] + UP_FROM_DOOR));
  const closing =
    ramp(t, closes[0] - BACK_TO_DOOR, closes[0]) *
    (1 - ramp(t, closes[1], closes[1] + UP_FROM_DOOR));
  bench.stoop(handle, Math.max(opening, closing));
}

const point = new THREE.Vector3();

/**
 * One door, with the right hand. Returns whether that hand is busy with it. Before anything that asks where the
 * chest is: the body bends to the handle.
 */
export function workDoor(
  bench: Workbench,
  piece: ArticulatedPiece,
  t: number,
  times: DoorTimes,
  id = 'door',
): boolean {
  piece.open(id, openness(t, times));
  const handle = piece.handle(id, point);
  bendTo(bench, handle, t, times);
  const isBusy = isOnDoor(bench, t, times, handle.y) !== null;
  if (isBusy) bench.grip('right', handle);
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
  const right = piece.handle('door-1', point);
  bendTo(bench, right, t, times);
  const hand = isOnDoor(bench, t, times, Infinity);
  if (hand) bench.grip('right', right);
  if (hand === 'open') bench.grip('left', piece.handle('door-0', point));
  return hand;
}
