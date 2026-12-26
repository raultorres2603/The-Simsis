import * as THREE from 'three';
import type { Hands } from '../delivery/hands';
import type { Pose } from '../delivery/pose';

/** Hands on a part wherever it is (TASK-084): on the points of its surface nearest to where they rest. */

/** From the middle of the body to each hand, and ahead, in metres. */
const APART = 0.24;
const AHEAD = 0.36;
/** Between these heights the arms are comfortable. */
const COMFORT = { low: 0.32, high: 1.32 } as const;
/** Smaller than this it is for one hand. */
const SMALL = 0.17;
/** From the surface to the middle of the palm. */
const PALM_AWAY = 0.018;

export interface Bodily {
  /** Of the character: x to their left, z ahead. */
  readonly frame: THREE.Matrix4;
  readonly inverse: THREE.Matrix4;
}

const scratch = {
  point: new THREE.Vector3(),
  local: new THREE.Vector3(),
  chest: new THREE.Vector3(),
  inwards: new THREE.Vector3(),
  turn: new THREE.Quaternion(),
};

/**
 * The point of a box where a hand that would like to be at `wish` touches it, and the way into it. All in
 * the frame of the character.
 */
function touch(
  wish: THREE.Vector3,
  half: THREE.Vector3,
  pose: Pose,
  { frame, inverse }: Bodily,
  inwards: THREE.Vector3,
): THREE.Vector3 {
  const { local, chest, turn } = scratch;
  turn.copy(pose.turn).invert();
  local.copy(wish).applyMatrix4(frame).sub(pose.position).applyQuaternion(turn);
  chest.set(0, wish.y, 0).applyMatrix4(frame).sub(pose.position).applyQuaternion(turn);
  local.clamp(inwards.copy(half).negate(), half);
  // The face that looks most at the body.
  let face = 0;
  let most = -Infinity;
  for (let axis = 0; axis < 3; axis += 1) {
    const outside = Math.abs(chest.getComponent(axis)) - half.getComponent(axis);
    if (outside > most) {
      most = outside;
      face = axis;
    }
  }
  const side = chest.getComponent(face) >= 0 ? 1 : -1;
  local.setComponent(face, side * (half.getComponent(face) + PALM_AWAY));
  inwards.set(0, 0, 0).setComponent(face, -side);
  inwards.applyQuaternion(pose.turn).transformDirection(inverse);
  return local.applyQuaternion(pose.turn).add(pose.position).applyMatrix4(inverse);
}

/** Both hands on a part, or the right one when it is small. `only` leaves the other hand free. */
export function holdPart(
  hands: Hands,
  half: THREE.Vector3,
  pose: Pose,
  body: Bodily,
  only?: 'left' | 'right',
): void {
  const { point, inwards } = scratch;
  const centre = point.copy(pose.position).applyMatrix4(body.inverse);
  const height = THREE.MathUtils.clamp(centre.y, COMFORT.low, COMFORT.high);
  const aside = THREE.MathUtils.clamp(centre.x, -0.3, 0.3);
  const isSmall = Math.max(half.x, half.y, half.z) * 2 < SMALL;
  for (const side of ['left', 'right'] as const) {
    if ((only && side !== only) || (!only && isSmall && side === 'left')) continue;
    const spread = isSmall ? 0 : side === 'left' ? APART : -APART;
    const wish = new THREE.Vector3(aside + spread, height, AHEAD);
    const at = touch(wish, half, pose, body, inwards);
    hands.hold(side, at, inwards, isSmall ? 0.65 : 0.22);
  }
}
