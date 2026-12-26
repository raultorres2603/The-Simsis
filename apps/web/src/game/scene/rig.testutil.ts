import { readFileSync } from 'node:fs';
import * as THREE from 'three';

interface GltfNode {
  name?: string;
  children?: number[];
  translation?: [number, number, number];
  rotation?: [number, number, number, number];
  scale?: [number, number, number];
  matrix?: number[];
}

/** The node tree of a shipped body, without its meshes. */
export function loadRig(file: string): THREE.Group {
  const data = readFileSync(
    new URL(`../../../public/assets/makehuman/bodies/${file}`, import.meta.url),
  );
  const jsonBytes = new DataView(data.buffer, data.byteOffset).getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(data.subarray(20, 20 + jsonBytes))) as {
    nodes: GltfNode[];
    scenes: { nodes: number[] }[];
  };
  const build = (index: number): THREE.Object3D => {
    const node = json.nodes[index]!;
    const object = new THREE.Bone();
    object.name = THREE.PropertyBinding.sanitizeNodeName(node.name ?? '');
    if (node.matrix) object.applyMatrix4(new THREE.Matrix4().fromArray(node.matrix));
    if (node.translation) object.position.fromArray(node.translation);
    if (node.rotation) object.quaternion.fromArray(node.rotation);
    if (node.scale) object.scale.fromArray(node.scale);
    for (const child of node.children ?? []) object.add(build(child));
    return object;
  };
  const root = new THREE.Group();
  for (const index of json.scenes[0]!.nodes) root.add(build(index));
  // Fit to about the game's body height through the head bone.
  root.updateMatrixWorld(true);
  const head = new THREE.Vector3();
  root.getObjectByName('mixamorigHead')!.getWorldPosition(head);
  const outer = new THREE.Group();
  root.scale.setScalar(1.55 / head.y);
  outer.add(root);
  outer.updateMatrixWorld(true);
  return outer;
}

/** The rig is measured with its arms spread; from here on they hang as in the idle clip. */
export function dropArms(scene: THREE.Object3D): void {
  for (const [side, sign] of [
    ['Left', -1],
    ['Right', 1],
  ] as const) {
    const arm = scene.getObjectByName(`mixamorig${side}Arm`)!;
    const parent = arm.parent!.getWorldQuaternion(new THREE.Quaternion());
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), sign * 1.35);
    arm.quaternion.premultiply(parent).premultiply(turn).premultiply(parent.clone().invert());
  }
}
