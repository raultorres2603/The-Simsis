import * as THREE from 'three';

/**
 * TASK-089: hides the jump from one motion to another. Instead of playing both for a while, the new one
 * plays alone from the first frame and the difference with what was on screen, speed included, dies
 * away like a damped spring. Method: Bollo, "Inertialization", GDC 2018; the closed form of the spring
 * follows Daniel Holden's notes (theorangeduck.com). No code was copied.
 */

/** Seconds until half of the difference is gone. */
const HALF_LIFE = 0.07;
const DAMPING = (2 * Math.LN2 * 2) / HALF_LIFE / 2;
/** Radians, or hip heights, below which a difference is gone. */
const GONE = 0.0008;
/** The spring starts with at most this speed, in radians per second: a spike must not swing a limb. */
const FASTEST = 9;

interface Difference {
  readonly offset: THREE.Vector3;
  readonly velocity: THREE.Vector3;
}

interface Joint extends Difference {
  readonly bone: THREE.Object3D;
  /** What was on screen in the last two frames. */
  readonly last: THREE.Quaternion;
  readonly before: THREE.Quaternion;
  readonly clip: THREE.Quaternion;
}

export interface InertialBlend {
  /** Gives the bones back the pose of the clip. Call before the mixer. */
  restore(): void;
  /** Call right after the mixer. `cut` says that the clip changed on this frame. */
  apply(cut: boolean, delta: number): void;
  /** Forgets everything, for a character that appears or is moved by somebody else. */
  reset(): void;
}

const difference = new THREE.Quaternion();
const vector = new THREE.Vector3();

/** Rotation vector of the shorter way round. */
function toVector(q: THREE.Quaternion, out: THREE.Vector3): THREE.Vector3 {
  const sign = q.w < 0 ? -1 : 1;
  const sine = Math.hypot(q.x, q.y, q.z);
  if (sine < 1e-7) return out.set(q.x, q.y, q.z).multiplyScalar(2 * sign);
  return out.set(q.x, q.y, q.z).multiplyScalar((sign * 2 * Math.atan2(sine, Math.abs(q.w))) / sine);
}

function toQuaternion(v: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  const angle = v.length();
  const scale = angle < 1e-7 ? 0.5 : Math.sin(angle / 2) / angle;
  return out.set(v.x * scale, v.y * scale, v.z * scale, Math.cos(angle / 2));
}

/** Critically damped spring towards zero, exact for any step. False once it has died away. */
export function decay({ offset, velocity }: Difference, delta: number): boolean {
  const fade = Math.exp(-DAMPING * delta);
  for (const axis of ['x', 'y', 'z'] as const) {
    const pull = velocity[axis] + offset[axis] * DAMPING;
    offset[axis] = fade * (offset[axis] + pull * delta);
    velocity[axis] = fade * (velocity[axis] - pull * DAMPING * delta);
  }
  if (offset.lengthSq() > GONE * GONE) return true;
  offset.setScalar(0);
  velocity.setScalar(0);
  return false;
}

export function createInertialBlend(
  bones: readonly THREE.Object3D[],
  hips: THREE.Object3D | null,
): InertialBlend {
  const joints = bones.map((bone): Joint => ({
    bone,
    last: bone.quaternion.clone(),
    before: bone.quaternion.clone(),
    clip: bone.quaternion.clone(),
    offset: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
  }));
  const place = {
    last: new THREE.Vector3(),
    before: new THREE.Vector3(),
    clip: new THREE.Vector3(),
    offset: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
  };
  let known = 0;
  let lastDelta = 1 / 30;
  let fading = false;
  let bent = false;

  const capture = (): void => {
    for (const { bone, last, before, offset, velocity } of joints) {
      toVector(difference.copy(bone.quaternion).invert().premultiply(last), offset);
      toVector(difference.copy(before).invert().premultiply(last), velocity);
      velocity.divideScalar(lastDelta).clampLength(0, FASTEST);
      // The clip carries its own speed; only a share of the old one has to be carried over.
      velocity.multiplyScalar(0.5);
    }
    if (hips) {
      place.offset.subVectors(place.last, hips.position);
      place.velocity.set(0, 0, 0);
    }
    fading = true;
  };

  const bend = (delta: number): void => {
    let alive = false;
    for (const joint of joints) {
      joint.clip.copy(joint.bone.quaternion);
      if (joint.offset.lengthSq() === 0) continue;
      alive = decay(joint, delta) || alive;
      joint.bone.quaternion.premultiply(toQuaternion(joint.offset, difference));
    }
    if (hips) {
      place.clip.copy(hips.position);
      alive = decay(place, delta) || alive;
      hips.position.add(vector.copy(place.offset));
    }
    bent = true;
    fading = alive;
  };

  return {
    restore() {
      if (!bent) return;
      for (const { bone, clip } of joints) bone.quaternion.copy(clip);
      hips?.position.copy(place.clip);
      bent = false;
    },
    apply(cut, delta) {
      if (cut && known >= 2) capture();
      if (fading) bend(delta);
      for (const { bone, last, before } of joints) {
        before.copy(last);
        last.copy(bone.quaternion);
      }
      if (hips) {
        place.before.copy(place.last);
        place.last.copy(hips.position);
      }
      known += 1;
      if (delta > 0) lastDelta = delta;
    },
    reset() {
      known = 0;
      fading = false;
      for (const { offset, velocity } of joints) {
        offset.setScalar(0);
        velocity.setScalar(0);
      }
      place.offset.setScalar(0);
      place.velocity.setScalar(0);
    },
  };
}
