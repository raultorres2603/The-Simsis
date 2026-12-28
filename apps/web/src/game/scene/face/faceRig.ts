import * as THREE from 'three';
import { FACE_SHAPES, SHAPE_REACH } from './faceShapes';
import type { Face } from './faceController';

/** TASK-089: puts a face on the model: the shapes of its meshes and the turn of its eyes. */

export interface FaceRig {
  apply(face: Face): void;
}

/** A shape that moved less than this keeps what it had, so a still face uploads nothing. */
const UNSEEN = 0.002;
/** Teeth and tongue are drawn only behind open lips. */
const LIPS_OPEN = 0.03;
const INSIDE_MOUTH = /^(Teeth|Tongue)$/;

interface Eye {
  readonly bone: THREE.Object3D;
  readonly rest: THREE.Quaternion;
}

const turn = new THREE.Quaternion();
const euler = new THREE.Euler(0, 0, 0, 'YXZ');

/** Every mesh below `root` that has face shapes; a beard put on later is found when it is worn. */
function shapedMeshes(root: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  root.traverse((object) => {
    if (object instanceof THREE.Mesh && object.morphTargetDictionary?.jawOpen !== undefined)
      meshes.push(object);
    else if (
      object instanceof THREE.Mesh &&
      object.morphTargetDictionary?.eyeBlinkLeft !== undefined
    )
      meshes.push(object);
  });
  return meshes;
}

/** Call at rest. Null for a body without a face that moves. */
export function createFaceRig(root: THREE.Object3D): FaceRig | null {
  const eyes = ['LeftEye', 'RightEye'].flatMap((name): Eye[] => {
    const bone = root.getObjectByName(`mixamorig${name}`);
    return bone ? [{ bone, rest: bone.quaternion.clone() }] : [];
  });
  if (shapedMeshes(root).length === 0) return null;
  let meshes: THREE.Mesh[] = [];
  let children = -1;

  /** Worn things are siblings of the body, so their number changes when a beard comes or goes. */
  const refresh = (): void => {
    const parent = root.getObjectByName('Face')?.parent ?? root;
    if (parent.children.length === children) return;
    children = parent.children.length;
    meshes = shapedMeshes(root);
  };

  return {
    apply({ weights, gaze }) {
      refresh();
      for (const mesh of meshes) {
        const { morphTargetDictionary: slots, morphTargetInfluences: values } = mesh;
        if (!slots || !values) continue;
        for (const shape of FACE_SHAPES) {
          const slot = slots[shape];
          if (slot === undefined) continue;
          const value = weights[shape] < UNSEEN ? 0 : weights[shape] * SHAPE_REACH;
          if (Math.abs(value - values[slot]!) > UNSEEN || value === 0) values[slot] = value;
        }
        if (INSIDE_MOUTH.test(mesh.name)) mesh.visible = weights.jawOpen > LIPS_OPEN;
      }
      // At rest an eye joint is aligned with the head: +Z ahead, +Y up.
      for (const { bone, rest } of eyes)
        bone.quaternion.copy(rest).multiply(turn.setFromEuler(euler.set(gaze.pitch, gaze.yaw, 0)));
    },
  };
}
