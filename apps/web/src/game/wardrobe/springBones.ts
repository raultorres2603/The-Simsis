import * as THREE from 'three';

/**
 * TASK-059 spring bones: a small, deterministic secondary-motion solver for
 * chains of `THREE.Bone`s (hair strands, ponytails, bag straps, hood strings).
 *
 * The model is the usual tail-follow spring (as in VRM spring bones): each
 * joint tracks the world position of its tail with Verlet inertia, a stiffness
 * pull back to the animated rest direction, drag and gravity, keeps its length,
 * is pushed out of sphere colliders, and then rotates its bone to point at the
 * tail. The solver
 *
 * - runs at a fixed timestep (`hz`), so the result depends only on the input
 *   pose sequence, never on the frame rate;
 * - caps the steps per frame and resets after a teleport, so a long frame or a
 *   respawn cannot explode the chain;
 * - interpolates the last two steps for display, so a 20 Hz update on Low still
 *   moves smoothly;
 * - with `hz = 0` holds every joint at its animated rest direction.
 *
 * It owns no GPU resources. `dispose()` restores the rest rotations.
 */

export interface SpringSettings {
  /** Pull back to the rest direction, per second. 0.5-4 is typical. */
  readonly stiffness: number;
  /** Velocity loss per step, 0..1. */
  readonly drag: number;
  /** Gravity strength in metres per second squared along `gravityDir`. */
  readonly gravity: number;
  /** World direction of gravity (normalized by the solver). */
  readonly gravityDir?: readonly [number, number, number];
  /** Radius of each tail for collisions, in world metres. */
  readonly hitRadius: number;
  /** Largest swing away from the rest direction, in radians (0 = unlimited). */
  readonly maxAngle?: number;
}

export interface SphereCollider {
  /** Object the sphere follows (usually a bone). */
  readonly object: THREE.Object3D;
  /** Centre in the object's local space. */
  readonly offset: THREE.Vector3;
  /** Radius in world metres. */
  readonly radius: number;
}

export interface SpringChainInput {
  /** Bones from root to tip; each bone after the first is a child of the previous one. */
  readonly bones: readonly THREE.Bone[];
  /** Tail of the last bone in its local space (the chain needs a length at the tip). */
  readonly tipOffset: THREE.Vector3;
  readonly settings: SpringSettings;
}

interface Joint {
  readonly bone: THREE.Bone;
  readonly restQuaternion: THREE.Quaternion;
  /** Rest tail direction in the bone's local space (unit). */
  readonly localTailDir: THREE.Vector3;
  /** Local tail position (child position or tip offset). */
  readonly localTail: THREE.Vector3;
  readonly length: number;
  readonly currentTail: THREE.Vector3;
  readonly prevTail: THREE.Vector3;
  readonly stepFrom: THREE.Quaternion;
  readonly stepTo: THREE.Quaternion;
  readonly settings: SpringSettings;
  readonly gravityDir: THREE.Vector3;
}

const DEFAULT_GRAVITY_DIR = [0, -1, 0] as const;
/** At most this many fixed steps per rendered frame; extra time is dropped. */
const MAX_STEPS_PER_FRAME = 4;
/** A root move larger than this (metres) in one frame is a teleport. */
const TELEPORT_DISTANCE = 1.5;

const tmpWorldPos = new THREE.Vector3();
const IDENTITY = new THREE.Quaternion();
const tmpParentQuat = new THREE.Quaternion();
const tmpRestDir = new THREE.Vector3();
const tmpNext = new THREE.Vector3();
const tmpInertia = new THREE.Vector3();
const tmpCenter = new THREE.Vector3();
const tmpDir = new THREE.Vector3();
const tmpDelta = new THREE.Quaternion();
const tmpWorldRest = new THREE.Quaternion();
const tmpInvParent = new THREE.Quaternion();
const tmpRootPos = new THREE.Vector3();
const tmpScale = new THREE.Vector3();

function worldTail(joint: Joint, target: THREE.Vector3): THREE.Vector3 {
  return target.copy(joint.localTail).applyMatrix4(joint.bone.matrixWorld);
}

export class SpringBoneSystem {
  private readonly joints: Joint[] = [];
  private readonly chainRoots: THREE.Bone[] = [];
  private readonly colliders: SphereCollider[];
  private accumulator = 0;
  private hz: number;
  private readonly lastRoot = new THREE.Vector3();
  private hasLastRoot = false;
  private initialized = false;
  /** Steps run since creation (for tests and the dev stats hook). */
  stepCount = 0;

  constructor(
    chains: readonly SpringChainInput[],
    colliders: readonly SphereCollider[],
    hz: number,
  ) {
    this.colliders = [...colliders];
    this.hz = hz;
    for (const chain of chains) {
      if (chain.bones.length === 0) continue;
      this.chainRoots.push(chain.bones[0]!);
      chain.bones.forEach((bone, index) => {
        const child = chain.bones[index + 1];
        const localTail = child ? child.position.clone() : chain.tipOffset.clone();
        const length = localTail.length();
        if (!(length > 1e-6)) return;
        const dir = chain.settings.gravityDir ?? DEFAULT_GRAVITY_DIR;
        this.joints.push({
          bone,
          restQuaternion: bone.quaternion.clone(),
          localTailDir: localTail.clone().normalize(),
          localTail,
          length: 0,
          currentTail: new THREE.Vector3(),
          prevTail: new THREE.Vector3(),
          stepFrom: bone.quaternion.clone(),
          stepTo: bone.quaternion.clone(),
          settings: chain.settings,
          gravityDir: new THREE.Vector3(dir[0], dir[1], dir[2]).normalize(),
        });
      });
    }
  }

  get jointCount(): number {
    return this.joints.length;
  }

  setRate(hz: number): void {
    if (hz === this.hz) return;
    this.hz = hz;
    this.accumulator = 0;
    if (hz <= 0) this.restoreRest();
  }

  /** Puts every joint back to its rest rotation and re-seeds the tails. */
  reset(): void {
    this.restoreRest();
    this.initialized = false;
    this.accumulator = 0;
    this.hasLastRoot = false;
  }

  dispose(): void {
    this.restoreRest();
  }

  private restoreRest(): void {
    for (const joint of this.joints) {
      joint.bone.quaternion.copy(joint.restQuaternion);
      joint.stepFrom.copy(joint.restQuaternion);
      joint.stepTo.copy(joint.restQuaternion);
    }
  }

  private refreshWorld(): void {
    for (const root of this.chainRoots) root.updateWorldMatrix(true, true);
    for (const collider of this.colliders) collider.object.updateWorldMatrix(true, false);
  }

  private seed(): void {
    for (const joint of this.joints) joint.bone.quaternion.copy(joint.restQuaternion);
    this.refreshWorld();
    for (const joint of this.joints) {
      worldTail(joint, joint.currentTail);
      joint.prevTail.copy(joint.currentTail);
      joint.bone.getWorldPosition(tmpWorldPos);
      (joint as { length: number }).length = joint.currentTail.distanceTo(tmpWorldPos);
      joint.stepFrom.copy(joint.restQuaternion);
      joint.stepTo.copy(joint.restQuaternion);
    }
    this.initialized = true;
  }

  /**
   * Advances the simulation by a rendered frame of `delta` seconds and writes
   * the bone rotations. Call after the animation mixer has posed the skeleton.
   */
  update(delta: number): number {
    if (this.joints.length === 0) return 0;
    if (this.hz <= 0) {
      this.restoreRest();
      return 0;
    }
    if (!this.initialized) this.seed();

    // Teleport guard: a respawn or a seat snap re-seeds instead of whipping.
    const root = this.chainRoots[0]!;
    root.updateWorldMatrix(true, false);
    tmpRootPos.setFromMatrixPosition(root.matrixWorld);
    if (this.hasLastRoot && tmpRootPos.distanceTo(this.lastRoot) > TELEPORT_DISTANCE) {
      this.seed();
    }
    this.lastRoot.copy(tmpRootPos);
    this.hasLastRoot = true;

    const step = 1 / this.hz;
    // A NaN or infinite frame time would poison the accumulator for good.
    this.accumulator += Number.isFinite(delta) ? Math.max(0, delta) : 0;
    let steps = 0;
    while (this.accumulator >= step && steps < MAX_STEPS_PER_FRAME) {
      this.accumulator -= step;
      this.step(step);
      steps += 1;
    }
    if (steps === MAX_STEPS_PER_FRAME) this.accumulator = Math.min(this.accumulator, step);

    // Display: blend the last two steps by the leftover time.
    const alpha = Math.min(1, this.accumulator / step);
    for (const joint of this.joints) {
      joint.bone.quaternion.slerpQuaternions(joint.stepFrom, joint.stepTo, alpha);
    }
    return steps;
  }

  /** One fixed step of `dt` seconds. Public for deterministic tests. */
  step(dt: number): void {
    if (!this.initialized) this.seed();
    // The animated pose: rest rotations, then the parent chain's world matrices.
    for (const joint of this.joints) joint.bone.quaternion.copy(joint.restQuaternion);
    this.refreshWorld();

    for (const joint of this.joints) {
      const { bone, settings } = joint;
      // The previous joint was just rotated; refresh this bone's world matrix.
      bone.updateWorldMatrix(false, false);
      bone.getWorldPosition(tmpWorldPos);
      const parent = bone.parent;
      if (parent) parent.getWorldQuaternion(tmpParentQuat);
      else tmpParentQuat.identity();
      tmpWorldRest.copy(tmpParentQuat).multiply(joint.restQuaternion);
      tmpRestDir.copy(joint.localTailDir).applyQuaternion(tmpWorldRest);

      // Verlet: inertia + stiffness + gravity.
      tmpInertia.subVectors(joint.currentTail, joint.prevTail).multiplyScalar(1 - settings.drag);
      tmpNext
        .copy(joint.currentTail)
        .add(tmpInertia)
        .addScaledVector(tmpRestDir, settings.stiffness * dt * joint.length)
        .addScaledVector(joint.gravityDir, settings.gravity * dt * dt);

      // Keep the length.
      tmpDir.subVectors(tmpNext, tmpWorldPos);
      if (tmpDir.lengthSq() < 1e-12) tmpDir.copy(tmpRestDir);
      tmpDir.normalize();

      // Swing limit around the rest direction.
      if (settings.maxAngle && settings.maxAngle > 0) {
        const angle = tmpDir.angleTo(tmpRestDir);
        if (angle > settings.maxAngle) {
          tmpDelta.setFromUnitVectors(tmpRestDir, tmpDir);
          const t = settings.maxAngle / angle;
          tmpDelta.slerpQuaternions(IDENTITY, tmpDelta, t);
          tmpDir.copy(tmpRestDir).applyQuaternion(tmpDelta).normalize();
        }
      }
      tmpNext.copy(tmpWorldPos).addScaledVector(tmpDir, joint.length);

      // Sphere colliders.
      for (const collider of this.colliders) {
        tmpCenter.copy(collider.offset).applyMatrix4(collider.object.matrixWorld);
        const minDistance = collider.radius + settings.hitRadius;
        const offset = tmpNext.distanceTo(tmpCenter);
        if (offset < minDistance && offset > 1e-9) {
          tmpNext
            .sub(tmpCenter)
            .multiplyScalar(minDistance / offset)
            .add(tmpCenter);
          tmpDir.subVectors(tmpNext, tmpWorldPos).normalize();
          tmpNext.copy(tmpWorldPos).addScaledVector(tmpDir, joint.length);
        }
      }

      joint.prevTail.copy(joint.currentTail);
      joint.currentTail.copy(tmpNext);

      // Rotate the bone so its rest tail direction points at the new tail.
      tmpDelta.setFromUnitVectors(tmpRestDir, tmpDir);
      tmpInvParent.copy(tmpParentQuat).invert();
      joint.stepFrom.copy(joint.stepTo);
      joint.stepTo.copy(tmpInvParent).multiply(tmpDelta).multiply(tmpWorldRest);
      bone.quaternion.copy(joint.stepTo);
      bone.updateWorldMatrix(false, false);
    }
    this.stepCount += 1;
  }

  /** World tail positions, root to tip (tests and debugging). */
  tails(): THREE.Vector3[] {
    return this.joints.map((joint) => joint.currentTail.clone());
  }

  /** Mean world scale of the first chain root, for converting metres. */
  rootScale(): number {
    const root = this.chainRoots[0];
    if (!root) return 1;
    root.getWorldScale(tmpScale);
    return (Math.abs(tmpScale.x) + Math.abs(tmpScale.y) + Math.abs(tmpScale.z)) / 3;
  }
}
