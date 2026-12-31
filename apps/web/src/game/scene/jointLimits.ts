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

/** Normalized directions in world space, anatomical reference in chest space. */
export function limitShoulder(
  frame: THREE.Quaternion,
  upper: THREE.Vector3,
  lower: THREE.Vector3,
  sign: number,
  lengths: readonly [number, number, number],
) {
  inverse.copy(frame).invert();
  constrainSwing(frame, upper, lower);
  constrainTwist(frame, upper, lower, sign, lengths);
}

function constrainSwing(frame: THREE.Quaternion, upper: THREE.Vector3, lower: THREE.Vector3) {
  local.copy(upper).applyQuaternion(inverse);
  const elevation = down.angleTo(local);
  // Bound the posterior component of the swing vector, including diagonal reaches.
  const posterior = -local.z / Math.max(1e-8, Math.hypot(local.x, local.z));
  const max = posterior > 0 ? Math.min(radians(160), radians(50) / posterior) : radians(160);
  if (elevation > max) {
    limited.copy(local).setY(0);
    if (limited.lengthSq() < 1e-10) limited.copy(front);
    limited.setLength(Math.sin(max)).setY(-Math.cos(max));
    swing(frame, upper, lower);
    local.copy(limited);
  }
}

function constrainTwist(
  frame: THREE.Quaternion,
  upper: THREE.Vector3,
  lower: THREE.Vector3,
  sign: number,
  [arm, fore]: readonly [number, number, number],
) {
  // Roll the bend plane around the reach ray before giving up wrist contact.
  let excess = twistExcess(frame, upper, lower, sign);
  if (!excess) return;
  const ray = referenceRay.copy(upper).multiplyScalar(arm).addScaledVector(lower, fore).normalize();
  for (let i = 0; i < 3 && Math.abs(excess) > 0.001; i++) {
    rotation.setFromAxisAngle(ray, -sign * excess);
    upper.applyQuaternion(rotation);
    lower.applyQuaternion(rotation);
    constrainSwing(frame, upper, lower);
    excess = twistExcess(frame, upper, lower, sign);
  }
  if (excess) lower.applyAxisAngle(upper, -sign * excess);
}

const referenceRay = new THREE.Vector3();

function twistExcess(
  frame: THREE.Quaternion,
  upper: THREE.Vector3,
  lower: THREE.Vector3,
  sign: number,
) {
  // Transport the neutral elbow flexion axis by the shortest swing from arm-down.
  reference
    .copy(front)
    .applyQuaternion(rotation.setFromUnitVectors(down, local))
    .applyQuaternion(frame);
  limited.crossVectors(reference, lower);
  const angle = sign * Math.atan2(limited.dot(upper), reference.dot(lower));
  return angle - clamp(angle, -radians(80), radians(70));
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
