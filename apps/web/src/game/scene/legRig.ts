import * as THREE from 'three';
import { solveElbow } from './armRig';

/**
 * Bends the knees while the feet stay where they are (TASK-082). It works on the pose of the frame, so
 * no bone axis is assumed: each bone is turned from where it points to where it has to point.
 */
export interface LegRig {
  /** Undoes the last frame. Call before the mixer. */
  restore(): void;
  /** The body has been lowered by `drop` metres: puts the feet back on the floor. */
  plant(drop: number, forward: THREE.Vector3): void;
}

interface Leg {
  readonly thigh: THREE.Object3D;
  readonly shin: THREE.Object3D;
  readonly foot: THREE.Object3D;
}

const baseName = (name: string): string => name.replace(/^mixamorig:?/, '');

/** Null when the character has no legs with the names of the rig. */
export function createLegRig(root: THREE.Object3D): LegRig | null {
  const bones = new Map<string, THREE.Object3D>();
  root.traverse((object) => {
    const name = baseName(object.name);
    if (!bones.has(name)) bones.set(name, object);
  });
  const legs = ['Left', 'Right'].flatMap((side): Leg[] => {
    const [thigh, shin, foot] = [`${side}UpLeg`, `${side}Leg`, `${side}Foot`].map((name) =>
      bones.get(name),
    );
    return thigh && shin && foot ? [{ thigh, shin, foot }] : [];
  });
  if (legs.length !== 2) return null;

  const saved = legs.flatMap((leg) =>
    [leg.thigh, leg.shin, leg.foot].map((bone) => ({ bone, turn: new THREE.Quaternion() })),
  );
  let touched = false;
  const [hip, knee, ankle, bent, from, to] = Array.from(
    { length: 6 },
    () => new THREE.Vector3(),
  ) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
  const [turn, world, parent, sole] = Array.from({ length: 4 }, () => new THREE.Quaternion()) as [
    THREE.Quaternion,
    THREE.Quaternion,
    THREE.Quaternion,
    THREE.Quaternion,
  ];

  const setWorld = (bone: THREE.Object3D, target: THREE.Quaternion): void => {
    bone.parent!.getWorldQuaternion(parent);
    bone.quaternion.copy(parent.invert().multiply(target));
    bone.updateWorldMatrix(false, true);
  };
  /** Turns `bone` so that what was at `was` is towards `now`. */
  const aim = (
    bone: THREE.Object3D,
    origin: THREE.Vector3,
    was: THREE.Vector3,
    now: THREE.Vector3,
  ) => {
    turn.setFromUnitVectors(
      from.subVectors(was, origin).normalize(),
      to.subVectors(now, origin).normalize(),
    );
    setWorld(bone, bone.getWorldQuaternion(world).premultiply(turn));
  };

  return {
    restore() {
      if (!touched) return;
      for (const { bone, turn: before } of saved) bone.quaternion.copy(before);
      touched = false;
    },
    plant(drop, forward) {
      if (drop < 1e-3) return;
      for (const entry of saved) entry.turn.copy(entry.bone.quaternion);
      touched = true;
      for (const { thigh, shin, foot } of legs) {
        foot.updateWorldMatrix(true, false);
        hip.setFromMatrixPosition(thigh.matrixWorld);
        knee.setFromMatrixPosition(shin.matrixWorld);
        ankle.setFromMatrixPosition(foot.matrixWorld);
        foot.getWorldQuaternion(sole);
        const [upper, lower] = [hip.distanceTo(knee), knee.distanceTo(ankle)];
        const floor = ankle.clone().setY(ankle.y + drop);
        solveElbow(hip, floor, upper, lower, forward, bent);
        aim(thigh, hip, knee, bent);
        ankle.setFromMatrixPosition(foot.matrixWorld);
        aim(shin, bent, ankle, floor);
        setWorld(foot, sole);
      }
    },
  };
}
