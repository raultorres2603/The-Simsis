import { type HomeUse } from '@the-simsis/game-config';
import * as THREE from 'three';
import type { ArmSide } from '../../armRig';
import type { WorkPose } from '../../workLayer';
import { Hands } from '../delivery/hands';
import type { BodyMoment } from '../assembly/track';
import type { ArticulatedPiece } from './articulated';

/**
 * What an act has at hand (TASK-087): the body, the pieces of furniture that open and the hands. Points are in the world
 * unless their name says otherwise; those of the body have +x to its left and +z ahead.
 */

const UP = new THREE.Vector3(0, 1, 0);

/** Where something is carried: in front of the chest, or on a hand. */
export const CARRY = { y: 1.02, z: 0.35 } as const;

export class Workbench {
  /** From the body to the world, and back. */
  readonly body = new THREE.Matrix4();
  private readonly toBody = new THREE.Matrix4();
  private readonly hands = new Hands(true);
  private readonly turn = new THREE.Quaternion();
  private readonly at = new THREE.Vector3();
  private readonly into = new THREE.Vector3();
  heading = 0;
  /** Only the act of the moment moves the hands. */
  private areHandsLive = false;

  constructor(readonly pieces: ReadonlyMap<HomeUse, ArticulatedPiece>) {}

  /** The piece an act is done at. `homeActivity.ts` has checked that it is there. */
  piece(use: HomeUse): ArticulatedPiece {
    return this.pieces.get(use)!;
  }

  begin({ position, heading }: BodyMoment): void {
    this.heading = heading;
    this.turn.setFromAxisAngle(UP, heading);
    this.body.compose(this.at.set(position.x, 0, position.z), this.turn, this.into.set(1, 1, 1));
    this.toBody.copy(this.body).invert();
    this.hands.reset();
    this.areHandsLive = false;
  }

  freeHands(): void {
    this.areHandsLive = true;
  }

  pose(): WorkPose | null {
    return this.hands.pose();
  }

  /** A point of the body, in the world. */
  onBody(x: number, y: number, z: number): THREE.Vector3 {
    return new THREE.Vector3(x, y, z).applyMatrix4(this.body);
  }

  /** Puts something somewhere, turned with the body or by an angle. */
  put(
    object: THREE.Object3D,
    at: THREE.Vector3,
    yaw: number = this.heading,
    tilt: { readonly x?: number; readonly z?: number } = {},
  ): void {
    object.visible = true;
    object.position.copy(at);
    object.rotation.set(tilt.x ?? 0, yaw, tilt.z ?? 0, 'YXZ');
  }

  private local(point: THREE.Vector3): THREE.Vector3 {
    return this.at.copy(point).applyMatrix4(this.toBody);
  }

  /** The palm on something at a point; `into` goes from the hand to it, in the frame of the body. */
  touch(
    side: ArmSide,
    point: THREE.Vector3,
    into: readonly [number, number, number] = [0, -1, 0.15],
    curl = 0.35,
  ): void {
    if (!this.areHandsLive) return;
    this.hands.hold(side, this.local(point), this.into.set(...into).normalize(), curl);
  }

  /** Round a handle. */
  grip(side: ArmSide, point: THREE.Vector3): void {
    this.touch(side, point, [0, 0, 1], 0.85);
  }

  /** The end of a tool, as a pen or a knife. */
  pinch(side: ArmSide, point: THREE.Vector3): void {
    if (this.areHandsLive) this.hands.pinch(side, this.local(point));
  }

  /** Both hands on the sides of something `half` metres wide to each side. */
  carry(point: THREE.Vector3, half: number): void {
    if (!this.areHandsLive) return;
    const { x, y, z } = this.local(point);
    this.hands.carry(x, y, z, half);
  }

  /** One hand under something. */
  support(side: ArmSide, point: THREE.Vector3): void {
    this.touch(side, point, [0, 1, 0.1], 0.2);
  }
}

/** Moves a point up, that same one. */
export function raised(point: THREE.Vector3, up: number): THREE.Vector3 {
  point.y += up;
  return point;
}

/** From one point to another, by a curve that goes over them. */
export function arc(
  from: THREE.Vector3,
  to: THREE.Vector3,
  amount: number,
  height = 0.08,
): THREE.Vector3 {
  const point = from.clone().lerp(to, amount);
  point.y += Math.sin(Math.PI * amount) * height;
  return point;
}
