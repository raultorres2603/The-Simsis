import type { BathroomStepId } from '@the-simsis/game-config';
import * as THREE from 'three';
import type { ArmSide } from '../../armRig';
import type { SittingPose } from '../../workLayer';
import type { ArticulatedPiece } from '../activity/articulated';
import { arc, type Workbench } from '../activity/Workbench';
import { BATHTUB, SHOWER, TOILET } from '../bathroomFixtures';
import { ramp } from '../delivery/jobTimeline';
import type { Garment, LoweredTrousers, Shoes } from './clothes';
import type { VisitMoment } from './visitTimeline';

/** What the body and the hands do in each step of a visit to the bathroom (TASK-091). */

export interface VisitProps {
  readonly top: Garment;
  readonly bottom: Garment;
  readonly shoes: Shoes;
  readonly trousers: LoweredTrousers;
}

export interface VisitScene {
  readonly bench: Workbench;
  /** A point in the frame of the piece that is used, in the world. */
  readonly point: (x: number, y: number, z: number) => THREE.Vector3;
  readonly toilet: ArticulatedPiece | null;
  readonly halfZ: number;
  readonly props: VisitProps;
  /** Where each garment is left, and whether on a hook. Null where nobody undresses. */
  readonly rest: { readonly top: THREE.Vector3; readonly bottom: THREE.Vector3 } | null;
  readonly isHung: boolean;
  readonly moment: VisitMoment;
  /** Of the act, from 0 to 1. */
  readonly t: number;
  readonly clock: number;
  readonly isLong: boolean;
}

type VisitShow = (scene: VisitScene) => void;

const SIDES = ['left', 'right'] as const satisfies readonly ArmSide[];
const outwards = (side: ArmSide): number => (side === 'left' ? 1 : -1);

/** Both palms at the same place on each side of the body: across, up and ahead. */
function bothOnBody(
  bench: Workbench,
  [x, y, z]: readonly [number, number, number],
  into: readonly [number, number, number],
  curl = 0.3,
): void {
  for (const side of SIDES) {
    const out = outwards(side);
    bench.touch(side, bench.onBody(x * out, y, z), [into[0] * out, into[1], into[2]], curl);
  }
}

/** 1 between two moments, with soft ends. */
const during = (t: number, from: number, to: number, soft = 0.08): number =>
  ramp(t, from, from + soft) * (1 - ramp(t, to - soft, to));

// ---------------------------------------------------------------------------
// The toilet
// ---------------------------------------------------------------------------

/** From when to when the hand has the lid; the lid follows the same clock in `BathroomStage`. */
export const LID = { from: 0.22, to: 0.8 } as const;

const liftLid: VisitShow = ({ bench, toilet, t }) => {
  if (toilet && t > 0.06 && t < 0.62) {
    bench.touch('right', toilet.handle('lid', new THREE.Vector3()), [0, -0.5, -0.8], 0.5);
  }
};

const closeLid: VisitShow = ({ bench, toilet, t }) => {
  if (toilet && t > 0.1 && t < 0.86) {
    bench.touch('right', toilet.handle('lid', new THREE.Vector3()), [0, -0.9, 0.3], 0.3);
  }
};

const flush: VisitShow = ({ bench, point, halfZ, t }) => {
  const press = during(t, 0.4, 0.75, 0.12);
  if (t < 0.85) {
    const button = point(0, TOILET.button + 0.05 - press * 0.04, -halfZ + 0.095);
    bench.touch('right', button, [0, -1, 0.1], 0.25);
  }
};

/** Both hands where the trousers open. */
const atFly: VisitShow = ({ bench, clock }) => {
  const pull = Math.sin(clock * 9) * 0.012;
  for (const side of SIDES) {
    bench.pinch(side, bench.onBody(outwards(side) * 0.035, 0.9 + pull * outwards(side), 0.19));
  }
};

const standAndPee: VisitShow = ({ bench, clock, t }) => {
  bench.bend(-0.04 - Math.sin(clock * 0.8) * 0.015);
  bench.pinch('right', bench.onBody(-0.03, 0.84, 0.2));
  // At the end there is a shake or two.
  const shake = Math.sin(clock * 22) * 0.012 * during(t, 0.88, 1, 0.03);
  bench.pinch('left', bench.onBody(0.035, 0.85 + shake, 0.19));
  bench.look(bench.onBody(0, 0.7, 0.75));
};

const TOILET_SIT = { y: TOILET.seat + 0.1, back: 0.42 } as const;
const onToilet = (share: number): SittingPose => ({ ...TOILET_SIT, share });

/** The hands on the thighs of who sits. */
const handsOnThighs = (bench: Workbench, back: number): void =>
  bothOnBody(bench, [0.13, TOILET_SIT.y + 0.09, -back], [-0.15, -1, 0.1], 0.2);

/**
 * Pushes the trousers down from the waist, or pulls them up: `height` of the hands from 0, at the knees, to 1. From
 * there to the ankles they go by themselves.
 */
function handleTrousers({ bench, props }: VisitScene, height: number, isOff: boolean): void {
  const y = 0.42 + 0.52 * height;
  bothOnBody(bench, [0.16, y, 0.08 + 0.05 * (1 - height)], [-1, -0.2, 0], 0.7);
  if (!isOff) return;
  // Under the hands on the way, and round the ankles in the end.
  const fallen = Math.max(0.02, 0.02 + 0.85 * (height * 1.25 - 0.25));
  bench.put(props.trousers.object, bench.onBody(0, fallen, 0.02));
}

const trousersDown: VisitShow = (scene) => {
  const { t } = scene;
  scene.bench.joinFeet(1);
  if (t < 0.85) handleTrousers(scene, 1 - ramp(t, 0.18, 0.72), t >= 0.32);
  else scene.bench.put(scene.props.trousers.object, scene.bench.onBody(0, 0.02, 0.02));
};

const trousersUp: VisitShow = (scene) => {
  scene.bench.joinFeet(1 - ramp(scene.t, 0.7, 1));
  handleTrousers(scene, ramp(scene.t, 0.22, 0.75), scene.t < 0.62);
};

const atAnkles = ({ bench, props }: VisitScene): void => {
  bench.joinFeet(1);
  bench.put(props.trousers.object, bench.onBody(0, 0.02, 0.02));
};

const sitDown: VisitShow = (scene) => {
  const { bench, t } = scene;
  atAnkles(scene);
  // The chest goes ahead while the hips go back.
  bench.sit(onToilet(ramp(t, 0.08, 0.9)), 0.12 + 0.42 * during(t, 0, 1, 0.45));
  if (t > 0.35) handsOnThighs(bench, 0.12);
};

const relieveSitting: VisitShow = (scene) => {
  const { bench, clock, t, isLong } = scene;
  atAnkles(scene);
  if (!isLong) {
    bench.sit(onToilet(1), 0.16 + Math.sin(clock * 0.9) * 0.02);
    handsOnThighs(bench, 0.12);
    return;
  }
  // Two efforts, each with a tremble, and a rest after each one.
  const effort = Math.max(during(t, 0.12, 0.38, 0.06), during(t, 0.52, 0.8, 0.06));
  bench.sit(onToilet(1), 0.2 + 0.24 * effort + Math.sin(clock * 38) * 0.008 * effort);
  const fists = 0.2 + 0.75 * effort;
  bothOnBody(bench, [0.12, TOILET_SIT.y + 0.1, -0.08], [-0.15, -1, 0.1], fists);
  if (effort > 0.4) bench.look(bench.onBody(0, 0.1, 0.55));
};

const wipe: VisitShow = (scene) => {
  const { bench, clock, t } = scene;
  atAnkles(scene);
  const reach = during(t, 0.3, 0.95, 0.12);
  bench.sit(onToilet(1), 0.2 + 0.25 * reach);
  bench.touch('left', bench.onBody(0.13, TOILET_SIT.y + 0.09, -0.12), [-0.15, -1, 0.1], 0.2);
  const rub = Math.sin(clock * 7) * 0.03 * reach;
  const hand = new THREE.Vector3(-0.17, TOILET_SIT.y + 0.1, -0.12).lerp(
    new THREE.Vector3(-0.16, TOILET_SIT.y + 0.04 + rub, -0.55),
    reach,
  );
  bench.touch('right', bench.onBody(hand.x, hand.y, hand.z), [0.6, -0.4, 0.2], 0.4);
};

const riseFromToilet: VisitShow = (scene) => {
  const { bench, t } = scene;
  atAnkles(scene);
  bench.sit(onToilet(1 - ramp(t, 0.12, 0.95)), 0.12 + 0.42 * during(t, 0, 1, 0.45));
  if (t < 0.55) handsOnThighs(bench, 0.12);
};

// ---------------------------------------------------------------------------
// Undressing and dressing
// ---------------------------------------------------------------------------

/** Where a garment is while it is carried: before the belly. */
const inHands = (bench: Workbench): THREE.Vector3 => bench.onChest(0, 1.02, 0.34);

function carryGarment(
  { bench, isHung }: VisitScene,
  garment: Garment,
  at: THREE.Vector3,
  { yaw, crumple }: { yaw: number; crumple: number },
): void {
  garment.show(isHung && crumple === 0, crumple);
  bench.put(garment.object, at, yaw);
}

/** From the hands to its place, or back when `amount` goes down. */
function putAway(scene: VisitScene, which: 'top' | 'bottom', amount: number): void {
  const { bench, props, rest, isHung } = scene;
  if (!rest) return;
  const at = arc(inHands(bench), rest[which], amount, 0.06);
  const isDown = isHung && amount > 0.6;
  carryGarment(scene, props[which], at, { yaw: bench.heading, crumple: isDown ? 0 : 1 - amount });
  if (isHung) bench.touch('right', at, [0, -0.2, 1], 0.6);
  else bench.carry(at.clone().setY(at.y + 0.03), 0.13);
}

const shoesOff: VisitShow = ({ bench, props, t }) => {
  const down = during(t, 0.08, 0.92, 0.25);
  if (t > 0.05 && t < 0.86) {
    const y = 0.16 + (1 - down) * 0.5;
    bothOnBody(bench, [0.1, y, 0.16], [0, -0.7, -0.6], 0.5);
  }
  if (t > 0.6) props.shoes.object.visible = true;
};

/** The hem, crossed to each side, and up over the head. `height` from 0, at the waist, to 1. */
function pullOver(bench: Workbench, height: number, cross: number): void {
  const y = 0.98 + 0.86 * height;
  const z = 0.17 + 0.12 * Math.sin(Math.PI * height);
  for (const side of SIDES) {
    const x = outwards(side) * (0.15 - 0.27 * cross * (1 - height));
    bench.touch(side, bench.onBody(x, y, z), [-0.5 * outwards(side), -0.2, -0.6], 0.8);
  }
}

const topOff: VisitShow = (scene) => {
  const { bench, props, t } = scene;
  const up = ramp(t, 0.26, 0.66);
  if (t < 0.68) pullOver(bench, up, 1);
  if (t < 0.62) return;
  const at = arc(bench.onBody(0, 1.75, 0.24), inHands(bench), ramp(t, 0.66, 0.98), 0);
  carryGarment(scene, props.top, at, { yaw: bench.heading, crumple: 1 });
  bench.carry(at, 0.14);
};

const topDown: VisitShow = (scene) => putAway(scene, 'top', ramp(scene.t, 0.1, 0.8));

const bottomOff: VisitShow = (scene) => {
  const { bench, props, t } = scene;
  bench.joinFeet(during(t, 0, 1, 0.2));
  if (t < 0.72) {
    handleTrousers(scene, 1 - ramp(t, 0.12, 0.6), t >= 0.45);
    return;
  }
  const at = arc(bench.onBody(0, 0.15, 0.22), inHands(bench), ramp(t, 0.72, 0.98), 0.05);
  carryGarment(scene, props.bottom, at, { yaw: bench.heading, crumple: 1 });
  bench.carry(at, 0.13);
};

const bottomDown: VisitShow = (scene) => putAway(scene, 'bottom', ramp(scene.t, 0.1, 0.8));

const bottomOn: VisitShow = (scene) => {
  const { t } = scene;
  scene.bench.joinFeet(during(t, 0.2, 1, 0.2));
  if (t < 0.3) putAway(scene, 'bottom', 1 - ramp(t, 0.1, 0.28));
  else handleTrousers(scene, ramp(t, 0.5, 0.88), t < 0.66);
};

const topOn: VisitShow = (scene) => {
  const { bench, props, t } = scene;
  if (t < 0.32) {
    putAway(scene, 'top', 1 - ramp(t, 0.1, 0.3));
    return;
  }
  if (t < 0.6) {
    const at = arc(inHands(bench), bench.onBody(0, 1.78, 0.2), ramp(t, 0.32, 0.58), 0);
    carryGarment(scene, props.top, at, { yaw: bench.heading, crumple: 1 });
    bench.carry(at, 0.14);
    return;
  }
  pullOver(bench, 1 - ramp(t, 0.62, 0.92), 0);
};

const shoesOn: VisitShow = ({ bench, props, t }) => {
  if (t > 0.05 && t < 0.86) {
    const down = during(t, 0.08, 0.92, 0.25);
    bothOnBody(bench, [0.1, 0.16 + (1 - down) * 0.5, 0.16], [0, -0.7, -0.6], 0.5);
  }
  if (t < 0.6) props.shoes.object.visible = true;
};

// ---------------------------------------------------------------------------
// Water
// ---------------------------------------------------------------------------

/** How a leg goes over an edge: what each foot does, as shares of the step. */
const FEET = { first: [0.06, 0.5], second: [0.5, 0.94] } as const;

/** Height of what is under the feet, on the way in or out. */
export function liftOfStep(isIn: boolean, ground: number, t: number): number {
  const inside = isIn ? ramp(t, 0.35, 0.75) : 1 - ramp(t, 0.25, 0.65);
  return ground * inside;
}

/** One foot after the other over an edge, from the floor to `ground` or back. */
function stepOver({ bench, moment, t }: VisitScene, isIn: boolean, ground: number, edge: number) {
  const { way } = moment.step;
  const [start, end] = [way[0]!, way.at(-1)!];
  const lift = liftOfStep(isIn, ground, t);
  const [from, to] = isIn ? [0, ground] : [ground, 0];
  const footAt = (share: number): THREE.Vector3 =>
    new THREE.Vector3(
      start.x + (end.x - start.x) * share - moment.position.x,
      from + (to - from) * share + Math.sin(Math.PI * share) * (edge - (from + to) / 2) - lift,
      start.z + (end.z - start.z) * share - moment.position.z,
    );
  const [first, second] = [ramp(t, ...FEET.first), ramp(t, ...FEET.second)];
  bench.joinFeet(1);
  bench.step(footAt(second), footAt(first));
  // With a foot on each side the hips are lower, and the arms keep the balance.
  const apart = during(t, 0.2, 0.85, 0.3);
  bench.bend(0.1 * apart, 0.14 * apart * Math.min(1, edge * 1.6));
  bothOnBody(bench, [0.3 + 0.12 * apart, 0.98 + 0.1 * apart, 0.12], [-0.4, -0.7, 0], 0.15);
}

const washHair = (bench: Workbench, clock: number): void => {
  const [round, back] = [Math.sin(clock * 7) * 0.03, Math.cos(clock * 7) * 0.03];
  bench.bend(0.1);
  for (const side of SIDES) {
    const out = outwards(side);
    const at = bench.onBody(out * 0.1, 1.68 + round * out, 0.03 + back);
    bench.touch(side, at, [-0.8 * out, -0.6, 0], 0.4);
  }
};

const washArms = (bench: Workbench, clock: number): void => {
  const along = 0.5 + 0.5 * Math.sin(clock * 3.2);
  const isLeft = Math.sin(clock * 0.8) > 0;
  const [rubbed, rubs] = isLeft ? (['left', 'right'] as const) : (['right', 'left'] as const);
  const out = outwards(rubbed);
  bench.touch(rubbed, bench.onBody(out * 0.2, 1.12, 0.42), [0, 1, 0.2], 0.2);
  const at = bench.onBody(out * 0.2, 1.36 - along * 0.18, 0.14 + along * 0.22);
  bench.touch(rubs, at, [out * 0.4, -0.8, 0], 0.35);
};

const washLegs = (bench: Workbench, clock: number): void => {
  const along = 0.5 + 0.5 * Math.sin(clock * 3);
  bothOnBody(bench, [0.12, 0.82 - along * 0.32, 0.17], [0, -0.1, -1], 0.3);
};

const washFace = (bench: Workbench, clock: number): void => {
  const rub = Math.sin(clock * 6) * 0.025;
  bench.bend(-0.1);
  bothOnBody(bench, [0.05, 1.6 + rub, 0.15], [0, 0.1, -1], 0.2);
};

const shower: VisitShow = ({ bench, clock, t }) => {
  if (t < 0.22) washHair(bench, clock);
  else if (t < 0.44) washArms(bench, clock);
  else if (t < 0.62) washHair(bench, clock);
  else if (t < 0.8) washLegs(bench, clock);
  else if (t < 0.97) washFace(bench, clock);
};

/** Lying in the bathtub: low, with the back on its slope and the legs along it. */
const BATH_SIT = { y: 0.13, back: 0.62 } as const;
const BATH_LEAN = -0.66;
const inBath = (share: number): SittingPose => ({ ...BATH_SIT, share });

/** The arms on both edges. */
const armsOnEdges = (bench: Workbench, side: ArmSide, y = BATHTUB.rim - BATHTUB.floor): void =>
  bench.touch(side, bench.onBody(outwards(side) * 0.33, y + 0.03, -0.5), [0, -1, 0], 0.15);

const lieDown: VisitShow = ({ bench, t }) => {
  bench.sit(
    inBath(ramp(t, 0.3, 0.95)),
    0.3 * during(t, 0.2, 0.8, 0.25) + BATH_LEAN * ramp(t, 0.6, 1),
  );
  if (t > 0.3) for (const side of SIDES) armsOnEdges(bench, side);
};

const getUp: VisitShow = ({ bench, t }) => {
  bench.sit(
    inBath(1 - ramp(t, 0.05, 0.75)),
    BATH_LEAN * (1 - ramp(t, 0, 0.3)) + 0.3 * during(t, 0.15, 0.75, 0.25),
  );
  if (t < 0.6) for (const side of SIDES) armsOnEdges(bench, side);
};

const bathe: VisitShow = ({ bench, clock, t }) => {
  const breath = Math.sin(clock * 1.1) * 0.012;
  const isWashing = (t > 0.2 && t < 0.5) || (t > 0.62 && t < 0.86);
  bench.sit(inBath(1), BATH_LEAN + breath + (isWashing ? 0.16 : 0));
  if (!isWashing) {
    for (const side of SIDES) armsOnEdges(bench, side);
    return;
  }
  // One arm up out of the foam, and the other hand along it.
  const [raised, rubs] = t < 0.5 ? (['left', 'right'] as const) : (['right', 'left'] as const);
  const out = outwards(raised);
  const along = 0.5 + 0.5 * Math.sin(clock * 2.8);
  bench.touch(raised, bench.onBody(out * 0.14, 0.82, -0.28), [0, 0.2, 1], 0.15);
  const at = bench.onBody(out * 0.15, 0.62 + along * 0.17, -0.48 + along * 0.17);
  bench.touch(rubs, at, [out * 0.3, -0.6, 0.3], 0.35);
  bench.look(at);
};

const turnTap: VisitShow = ({ bench, point, halfZ, toilet, t }) => {
  if (toilet || t < 0.08 || t > 0.85) return;
  const isBath = halfZ < 0.45;
  const { tap } = BATHTUB;
  const at = isBath
    ? point(tap.x - 0.12, tap.y, tap.z)
    : point(0.08, SHOWER.tap.y, -halfZ + SHOWER.tap.z);
  const twist = Math.sin(during(t, 0.35, 0.75, 0.2) * Math.PI) * 0.02;
  at.y += twist;
  bench.touch('right', at, [0, -0.1, 1], 0.7);
};

const nothing: VisitShow = () => undefined;

const ACTS: Readonly<Record<BathroomStepId, VisitShow>> = {
  'lift-lid': liftLid,
  'open-fly': atFly,
  'close-fly': atFly,
  'turn-back': ({ bench, t }) => bench.joinFeet(ramp(t, 0.55, 1)),
  'trousers-down': trousersDown,
  sit: sitDown,
  wipe,
  rise: riseFromToilet,
  'trousers-up': trousersUp,
  flush,
  'close-lid': closeLid,
  'shoes-off': shoesOff,
  'top-off': topOff,
  'top-down': topDown,
  'bottom-off': bottomOff,
  'bottom-down': bottomDown,
  'bottom-on': bottomOn,
  'top-on': topOn,
  'shoes-on': shoesOn,
  'tap-on': turnTap,
  'tap-off': turnTap,
  'step-in': nothing,
  'step-out': nothing,
  'lie-down': lieDown,
  'get-up': getUp,
  relieve: relieveSitting,
  wash: shower,
};

/** Shows the act of a moment. The two ways in and the two ways to pee and to wash go by the act of the visit. */
export function showAct(scene: VisitScene, kind: 'toilet' | 'standing' | 'shower' | 'bath'): void {
  const { id } = scene.moment.step;
  if (id === 'step-in' || id === 'step-out') {
    const [ground, edge] =
      kind === 'bath' ? [BATHTUB.floor, BATHTUB.rim + 0.14] : [SHOWER.tray, SHOWER.tray + 0.1];
    stepOver(scene, id === 'step-in', ground, edge);
  } else if (id === 'relieve' && kind === 'standing') standAndPee(scene);
  else if (id === 'wash' && kind === 'bath') bathe(scene);
  else ACTS[id](scene);
}
