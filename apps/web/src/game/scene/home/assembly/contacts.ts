import * as THREE from 'three';

/**
 * Where the screws of a part go (TASK-084): at the ends of what it shares with the parts that are there
 * already, from outside. Boxes are in the frame of the finished piece. Pure.
 */

export interface ScrewHole {
  /** The head of the screw, on the outer face. */
  readonly at: THREE.Vector3;
  /** Out of the wood, where the screwdriver comes from. */
  readonly out: THREE.Vector3;
}

const TOUCH = 0.008;
/** From the end of a joint to its screw. */
const INSET = 0.05;
const AXES = ['x', 'y', 'z'] as const;
type Axis = (typeof AXES)[number];

/** The screws between two boxes that touch. */
function holesBetween(a: THREE.Box3, b: THREE.Box3): ScrewHole[] {
  const joint = a.clone().expandByScalar(TOUCH).intersect(b.clone().expandByScalar(TOUCH));
  if (joint.isEmpty()) return [];
  const size = joint.getSize(new THREE.Vector3());
  const order = [...AXES].sort((first, second) => size[first] - size[second]);
  const [normal, , along] = order as [Axis, Axis, Axis];
  const [sizeA, sizeB] = [a.getSize(new THREE.Vector3()), b.getSize(new THREE.Vector3())];
  // Through the thinner one into the other.
  const [thin, thick] = sizeA[normal] <= sizeB[normal] ? [a, b] : [b, a];
  const middle = (box: THREE.Box3) => (box.min[normal] + box.max[normal]) / 2;
  const side = middle(thin) >= middle(thick) ? 1 : -1;
  const out = new THREE.Vector3();
  out[normal] = side;
  const centre = joint.getCenter(new THREE.Vector3());
  centre[normal] = side > 0 ? thin.max[normal] : thin.min[normal];
  const half = size[along] / 2;
  const spread = half > INSET * 1.5 ? [-(half - INSET), half - INSET] : [0];
  return spread.map((offset) => {
    const at = centre.clone();
    at[along] += offset;
    return { at, out: out.clone() };
  });
}

/** Every screw of a part, against the ones before it. */
export function screwHoles(part: THREE.Box3, before: readonly THREE.Box3[]): ScrewHole[] {
  return before.flatMap((other) => holesBetween(part, other));
}
