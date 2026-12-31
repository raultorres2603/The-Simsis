import * as THREE from 'three';
import { limitShoulder } from './jointLimits';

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
  /** The same for the index finger, when it lies along what the others hold (TASK-090). */
  index?: number;
}

export function createHandTarget(): HandTarget {
  return {
    wrist: new THREE.Vector3(),
    fingers: new THREE.Vector3(0, 0, 1),
    palm: new THREE.Vector3(0, -1, 0),
    curl: 0,
  };
}

const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'] as const;

interface RestBone {
  readonly bone: THREE.Object3D;
  /** Rest orientation in the character root's frame. */
  readonly rest: THREE.Quaternion;
}

interface Finger {
  readonly joints: readonly RestBone[];
  readonly name: (typeof FINGERS)[number];
}

interface Arm {
  readonly side: ArmSide;
  /** The collarbone, that goes with the arm when it reaches far. */
  readonly collar: THREE.Object3D | null;
  readonly upper: RestBone;
  readonly fore: RestBone;
  readonly hand: RestBone;
  /** Inverse rest frames built from (bone direction, flexion direction). */
  readonly upperFrame: THREE.Quaternion;
  readonly foreFrame: THREE.Quaternion;
  readonly handFrame: THREE.Quaternion;
  readonly fingers: readonly Finger[];
}

/** What the back and the head do for the hands, in radians, over the pose of the clip. */
export interface TorsoPose {
  /** Forward. */
  readonly lean: number;
  /** Turned to the left. */
  readonly twist?: number;
  /** Of the head alone, forward. */
  readonly nod?: number;
}

export interface ArmRig {
  /** World position of the mouth: up and forward of the head bone, following how the head turns. */
  mouth(up: number, ahead: number, out: THREE.Vector3): THREE.Vector3;
  /** Undoes the last frame. Call before the mixer: it skips bones whose value did not change. */
  restore(): void;
  /** Bends the back joint by joint. Call first each frame. */
  bend(forward: THREE.Vector3, torso: TorsoPose): void;
  /**
   * How much more the back has to bend for a hand to get to a point of the world, in radians: 0 when the arm is
   * long enough. After `bend`.
   */
  shortOf(side: ArmSide, wrist: THREE.Vector3, forward: THREE.Vector3): number;
  /** Turns the neck and the head to a point of the world, as far as a neck goes. After `bend`. */
  look(at: THREE.Vector3, weight: number): void;
  shoulder(side: ArmSide, out: THREE.Vector3): THREE.Vector3;
  /** Upper arm, forearm and wrist-to-palm lengths in world units. */
  lengths(side: ArmSide): readonly [number, number, number];
  pose(
    side: ArmSide,
    target: HandTarget,
    pole: THREE.Vector3,
    weight: number,
    previous?: THREE.Vector3,
  ): void;
}

/** How much of a bend each joint of the back takes. */
const BACK = [
  ['Spine', 0.45],
  ['Spine1', 0.32],
  ['Spine2', 0.23],
] as const;
/** A turn to the side is in the ribs. */
const TWIST = [0.2, 0.35, 0.45] as const;
/** Of a movement of the head, what the neck does. */
const NECK_SHARE = 0.4;
/** Radians that a neck turns the face away from where the clip has it. */
const NECK_LIMIT = THREE.MathUtils.degToRad(70);
const COLLAR = { onset: Math.PI / 6, maxLift: 0.24, retraction: 0.22 } as const;
/** Share of its length that an arm uses before the back helps it. */
const EASY_REACH = 0.93;
/** Metres for each radian. When bending hardly brings the shoulder nearer, it is no use. */
const LEAST_GAIN = 0.15;
/** Radians between the forearm and the fingers that a wrist can do. */
const WRIST_LIMIT = THREE.MathUtils.degToRad(70);

const baseName = (name: string): string => name.replace(/^mixamorig:?/, '');

const UP = new THREE.Vector3(0, 1, 0);
/** From the joint of the head to the eyes, in metres. */
const EYES_UP = 0.09;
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

const ELBOW = [5, 145] as const;

/** Law of cosines, with zero flexion at full extension. */
function span(upper: number, lower: number, degrees: number): number {
  return Math.sqrt(
    upper ** 2 + lower ** 2 + 2 * upper * lower * Math.cos(THREE.MathUtils.degToRad(degrees)),
  );
}

/** Elbow of a two-bone chain, bent towards `pole`; also pulls `wrist` into reach. */
export function solveElbow(
  shoulder: THREE.Vector3,
  wrist: THREE.Vector3,
  upper: number,
  fore: number,
  pole: THREE.Vector3,
  out: THREE.Vector3,
  limits: readonly [number, number] = ELBOW,
  previous?: THREE.Vector3,
): THREE.Vector3 {
  axisA.subVectors(wrist, shoulder);
  const distance = axisA.length();
  if (distance < 1e-6) axisA.set(0, -1, 0);
  else axisA.divideScalar(distance);
  const reach = Math.min(
    Math.min((upper + fore) * 0.985, span(upper, fore, limits[0])),
    Math.max(span(upper, fore, limits[1]), distance),
  );
  wrist.copy(shoulder).addScaledVector(axisA, reach);
  const along = (upper * upper - fore * fore + reach * reach) / (2 * reach);
  const height = Math.sqrt(Math.max(0, upper * upper - along * along));
  axisB.copy(pole).addScaledVector(axisA, -pole.dot(axisA));
  if (previous?.lengthSq()) {
    axisC.copy(previous).addScaledVector(axisA, -previous.dot(axisA)).normalize();
    if (axisB.lengthSq() < 1e-6) axisB.copy(axisC);
    else if (axisB.normalize().dot(axisC) < 0.5) axisB.addScaledVector(axisC, 1.2);
  }
  if (axisB.lengthSq() < 1e-8) {
    axisB.set(Math.abs(axisA.z) > 0.9 ? 1 : 0, 0, -1);
    axisB.addScaledVector(axisA, -axisB.dot(axisA));
  }
  axisB.normalize();
  previous?.copy(axisB);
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
    const fingers = FINGERS.map((finger): Finger => {
      const joints = [1, 2, 3]
        .map((joint) => restOf(`${prefix}Hand${finger}${joint}`))
        .filter((joint): joint is RestBone => joint !== null);
      return { joints, name: finger };
    });
    return {
      side,
      collar: bones.get(`${prefix}Shoulder`) ?? null,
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
  const headRest = restOf('Head');
  if (!left || !right || !bones.has('Spine') || !headRest) return null;
  const back = BACK.flatMap(([name, share], index) => {
    const bone = bones.get(name);
    return bone ? [{ bone, share, twist: TWIST[index]! }] : [];
  });
  const neck = bones.get('Neck');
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
  const fingers = new THREE.Vector3();
  const palm = new THREE.Vector3();
  const face = new THREE.Vector3();
  const wanted = new THREE.Vector3();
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

  /** Turns the head, and the neck its share. */
  const turnHead = (axis: THREE.Vector3, angle: number): void => {
    if (neck) rotateWorld(neck, axis, angle * NECK_SHARE);
    rotateWorld(head, axis, neck ? angle * (1 - NECK_SHARE) : angle);
  };

  /** Estimate humeral elevation before lifting the combined scapula/collar pivot. */
  const reachOut = (arm: Arm, wrist: THREE.Vector3, pole: THREE.Vector3, weight: number): void => {
    const upper = arm.upper.bone;
    upper.updateWorldMatrix(true, false);
    shoulderPoint.setFromMatrixPosition(upper.matrixWorld);
    if (!arm.collar) return;
    const [upperLength, foreLength] = lengths(arm.side);
    solveElbow(shoulderPoint, wristPoint.copy(wrist), upperLength, foreLength, pole, elbowPoint);
    const chest = arm.collar.parent!;
    orientationOf(chest, root, rootWorld, world);
    flex.set(0, -1, 0).applyQuaternion(world);
    const elevation = wanted.subVectors(elbowPoint, shoulderPoint).angleTo(flex);
    const lift = Math.min(COLLAR.maxLift, (elevation - COLLAR.onset) / 3) * weight;
    if (lift < 1e-3) return;
    hinge.set(0, COLLAR.retraction, 1).normalize().applyQuaternion(world);
    rotateWorld(arm.collar, hinge, arm.side === 'left' ? lift : -lift);
    upper.updateWorldMatrix(true, false);
    shoulderPoint.setFromMatrixPosition(upper.matrixWorld);
  };

  /** The axis the elbow folds about. */
  const elbowHinge = (pole: THREE.Vector3): void => {
    hinge.crossVectors(upperDirection, foreDirection);
    if (hinge.lengthSq() < 1e-8) hinge.crossVectors(upperDirection, pole).negate();
    hinge.normalize();
  };

  /** Turns the hand back towards the forearm when it asks for more than a wrist can do. */
  const spareWrist = (target: HandTarget, side: ArmSide): void => {
    fingers.copy(target.fingers).normalize();
    palm.copy(target.palm).addScaledVector(fingers, -target.palm.dot(fingers)).normalize();
    thumbSide.crossVectors(fingers, palm).multiplyScalar(side === 'right' ? 1 : -1);
    const lateral = THREE.MathUtils.clamp(
      foreDirection.dot(thumbSide),
      -Math.sin(Math.PI / 9),
      0.5,
    );
    const bend = THREE.MathUtils.clamp(
      Math.atan2(foreDirection.dot(palm), foreDirection.dot(fingers)),
      -WRIST_LIMIT,
      WRIST_LIMIT,
    );
    const length = Math.sqrt(1 - lateral * lateral);
    wanted
      .copy(fingers)
      .multiplyScalar(length * Math.cos(bend))
      .addScaledVector(palm, length * Math.sin(bend))
      .addScaledVector(thumbSide, lateral);
    turn.setFromUnitVectors(wanted, foreDirection);
    fingers.applyQuaternion(turn);
    palm.applyQuaternion(turn);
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
    bend(forward, { lean, twist = 0, nod = 0 }) {
      root.getWorldQuaternion(rootWorld);
      // Turning up towards forward happens about the character's left.
      hinge.set(0, 1, 0).cross(forward).normalize();
      for (const { bone, share, twist: twistShare } of back) {
        rotateWorld(bone, hinge, lean * share);
        rotateWorld(bone, UP, twist * twistShare);
      }
      turnHead(hinge, nod);
    },
    shortOf(side, wrist, forward) {
      const [upper, fore] = lengths(side);
      const bone = arms[side].upper.bone;
      bone.updateWorldMatrix(true, false);
      shoulderPoint.setFromMatrixPosition(bone.matrixWorld);
      wanted.subVectors(wrist, shoulderPoint);
      const missing = wanted.length() - (upper + fore) * EASY_REACH;
      if (missing <= 0) return 0;
      // Which way the shoulder goes for a bend of the back, and how much of that is towards the point.
      hinge.set(0, 1, 0).cross(forward).normalize();
      flex.setFromMatrixPosition(back[0]!.bone.matrixWorld).sub(shoulderPoint).negate();
      const gain = flex.cross(hinge).negate().dot(wanted.normalize());
      return gain > LEAST_GAIN ? missing / gain : 0;
    },
    look(at, weight) {
      if (weight < 1e-3) return;
      head.updateWorldMatrix(true, false);
      orientationOf(head, root, rootWorld, world).multiply(headFrame);
      face.set(0, 0, 1).applyQuaternion(world);
      // From the eyes, which are over the joint of the head.
      wanted.setFromMatrixPosition(head.matrixWorld).addScaledVector(UP, EYES_UP);
      wanted.subVectors(at, wanted).normalize();
      curlAxis.crossVectors(face, wanted);
      if (curlAxis.lengthSq() < 1e-8) return;
      turnHead(curlAxis.normalize(), Math.min(NECK_LIMIT, face.angleTo(wanted)) * weight);
    },
    shoulder(side, out) {
      const bone = arms[side].upper.bone;
      bone.updateWorldMatrix(true, false);
      return out.setFromMatrixPosition(bone.matrixWorld);
    },
    lengths,
    pose(side, target, pole, weight, previous) {
      if (!(weight > 0.001)) return;
      const arm = arms[side];
      const [upperLength, foreLength] = lengths(side);
      reachOut(arm, target.wrist, pole, weight);
      wristPoint.copy(target.wrist);
      solveElbow(
        shoulderPoint,
        wristPoint,
        upperLength,
        foreLength,
        pole,
        elbowPoint,
        ELBOW,
        previous,
      );
      upperDirection.subVectors(elbowPoint, shoulderPoint).normalize();
      foreDirection.subVectors(wristPoint, elbowPoint).normalize();
      if (arm.collar?.parent) {
        orientationOf(arm.collar.parent, root, rootWorld, world);
        limitShoulder(
          world,
          upperDirection,
          foreDirection,
          side === 'left' ? 1 : -1,
          lengths(side),
        );
      }
      spareWrist(target, side);
      elbowHinge(pole);

      flex.crossVectors(hinge, upperDirection);
      frameOf(upperDirection, flex, world).multiply(arm.upperFrame).multiply(arm.upper.rest);
      setWorld(arm.upper.bone, world, weight);

      // Thumb side of the hand: the third axis of (fingers, palm).
      if (side === 'right') thumbSide.crossVectors(fingers, palm);
      else thumbSide.crossVectors(palm, fingers);

      // The forearm shares the wrist's twist, as the two forearm bones do.
      flex.crossVectors(hinge, foreDirection).normalize();
      axisA.copy(thumbSide).addScaledVector(foreDirection, -thumbSide.dot(foreDirection));
      if (axisA.lengthSq() > 1e-4) flex.addScaledVector(axisA.normalize(), 0.9);
      frameOf(foreDirection, flex, world).multiply(arm.foreFrame).multiply(arm.fore.rest);
      setWorld(arm.fore.bone, world, weight);

      frameOf(fingers, thumbSide, handWorld).multiply(arm.handFrame);
      world.copy(handWorld).multiply(arm.hand.rest);
      setWorld(arm.hand.bone, world, weight);
      const hand = arm.hand.bone;
      handActual.copy(parentWorld).multiply(hand.quaternion);

      // Fingers fold towards the palm; the thumb folds across it.
      curlAxis.crossVectors(fingers, palm).normalize();
      for (const finger of arm.fingers) {
        const curl = finger.name === 'Index' ? (target.index ?? target.curl) : target.curl;
        finger.joints.forEach((joint, index) => {
          world.copy(handWorld).multiply(joint.rest);
          const angle =
            finger.name === 'Thumb' ? curl * (0.35 + index * 0.25) : curl * (index + 1) * 0.95;
          world.premultiply(turn.setFromAxisAngle(curlAxis, angle));
          setWorld(joint.bone, world, weight, hand, handActual);
        });
      }
    },
  };
}
