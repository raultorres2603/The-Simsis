import * as THREE from 'three';
import { createHandTarget, type HandTarget } from '../armRig';

/**
 * How a hand goes from one thing to the next (TASK-090). Whoever moves the hands only says where each
 * one belongs now; when that jumps to another place the hand leaves with the speed it had, goes there by
 * an arc, slows down and closes on it. Once there it is exactly on it, however that moves, so what is
 * carried never runs ahead of the hand.
 */

/** Seconds of a reach: a part that is always there and one for each metre, as people take. */
const REACH = { least: 0.2, perMetre: 0.5, most: 0.5 } as const;
/** Metres that the place of a hand may change in a frame of 1/30 s before it counts as another one. */
const JUMP = 0.035;
const JUMP_TURN = 0.35;
/** How high the arc of a reach goes, as a share of its length, and at most, in metres. */
const ARC = { share: 0.16, most: 0.06 } as const;
/** How much the hand opens on its way. */
const OPENING = 0.3;
/** Metres a second. A hand that was thrown somewhere does not keep that speed. */
const FASTEST = 1.6;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** What is left of a distance after the share `s` of the time, starting and ending at rest. */
export const reachLeft = (s: number): number => 1 - s * s * s * (10 - 15 * s + 6 * s * s);
/** What is left of a speed, times the length of the reach. */
const speedLeft = (s: number): number => s - s * s * s * (6 - 8 * s + 3 * s * s);

/** Seconds that a hand takes for a way of so many metres. */
export const reachSeconds = (metres: number): number =>
  Math.min(REACH.most, REACH.least + REACH.perMetre * metres);

const side = new THREE.Vector3();
const palm = new THREE.Vector3();
const basis = new THREE.Matrix4();
const IDENTITY = new THREE.Quaternion();

function turnOf(target: HandTarget, out: THREE.Quaternion): THREE.Quaternion {
  side.crossVectors(target.fingers, target.palm);
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
  side.normalize();
  palm.crossVectors(side, target.fingers).normalize();
  return out.setFromRotationMatrix(basis.makeBasis(target.fingers, palm, side));
}

export class HandPath {
  /** Where the hand is. */
  readonly shown: HandTarget = createHandTarget();
  private readonly aim = new THREE.Vector3();
  private readonly aimTurn = new THREE.Quaternion();
  private readonly aimSpeed = new THREE.Vector3();
  private readonly speed = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  /** What the hand still had to go, and how fast it went, when it left for where it goes now. */
  private readonly away = new THREE.Vector3();
  private readonly speedAway = new THREE.Vector3();
  private readonly turnAway = new THREE.Quaternion();
  private curlAway = 0;
  private aimCurl = 0;
  private arc = 0;
  private elapsed = 1;
  private seconds = 1;
  private isKnown = false;

  /** Whether the hand is where it belongs, and not on the way. */
  get isThere(): boolean {
    return this.isKnown && this.elapsed >= this.seconds;
  }

  /** The next place is taken at once: the hand comes from the pose of a clip. */
  forget(): void {
    this.isKnown = false;
  }

  follow(target: HandTarget, delta: number): void {
    const turned = turnOf(target, new THREE.Quaternion());
    if (!this.isKnown) this.arrive();
    else if (this.isElsewhere(target, turned, delta)) this.leaveFor(target, turned);
    if (delta > 0 && this.isKnown)
      this.aimSpeed.subVectors(target.wrist, this.aim).divideScalar(delta);
    this.aim.copy(target.wrist);
    this.aimTurn.copy(turned);
    this.aimCurl = target.curl;
    this.elapsed += delta;
    this.show(delta);
    this.isKnown = true;
  }

  private arrive(): void {
    this.elapsed = this.seconds;
    this.aimSpeed.setScalar(0);
    this.speed.setScalar(0);
  }

  private isElsewhere(target: HandTarget, turned: THREE.Quaternion, delta: number): boolean {
    // What moves with a steady speed is still the same thing.
    side.copy(this.aim).addScaledVector(this.aimSpeed, delta);
    const frames = Math.max(1, delta * 30);
    return (
      side.distanceTo(target.wrist) > JUMP * frames * frames ||
      turned.angleTo(this.aimTurn) > JUMP_TURN * frames
    );
  }

  private leaveFor(target: HandTarget, turned: THREE.Quaternion): void {
    this.away.subVectors(this.shown.wrist, target.wrist);
    this.speedAway.copy(this.speed).clampLength(0, FASTEST);
    this.turnAway.copy(this.turn).multiply(turned.clone().invert());
    this.curlAway = this.shown.curl - target.curl;
    this.aimSpeed.setScalar(0);
    this.arc = Math.min(ARC.most, Math.hypot(this.away.x, this.away.z) * ARC.share);
    this.seconds = Math.max(
      reachSeconds(this.away.length()),
      // Turning the hand over takes its time too.
      this.turnAway.angleTo(IDENTITY) * 0.16,
    );
    this.elapsed = 0;
  }

  private show(delta: number): void {
    const { shown } = this;
    const s = clamp01(this.elapsed / this.seconds);
    const left = reachLeft(s);
    const middle = 16 * s * s * (1 - s) * (1 - s);
    side.copy(shown.wrist);
    shown.wrist
      .copy(this.aim)
      .addScaledVector(this.away, left)
      .addScaledVector(this.speedAway, speedLeft(s) * this.seconds);
    shown.wrist.y += this.arc * middle;
    if (delta > 0 && this.isKnown) this.speed.subVectors(shown.wrist, side).divideScalar(delta);
    this.turn.copy(IDENTITY).slerp(this.turnAway, left).multiply(this.aimTurn).normalize();
    if (s >= 1) this.turn.copy(this.aimTurn);
    shown.fingers.set(1, 0, 0).applyQuaternion(this.turn);
    shown.palm.set(0, 1, 0).applyQuaternion(this.turn);
    const opening = OPENING * middle * clamp01(this.away.length() / 0.15);
    shown.curl = clamp01(this.aimCurl + this.curlAway * left - opening);
  }
}
