import * as THREE from 'three';

/**
 * A small skinned Mixamo-style mannequin for the wardrobe tests: the bone names,
 * mesh names and bind conventions of Remy (y-up, +z front, centimetres), with
 * capsule-ish cylinders instead of the real body. Test-only.
 */

type Joint = readonly [name: string, parent: string | null, x: number, y: number, z: number];

const JOINTS: readonly Joint[] = [
  ['Hips', null, 0, 100, 0],
  ['Spine', 'Hips', 0, 110, 0],
  ['Spine1', 'Spine', 0, 122, 0],
  ['Spine2', 'Spine1', 0, 134, 0],
  ['Neck', 'Spine2', 0, 150, 0],
  ['Head', 'Neck', 0, 160, 0],
  ['HeadTop_End', 'Head', 0, 178, 0],
  ['LeftShoulder', 'Spine2', 6, 145, 0],
  ['LeftArm', 'LeftShoulder', 18, 145, 0],
  ['LeftForeArm', 'LeftArm', 45, 145, 0],
  ['LeftHand', 'LeftForeArm', 70, 145, 0],
  ['RightShoulder', 'Spine2', -6, 145, 0],
  ['RightArm', 'RightShoulder', -18, 145, 0],
  ['RightForeArm', 'RightArm', -45, 145, 0],
  ['RightHand', 'RightForeArm', -70, 145, 0],
  ['LeftUpLeg', 'Hips', 9, 95, 0],
  ['LeftLeg', 'LeftUpLeg', 9, 52, 0],
  ['LeftFoot', 'LeftLeg', 9, 8, 0],
  ['LeftToeBase', 'LeftFoot', 9, 2, 12],
  ['RightUpLeg', 'Hips', -9, 95, 0],
  ['RightLeg', 'RightUpLeg', -9, 52, 0],
  ['RightFoot', 'RightLeg', -9, 8, 0],
  ['RightToeBase', 'RightFoot', -9, 2, 12],
];

/** A segment from one joint to another, skinned to the first joint. */
type Segment = readonly [from: string, to: string, radius: number];

const BODY: readonly Segment[] = [
  ['Hips', 'Spine', 14],
  ['Spine', 'Spine1', 14],
  ['Spine1', 'Spine2', 15],
  ['Spine2', 'Neck', 16],
  ['Neck', 'Head', 5],
  ['LeftArm', 'LeftForeArm', 5],
  ['LeftForeArm', 'LeftHand', 4],
  ['RightArm', 'RightForeArm', 5],
  ['RightForeArm', 'RightHand', 4],
  ['LeftUpLeg', 'LeftLeg', 7],
  ['LeftLeg', 'LeftFoot', 5],
  ['RightUpLeg', 'RightLeg', 7],
  ['RightLeg', 'RightFoot', 5],
];

const TOP: readonly Segment[] = [
  ['Spine', 'Spine1', 15],
  ['Spine1', 'Spine2', 16],
  ['Spine2', 'Neck', 17],
  ['LeftArm', 'LeftForeArm', 6],
  ['RightArm', 'RightForeArm', 6],
];

const BOTTOM: readonly Segment[] = [
  ['Hips', 'Spine', 15],
  ['LeftUpLeg', 'LeftLeg', 8],
  ['LeftLeg', 'LeftFoot', 6],
  ['RightUpLeg', 'RightLeg', 8],
  ['RightLeg', 'RightFoot', 6],
];

const SHOES: readonly Segment[] = [
  ['LeftFoot', 'LeftToeBase', 5],
  ['RightFoot', 'RightToeBase', 5],
];

class SkinnedGeometryWriter {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly skinIndex: number[] = [];
  readonly skinWeight: number[] = [];
  readonly indices: number[] = [];

  add(geometry: THREE.BufferGeometry, bone: number): void {
    const base = this.positions.length / 3;
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    for (let i = 0; i < position.count; i += 1) {
      this.positions.push(position.getX(i), position.getY(i), position.getZ(i));
      this.normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      this.skinIndex.push(bone, 0, 0, 0);
      this.skinWeight.push(1, 0, 0, 0);
    }
    const index = geometry.getIndex();
    if (index) for (let i = 0; i < index.count; i += 1) this.indices.push(base + index.getX(i));
    geometry.dispose();
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute(
      'uv',
      new THREE.Float32BufferAttribute(new Array((this.positions.length / 3) * 2).fill(0), 2),
    );
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.skinIndex, 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.skinWeight, 4));
    geometry.setIndex(this.indices);
    return geometry;
  }
}

function cylinder(from: THREE.Vector3, to: THREE.Vector3, radius: number): THREE.BufferGeometry {
  const axis = new THREE.Vector3().subVectors(to, from);
  const geometry = new THREE.CylinderGeometry(radius, radius, axis.length(), 16, 4, false);
  geometry.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.clone().normalize()),
  );
  geometry.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
  return geometry;
}

export interface Mannequin {
  readonly root: THREE.Group;
  readonly bones: ReadonlyMap<string, THREE.Bone>;
  readonly meshes: ReadonlyMap<string, THREE.SkinnedMesh>;
}

/** Builds a fresh mannequin (each call has its own geometry, so rig caches miss). */
export function createMannequin(options: { hair?: boolean } = {}): Mannequin {
  const root = new THREE.Group();
  const bones = new Map<string, THREE.Bone>();
  const world = new Map<string, THREE.Vector3>();
  for (const [name, parent, x, y, z] of JOINTS) {
    const bone = new THREE.Bone();
    bone.name = `mixamorig${name}`;
    const position = new THREE.Vector3(x, y, z);
    world.set(name, position);
    if (parent) {
      bone.position.copy(position).sub(world.get(parent)!);
      bones.get(parent)!.add(bone);
    } else {
      bone.position.copy(position);
      root.add(bone);
    }
    bones.set(name, bone);
  }
  root.updateMatrixWorld(true);
  const boneList = [...bones.values()];
  const skeleton = new THREE.Skeleton(boneList);
  const indexOf = (name: string) => boneList.indexOf(bones.get(name)!);

  const meshes = new Map<string, THREE.SkinnedMesh>();
  const addMesh = (name: string, write: (writer: SkinnedGeometryWriter) => void) => {
    const writer = new SkinnedGeometryWriter();
    write(writer);
    const mesh = new THREE.SkinnedMesh(
      writer.build(),
      new THREE.MeshStandardMaterial({ color: '#cccccc' }),
    );
    mesh.name = name;
    root.add(mesh);
    mesh.bind(skeleton, new THREE.Matrix4());
    meshes.set(name, mesh);
  };
  const segments = (list: readonly Segment[]) => (writer: SkinnedGeometryWriter) => {
    for (const [from, to, radius] of list) {
      writer.add(cylinder(world.get(from)!, world.get(to)!, radius), indexOf(from));
    }
  };

  addMesh('Body', (writer) => {
    segments(BODY)(writer);
    const head = new THREE.SphereGeometry(10, 16, 12);
    head.translate(0, 168, 2);
    writer.add(head, indexOf('Head'));
  });
  addMesh('Tops', segments(TOP));
  addMesh('Bottoms', segments(BOTTOM));
  addMesh('Shoes', segments(SHOES));
  if (options.hair !== false) {
    addMesh('Hair', (writer) => {
      const cap = new THREE.SphereGeometry(10.8, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
      cap.translate(0, 169, 1);
      writer.add(cap, indexOf('Head'));
    });
  }
  root.updateMatrixWorld(true);
  return { root, bones, meshes };
}
