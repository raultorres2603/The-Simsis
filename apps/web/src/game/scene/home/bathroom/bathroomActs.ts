import type { BathroomStepId } from '@the-simsis/game-config';
import * as THREE from 'three';
import type { ArmSide } from '../../armRig';
import type { SittingPose } from '../../workLayer';
import type { ArticulatedPiece } from '../activity/articulated';
import {
  CLOTHES_ACTS,
  SIDES,
  bothOnBody,
  during,
  outwards,
  type ClothesScene,
} from '../activity/clothesActs';
import type { Workbench } from '../activity/Workbench';
import { BATHTUB, SHOWER, TOILET } from '../bathroomFixtures';
import { ramp } from '../delivery/jobTimeline';
import type { VisitMoment } from './visitTimeline';
import { pivotFeet } from './bathroomTurn';
import { showerMotion } from './showerMotion';

/** What the body and the hands do in each step of a visit to the bathroom (TASK-091). */

export interface VisitScene extends ClothesScene {
  /** A point in the frame of the piece that is used, in the world. */
  readonly point: (x: number, y: number, z: number) => THREE.Vector3;
  readonly toilet: ArticulatedPiece | null;
  readonly halfZ: number;
  readonly moment: VisitMoment;
  readonly isLong: boolean;
}

type VisitShow = (scene: VisitScene) => void;

// ---------------------------------------------------------------------------
// The toilet
// ---------------------------------------------------------------------------

/** From when to when the hand has the lid; the lid follows the same clock in `BathroomStage`. */
export const LID = { from: 0.41, to: 0.73 } as const;

const handleLid: VisitShow = ({ bench, toilet, t }) => {
  if (!toilet || t >= 0.94) return;
  const handle = toilet.handle('lid', new THREE.Vector3());
  bench.stoop(handle, 1);
  bench.touch('right', handle, [0, -0.65, 0.76], 0.55);
};

const flush: VisitShow = ({ bench, point, halfZ, t }) => {
  if (t >= 0.88) return;
  const reach = 1 - during(t, 0.34, 0.76, 0.18);
  const button = point(
    0,
    TOILET.button + 0.055 * reach,
    -halfZ + TOILET.tankFromBack - 0.06 * reach,
  );
  // Reach over the bowl without relying on the generic reach solver to cross the tank.
  const lean = 1.03 * ramp(t, 0, 0.35) * (1 - ramp(t, 0.75, 1));
  bench.bend(lean, 0.14 * lean);
  bench.touch('right', button, [0, -1, 0.05], 0.12);
};

const turnToSit: VisitShow = ({ bench, moment, t }) => {
  const { step, before } = moment;
  const [start, end] = [step.way[0], step.way.at(-1)];
  if (!start || !end) return;
  bench.choreograph();
  pivotFeet(bench, { start, end, from: before, to: step.heading, phase: t });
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

const TOILET_SIT = { y: TOILET.seat + 0.105, back: 0.42 } as const;
const onToilet = (share: number): SittingPose => ({ ...TOILET_SIT, share });

/** The hands on the thighs of who sits. */
const handsOnThighs = (bench: Workbench, back: number): void =>
  bothOnBody(bench, [0.13, TOILET_SIT.y + 0.09, -back], [-0.15, -1, 0.1], 0.2);

function toiletTrousers(scene: VisitScene, rising: boolean): void {
  const { bench, props, t } = scene;
  const height = rising ? ramp(t, 0.13, 0.62) : 1 - ramp(t, 0.32, 0.91);
  const hem = 0.02 + 0.79 * height;
  const grip = Math.max(0.14, hem + 0.105);
  const release = rising ? ramp(t, 0.69, 1) : 0;
  bench.joinFeet(1 - release);
  if ((!rising && t < 0.91) || (rising && t < 0.79)) {
    bothOnBody(bench, [0.14, grip, 0.07 + 0.03 * (1 - height)], [-1, -0.25, 0.1], 0.56);
  }
  if (rising ? t < 0.62 : t >= 0.32) {
    const cloth = props.trousers.object;
    cloth.scale.set(1 + 0.38 * height, 1 + 0.12 * height, 1 + 0.35 * height);
    bench.put(cloth, bench.onBody(0, hem, 0.02));
  }
}

const trousersDown: VisitShow = (scene) => toiletTrousers(scene, false);
const trousersUp: VisitShow = (scene) => toiletTrousers(scene, true);

const atAnkles = ({ bench, props }: VisitScene): void => {
  bench.choreograph();
  bench.joinFeet(1);
  props.trousers.object.scale.setScalar(1);
  bench.put(props.trousers.object, bench.onBody(0, 0.02, 0.02));
};

const sitDown: VisitShow = (scene) => {
  const { bench, t } = scene;
  atAnkles(scene);
  // The chest goes ahead while the hips go back.
  const seated = ramp(t, 0.08, 0.81);
  bench.sit(onToilet(seated), 0.16 * seated + 0.46 * during(t, 0, 0.9, 0.37));
  if (t > 0.35) handsOnThighs(bench, 0.1);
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
  const seated = 1 - ramp(t, 0.22, 0.95);
  bench.sit(onToilet(seated), 0.16 * seated + 0.46 * during(t, 0, 1, 0.37));
  if (t < 0.55) handsOnThighs(bench, 0.12);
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
  if (isBath) at.y += twist;
  else at.x += 0.012 * Math.sin(Math.PI * ramp(t, 0.28, 0.62));
  bench.touch('right', at, [0, -0.1, 1], 0.7);
};

const nothing: VisitShow = () => undefined;

const ACTS: Readonly<Record<BathroomStepId, VisitShow>> = {
  ...CLOTHES_ACTS,
  'lift-lid': handleLid,
  'open-fly': atFly,
  'close-fly': atFly,
  'turn-back': turnToSit,
  'trousers-down': trousersDown,
  sit: sitDown,
  wipe,
  rise: riseFromToilet,
  'trousers-up': trousersUp,
  flush,
  'close-lid': handleLid,
  'tap-on': turnTap,
  'tap-off': turnTap,
  'step-in': nothing,
  'step-out': nothing,
  'lie-down': lieDown,
  'get-up': getUp,
  relieve: relieveSitting,
  wash: showerMotion,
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
