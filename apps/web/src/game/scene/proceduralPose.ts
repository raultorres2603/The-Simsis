import { getAnchoredExecution, type ActionId } from '@the-simsis/game-config';
import * as THREE from 'three';
import type { ActionOverlayState } from './actionStateMachine';

/**
 * Procedural lying pose for TASK-055:
 *
 * - The lying transform places the body on a bed. In the character frame (facing +Z) the head
 *   ends up towards local -X (the headboard) and the face points up. The bed anchor already lowers
 *   the hips to the mattress through the seated visual offset; this only turns the body and slides
 *   it onto the middle of the mattress.
 *   - `tilt` (procedural fallback): rotates the whole model about its hip joint.
 *   - `yaw` (licensed sleep clips): the clip already lays the Hip down with the head towards
 *     local -Z, about the same hip joint, so the model only turns +90° about Y.
 *
 * Every helper writes into caller-owned objects and allocates nothing per frame.
 */

/** Lying basis: body x → -Z, body up → -X (head to the headboard), body forward → +Y (face up). */
const LYING_QUATERNION = new THREE.Quaternion().setFromRotationMatrix(
  new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0, 0, -1),
    new THREE.Vector3(-1, 0, 0),
    new THREE.Vector3(0, 1, 0),
  ),
);
/** Turns a licensed lying clip's head direction (local -Z) to the headboard (local -X). */
const LYING_CLIP_YAW = new THREE.Quaternion().setFromAxisAngle(
  new THREE.Vector3(0, 1, 0),
  Math.PI / 2,
);
const IDENTITY = new THREE.Quaternion();

/** How the lying transform turns the body; see the module comment. */
export type LyingMode = 'tilt' | 'yaw';

export function isLyingAction(actionId: ActionId | null | undefined): boolean {
  return actionId ? getAnchoredExecution(actionId)?.pose === 'lying' : false;
}

function smooth(value: number): number {
  const t = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  return t * t * (3 - 2 * t);
}

/**
 * How far the body is laid down (0 upright, 1 flat) for the overlay state. Lying follows the
 * vertical window of the enter/exit transition, so the body tips over while the hips lower.
 */
export function lyingProgress(
  state: ActionOverlayState,
  actionId: ActionId | null | undefined,
  verticalProgress: number,
  seated: boolean,
): number {
  if (!isLyingAction(actionId)) return 0;
  if (state === 'sitDown') return smooth(verticalProgress);
  if (state === 'standUp') return smooth(1 - verticalProgress);
  if (state === 'sitting') return 1;
  if (state === 'talking' && seated) return 1;
  return 0;
}

const pivot = new THREE.Vector3();
const rotatedPivot = new THREE.Vector3();

/**
 * Writes the lying transform into `target`. `hipHeight` is the hip joint height in the target's
 * parent units; `inset` slides the body towards local -Z (the middle of the mattress).
 */
export function applyLyingTransform(
  target: THREE.Object3D,
  progress: number,
  hipHeight: number,
  inset: number,
  mode: LyingMode = 'tilt',
): void {
  const t = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
  if (t <= 0) {
    if (target.position.lengthSq() !== 0) target.position.set(0, 0, 0);
    if (!target.quaternion.equals(IDENTITY)) target.quaternion.identity();
    return;
  }
  target.quaternion.slerpQuaternions(
    IDENTITY,
    mode === 'yaw' ? LYING_CLIP_YAW : LYING_QUATERNION,
    t,
  );
  const height = Number.isFinite(hipHeight) ? hipHeight : 0;
  pivot.set(0, height, 0);
  rotatedPivot.copy(pivot).applyQuaternion(target.quaternion);
  const safeInset = Number.isFinite(inset) ? inset : 0;
  target.position
    .set(0, 0, -safeInset * t)
    .add(pivot)
    .sub(rotatedPivot);
}

/** Exposed for tests: the fully laid-down rotation. */
export function lyingQuaternion(): THREE.Quaternion {
  return LYING_QUATERNION.clone();
}
