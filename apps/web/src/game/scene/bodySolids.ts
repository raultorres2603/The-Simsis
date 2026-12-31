import * as THREE from 'three';

/** TASK-099: the head and the trunk as ellipsoids on their bones, so that no hand goes through them. */

const SOLID = ['Head', 'Hips', 'Spine', 'Spine1', 'Spine2'] as const;
/** A little smaller than the skin: noses, ears and folds are not in it. */
const SHARE = 0.86;
/** Of the weight of a vertex, for its skin to be that of a bone. */
const DOMINANT = 0.6;

export interface SolidShape {
  readonly name: (typeof SOLID)[number];
  /** In the frame of the bone. */
  readonly centre: THREE.Vector3;
  readonly half: THREE.Vector3;
}

export interface BodySolid extends SolidShape {
  readonly bone: THREE.Object3D;
}

const baseName = (name: string): string => name.replace(/^mixamorig:?/, '');

/** By the geometry, which every clone of a body shares. */
const measured = new WeakMap<THREE.BufferGeometry, ReadonlyMap<string, THREE.Box3>>();

function boxesOf(mesh: THREE.SkinnedMesh): ReadonlyMap<string, THREE.Box3> {
  const known = measured.get(mesh.geometry);
  if (known) return known;
  const boxes = new Map<string, THREE.Box3>();
  const names = mesh.skeleton.bones.map(({ name }) => baseName(name));
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const point = new THREE.Vector3();
  for (let i = 0; i < position!.count; i += 1) {
    const slot = [0, 1, 2, 3].find((at) => skinWeight!.getComponent(i, at) > DOMINANT);
    if (slot === undefined) continue;
    const bone = skinIndex!.getComponent(i, slot);
    const name = names[bone]!;
    if (!SOLID.some((solid) => solid === name)) continue;
    point.fromBufferAttribute(position as THREE.BufferAttribute, i);
    point.applyMatrix4(mesh.bindMatrix).applyMatrix4(mesh.skeleton.boneInverses[bone]!);
    if (!boxes.has(name)) boxes.set(name, new THREE.Box3());
    boxes.get(name)!.expandByPoint(point);
  }
  measured.set(mesh.geometry, boxes);
  return boxes;
}

/** Empty for a character without the skin of the shipped bodies. */
export function bodySolids(root: THREE.Object3D): readonly BodySolid[] {
  const boxes = new Map<string, THREE.Box3>();
  const bones = new Map<string, THREE.Object3D>();
  root.traverse((object) => {
    const name = baseName(object.name);
    if (!bones.has(name)) bones.set(name, object);
    if (!(object instanceof THREE.SkinnedMesh) || !['Body', 'Face'].includes(object.name)) return;
    for (const [part, box] of boxesOf(object)) {
      boxes.set(part, box.clone().union(boxes.get(part) ?? box));
    }
  });
  return SOLID.flatMap((name) => {
    const box = boxes.get(name);
    const bone = bones.get(name);
    if (!box || !bone) return [];
    const half = box.getSize(new THREE.Vector3()).multiplyScalar(SHARE / 2);
    return [{ name, bone, centre: box.getCenter(new THREE.Vector3()), half }];
  });
}

const inverse = new THREE.Matrix4();
const inside = new THREE.Vector3();

/** Moves a point of the world to the skin when it is under it, and adds how much to `moved`. */
export function pushOut(
  solids: readonly BodySolid[],
  point: THREE.Vector3,
  moved: THREE.Vector3,
): void {
  for (const { bone, centre, half } of solids) {
    inside.copy(point).applyMatrix4(inverse.copy(bone.matrixWorld).invert()).sub(centre);
    const share = Math.hypot(inside.x / half.x, inside.y / half.y, inside.z / half.z);
    if (share >= 1 || share < 1e-3) continue;
    inside.divideScalar(share).add(centre).applyMatrix4(bone.matrixWorld);
    moved.add(inside).sub(point);
    point.copy(inside);
  }
}
