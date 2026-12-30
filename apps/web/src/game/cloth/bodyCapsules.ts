import * as THREE from 'three';
import { jointOf, type BodyRig, type RigBone } from '../wardrobe/bodyRig';
import { CAPSULE_SIZE } from './clothColliders';

/** TASK-096: the body as capsules on its bones, measured once from the skin of each model. */
export interface BodyCapsule {
  readonly name: CapsuleName;
  /** Index in the skeleton. */
  readonly bone: number;
  /** Both ends and their radius, in bind units. */
  readonly a: THREE.Vector3;
  readonly b: THREE.Vector3;
  readonly radiusA: number;
  readonly radiusB: number;
}

const TORSO = { pelvis: 'Hips', waist: 'Spine', chest: 'Spine2' } as const;
/**
 * Bone, next joint, and how far along the way each end is. A calf is widest near the knee, and the
 * thigh ends past the joint: that is where the kneecap is when the leg bends.
 */
const LIMBS = {
  thighLeft: ['LeftUpLeg', 'LeftLeg', 0.12, 1.03],
  thighRight: ['RightUpLeg', 'RightLeg', 0.12, 1.03],
  calfLeft: ['LeftLeg', 'LeftFoot', 0.28, 0.96],
  calfRight: ['RightLeg', 'RightFoot', 0.28, 0.96],
  armLeft: ['LeftArm', 'LeftForeArm', 0.15, 0.95],
  armRight: ['RightArm', 'RightForeArm', 0.15, 0.95],
  forearmLeft: ['LeftForeArm', 'LeftHand', 0.15, 1.5],
  forearmRight: ['RightForeArm', 'RightHand', 0.15, 1.5],
  footLeft: ['LeftFoot', 'LeftToeBase', 0.1, 1.3],
  footRight: ['RightFoot', 'RightToeBase', 0.1, 1.3],
} as const satisfies Record<string, readonly [RigBone, RigBone, number, number]>;

export type CapsuleName = keyof typeof TORSO | keyof typeof LIMBS;

/** The share of the skin of a slice that is inside its circle: the rest is muscle and bone. */
const INSIDE = 0.9;
const SLICE = 3.5;

/** By the joints, which every clone of a body shares. */
const measured = new WeakMap<BodyRig['joints'], ReadonlyMap<CapsuleName, BodyCapsule>>();

/** The capsules of a body, for as long as its geometry is loaded. */
export function bodyCapsules(rig: BodyRig): ReadonlyMap<CapsuleName, BodyCapsule> {
  let capsules = measured.get(rig.joints);
  if (!capsules) {
    capsules = measureCapsules(rig);
    measured.set(rig.joints, capsules);
  }
  return capsules;
}

/** `ArmTwist` and `ForeArmTwist` are arms too, which the chains of the rig leave out. */
function limbOf(name: string): string {
  const side = name.includes('Left') ? 'left' : 'right';
  if (/Arm|Hand/.test(name)) return `${side} arm`;
  return /Leg|Foot|Toe/.test(name) ? `${side} leg` : '';
}

function measureCapsules(rig: BodyRig): ReadonlyMap<CapsuleName, BodyCapsule> {
  const skin = rig.parts.get('skin')!;
  const position = skin.geometry.getAttribute('position');
  const limbs = rig.skeleton.bones.map((bone) => limbOf(bone.name));
  const out = new Map<CapsuleName, BodyCapsule>();
  /** Skin near a plane across `axis` that takes part in the slice. */
  const slice = (at: THREE.Vector3, axis: THREE.Vector3, takes: (bone: number) => boolean) => {
    const points: THREE.Vector3[] = [];
    for (let i = 0; i < position.count; i += 1) {
      if (!takes(skin.dominant[i]!)) continue;
      const point = new THREE.Vector3().fromBufferAttribute(position, i);
      if (Math.abs(point.clone().sub(at).dot(axis)) < SLICE) points.push(point);
    }
    return points;
  };

  for (const [name, bone] of Object.entries(TORSO) as [CapsuleName, RigBone][]) {
    const at = jointOf(rig, bone);
    const up = new THREE.Vector3(0, 1, 0);
    const box = new THREE.Box3().setFromPoints(slice(at, up, (b) => !limbs[b]!.endsWith('arm')));
    const radius = (box.max.z - box.min.z) / 2;
    const half = Math.max(0.1, (box.max.x - box.min.x) / 2 - radius);
    const z = (box.max.z + box.min.z) / 2;
    out.set(name, {
      name,
      bone: rig.boneIndex.get(bone)!,
      a: new THREE.Vector3(-half, at.y, z),
      b: new THREE.Vector3(half, at.y, z),
      radiusA: radius,
      radiusB: radius,
    });
  }

  for (const [name, [bone, next, from, to]] of Object.entries(LIMBS) as [
    CapsuleName,
    (typeof LIMBS)[keyof typeof LIMBS],
  ][]) {
    const start = jointOf(rig, bone);
    const end = jointOf(rig, next);
    const axis = end.clone().sub(start).normalize();
    const index = rig.boneIndex.get(bone)!;
    const isSame = (b: number) => limbs[b] === limbs[index];
    const circle = (t: number) => {
      const at = start.clone().lerp(end, t);
      const points = slice(at, axis, isSame);
      if (points.length < 6) return { centre: at, radius: 2 };
      const centre = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3());
      centre.addScaledVector(axis, at.clone().sub(centre).dot(axis));
      const distances = points
        .map((point) => {
          const offset = point.clone().sub(centre);
          return offset.addScaledVector(axis, -offset.dot(axis)).length();
        })
        .sort((x, y) => x - y);
      return { centre, radius: distances[Math.floor(distances.length * INSIDE)]! };
    };
    const [first, last] = [circle(from), circle(Math.min(to, 0.96))];
    out.set(name, {
      name,
      bone: index,
      a: first.centre,
      b: to > 1 ? start.clone().lerp(end, to) : last.centre,
      radiusA: first.radius,
      radiusB: last.radius,
    });
  }
  return out;
}

const scratch = new THREE.Vector3();

/** Writes the capsules where the bones have them, in the world. `scale` is metres per bind unit. */
export function poseCapsules(
  capsules: readonly BodyCapsule[],
  bones: Float32Array,
  scale: number,
  out: Float32Array,
): void {
  for (let i = 0; i < capsules.length; i += 1) {
    const { bone, a, b, radiusA, radiusB } = capsules[i]!;
    const at = i * CAPSULE_SIZE;
    transform(scratch.copy(a), bones, bone * 16).toArray(out, at);
    out[at + 3] = radiusA * scale;
    transform(scratch.copy(b), bones, bone * 16).toArray(out, at + 4);
    out[at + 7] = radiusB * scale;
  }
}

function transform(point: THREE.Vector3, m: Float32Array, o: number): THREE.Vector3 {
  const { x, y, z } = point;
  return point.set(
    m[o]! * x + m[o + 4]! * y + m[o + 8]! * z + m[o + 12]!,
    m[o + 1]! * x + m[o + 5]! * y + m[o + 9]! * z + m[o + 13]!,
    m[o + 2]! * x + m[o + 6]! * y + m[o + 10]! * z + m[o + 14]!,
  );
}
