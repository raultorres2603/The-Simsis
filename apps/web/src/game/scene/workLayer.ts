import * as THREE from 'three';
import type { ArmRig, ArmSide, HandTarget } from './armRig';
import type { Lying } from './lyingLayer';
import { createLegRig, type LegRig, type PlantHow } from './legRig';
import { HandPath, reachLeft } from './motion/handPath';
import { HIPS_SHARE, hipsAhead, type Posture } from './motion/posture';
import { Spring } from './motion/spring';

/**
 * Hands on things, bending and crouching (TASK-082), with the whole body behind them (TASK-090). It runs
 * after the mixer, over whatever the clip does with the rest of the body. Everything is in the frame of
 * the character: origin between the feet, looking to +z, in metres.
 *
 * Whoever works only says where the hands belong. The way there is of `HandPath`, and the rest follows
 * from it: the back turns to the hand that is further, the weight goes to its side, the hips go back
 * when the chest goes forward, the shoulders give and the eyes go to what the hands do.
 */
export interface WorkPose {
  readonly left: HandTarget | null;
  readonly right: HandTarget | null;
  /** Radians the back bends forward. */
  readonly lean: number;
  /** Metres the hips go down. */
  readonly crouch: number;
  /** What they look at. Without it, at what the hands do. */
  readonly look?: THREE.Vector3 | null;
  /** On something low, from a toilet to the bottom of a bathtub (TASK-091). */
  readonly sit?: SittingPose | null;
  /** Metres each foot is away from where it would stand, in the frame of the character. */
  readonly feet?: { readonly left: THREE.Vector3; readonly right: THREE.Vector3 } | null;
  /** From 0, as the clip stands, to 1, with the feet side by side. */
  readonly feetTogether?: number;
  /** Smooth, clock-driven body targets with no automatic sway or bend for hand position. */
  readonly authored?: boolean;
  readonly weightShift?: number;
  /** The whole body in a bed, instead of all of this as its weight grows (TASK-098). */
  readonly lying?: Lying | null;
}

export interface SittingPose {
  /** Height of the joints of the hips over the ground of the feet. */
  readonly y: number;
  /** Metres from the feet back to the hips. */
  readonly back: number;
  /** From 0, standing, to 1. */
  readonly share: number;
}

interface WorkLayer {
  /** Undoes the last frame. Call before the mixer. */
  restore(): void;
  /** Eases towards a pose; the result is how much the body has to be lowered before `apply`. */
  advance(pose: WorkPose | null, delta: number): number;
  /** `anchor` is the object that places the character. */
  apply(anchor: THREE.Object3D): void;
}

const SIDES = ['left', 'right'] as const satisfies readonly ArmSide[];
/** Height of the hips of who stands, when nobody measured them. */
const HIP_HEIGHT = 0.95;
/** Metres from the middle to each foot when they are side by side. */
const FEET_APART = 0.1;
/** The knees of who sits stay almost together. */
const SITTING_KNEES = 0.22;
/** Seconds an arm takes to leave the clip, and to go back to it. */
const ARM_SECONDS = { least: 0.3, perMetre: 0.45, most: 0.7, leave: 0.55 } as const;
/** Radians the back bends by itself, over what it was told, when an arm is too short. */
const MOST_HELP = 0.35;
/** A hand that lets go first goes up and back to the body, in metres, and opens. */
const LET_GO = { up: 0.05, back: 0.1 } as const;
/** How fast each part of the body follows, per second. The eyes are the first. */
const RATE = { lean: 11, crouch: 12, twist: 7, shift: 6, look: 12, attention: 6 } as const;
/** Where a hand is when it does nothing, for the turn of the back. */
const REST_HAND = { x: 0.2, z: 0.2 } as const;
/** Radians for each metre that one hand is ahead of the other, or that both are to a side. */
const TWIST = { ahead: 0.55, aside: 0.75, most: 0.42 } as const;
/** Metres the hips go to the side of the hands, and back for each radian the chest leans. */
const SHIFT = { aside: 0.22, most: 0.055 } as const;
/** How far the head follows the eyes. */
const HEAD_SHARE = 0.6;
/** Nobody stands still: a slow change of weight, in metres and radians a second. */
const SWAY = { metres: 0.007, rate: 1.1 } as const;

/** Weight that an arm keeps until it is back at the clip, and seconds that it may take over its own. */
const COMING_BACK = { weight: 0.06, seconds: 0.5 } as const;

interface Arm {
  readonly path: HandPath;
  readonly world: HandTarget;
  /** From 0, the clip has it, to 1, in a straight line. */
  weight: number;
  /** Seconds that it has been late in coming back to the clip. */
  late: number;
  isWanted: boolean;
  /** Seconds from the clip to the target: longer when it is far. */
  seconds: number;
}

const copyTarget = (from: HandTarget): HandTarget => ({
  wrist: from.wrist.clone(),
  fingers: from.fingers.clone(),
  palm: from.palm.clone(),
  curl: from.curl,
});

function newArm(): Arm {
  const path = new HandPath();
  return {
    path,
    world: copyTarget(path.shown),
    weight: 0,
    late: 0,
    isWanted: false,
    seconds: ARM_SECONDS.least,
  };
}

/** `hand` is where the clip has the hand, in the frame of the character. */
function advanceArm(
  arm: Arm,
  target: HandTarget | null,
  hand: THREE.Vector3 | null,
  delta: number,
  isLate: boolean,
): void {
  arm.isWanted = target !== null;
  if (target) {
    // From the clip straight to the target: the weight already eases it.
    if (arm.weight === 0) {
      arm.path.forget();
      const way = hand?.distanceTo(target.wrist) ?? 0;
      arm.seconds = Math.min(ARM_SECONDS.most, ARM_SECONDS.least + ARM_SECONDS.perMetre * way);
    }
    arm.path.follow(target, delta);
  }
  const change = target ? delta / arm.seconds : -delta / ARM_SECONDS.leave;
  const next = arm.weight + change;
  // Letting go of an arm that is not there yet would throw the hand to the clip in one frame.
  const isKept =
    !target &&
    arm.weight > 0 &&
    isLate &&
    next < COMING_BACK.weight &&
    arm.late < COMING_BACK.seconds;
  arm.late = isKept ? arm.late + delta : 0;
  arm.weight = isKept ? COMING_BACK.weight : Math.min(1, Math.max(0, next));
}

/** From the weight of an arm to how much of it applies: it starts and ends at rest. */
const share = (weight: number): number => 1 - reachLeft(weight);

const clamp = (value: number, limit: number): number => Math.min(limit, Math.max(-limit, value));

/** The turn of the back and the side the weight goes to, for where the hands are. */
function bodyFor({ left, right }: WorkPose): { twist: number; aside: number } {
  const [lx, lz] = left ? [left.wrist.x, left.wrist.z] : [REST_HAND.x, REST_HAND.z];
  const [rx, rz] = right ? [right.wrist.x, right.wrist.z] : [-REST_HAND.x, REST_HAND.z];
  const middle = (lx + rx) / 2;
  return {
    // Turning to the left takes the right shoulder ahead.
    twist: clamp((rz - lz) * TWIST.ahead + middle * TWIST.aside, TWIST.most),
    aside: clamp(middle * SHIFT.aside, SHIFT.most),
  };
}

/** What the eyes go to when nobody says: between the hands that do something. */
function handsMiddle({ left, right }: WorkPose, out: THREE.Vector3): boolean {
  const used = [left, right].filter((hand) => hand !== null);
  if (used.length === 0) return false;
  out.setScalar(0);
  for (const { wrist, fingers } of used) out.add(wrist).addScaledVector(fingers, 0.1);
  out.divideScalar(used.length);
  return true;
}

function findBone(root: THREE.Object3D, name: RegExp): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  root.traverse((object) => {
    if (!found && name.test(object.name)) found = object;
  });
  return found;
}

interface Hips {
  restore(): void;
  /**
   * Takes the hips to a side, back and ahead and turns them, over feet that stay unless `how` moves them. The body
   * has been lowered by `crouch`.
   */
  lean(aside: number, back: number, posture: Posture, how: PlantHow): void;
}

/** The hips over the legs. `across` and `forward` are the directions of the character in the world. */
function createHips(
  root: THREE.Object3D,
  legs: LegRig | null,
  across: THREE.Vector3,
  forward: THREE.Vector3,
): Hips {
  const hips = findBone(root, /Hips$/);
  const savedPlace = new THREE.Vector3();
  const savedTurn = new THREE.Quaternion();
  const place = new THREE.Vector3();
  const tilt = new THREE.Quaternion();
  const turn = new THREE.Quaternion();
  let isMoved = false;
  return {
    restore() {
      legs?.restore();
      if (hips && isMoved) {
        hips.position.copy(savedPlace);
        hips.quaternion.copy(savedTurn);
      }
      isMoved = false;
    },
    lean(aside, back, posture, how) {
      if (!hips?.parent || !legs) return;
      legs.hold();
      savedPlace.copy(hips.position);
      savedTurn.copy(hips.quaternion);
      isMoved = true;
      place
        .setFromMatrixPosition(hips.matrixWorld)
        .addScaledVector(across, aside)
        .addScaledVector(forward, hipsAhead(posture) - back);
      hips.position.copy(hips.parent.worldToLocal(place));
      tilt.setFromAxisAngle(across, posture.lean * HIPS_SHARE);
      hips.getWorldQuaternion(turn).premultiply(tilt);
      hips.quaternion.copy(hips.parent.getWorldQuaternion(tilt).invert().multiply(turn));
      hips.updateWorldMatrix(false, true);
      legs.plant(posture.crouch, forward, how);
    },
  };
}

/** Where the eyes go, always a little behind what they are told. */
class Gaze {
  /** How much the head follows them, from 0 to 1. */
  readonly attention = new Spring(RATE.attention);
  private readonly place = [new Spring(RATE.look), new Spring(RATE.look), new Spring(RATE.look)];
  private readonly wanted = new THREE.Vector3();

  follow(pose: WorkPose | null, delta: number): void {
    const { wanted, attention, place } = this;
    if (pose?.look) wanted.copy(pose.look);
    const isLooking = Boolean(pose && (pose.look || handsMiddle(pose, wanted)));
    const isNew = attention.value < 0.02;
    attention.follow(isLooking ? 1 : 0, delta);
    if (!isLooking) return;
    wanted.toArray().forEach((value, axis) => {
      if (isNew) place[axis]!.value = value;
      else place[axis]!.follow(value, delta);
    });
  }

  /** In the frame of the character. */
  at(out: THREE.Vector3): THREE.Vector3 {
    const [x, y, z] = this.place.map(({ value }) => value) as [number, number, number];
    return out.set(x, y, z);
  }
}

interface PoleFrame {
  readonly side: ArmSide;
  readonly across: THREE.Vector3;
  readonly forward: THREE.Vector3;
  readonly arm: Arm;
  readonly arms: ArmRig;
}

/** Keep the bend in front when reaching over the chest or up to the hair. */
function poseArm(out: THREE.Vector3, { side, across, forward, arm, arms }: PoleFrame): void {
  const { path, world, weight } = arm;
  if (weight === 0) return;
  const { wrist } = path.shown;
  const high = THREE.MathUtils.smoothstep(world.wrist.y - arms.shoulder(side, out).y, -0.12, 0.12);
  const sign = side === 'left' ? 1 : -1;
  const cross = THREE.MathUtils.smoothstep(-sign * wrist.x, -0.08, 0.16);
  out
    .set(0, -1 + high * 0.95, 0)
    .addScaledVector(across, sign * (0.38 - cross * 0.28))
    .addScaledVector(forward, high + cross * 0.75);
  arms.pose(side, world, out, share(weight));
}

export function createWorkLayer(
  root: THREE.Object3D,
  arms: ArmRig,
  /** World height of the hips of who stands, in metres. */
  hipHeight: number = HIP_HEIGHT,
): WorkLayer {
  const legs = createLegRig(root);
  const forward = new THREE.Vector3();
  const across = new THREE.Vector3();
  const hips = createHips(root, legs, across, forward);
  const gaze = new Gaze();
  const wrists = { left: findBone(root, /LeftHand$/), right: findBone(root, /RightHand$/) };
  /** From the world to the character, on the frame before. */
  const toCharacter = new THREE.Matrix4();
  const clipHand = new THREE.Vector3();
  const state: Record<ArmSide, Arm> = { left: newArm(), right: newArm() };
  const lean = new Spring(RATE.lean);
  const crouch = new Spring(RATE.crouch);
  const twist = new Spring(RATE.twist);
  const aside = new Spring(RATE.shift);
  const back = new Spring(RATE.crouch);
  let how: PlantHow = {};
  let authored = false;
  const steps = { Left: new THREE.Vector3(), Right: new THREE.Vector3() };
  const together = new Spring(RATE.shift);
  const places = { Left: new THREE.Vector3(), Right: new THREE.Vector3() };

  /** How low the hips go, for who crouches and for who sits. */
  const loweringOf = ({ crouch: down, sit }: WorkPose): number =>
    sit ? down * (1 - sit.share) + Math.max(0, hipHeight - sit.y) * sit.share : down;
  let clock = 0;
  const lookAt = new THREE.Vector3();
  const pole = new THREE.Vector3();
  const turn = new THREE.Quaternion();

  /** What the legs have to know of a pose. */
  const plantingOf = (pose: WorkPose | null, step: number): PlantHow => {
    if (authored) together.snap(pose?.feetTogether ?? 0);
    else together.follow(pose?.feetTogether ?? 0, step);
    const closed = Math.max(pose?.sit?.share ?? 0, together.value);
    if (pose?.feet) {
      steps.Left.copy(pose.feet.left);
      steps.Right.copy(pose.feet.right);
    }
    return {
      knees: 1 - (1 - SITTING_KNEES) * closed,
      placed: together.value > 1e-3 ? { ...places, share: together.value } : null,
      moved: pose?.feet ? steps : null,
    };
  };

  /** Where a hand belongs now, in the world. */
  const placeHand = (side: ArmSide, anchor: THREE.Object3D): void => {
    const { path, world, weight, isWanted } = state[side];
    const { shown } = path;
    const letGo = isWanted ? 0 : reachLeft(weight);
    world.wrist.copy(shown.wrist);
    world.wrist.y += LET_GO.up * letGo;
    world.wrist.z -= LET_GO.back * letGo;
    world.wrist.applyMatrix4(anchor.matrixWorld);
    world.fingers.copy(shown.fingers).applyQuaternion(turn);
    world.palm.copy(shown.palm).applyQuaternion(turn);
    world.curl = shown.curl * (1 - letGo * 0.7);
  };

  /** When an arm is too short for where its hand belongs, the back does the rest. */
  const helpArms = (): void => {
    let more = 0;
    for (const side of SIDES) {
      const { world, weight } = state[side];
      if (weight === 0) continue;
      more = Math.max(more, arms.shortOf(side, world.wrist, forward) * share(weight));
    }
    if (more > 0) arms.bend(forward, { lean: Math.min(MOST_HELP, more) });
  };

  return {
    restore: () => hips.restore(),
    advance(pose, delta) {
      const step = Math.max(0, delta);
      clock += step;
      for (const side of SIDES) {
        const bone = wrists[side];
        if (bone) clipHand.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(toCharacter);
        advanceArm(state[side], pose?.[side] ?? null, bone && clipHand, step, arms.isLate(side));
      }
      authored = pose?.authored ?? false;
      const body = pose && !authored ? bodyFor(pose) : { twist: 0, aside: pose?.weightShift ?? 0 };
      lean.follow(pose?.lean ?? 0, step);
      twist.follow(body.twist, step);
      aside.follow(body.aside, step);
      gaze.follow(pose, step);
      back.follow(pose?.sit ? pose.sit.back * pose.sit.share : 0, step);
      how = plantingOf(pose, step);
      return crouch.follow(legs && pose ? loweringOf(pose) : 0, step);
    },
    apply(anchor) {
      toCharacter.copy(anchor.matrixWorld).invert();
      const { attention } = gaze;
      const handsWeight = Math.max(state.left.weight, state.right.weight);
      const isBusy = [lean, crouch, twist, aside, attention, back, together].some(
        ({ value }) => Math.abs(value) > 1e-3,
      );
      if (!isBusy && handsWeight === 0 && !how.moved) return;
      root.updateWorldMatrix(true, true);
      anchor.getWorldQuaternion(turn);
      forward.set(0, 0, 1).applyQuaternion(turn);
      across.set(1, 0, 0).applyQuaternion(turn);
      const sway = authored ? 0 : Math.sin(clock * SWAY.rate) * SWAY.metres;
      if (how.moved) for (const step of Object.values(steps)) step.applyQuaternion(turn);
      places.Left.setFromMatrixPosition(anchor.matrixWorld).addScaledVector(across, FEET_APART);
      places.Right.setFromMatrixPosition(anchor.matrixWorld).addScaledVector(across, -FEET_APART);
      const posture = { lean: lean.value, crouch: crouch.value };
      const swayed = aside.value + sway * Math.max(attention.value, handsWeight);
      hips.lean(swayed, back.value, posture, how);
      arms.bend(forward, { lean: lean.value * (1 - HIPS_SHARE), twist: twist.value });
      for (const side of SIDES) placeHand(side, anchor);
      helpArms();
      arms.look(gaze.at(lookAt).applyMatrix4(anchor.matrixWorld), attention.value * HEAD_SHARE);
      for (const side of SIDES) poseArm(pole, { side, across, forward, arms, arm: state[side] });
    },
  };
}
