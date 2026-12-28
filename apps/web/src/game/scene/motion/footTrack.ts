import * as THREE from 'three';
import type { LegChain } from '../legRig';

/**
 * TASK-089: where one foot has to be. It compares where the clip puts the foot with where the foot was
 * and with the floor, and keeps the difference in `held`. `footPlanting.ts` bends the leg to it.
 */

export interface Ground {
  /** Height of the floor in world units at a place. */
  height(x: number, z: number): number;
}

export interface TrackInput {
  readonly ground: Ground;
  /** World height the soles would stand at if the floor were as high as the character's root. */
  readonly base: number;
  /** World height of the root of the character. */
  readonly rootHeight: number;
  /** World units of one unit of the skeleton. */
  readonly scale: number;
  /** The foot may only be held down when it is close to the floor (on a chair). */
  readonly seated: boolean;
  /** The character stands, so a foot out of place may be brought back with a step. */
  readonly settle: boolean;
  /** False on the first frame: there is nothing to compare with. */
  readonly known: boolean;
  readonly delta: number;
}

/** Metres a foot may be held away from where the clip has it. */
const LONGEST_HOLD = 0.16;
/** Seconds until half of a correction is gone once the foot is in the air. */
const RELEASE_HALF_LIFE = 0.05;
const HEIGHT_HALF_LIFE = 0.03;
/** A standing character steps back under itself when a foot is further away than this, in metres. */
const OUT_OF_PLACE = 0.03;
const STEP_SECONDS = 0.3;
const STEP_HEIGHT = 0.06;
/** A step this long is lifted all the way, in metres. */
const FULL_STEP = 0.07;
/** On a chair, feet that hang higher than this over the floor are left hanging, in metres. */
const DANGLING = 0.14;
/** A foot that lands fast may sink this much into the floor for a moment, in metres. */
const DEEPEST_FOOT = 0.01;
/** Steepest sole, in radians. */
const STEEPEST = 0.6;
/** Metres around the ankle where the slope is measured. */
const SLOPE_REACH = 0.09;
/** Share of a change of slope that the sole takes on each frame. */
const SLOPE_EASE = 0.35;

const UP = new THREE.Vector3(0, 1, 0);
const IDENTITY = new THREE.Quaternion();
const normal = new THREE.Vector3();
const ball = new THREE.Vector3();

export const fadeOf = (halfLife: number, delta: number): number => Math.pow(0.5, delta / halfLife);

export class FootTrack {
  /** World offset from where the clip has the ankle to where it has to be. */
  readonly held = new THREE.Vector3();
  /** Where the clip has the ankle on this frame. */
  readonly ankle = new THREE.Vector3();
  /** How the sole is turned to lie on the floor, and how much of that applies. */
  readonly tilt = new THREE.Quaternion();
  slope = 0;
  private readonly toe = new THREE.Vector3();
  private readonly lastAnkle = new THREE.Vector3();
  private readonly lastToe = new THREE.Vector3();
  private readonly stepFrom = new THREE.Vector2();
  /** How much of a corrective step is done; 1 when there is none. */
  private step = 1;

  /** `rest` holds the heights of ankle and ball over the soles while standing, in skeleton units. */
  constructor(
    readonly leg: LegChain,
    private readonly rest: { readonly ankle: number; readonly toe: number },
  ) {}

  get stepping(): boolean {
    return this.step < 1;
  }

  /** How far the foot is held from where the clip stands. */
  get away(): number {
    return Math.hypot(this.held.x, this.held.z);
  }

  reset(): void {
    this.held.setScalar(0);
    this.slope = 0;
    this.step = 1;
  }

  /** Starts a small step back under the body, if the foot is far enough to need one. */
  beginStep(): void {
    if (this.away < OUT_OF_PLACE) return;
    this.step = 0;
    this.stepFrom.set(this.held.x, this.held.z);
  }

  /** Reads the pose of the frame. The matrices of the leg have to be up to date. */
  follow(planted: boolean, input: TrackInput): void {
    const { leg, ankle, toe, rest, held } = this;
    this.lastAnkle.copy(ankle);
    this.lastToe.copy(toe);
    ankle.setFromMatrixPosition(leg.foot.matrixWorld);
    if (leg.toe) toe.setFromMatrixPosition(leg.toe.matrixWorld);
    else toe.copy(ankle);

    const under = (point: THREE.Vector3) => input.ground.height(point.x, point.z);
    const over = (point: THREE.Vector3, height: number) =>
      point.y - height * input.scale - input.base - under(point);
    const ankleOver = over(ankle, rest.ankle);
    const down = planted && (!input.seated || ankleOver < DANGLING);
    this.layOnSlope(input.ground, down);
    // Where the ball of the foot will be once the sole lies on the slope.
    ball.subVectors(toe, ankle).applyQuaternion(this.tilt).add(ankle);
    const toeOver = over(ball, rest.toe);

    if (!input.settle) this.step = 1;
    const { stepping } = this;
    const raised = stepping ? this.stepBack(input.delta) : 0;
    if (!stepping) this.keepPlace(down && input.known, toeOver < ankleOver, input.delta);

    const lowest = Math.min(ankleOver, toeOver);
    // The clips were recorded on a flat floor as high as the one under the character.
    const terrain = Math.max(under(ankle), under(ball)) - (input.rootHeight - input.base);
    // On the floor: exactly on it. In the air: as far over it as recorded, and never inside it.
    const lift = (down ? -lowest : terrain + Math.max(0, -lowest - terrain)) + raised;
    const eased = input.known
      ? lift + (held.y - lift) * fadeOf(HEIGHT_HALF_LIFE, input.delta)
      : lift;
    held.y = Math.max(eased, -lowest - DEEPEST_FOOT);
  }

  /** A foot that is down stays: whatever the clip moved it since the last frame is taken back. */
  private keepPlace(down: boolean, onToe: boolean, delta: number): void {
    const { held } = this;
    if (!down) {
      const fade = fadeOf(RELEASE_HALF_LIFE, delta);
      held.x *= fade;
      held.z *= fade;
      return;
    }
    const [now, before] = onToe ? [this.toe, this.lastToe] : [this.ankle, this.lastAnkle];
    held.x -= now.x - before.x;
    held.z -= now.z - before.z;
    const length = this.away;
    if (length <= LONGEST_HOLD) return;
    held.x *= LONGEST_HOLD / length;
    held.z *= LONGEST_HOLD / length;
  }

  /** Advances a corrective step; returns how high the foot is lifted for it. */
  private stepBack(delta: number): number {
    this.step = Math.min(1, this.step + delta / STEP_SECONDS);
    const left = 1 - THREE.MathUtils.smoothstep(this.step, 0, 1);
    this.held.x = this.stepFrom.x * left;
    this.held.z = this.stepFrom.y * left;
    const size = Math.min(1, this.stepFrom.length() / FULL_STEP);
    return Math.sin(this.step * Math.PI) * STEP_HEIGHT * size;
  }

  /** Turns the slope under the foot into a rotation of the sole. */
  private layOnSlope(ground: Ground, down: boolean): void {
    const { x, z } = this.ankle;
    const across = ground.height(x - SLOPE_REACH, z) - ground.height(x + SLOPE_REACH, z);
    const along = ground.height(x, z - SLOPE_REACH) - ground.height(x, z + SLOPE_REACH);
    normal.set(across, 2 * SLOPE_REACH, along).normalize();
    const wanted = down && normal.angleTo(UP) < STEEPEST ? 1 : 0;
    this.slope += (wanted - this.slope) * SLOPE_EASE;
    this.tilt.identity();
    if (this.slope < 0.01 || normal.y > 0.9999) return;
    this.tilt.setFromUnitVectors(UP, normal).slerp(IDENTITY, 1 - this.slope);
  }
}
