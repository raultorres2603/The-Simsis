import { getAnchoredExecution, type ActionId } from '@the-simsis/game-config';
import * as THREE from 'three';
import type { ActionOverlayState } from './actionStateMachine';

/**
 * Procedural poses for TASK-055:
 *
 * - The lying transform places the body on a bed. In the character frame (facing +Z) the head
 *   ends up towards local -X (the headboard) and the face points up. The bed anchor already lowers
 *   the hips to the mattress through the seated visual offset; this only turns the body and slides
 *   it onto the middle of the mattress.
 *   - `tilt` (procedural fallback): rotates the whole model about its hip joint.
 *   - `yaw` (licensed sleep clips): the clip already lays the Hip down with the head towards
 *     local -Z, about the same hip joint, so the model only turns +90° about Y.
 * - The hand-to-mouth gesture bends the right arm so the hand reaches the mouth, layered on top
 *   of whatever the mixer just posed. It aims bones in world space, so it does not depend on the
 *   rig's local bone axes. It is the fallback while the licensed drink clip is not loaded.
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

/** Envelope of the hand-to-mouth gesture: raise, hold at the mouth, lower. */
export function handToMouthWeight(elapsedMs: number, durationMs: number): number {
  if (!Number.isFinite(elapsedMs) || !Number.isFinite(durationMs) || durationMs <= 0) return 0;
  if (elapsedMs <= 0 || elapsedMs >= durationMs) return 0;
  const t = elapsedMs / durationMs;
  if (t < 0.25) return smooth(t / 0.25);
  if (t > 0.75) return smooth((1 - t) / 0.25);
  return 1;
}

export interface ArmChain {
  readonly upperArm: THREE.Object3D;
  readonly foreArm: THREE.Object3D;
  readonly hand: THREE.Object3D;
  readonly head: THREE.Object3D;
}

/** Finds the right arm chain by Mixamo-style names; null if any bone is missing. */
export function findRightArmChain(root: THREE.Object3D): ArmChain | null {
  let upperArm: THREE.Object3D | null = null;
  let foreArm: THREE.Object3D | null = null;
  let hand: THREE.Object3D | null = null;
  let head: THREE.Object3D | null = null;
  root.traverse((object) => {
    const name = object.name;
    if (!upperArm && /rightarm$/i.test(name)) upperArm = object;
    else if (!foreArm && /rightforearm$/i.test(name)) foreArm = object;
    else if (!hand && /righthand$/i.test(name)) hand = object;
    else if (!head && /head$/i.test(name)) head = object;
  });
  return upperArm && foreArm && hand && head ? { upperArm, foreArm, hand, head } : null;
}

const boneWorld = new THREE.Vector3();
const childWorld = new THREE.Vector3();
const targetWorld = new THREE.Vector3();
const current = new THREE.Vector3();
const desired = new THREE.Vector3();
const delta = new THREE.Quaternion();
const parentWorld = new THREE.Quaternion();
const parentInverse = new THREE.Quaternion();
const forward = new THREE.Vector3();
const up = new THREE.Vector3();
const rootQuaternion = new THREE.Quaternion();

/** Rotates `bone` (in world space) so `child` points at `target`, blended by `weight`. */
function aimBone(
  bone: THREE.Object3D,
  child: THREE.Object3D,
  target: THREE.Vector3,
  weight: number,
): void {
  bone.updateWorldMatrix(true, true);
  bone.getWorldPosition(boneWorld);
  child.getWorldPosition(childWorld);
  current.subVectors(childWorld, boneWorld);
  desired.subVectors(target, boneWorld);
  if (current.lengthSq() < 1e-10 || desired.lengthSq() < 1e-10) return;
  delta.setFromUnitVectors(current.normalize(), desired.normalize());
  delta.slerp(IDENTITY, 1 - weight);
  if (bone.parent) bone.parent.getWorldQuaternion(parentWorld);
  else parentWorld.identity();
  parentInverse.copy(parentWorld).invert();
  // local' = parent⁻¹ · delta · parent · local
  bone.quaternion.premultiply(parentWorld).premultiply(delta).premultiply(parentInverse);
}

/**
 * Bends the right arm towards the mouth after the mixer update. `root` is the character scene;
 * its world rotation gives the body's forward and up directions.
 */
export function applyHandToMouth(root: THREE.Object3D, chain: ArmChain, weight: number): void {
  if (!(weight > 0)) return;
  const w = Math.min(1, weight);
  root.getWorldQuaternion(rootQuaternion);
  forward.set(0, 0, 1).applyQuaternion(rootQuaternion);
  up.set(0, 1, 0).applyQuaternion(rootQuaternion);

  // Elbow forward and down from the shoulder, then the hand to just in front of the mouth.
  chain.upperArm.updateWorldMatrix(true, false);
  chain.upperArm.getWorldPosition(targetWorld);
  targetWorld.addScaledVector(forward, 0.17).addScaledVector(up, -0.2);
  aimBone(chain.upperArm, chain.foreArm, targetWorld, w);

  chain.head.updateWorldMatrix(true, false);
  chain.head.getWorldPosition(targetWorld);
  targetWorld.addScaledVector(forward, 0.13).addScaledVector(up, -0.02);
  aimBone(chain.foreArm, chain.hand, targetWorld, w);
}
