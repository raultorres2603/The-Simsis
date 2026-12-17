import * as THREE from 'three';
import { classifyCharacterMesh, type CharacterMeshPart } from '../scene/characterTint';

/**
 * TASK-059 body analysis: what the garment and hair builders need to know
 * about a rigged Remy or Kate clone, all in the shared skinned-geometry space
 * ("bind space": every character mesh node is at identity, so the geometry of
 * each part lives in one frame).
 *
 * The result depends only on the shared source geometry and skeleton, so it is
 * cached by the body geometry and reused by every clone of the same model.
 */

export const BODY_HEIGHT_METRES = 1.75;

export type Side = 'Left' | 'Right';
export type ChainKind = 'arm' | 'leg' | 'torso';

/** Bone suffixes used by the builders (Mixamo names without the prefix). */
export const RIG_BONES = [
  'Hips',
  'Spine',
  'Spine1',
  'Spine2',
  'Neck',
  'Head',
  'LeftShoulder',
  'LeftArm',
  'LeftForeArm',
  'LeftHand',
  'RightShoulder',
  'RightArm',
  'RightForeArm',
  'RightHand',
  'LeftUpLeg',
  'LeftLeg',
  'LeftFoot',
  'LeftToeBase',
  'RightUpLeg',
  'RightLeg',
  'RightFoot',
  'RightToeBase',
] as const;

export type RigBone = (typeof RIG_BONES)[number];

export interface PartSource {
  readonly part: CharacterMeshPart;
  readonly mesh: THREE.SkinnedMesh;
  readonly geometry: THREE.BufferGeometry;
  /** Dominant bone per vertex (skeleton index). */
  readonly dominant: Int16Array;
}

export interface BodyRig {
  readonly key: string;
  readonly skeleton: THREE.Skeleton;
  /** The mesh whose bind matrix new skinned meshes copy. */
  readonly reference: THREE.SkinnedMesh;
  readonly parts: ReadonlyMap<CharacterMeshPart, PartSource>;
  /** Bone positions in bind space. */
  readonly joints: ReadonlyMap<RigBone, THREE.Vector3>;
  readonly boneIndex: ReadonlyMap<RigBone, number>;
  /** Bind-space units per metre (Remy and Kate differ by about 2x). */
  readonly unitsPerMetre: number;
  /** Bone index → the chain it belongs to. */
  readonly chainOf: Int8Array;
  /** Bone index → side (0 none, 1 left, 2 right). */
  readonly sideOf: Int8Array;
}

const rigCache = new WeakMap<THREE.BufferGeometry, BodyRig>();

function boneSuffix(name: string): string {
  return name.replace(/^mixamorig[:_]?/i, '');
}

export function dominantBones(geometry: THREE.BufferGeometry): Int16Array {
  const index = geometry.getAttribute('skinIndex');
  const weight = geometry.getAttribute('skinWeight');
  const out = new Int16Array(index.count);
  for (let i = 0; i < index.count; i += 1) {
    let best = 0;
    let bestWeight = -1;
    for (let k = 0; k < 4; k += 1) {
      const w = weight.getComponent(i, k);
      if (w > bestWeight) {
        bestWeight = w;
        best = index.getComponent(i, k);
      }
    }
    out[i] = best;
  }
  return out;
}

/**
 * Finds the skinned part meshes and the skeleton, and measures the bind pose.
 * Returns `null` when the model is not a recognised rigged character.
 */
export function analyzeBodyRig(root: THREE.Object3D): BodyRig | null {
  const parts = new Map<CharacterMeshPart, PartSource>();
  let reference: THREE.SkinnedMesh | null = null;
  root.traverse((object) => {
    if (!(object instanceof THREE.SkinnedMesh)) return;
    const part = classifyCharacterMesh(object.name);
    if (part === 'unknown' || parts.has(part)) return;
    if (part === 'skin') reference = object;
    parts.set(part, { part, mesh: object, geometry: object.geometry, dominant: new Int16Array() });
  });
  const ref = reference as THREE.SkinnedMesh | null;
  if (!ref) return null;

  const cached = rigCache.get(ref.geometry);
  if (cached) return rebindRig(cached, ref, parts);

  const skeleton = ref.skeleton;
  const boneIndex = new Map<RigBone, number>();
  const joints = new Map<RigBone, THREE.Vector3>();
  const bindInverse = ref.bindMatrixInverse;
  const boneWorld = new THREE.Matrix4();
  skeleton.bones.forEach((bone, i) => {
    const suffix = boneSuffix(bone.name) as RigBone;
    if (!(RIG_BONES as readonly string[]).includes(suffix) || boneIndex.has(suffix)) return;
    boneIndex.set(suffix, i);
    boneWorld.copy(skeleton.boneInverses[i]!).invert().premultiply(bindInverse);
    joints.set(suffix, new THREE.Vector3().setFromMatrixPosition(boneWorld));
  });
  for (const required of ['Hips', 'Spine2', 'Neck', 'Head', 'LeftArm', 'LeftUpLeg'] as const) {
    if (!joints.has(required)) return null;
  }

  const chainOf = new Int8Array(skeleton.bones.length);
  const sideOf = new Int8Array(skeleton.bones.length);
  skeleton.bones.forEach((bone, i) => {
    const suffix = boneSuffix(bone.name);
    const side = suffix.startsWith('Left') ? 1 : suffix.startsWith('Right') ? 2 : 0;
    sideOf[i] = side;
    if (/(Arm|ForeArm|Hand.*)$/.test(suffix) && side) chainOf[i] = 1;
    else if (/(UpLeg|Leg|Foot|Toe.*)$/.test(suffix) && side) chainOf[i] = 2;
    else chainOf[i] = 0;
  });

  // Height from the union of every part's bind-space bounds.
  const bounds = new THREE.Box3();
  for (const source of parts.values()) {
    source.geometry.computeBoundingBox();
    if (source.geometry.boundingBox) bounds.union(source.geometry.boundingBox);
  }
  const height = bounds.max.y - bounds.min.y;
  const rig: BodyRig = {
    key: ref.geometry.uuid,
    skeleton,
    reference: ref,
    parts: new Map(
      [...parts].map(([part, source]) => [
        part,
        { ...source, dominant: dominantBones(source.geometry) },
      ]),
    ),
    joints,
    boneIndex,
    unitsPerMetre: height > 0 ? height / BODY_HEIGHT_METRES : 100,
    chainOf,
    sideOf,
  };
  rigCache.set(ref.geometry, rig);
  return rig;
}

/** A cached rig for another clone: same geometry and measurements, this clone's meshes. */
function rebindRig(
  cached: BodyRig,
  reference: THREE.SkinnedMesh,
  meshes: Map<CharacterMeshPart, PartSource>,
): BodyRig {
  const parts = new Map<CharacterMeshPart, PartSource>();
  for (const [part, source] of cached.parts) {
    const mesh = meshes.get(part)?.mesh;
    if (mesh) parts.set(part, { ...source, mesh });
  }
  return { ...cached, skeleton: reference.skeleton, reference, parts };
}

export function jointOf(rig: BodyRig, bone: RigBone): THREE.Vector3 {
  const joint = rig.joints.get(bone);
  if (!joint) throw new Error(`rig has no ${bone}`);
  return joint;
}

/** Arm or leg polyline in bind space, root to tip. */
export function limbPath(rig: BodyRig, kind: 'arm' | 'leg', side: Side): THREE.Vector3[] {
  const names: RigBone[] =
    kind === 'arm'
      ? [`${side}Arm`, `${side}ForeArm`, `${side}Hand`]
      : [`${side}UpLeg`, `${side}Leg`, `${side}Foot`];
  return names.map((name) => jointOf(rig, name).clone());
}

/**
 * Where a point sits along a limb: 0 at the shoulder or hip, 1 at the elbow or
 * knee, 2 at the wrist or ankle (beyond 2 on the hand or foot).
 */
export function limbCoordinate(path: readonly THREE.Vector3[], point: THREE.Vector3): number {
  let best = Infinity;
  let coordinate = 0;
  const segment = new THREE.Vector3();
  const offset = new THREE.Vector3();
  for (let i = 0; i + 1 < path.length; i += 1) {
    const a = path[i]!;
    segment.subVectors(path[i + 1]!, a);
    const lengthSq = segment.lengthSq();
    const t = lengthSq > 0 ? offset.subVectors(point, a).dot(segment) / lengthSq : 0;
    const clamped = Math.min(i + 2 < path.length ? 1 : 1.6, Math.max(i === 0 ? -0.5 : 0, t));
    const distance = offset.copy(a).addScaledVector(segment, clamped).distanceToSquared(point);
    if (distance < best) {
      best = distance;
      coordinate = i + clamped;
    }
  }
  return coordinate;
}

/** Torso height: 0 at the hips joint, 1 at the neck joint. */
export function torsoCoordinate(rig: BodyRig, point: THREE.Vector3): number {
  const hips = jointOf(rig, 'Hips').y;
  const neck = jointOf(rig, 'Neck').y;
  return (point.y - hips) / (neck - hips);
}
