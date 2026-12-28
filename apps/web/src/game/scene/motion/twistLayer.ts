import * as THREE from 'three';

/**
 * TASK-089: rolls the twist joints. The forearm's one follows the hand part of the way, so a turned
 * palm winds the whole forearm; the upper arm's one rolls back, so the shoulder does not wring.
 * See `twistWeights.ts` for the skin they carry.
 */

interface Twist {
  readonly joint: THREE.Object3D;
  /** The bone whose roll is read, its rest pose undone, and the axis it rolls about. */
  readonly source: THREE.Object3D;
  readonly restInverse: THREE.Quaternion;
  readonly axis: THREE.Vector3;
  readonly share: number;
}

const FOREARM_SHARE = 0.6;
const SHOULDER_SHARE = -0.65;

export interface TwistLayer {
  apply(): void;
}

const roll = new THREE.Quaternion();

/** Angle that `q` turns about `axis`, in radians between -π and π. */
export function twistAngle(q: THREE.Quaternion, axis: THREE.Vector3): number {
  const along = q.x * axis.x + q.y * axis.y + q.z * axis.z;
  const angle = 2 * Math.atan2(along, q.w);
  return angle > Math.PI ? angle - 2 * Math.PI : angle < -Math.PI ? angle + 2 * Math.PI : angle;
}

/** Call at rest. Null for a skeleton without twist joints. */
export function createTwistLayer(root: THREE.Object3D): TwistLayer | null {
  const bones = new Map<string, THREE.Object3D>();
  root.traverse((object) => {
    const name = object.name.replace(/^mixamorig:?/, '');
    if (!bones.has(name)) bones.set(name, object);
  });
  const twists = ['Left', 'Right'].flatMap((side): Twist[] => {
    const [arm, fore, hand] = ['Arm', 'ForeArm', 'Hand'].map((name) => bones.get(side + name));
    const [upper, lower] = ['ArmTwist', 'ForeArmTwist'].map((name) => bones.get(side + name));
    if (!arm || !fore || !hand || !upper || !lower) return [];
    const restInverse = (bone: THREE.Object3D) => bone.quaternion.clone().invert();
    // Both rolls are read in the frame before the bone's own rest turn, where the limb is `axis`.
    return [
      {
        joint: lower,
        source: hand,
        restInverse: restInverse(hand),
        axis: hand.position.clone().normalize(),
        share: FOREARM_SHARE,
      },
      {
        joint: upper,
        source: arm,
        restInverse: restInverse(arm),
        axis: fore.position.clone().normalize(),
        share: SHOULDER_SHARE,
      },
    ];
  });
  if (twists.length === 0) return null;
  return {
    apply() {
      for (const { joint, source, restInverse, axis, share } of twists) {
        // The hand is turned in the forearm's frame; the arm rolls about itself, after its rest turn.
        if (share > 0) roll.copy(source.quaternion).multiply(restInverse);
        else roll.copy(restInverse).multiply(source.quaternion);
        joint.quaternion.setFromAxisAngle(axis, twistAngle(roll, axis) * share);
      }
    },
  };
}
