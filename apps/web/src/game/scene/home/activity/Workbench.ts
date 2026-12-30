import { type HomeUse } from '@the-simsis/game-config';
import * as THREE from 'three';
import type { ArmSide } from '../../armRig';
import type { SittingPose, WorkPose } from '../../workLayer';
import { postureFor, withPosture, type Posture } from '../../motion/posture';
import { Hands } from '../delivery/hands';
import type { BodyMoment } from '../assembly/track';
import type { ArticulatedPiece } from './articulated';

/**
 * What an act has at hand (TASK-087): the body, the pieces of furniture that open and the hands. Points are in the world
 * unless their name says otherwise; those of the body have +x to its left and +z ahead.
 */

const UP = new THREE.Vector3(0, 1, 0);

const UPRIGHT: Posture = { lean: 0, crouch: 0 };
/** From the wrist to what the palm is on, in metres. */
const PALM_AHEAD = 0.06;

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
  private posture: Posture = UPRIGHT;
  private readonly eyes = new THREE.Vector3();
  private isLooking = false;
  /** From 0 to 1 while the body gets to where the act of the moment is done. */
  arriving = 0;
  /** Only the act of the moment moves the body and the hands. */
  private isLive = false;
  /** On what they sit, and a step over something (TASK-091). */
  private seat: SittingPose | null = null;
  private feet: WorkPose['feet'] = null;
  private together = 0;
  private weightShift = 0;
  private authored = false;

  constructor(readonly pieces: ReadonlyMap<HomeUse, ArticulatedPiece>) {}

  /** The piece an act is done at. `homeActivity.ts` has checked that it is there. */
  piece(use: HomeUse): ArticulatedPiece {
    return this.pieces.get(use)!;
  }

  /** `lift`: height of the ground of the feet. */
  begin({ position, heading }: Pick<BodyMoment, 'position' | 'heading'>, lift = 0): void {
    this.heading = heading;
    this.turn.setFromAxisAngle(UP, heading);
    this.body.compose(this.at.set(position.x, lift, position.z), this.turn, this.into.set(1, 1, 1));
    this.toBody.copy(this.body).invert();
    this.hands.reset();
    this.isLive = false;
    this.posture = UPRIGHT;
    this.isLooking = false;
    this.seat = null;
    this.feet = null;
    this.together = 0;
    this.weightShift = 0;
    this.authored = false;
  }

  freeHands(): void {
    this.isLive = true;
  }

  /** Never null: who is between two things to do does not fold the arms or look round. */
  pose(): WorkPose {
    const hands = this.hands.pose();
    // Who sits bends by itself: the hands do not take the body down with them.
    const byHands = this.authored ? 0 : 1 - (this.seat?.share ?? 0);
    const lean = (hands?.lean ?? 0) * byHands;
    return {
      left: hands?.left ?? null,
      right: hands?.right ?? null,
      lean: this.posture.lean < 0 ? this.posture.lean : Math.max(this.posture.lean, lean),
      crouch: Math.max(this.posture.crouch, (hands?.crouch ?? 0) * byHands),
      look: this.isLooking ? this.eyes : null,
      sit: this.seat,
      feet: this.feet,
      feetTogether: this.together,
      ...(this.authored ? { authored: true, weightShift: this.weightShift } : {}),
    };
  }

  /** Sits on something, `share` of the way, leaning forward or, below zero, back. */
  sit(seat: SittingPose, lean: number): void {
    this.seat = seat;
    this.posture = { ...this.posture, lean };
  }

  /** Bends by itself, at least this much, whatever the hands do. */
  bend(lean: number, crouch = 0): void {
    this.posture = { lean, crouch };
  }

  /** A continuous contact track supplies its own posture and weight, not a reach heuristic. */
  choreograph(): void {
    this.authored = true;
  }

  shiftWeight(metres: number): void {
    this.weightShift = metres;
  }

  /** Brings the feet side by side, `share` of the way. */
  joinFeet(share: number): void {
    this.together = share;
  }

  /** Where each foot is, away from under the body, in metres of the world. */
  step(left: THREE.Vector3, right: THREE.Vector3): void {
    const back = this.turn.clone().invert();
    this.feet = { left: left.applyQuaternion(back), right: right.applyQuaternion(back) };
  }

  /**
   * Bends as far as it takes to have the hands at a point, `share` of it, or stays as low as it is. The hands bend
   * the body by themselves; this keeps it down while they are free or come back with something.
   */
  stoop(point: THREE.Vector3, share: number): void {
    if (!this.isLive || share <= 0) return;
    const { y, z } = this.local(point);
    const { lean, crouch } = postureFor([{ y, z: z - PALM_AHEAD }], y);
    this.posture = {
      lean: Math.max(this.posture.lean, lean * share),
      crouch: Math.max(this.posture.crouch, crouch * share),
    };
  }

  /** What they look at, when it is not what the hands do. */
  look(point: THREE.Vector3): void {
    this.eyes.copy(this.local(point));
    this.isLooking = true;
  }

  /** A point before the chest, in the world, wherever the chest is after `stoop`. */
  onChest(x: number, y: number, z: number): THREE.Vector3 {
    return withPosture(new THREE.Vector3(x, y, z), this.posture).applyMatrix4(this.body);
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
    if (!this.isLive) return;
    this.hands.hold(side, this.local(point), this.into.set(...into).normalize(), curl);
  }

  /** Round a handle. */
  grip(side: ArmSide, point: THREE.Vector3): void {
    this.touch(side, point, [0, 0, 1], 0.85);
  }

  /** The end of a tool, as a pen or a knife. */
  pinch(side: ArmSide, point: THREE.Vector3): void {
    if (this.isLive) this.hands.pinch(side, this.local(point));
  }

  /** Both hands on the sides of something `half` metres wide to each side. */
  carry(point: THREE.Vector3, half: number): void {
    if (!this.isLive) return;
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
