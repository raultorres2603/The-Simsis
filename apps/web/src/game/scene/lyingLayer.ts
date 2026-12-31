import * as THREE from 'three';
import type { ArmRig, ArmSide, HandTarget } from './armRig';
import { createLegSolver } from './legRig';

/**
 * A whole body that somebody else places: sitting on the edge of a bed, lying down in it and turning over
 * (TASK-098). Unlike `workLayer` it follows nothing by itself: the same targets always give the same pose, so
 * everybody sees the same sleeper. All of it is in the world.
 */

export interface LimbTarget {
  readonly ankle: THREE.Vector3;
  /** Turn of the foot from how it stands in the rest pose. */
  readonly sole: THREE.Quaternion;
  /** Where the knee points. */
  readonly pole: THREE.Vector3;
}

export interface ReachTarget {
  readonly hand: HandTarget;
  /** Where the elbow points. */
  readonly pole: THREE.Vector3;
}

export interface LyingPose {
  /** From 0, as the clip has the body, to 1. */
  readonly weight: number;
  /** The joint of the hips. */
  readonly hips: THREE.Vector3;
  /** Turns from somebody who stands looking to +z. */
  readonly pelvis: THREE.Quaternion;
  readonly chest: THREE.Quaternion;
  readonly head: THREE.Quaternion;
  readonly legs: Readonly<Record<ArmSide, LimbTarget>>;
  readonly arms: Readonly<Record<ArmSide, ReachTarget>>;
}

export interface Lying {
  readonly pose: LyingPose;
  /** What carries them, for their clothes, and whether they move too much for loose cloth. */
  readonly support: 'seat' | 'back';
  readonly isTurning: boolean;
  readonly isAsleep: boolean;
}

export interface LyingLayer {
  /** Undoes the last frame. Call before the mixer. */
  restore(): void;
  apply(pose: LyingPose | null): void;
}

const SIDES = ['left', 'right'] as const satisfies readonly ArmSide[];
/** How far each bone of the back is on the way from the pelvis to the chest. */
const BACK = [
  ['Spine', 0.34],
  ['Spine1', 0.7],
  ['Spine2', 1],
] as const;
/** The same for the neck, from the chest to the head. */
export const NECK_SHARE = 0.55;

const AHEAD = new THREE.Vector3(0, 0, 1);

const baseName = (name: string): string => name.replace(/^mixamorig:?/, '');

/** Null when the rig misses a bone. Call at rest, before any animation. */
export function createLyingLayer(root: THREE.Object3D, arms: ArmRig): LyingLayer | null {
  const solver = createLegSolver(root);
  const bones = new Map<string, THREE.Object3D>();
  root.traverse((object) => {
    const name = baseName(object.name);
    if (!bones.has(name)) bones.set(name, object);
  });
  const hips = bones.get('Hips');
  if (!solver || !hips?.parent) return null;

  root.updateWorldMatrix(true, true);
  const rootInverse = root.getWorldQuaternion(new THREE.Quaternion()).invert();
  const restOf = (bone: THREE.Object3D): THREE.Quaternion =>
    bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(rootInverse);
  const back = BACK.flatMap(([name, share]) => {
    const bone = bones.get(name);
    return bone ? [{ bone, share, rest: restOf(bone) }] : [];
  });
  const neck = bones.get('Neck');
  const head = bones.get('Head');
  const hipsRest = restOf(hips);
  const neckRest = neck && restOf(neck);
  const headRest = head && restOf(head);
  const feet = new Map(solver.legs.map(({ side, foot }) => [side, restOf(foot)]));

  /** What this layer turns, as the clip left it and as the pose has it. */
  const turned = [
    hips,
    ...back.map(({ bone }) => bone),
    ...(neck ? [neck] : []),
    ...(head ? [head] : []),
    ...solver.legs.flatMap(({ thigh, shin, foot }) => [thigh, shin, foot]),
  ].map((bone) => ({ bone, clip: new THREE.Quaternion() }));
  const clipPlace = new THREE.Vector3();
  let isApplied = false;

  const parent = new THREE.Quaternion();
  const world = new THREE.Quaternion();
  const now = new THREE.Quaternion();
  const place = new THREE.Vector3();

  /** Turns a bone so that it is `turn` away from its rest. */
  const setTurn = (bone: THREE.Object3D, turn: THREE.Quaternion, rest: THREE.Quaternion): void => {
    world.copy(turn).multiply(rest);
    bone.quaternion.copy(bone.parent!.getWorldQuaternion(parent).invert().multiply(world));
    bone.updateWorldMatrix(false, false);
  };

  const poseTrunk = ({ hips: at, pelvis, chest, head: face }: LyingPose): void => {
    hips.position.copy(hips.parent!.worldToLocal(place.copy(at)));
    setTurn(hips, pelvis, hipsRest);
    for (const { bone, share, rest } of back)
      setTurn(bone, now.slerpQuaternions(pelvis, chest, share), rest);
    if (neck && neckRest) setTurn(neck, now.slerpQuaternions(chest, face, NECK_SHARE), neckRest);
    if (head && headRest) setTurn(head, face, headRest);
    hips.updateWorldMatrix(false, true);
  };

  const poseLegs = ({ legs }: LyingPose): void => {
    for (const leg of solver.legs) {
      const { ankle, sole, pole } = legs[leg.side === 'Left' ? 'left' : 'right'];
      world.copy(sole).multiply(feet.get(leg.side)!);
      const tilt = leg.foot.getWorldQuaternion(now).invert().premultiply(world);
      solver.reach(leg, ankle, pole, tilt);
    }
  };

  return {
    restore() {
      if (!isApplied) return;
      hips.position.copy(clipPlace);
      for (const { bone, clip } of turned) bone.quaternion.copy(clip);
      isApplied = false;
    },
    apply(pose) {
      if (!pose || pose.weight <= 0) return;
      isApplied = true;
      clipPlace.copy(hips.position);
      for (const { bone, clip } of turned) clip.copy(bone.quaternion);
      root.updateWorldMatrix(true, true);
      poseTrunk(pose);
      poseLegs(pose);
      if (pose.weight < 1) {
        hips.position.lerp(clipPlace, 1 - pose.weight);
        for (const { bone, clip } of turned) bone.quaternion.slerp(clip, 1 - pose.weight);
      }
      root.updateWorldMatrix(false, true);
      // Not a bend: the arms take from it how the character is turned.
      arms.bend(AHEAD, { lean: 0 });
      for (const side of SIDES) {
        const { hand, pole } = pose.arms[side];
        arms.pose(side, hand, pole, pose.weight);
      }
    },
  };
}
