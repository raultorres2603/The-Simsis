import * as THREE from 'three';

/**
 * Two-bone arm and finger posing for held items (TASK-070).
 *
 * Targets are world-space: where the wrist goes, where the fingers point and where the palm
 * faces. Bone axes are never assumed; each bone is turned from its rest orientation, measured once
 * before the first animation frame, so the same code drives both character rigs.
 */

export type ArmSide = 'left' | 'right';

export interface HandTarget {
  readonly wrist: THREE.Vector3;
  /** Direction from the wrist to the knuckles. */
  readonly fingers: THREE.Vector3;
  /** Direction the palm faces. */
  readonly palm: THREE.Vector3;
  /** 0 open hand, 1 fist. */
  curl: number;
}

export function createHandTarget(): HandTarget {
  return {
    wrist: new THREE.Vector3(),
    fingers: new THREE.Vector3(0, 0, 1),
    palm: new THREE.Vector3(0, -1, 0),
    curl: 0,
  };
}

interface RestBone {
  readonly bone: THREE.Object3D;
  /** Rest orientation in the character root's frame. */
  readonly rest: THREE.Quaternion;
}

interface Finger {
  readonly joints: readonly RestBone[];
  readonly thumb: boolean;
}

interface Arm {
  readonly side: ArmSide;
  readonly upper: RestBone;
  readonly fore: RestBone;
  readonly hand: RestBone;
  /** Inverse rest frames built from (bone direction, flexion direction). */
  readonly upperFrame: THREE.Quaternion;
  readonly foreFrame: THREE.Quaternion;
  readonly handFrame: THREE.Quaternion;
  readonly fingers: readonly Finger[];
}

export interface ArmRig {
  /** World position of the mouth: up and forward of the head bone, following how the head turns. */
  mouth(up: number, ahead: number, out: THREE.Vector3): THREE.Vector3;
  /** Undoes the last frame. Call before the mixer: it skips bones whose value did not change. */
  restore(): void;
  /** Bends the torso (`lean`) and the head (`nod`) forward, in radians. Call first each frame. */
  bend(forward: THREE.Vector3, lean: number, nod: number): void;
  shoulder(side: ArmSide, out: THREE.Vector3): THREE.Vector3;
  /** Upper arm, forearm and wrist-to-palm lengths in world units. */
  lengths(side: ArmSide): readonly [number, number, number];
  pose(side: ArmSide, target: HandTarget, pole: THREE.Vector3, weight: number): void;
}

const baseName = (name: string): string => name.replace(/^mixamorig:?/, '');

const matrix = new THREE.Matrix4();
const axisA = new THREE.Vector3();
const axisB = new THREE.Vector3();
const axisC = new THREE.Vector3();

/** Orientation whose X runs along `main` and Y along the part of `side` perpendicular to it. */
function frameOf(main: THREE.Vector3, side: THREE.Vector3, out: THREE.Quaternion) {
  axisA.copy(main).normalize();
  axisB.copy(side).addScaledVector(axisA, -side.dot(axisA));
  if (axisB.lengthSq() < 1e-8) {
    axisB.set(Math.abs(axisA.y) < 0.9 ? 0 : 1, Math.abs(axisA.y) < 0.9 ? 1 : 0, 0);
    axisB.addScaledVector(axisA, -axisB.dot(axisA));
  }
  axisB.normalize();
  axisC.crossVectors(axisA, axisB);
  return out.setFromRotationMatrix(matrix.makeBasis(axisA, axisB, axisC));
}

/** Largest share of the full stretch the solver uses, so an elbow never locks. */
const MAX_STRETCH = 0.985;

/** Elbow of a two-bone chain, bent towards `pole`; also pulls `wrist` into reach. */
export function solveElbow(
  shoulder: THREE.Vector3,
  wrist: THREE.Vector3,
  upper: number,
  fore: number,
  pole: THREE.Vector3,
  out: THREE.Vector3,
): THREE.Vector3 {
  axisA.subVectors(wrist, shoulder);
  const distance = axisA.length();
  if (distance < 1e-6) axisA.set(0, -1, 0);
  else axisA.divideScalar(distance);
  const reach = Math.min(
    (upper + fore) * MAX_STRETCH,
    Math.max(Math.abs(upper - fore) + 0.01, distance),
  );
  wrist.copy(shoulder).addScaledVector(axisA, reach);
  const along = (upper * upper - fore * fore + reach * reach) / (2 * reach);
  const height = Math.sqrt(Math.max(0, upper * upper - along * along));
  axisB.copy(pole).addScaledVector(axisA, -pole.dot(axisA));
  if (axisB.lengthSq() < 1e-8) axisB.set(0, 0, -1).addScaledVector(axisA, axisA.z);
  axisB.normalize();
  return out.copy(shoulder).addScaledVector(axisA, along).addScaledVector(axisB, height);
}

/** Null when the rig misses a bone the poses need. Call at rest, before any animation. */
export function createArmRig(root: THREE.Object3D): ArmRig | null {
  root.updateWorldMatrix(true, true);
  const rootInverse = root.getWorldQuaternion(new THREE.Quaternion()).invert();
  const bones = new Map<string, THREE.Object3D>();
  root.traverse((object) => {
    const name = baseName(object.name);
    if (!bones.has(name)) bones.set(name, object);
  });
  const restOf = (name: string): RestBone | null => {
    const bone = bones.get(name);
    return bone
      ? { bone, rest: bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(rootInverse) }
      : null;
  };
  const restPoint = (bone: THREE.Object3D) =>
    bone.getWorldPosition(new THREE.Vector3()).applyQuaternion(rootInverse);

  const createArm = (side: ArmSide): Arm | null => {
    const prefix = side === 'left' ? 'Left' : 'Right';
    const upper = restOf(`${prefix}Arm`);
    const fore = restOf(`${prefix}ForeArm`);
    const hand = restOf(`${prefix}Hand`);
    const middle = bones.get(`${prefix}HandMiddle1`);
    const index = bones.get(`${prefix}HandIndex1`);
    const pinky = bones.get(`${prefix}HandPinky1`);
    if (!upper || !fore || !hand || !middle || !index || !pinky) return null;
    const shoulderPoint = restPoint(upper.bone);
    const elbowPoint = restPoint(fore.bone);
    const wristPoint = restPoint(hand.bone);
    // At rest the arms are spread with the elbows folding forwards.
    const forwards = new THREE.Vector3(0, 0, 1);
    const inverseFrame = (from: THREE.Vector3, to: THREE.Vector3, towards: THREE.Vector3) =>
      frameOf(to.clone().sub(from), towards, new THREE.Quaternion()).invert();
    const fingers = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].map((finger): Finger => {
      const joints = [1, 2, 3]
        .map((joint) => restOf(`${prefix}Hand${finger}${joint}`))
        .filter((joint): joint is RestBone => joint !== null);
      return { joints, thumb: finger === 'Thumb' };
    });
    return {
      side,
      upper,
      fore,
      hand,
      upperFrame: inverseFrame(shoulderPoint, elbowPoint, forwards),
      foreFrame: inverseFrame(elbowPoint, wristPoint, forwards),
      handFrame: inverseFrame(
        wristPoint,
        restPoint(middle),
        restPoint(index).sub(restPoint(pinky)),
      ),
      fingers,
    };
  };

  const left = createArm('left');
  const right = createArm('right');
  const spine = bones.get('Spine');
  const headRest = restOf('Head');
  if (!left || !right || !spine || !headRest) return null;
  const head = headRest.bone;
  const headFrame = headRest.rest.clone().invert();
  const arms: Record<ArmSide, Arm> = { left, right };

  const saved = new Map<THREE.Object3D, THREE.Quaternion>();
  const touched: THREE.Object3D[] = [];
  const save = (bone: THREE.Object3D): void => {
    if (touched.includes(bone)) return;
    const slot = saved.get(bone);
    if (slot) slot.copy(bone.quaternion);
    else saved.set(bone, bone.quaternion.clone());
    touched.push(bone);
  };

  const parentWorld = new THREE.Quaternion();
  const local = new THREE.Quaternion();
  const world = new THREE.Quaternion();
  const turn = new THREE.Quaternion();
  const handWorld = new THREE.Quaternion();
  const shoulderPoint = new THREE.Vector3();
  const elbowPoint = new THREE.Vector3();
  const wristPoint = new THREE.Vector3();
  const upperDirection = new THREE.Vector3();
  const foreDirection = new THREE.Vector3();
  const hinge = new THREE.Vector3();
  const flex = new THREE.Vector3();
  const thumbSide = new THREE.Vector3();
  const curlAxis = new THREE.Vector3();
  const armLengths: Record<ArmSide, [number, number, number]> = {
    left: [0, 0, 0],
    right: [0, 0, 0],
  };

  const rootWorld = new THREE.Quaternion();
  const handActual = new THREE.Quaternion();

  /**
   * World orientation of `node`, from the local rotations below a known ancestor. Every joint
   * needs it, so it avoids rebuilding the matrices of the whole chain; the rig scales uniformly.
   */
  const orientationOf = (
    node: THREE.Object3D,
    ancestor: THREE.Object3D,
    ancestorWorld: THREE.Quaternion,
    out: THREE.Quaternion,
  ): THREE.Quaternion => {
    out.identity();
    for (let step: THREE.Object3D | null = node; step && step !== ancestor; step = step.parent) {
      out.premultiply(step.quaternion);
    }
    return out.premultiply(ancestorWorld);
  };

  /** Blends `bone` towards a world orientation. */
  const setWorld = (
    bone: THREE.Object3D,
    target: THREE.Quaternion,
    weight: number,
    ancestor: THREE.Object3D = root,
    ancestorWorld: THREE.Quaternion = rootWorld,
  ): void => {
    save(bone);
    orientationOf(bone.parent!, ancestor, ancestorWorld, parentWorld);
    local.copy(parentWorld).invert().multiply(target);
    bone.quaternion.slerp(local, weight);
  };

  const rotateWorld = (bone: THREE.Object3D, axis: THREE.Vector3, angle: number): void => {
    if (Math.abs(angle) < 1e-4) return;
    orientationOf(bone, root, rootWorld, world).premultiply(turn.setFromAxisAngle(axis, angle));
    setWorld(bone, world, 1);
  };

  /** Bones do not stretch, so each arm is measured once per frame at most. */
  const lengths = (side: ArmSide): readonly [number, number, number] => {
    const cached = armLengths[side];
    if (cached[0] > 0) return cached;
    const arm = arms[side];
    arm.hand.bone.updateWorldMatrix(true, false);
    shoulderPoint.setFromMatrixPosition(arm.upper.bone.matrixWorld);
    elbowPoint.setFromMatrixPosition(arm.fore.bone.matrixWorld);
    wristPoint.setFromMatrixPosition(arm.hand.bone.matrixWorld);
    cached[0] = shoulderPoint.distanceTo(elbowPoint);
    cached[1] = elbowPoint.distanceTo(wristPoint);
    cached[2] = cached[1] * 0.36;
    return cached;
  };

  return {
    mouth(up, ahead, out) {
      head.updateWorldMatrix(true, false);
      orientationOf(head, root, rootWorld, world).multiply(headFrame);
      wristPoint.setFromMatrixPosition(head.matrixWorld);
      return out.set(0, up, ahead).applyQuaternion(world).add(wristPoint);
    },
    restore() {
      for (const bone of touched) bone.quaternion.copy(saved.get(bone)!);
      touched.length = 0;
      armLengths.left[0] = 0;
      armLengths.right[0] = 0;
    },
    bend(forward, lean, nod) {
      root.getWorldQuaternion(rootWorld);
      // Turning up towards forward happens about the character's left.
      hinge.set(0, 1, 0).cross(forward).normalize();
      rotateWorld(spine, hinge, lean);
      rotateWorld(head, hinge, nod);
    },
    shoulder(side, out) {
      const bone = arms[side].upper.bone;
      bone.updateWorldMatrix(true, false);
      return out.setFromMatrixPosition(bone.matrixWorld);
    },
    lengths,
    pose(side, target, pole, weight) {
      if (!(weight > 0.001)) return;
      const arm = arms[side];
      const [upperLength, foreLength] = lengths(side);
      shoulderPoint.setFromMatrixPosition(arm.upper.bone.matrixWorld);
      wristPoint.copy(target.wrist);
      solveElbow(shoulderPoint, wristPoint, upperLength, foreLength, pole, elbowPoint);
      upperDirection.subVectors(elbowPoint, shoulderPoint).normalize();
      foreDirection.subVectors(wristPoint, elbowPoint).normalize();
      hinge.crossVectors(upperDirection, foreDirection);
      if (hinge.lengthSq() < 1e-8) hinge.crossVectors(upperDirection, pole).negate();
      hinge.normalize();

      flex.crossVectors(hinge, upperDirection);
      frameOf(upperDirection, flex, world).multiply(arm.upperFrame).multiply(arm.upper.rest);
      setWorld(arm.upper.bone, world, weight);

      // Thumb side of the hand: the third axis of (fingers, palm).
      if (side === 'right') thumbSide.crossVectors(target.fingers, target.palm);
      else thumbSide.crossVectors(target.palm, target.fingers);

      // The forearm shares the wrist's twist, as the two forearm bones do.
      flex.crossVectors(hinge, foreDirection).normalize();
      axisA.copy(thumbSide).addScaledVector(foreDirection, -thumbSide.dot(foreDirection));
      if (axisA.lengthSq() > 1e-4) flex.addScaledVector(axisA.normalize(), 0.9);
      frameOf(foreDirection, flex, world).multiply(arm.foreFrame).multiply(arm.fore.rest);
      setWorld(arm.fore.bone, world, weight);

      frameOf(target.fingers, thumbSide, handWorld).multiply(arm.handFrame);
      world.copy(handWorld).multiply(arm.hand.rest);
      setWorld(arm.hand.bone, world, weight);
      const hand = arm.hand.bone;
      handActual.copy(parentWorld).multiply(hand.quaternion);

      // Fingers fold towards the palm; the thumb folds across it.
      curlAxis.crossVectors(target.fingers, target.palm).normalize();
      for (const finger of arm.fingers) {
        finger.joints.forEach((joint, index) => {
          world.copy(handWorld).multiply(joint.rest);
          const angle = finger.thumb
            ? target.curl * (0.35 + index * 0.25)
            : target.curl * (index + 1) * 0.95;
          world.premultiply(turn.setFromAxisAngle(curlAxis, angle));
          setWorld(joint.bone, world, weight, hand, handActual);
        });
      }
    },
  };
}
