import * as THREE from 'three';

const up = new THREE.Vector3();
const turn = new THREE.Quaternion();

/** A place and a turn. */
export class Pose {
  readonly position = new THREE.Vector3();
  readonly turn = new THREE.Quaternion();

  copy(other: Pose): this {
    this.position.copy(other.position);
    this.turn.copy(other.turn);
    return this;
  }

  putOn(object: THREE.Object3D): void {
    object.position.copy(this.position);
    object.quaternion.copy(this.turn);
  }

  /** From `a` to `b`, `amount` of the way. */
  between(a: Pose, b: Pose, amount: number): this {
    this.position.lerpVectors(a.position, b.position, amount);
    this.turn.slerpQuaternions(a.turn, b.turn, amount);
    return this;
  }

  /** This pose as something at `local` in the frame of `parent`. */
  inside(parent: Pose, local: Pose): this {
    this.position.copy(local.position).applyQuaternion(parent.turn).add(parent.position);
    this.turn.multiplyQuaternions(parent.turn, local.turn);
    return this;
  }

  /** Goes up as much as the lowest corner of a box needs, when it turns near the floor. */
  keepOffFloor(half: THREE.Vector3): this {
    up.set(0, 1, 0).applyQuaternion(turn.copy(this.turn).invert());
    const reach = Math.abs(up.x) * half.x + Math.abs(up.y) * half.y + Math.abs(up.z) * half.z;
    this.position.y = Math.max(this.position.y, reach);
    return this;
  }
}
