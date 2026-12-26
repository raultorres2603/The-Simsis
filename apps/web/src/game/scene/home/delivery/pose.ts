import * as THREE from 'three';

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
}
