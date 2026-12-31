import * as THREE from 'three';
import { CAPSULE_SIZE } from '../../../cloth/clothColliders';
import { createHandTarget, solveElbow, type ArmSide } from '../../armRig';
import type { LimbTarget, LyingPose, ReachTarget } from '../../lyingLayer';
import { ramp } from '../delivery/jobTimeline';

/**
 * The body of somebody in a bed, in the frame of the bed (TASK-098): x to the foot, y up from the floor and z to
 * the side they get in by. `LyingPose` is what the character does; here it is mixed, and turned into the
 * volumes that the blanket lies on. Those are worked out from the pose alone, so the blanket is the same
 * whatever is drawn of the character.
 */

export type BedBody = Omit<LyingPose, 'weight'>;

export type Triple = readonly [number, number, number];
export const vec = ([x, y, z]: Triple): THREE.Vector3 => new THREE.Vector3(x, y, z);

const matrix = new THREE.Matrix4();

/** The turn of somebody who looks to `ahead` with the head towards `up`. */
export function facing(ahead: Triple, up: Triple): THREE.Quaternion {
  const z = vec(ahead).normalize();
  const x = vec(up).cross(z).normalize();
  const y = z.clone().cross(x);
  return new THREE.Quaternion().setFromRotationMatrix(matrix.makeBasis(x, y, z));
}

/** The same turn, bent forward, turned to the left and tipped to the right by themselves. */
export function bent(turn: THREE.Quaternion, pitch: number, yaw = 0, roll = 0): THREE.Quaternion {
  return turn
    .clone()
    .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll)));
}

export const leg = (ankle: Triple, sole: THREE.Quaternion, pole: Triple): LimbTarget => ({
  ankle: vec(ankle),
  sole,
  pole: vec(pole),
});

interface Reach {
  readonly wrist: Triple;
  readonly fingers: Triple;
  readonly palm: Triple;
  readonly pole: Triple;
  readonly curl?: number;
}

export function arm({ wrist, fingers, palm, pole, curl = 0.25 }: Reach): ReachTarget {
  const hand = createHandTarget();
  hand.wrist.copy(vec(wrist));
  hand.fingers.copy(vec(fingers)).normalize();
  hand.palm.copy(vec(palm)).normalize();
  hand.curl = curl;
  return { hand, pole: vec(pole) };
}

// ---------------------------------------------------------------------------
// From one pose to the next
// ---------------------------------------------------------------------------

/** When each part of the body goes, as shares of the movement. A body that turns all at once is a block. */
export interface Windows {
  readonly hips?: Window;
  readonly pelvis?: Window;
  readonly chest?: Window;
  readonly head?: Window;
  readonly left?: Window;
  readonly right?: Window;
  readonly leftHand?: Window;
  readonly rightHand?: Window;
  /** Metres that the hips, each foot and the hands go up on the way. */
  readonly hop?: number;
  readonly lift?: number;
  readonly raise?: number;
}
type Window = readonly [number, number];
const ALL: Window = [0, 1];

const between = (a: THREE.Vector3, b: THREE.Vector3, t: number, up = 0): THREE.Vector3 => {
  const point = a.clone().lerp(b, t);
  point.y += Math.sin(Math.PI * t) * up;
  return point;
};
/** Directions that point opposite ways have no middle: they go round by the bed's up. */
const towards = (a: THREE.Vector3, b: THREE.Vector3, t: number): THREE.Vector3 => {
  const direction = a.clone().lerp(b, t);
  return direction.lengthSq() < 1e-3 ? direction.set(0, 1, 0) : direction.normalize();
};
const spin = (a: THREE.Quaternion, b: THREE.Quaternion, t: number): THREE.Quaternion =>
  a.clone().slerp(b, t);

const mixLeg = (a: LimbTarget, b: LimbTarget, t: number, lift = 0): LimbTarget => ({
  ankle: between(a.ankle, b.ankle, t, lift),
  sole: spin(a.sole, b.sole, t),
  pole: towards(a.pole, b.pole, t),
});

const mixArm = (a: ReachTarget, b: ReachTarget, t: number, raise = 0): ReachTarget => ({
  hand: {
    wrist: between(a.hand.wrist, b.hand.wrist, t, raise),
    fingers: towards(a.hand.fingers, b.hand.fingers, t),
    palm: towards(a.hand.palm, b.hand.palm, t),
    curl: a.hand.curl + (b.hand.curl - a.hand.curl) * t,
  },
  pole: towards(a.pole, b.pole, t),
});

export function mixBody(a: BedBody, b: BedBody, t: number, how: Windows = {}): BedBody {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const at = (window: Window = ALL): number => ramp(t, ...window);
  const hips = at(how.hips);
  return {
    hips: between(a.hips, b.hips, hips, how.hop),
    pelvis: spin(a.pelvis, b.pelvis, at(how.pelvis)),
    chest: spin(a.chest, b.chest, at(how.chest)),
    head: spin(a.head, b.head, at(how.head)),
    legs: {
      left: mixLeg(a.legs.left, b.legs.left, at(how.left), how.lift),
      right: mixLeg(a.legs.right, b.legs.right, at(how.right), how.lift),
    },
    arms: {
      left: mixArm(a.arms.left, b.arms.left, at(how.leftHand), how.raise),
      right: mixArm(a.arms.right, b.arms.right, at(how.rightHand), how.raise),
    },
  };
}

// ---------------------------------------------------------------------------
// The volumes
// ---------------------------------------------------------------------------

/** Metres of both bodies, which are the same height and differ by about a centimetre here. */
export const BODY = {
  /** From the joint of the hips: across, up and ahead. */
  thigh: [0.104, -0.045, 0],
  waist: 0.12,
  ribs: 0.33,
  shoulder: [0.195, 0.415],
  neck: 0.516,
  head: 0.58,
  legs: [0.41, 0.452],
  arms: [0.253, 0.252],
  hand: 0.17,
  /** From the back of the hips, and from their side, to the joint. */
  hipsBack: 0.11,
  hipsSide: 0.165,
} as const;

/** Radius at both ends of each volume, over the loose clothes of the night. */
const THICK = {
  pelvis: [0.195, 0.195],
  waist: [0.15, 0.15],
  ribs: [0.15, 0.15],
  shoulders: [0.11, 0.11],
  thigh: [0.165, 0.12],
  calf: [0.13, 0.135],
  foot: [0.1, 0.095],
  arm: [0.095, 0.095],
  forearm: [0.095, 0.115],
} as const satisfies Record<string, readonly [number, number]>;

const SIDES = ['left', 'right'] as const satisfies readonly ArmSide[];
export const BODY_VOLUMES = 14;

const point = new THREE.Vector3();

/** Where the trunk has a joint: `up` along the back, `aside` to the left. */
function onBack({ hips, pelvis, chest }: BedBody, up: number, aside = 0): THREE.Vector3 {
  const low = Math.min(up, BODY.waist);
  const place = point.set(0, low, 0).applyQuaternion(pelvis).add(hips).clone();
  const middle = Math.min(up, BODY.ribs) - low;
  if (middle > 0) {
    const half = pelvis.clone().slerp(chest, 0.52);
    place.add(point.set(0, middle, 0).applyQuaternion(half));
  }
  const high = up - low - middle;
  return place.add(point.set(aside, high, 0).applyQuaternion(chest));
}

/** The middle of the skull, that the pillow gives way to. */
export function skullOf(body: BedBody): THREE.Vector3 {
  const neck = body.chest.clone().slerp(body.head, 0.55);
  const joint = onBack(body, BODY.neck).add(
    point.set(0, BODY.head - BODY.neck, 0).applyQuaternion(neck),
  );
  return joint.add(point.set(0, 0.085, 0.012).applyQuaternion(body.head));
}

/** Writes `BODY_VOLUMES` capsules, as `cloth/clothColliders.ts` has them. `breath` widens the ribs. */
export function writeVolumes(body: BedBody, out: Float32Array, breath = 0): void {
  let at = 0;
  const add = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    [ra, rb]: readonly [number, number],
    more = 0,
  ): void => {
    a.toArray(out, at);
    out[at + 3] = ra + more;
    b.toArray(out, at + 4);
    out[at + 7] = rb + more;
    at += CAPSULE_SIZE;
  };
  const across = (up: number, half: number) =>
    [onBack(body, up, half), onBack(body, up, -half)] as const;
  const wide = point.set(0.075, 0, 0).applyQuaternion(body.pelvis).clone();
  add(body.hips.clone().add(wide), body.hips.clone().sub(wide), THICK.pelvis);
  add(...across(BODY.waist, 0.06), THICK.waist, breath * 0.6);
  add(...across(BODY.ribs, 0.08), THICK.ribs, breath);
  add(...across(BODY.shoulder[1], 0.13), THICK.shoulders, breath * 0.5);
  for (const side of SIDES) {
    const out1 = side === 'left' ? 1 : -1;
    const { ankle, sole, pole } = body.legs[side];
    const [x, y, z] = BODY.thigh;
    const hip = point
      .set(x * out1, y, z)
      .applyQuaternion(body.pelvis)
      .add(body.hips)
      .clone();
    const foot = ankle.clone();
    const knee = solveElbow(hip, foot, ...BODY.legs, pole, new THREE.Vector3());
    add(hip, knee, THICK.thigh);
    add(knee, foot, THICK.calf);
    add(foot, foot.clone().add(point.set(0, -0.02, 0.18).applyQuaternion(sole)), THICK.foot);
    const { hand, pole: elbowPole } = body.arms[side];
    const shoulder = onBack(body, BODY.shoulder[1], BODY.shoulder[0] * out1);
    const wrist = hand.wrist.clone();
    const elbow = solveElbow(shoulder, wrist, ...BODY.arms, elbowPole, new THREE.Vector3());
    add(shoulder, elbow, THICK.arm);
    const reach = wrist.clone().addScaledVector(hand.fingers, BODY.hand * (1 - hand.curl * 0.5));
    add(elbow, reach, THICK.forearm);
  }
}

/** From the frame of the bed to the world. */
export function inWorld(body: BedBody, frame: THREE.Matrix4, weight: number): LyingPose {
  const turn = new THREE.Quaternion().setFromRotationMatrix(frame);
  const place = (from: THREE.Vector3) => from.clone().applyMatrix4(frame);
  const direction = (from: THREE.Vector3) => from.clone().applyQuaternion(turn);
  const spun = (from: THREE.Quaternion) => turn.clone().multiply(from);
  const limb = ({ ankle, sole, pole }: LimbTarget): LimbTarget => ({
    ankle: place(ankle),
    sole: spun(sole),
    pole: direction(pole),
  });
  const reach = ({ hand, pole }: ReachTarget): ReachTarget => ({
    hand: {
      wrist: place(hand.wrist),
      fingers: direction(hand.fingers),
      palm: direction(hand.palm),
      curl: hand.curl,
    },
    pole: direction(pole),
  });
  return {
    weight,
    hips: place(body.hips),
    pelvis: spun(body.pelvis),
    chest: spun(body.chest),
    head: spun(body.head),
    legs: { left: limb(body.legs.left), right: limb(body.legs.right) },
    arms: { left: reach(body.arms.left), right: reach(body.arms.right) },
  };
}
