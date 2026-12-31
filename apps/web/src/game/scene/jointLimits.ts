import * as THREE from 'three';

const radians = THREE.MathUtils.degToRad;
const clamp = THREE.MathUtils.clamp;
const down = new THREE.Vector3(0, -1, 0);
const front = new THREE.Vector3(0, 0, 1);
const local = new THREE.Vector3();
const limited = new THREE.Vector3();
const reference = new THREE.Vector3();
const inverse = new THREE.Quaternion();
const rotation = new THREE.Quaternion();

/** Swing the whole chain, not just its first link: preserve the elbow/knee angle. */
function swing(frame: THREE.Quaternion, upper: THREE.Vector3, lower: THREE.Vector3) {
  rotation.setFromUnitVectors(local, limited).premultiply(frame).multiply(inverse);
  upper.applyQuaternion(rotation);
  lower.applyQuaternion(rotation);
}

const RAISE = radians(160);
const BEHIND = radians(50);
const TWIST = [-radians(80), radians(70)] as const;

/** An arm that is this far across the body still goes out of the way by its own side. */
const ACROSS = 0.2;

/**
 * Sets `limited` to where a shoulder can take the arm, near `local`, and says whether that is another place. The
 * limit behind the back also counts on a diagonal. An arm over the head goes round to its side: lowering it down
 * the back instead would throw the hand from over the head to behind the hips.
 */
function reachable(sign: number): boolean {
  const flat = Math.hypot(local.x, local.z);
  const raise = down.angleTo(local);
  const most = Math.min(RAISE, raise);
  const posterior = -local.z / Math.max(1e-8, flat);
  const isBehind = posterior * most > BEHIND;
  limited.copy(local);
  if (!isBehind && raise <= RAISE) return false;
  if (flat < 1e-5) limited.copy(front);
  if (isBehind && most > Math.PI / 2) {
    const back = BEHIND / most;
    const side = local.x * sign > -ACROSS ? sign : -sign;
    limited.set(side * Math.sqrt(1 - back * back), 0, -back);
  }
  const to = isBehind && most <= Math.PI / 2 ? BEHIND / posterior : most;
  limited.setY(0).setLength(Math.sin(to)).setY(-Math.cos(to));
  return true;
}

/**
 * How far a shoulder is out of its limits, in radians: 0 when a person can do it. The directions are of the upper
 * arm and of the forearm, in the world; `frame` is how the chest is turned from rest and `sign` is 1 on the left.
 */
export function shoulderExcess(
  frame: THREE.Quaternion,
  upper: THREE.Vector3,
  lower: THREE.Vector3,
  sign: number,
): number {
  local.copy(upper).applyQuaternion(inverse.copy(frame).invert());
  const swung = reachable(sign) ? local.angleTo(limited) : 0;
  return swung + Math.abs(twistExcess(frame, upper, lower, sign));
}

/** Takes both directions back to the limits. The hand falls short: better than an arm nobody has. */
export function limitShoulder(
  frame: THREE.Quaternion,
  upper: THREE.Vector3,
  lower: THREE.Vector3,
  sign: number,
): void {
  local.copy(upper).applyQuaternion(inverse.copy(frame).invert());
  if (reachable(sign)) {
    swing(frame, upper, lower);
    local.copy(limited);
  }
  const excess = twistExcess(frame, upper, lower, sign);
  if (excess) lower.applyAxisAngle(upper, -sign * excess);
}

/** `local` is the upper arm in the frame of the chest. */
function twistExcess(
  frame: THREE.Quaternion,
  upper: THREE.Vector3,
  lower: THREE.Vector3,
  sign: number,
): number {
  // Transport the neutral elbow flexion axis by the shortest swing from arm-down.
  reference
    .copy(front)
    .applyQuaternion(rotation.setFromUnitVectors(down, local))
    .applyQuaternion(frame);
  limited.crossVectors(reference, lower);
  const angle = sign * Math.atan2(limited.dot(upper), reference.dot(lower));
  return angle - clamp(angle, ...TWIST);
}

export function limitHip(frame: THREE.Quaternion, thigh: THREE.Vector3, shin: THREE.Vector3) {
  local.copy(thigh).applyQuaternion(inverse.copy(frame).invert());
  const pitch = Math.atan2(local.z, -local.y);
  const flexion = clamp(pitch, -radians(20), radians(115));
  const side = clamp(local.x, -Math.sin(radians(40)), Math.sin(radians(40)));
  if (side === local.x && pitch === flexion) return;
  const length = Math.sqrt(1 - side * side);
  limited.set(side, -length * Math.cos(flexion), length * Math.sin(flexion));
  swing(frame, thigh, shin);
}
