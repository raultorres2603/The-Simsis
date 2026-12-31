import * as THREE from 'three';
import type { BodyRig, RigBone } from '../wardrobe/bodyRig';

/**
 * Who crouches needs more cloth around both legs than a narrow skirt has: a few threads would take
 * all of the pull and open over a knee. On its bones the garment covers them. Cosine between thigh
 * and calf of the straighter leg where the cloth begins to follow the bones, and where it only does
 * that. A run bends one knee at a time and a seat bends both less.
 */
const CROUCH = { from: -0.1, to: -0.4 } as const;

const LEGS: readonly (readonly [RigBone, RigBone, RigBone])[] = [
  ['LeftUpLeg', 'LeftLeg', 'LeftFoot'],
  ['RightUpLeg', 'RightLeg', 'RightFoot'],
];

/** 0 on legs that are straight or seated, 1 with both knees folded. The bones are in the world. */
export function crouchOf(rig: BodyRig): number {
  let straighter = -1;
  for (const [hip, knee, foot] of LEGS) {
    jointInWorld(rig, knee, thigh).sub(jointInWorld(rig, hip, joint));
    jointInWorld(rig, foot, calf).sub(jointInWorld(rig, knee, joint));
    straighter = Math.max(straighter, thigh.normalize().dot(calf.normalize()));
  }
  return THREE.MathUtils.clamp((CROUCH.from - straighter) / (CROUCH.from - CROUCH.to), 0, 1);
}

function jointInWorld(rig: BodyRig, bone: RigBone, out: THREE.Vector3): THREE.Vector3 {
  return out.setFromMatrixPosition(rig.skeleton.bones[rig.boneIndex.get(bone)!]!.matrixWorld);
}

const thigh = new THREE.Vector3();
const calf = new THREE.Vector3();
const joint = new THREE.Vector3();
