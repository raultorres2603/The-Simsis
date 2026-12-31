import type { UndressStepId } from '@the-simsis/game-config';
import type * as THREE from 'three';
import type { ArmSide } from '../../armRig';
import { ramp } from '../delivery/jobTimeline';
import type { Garment, LoweredTrousers, Shoes } from './clothes';
import { arc, type Workbench } from './Workbench';

/** Undressing and dressing (TASK-091), for a bathroom and for a bed. */

export interface ClothesProps {
  readonly top: Garment;
  readonly bottom: Garment;
  readonly shoes: Shoes;
  readonly trousers: LoweredTrousers;
}

export interface ClothesScene {
  readonly bench: Workbench;
  readonly props: ClothesProps;
  /** Where each garment is left, and whether on a hook. Null where nobody undresses. */
  readonly rest: { readonly top: THREE.Vector3; readonly bottom: THREE.Vector3 } | null;
  readonly isHung: boolean;
  /** Of the act, from 0 to 1. */
  readonly t: number;
  readonly clock: number;
}

type ClothesShow = (scene: ClothesScene) => void;

export const SIDES = ['left', 'right'] as const satisfies readonly ArmSide[];
export const outwards = (side: ArmSide): number => (side === 'left' ? 1 : -1);

/** Both palms at the same place on each side of the body: across, up and ahead. */
export function bothOnBody(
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
export const during = (t: number, from: number, to: number, soft = 0.08): number =>
  ramp(t, from, from + soft) * (1 - ramp(t, to - soft, to));

/**
 * Pushes the trousers down from the waist, or pulls them up: `height` of the hands from 0, at the knees, to 1. From
 * there to the ankles they go by themselves.
 */
function handleTrousers({ bench, props }: ClothesScene, height: number, isOff: boolean): void {
  const y = 0.42 + 0.52 * height;
  bothOnBody(bench, [0.16, y, 0.08 + 0.05 * (1 - height)], [-1, -0.2, 0], 0.7);
  if (!isOff) return;
  // Under the hands on the way, and round the ankles in the end.
  const fallen = Math.max(0.02, 0.02 + 0.85 * (height * 1.25 - 0.25));
  bench.put(props.trousers.object, bench.onBody(0, fallen, 0.02));
}

/** Where a garment is while it is carried: before the belly. */
export const inHands = (bench: Workbench): THREE.Vector3 => bench.onChest(0, 1.02, 0.34);

function carryGarment(
  { bench, isHung, clock }: ClothesScene,
  garment: Garment,
  at: THREE.Vector3,
  { yaw, crumple, isPinched = false }: { yaw: number; crumple: number; isPinched?: boolean },
): void {
  garment.show(isHung && crumple === 0, crumple);
  bench.put(garment.object, at, yaw);
  garment.carry(isPinched, crumple, clock);
}

/** From the hands to its place, or back when `amount` goes down. */
function putAway(scene: ClothesScene, which: 'top' | 'bottom', amount: number): void {
  const { bench, props, rest, isHung } = scene;
  if (!rest) return;
  const at = arc(inHands(bench), rest[which], amount, 0.06);
  const isDown = isHung && amount > 0.6;
  const crumple = isDown ? 0 : 1 - amount;
  carryGarment(scene, props[which], at, { yaw: bench.heading, crumple, isPinched: isHung });
  if (isHung) bench.touch('right', at, [0, -0.2, 1], 0.6);
  else bench.carry(at.clone().setY(at.y + 0.03), 0.13);
}

const shoesOff: ClothesShow = ({ bench, props, t }) => {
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

const topOff: ClothesShow = (scene) => {
  const { bench, props, t } = scene;
  const up = ramp(t, 0.26, 0.66);
  if (t < 0.68) pullOver(bench, up, 1);
  if (t < 0.62) return;
  const at = arc(bench.onBody(0, 1.75, 0.24), inHands(bench), ramp(t, 0.66, 0.98), 0);
  carryGarment(scene, props.top, at, { yaw: bench.heading, crumple: 1 });
  bench.carry(at, 0.14);
};

const topDown: ClothesShow = (scene) => putAway(scene, 'top', ramp(scene.t, 0.1, 0.8));

const bottomOff: ClothesShow = (scene) => {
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

const bottomDown: ClothesShow = (scene) => putAway(scene, 'bottom', ramp(scene.t, 0.1, 0.8));

const bottomOn: ClothesShow = (scene) => {
  const { t } = scene;
  scene.bench.joinFeet(during(t, 0.2, 1, 0.2));
  if (t < 0.3) putAway(scene, 'bottom', 1 - ramp(t, 0.1, 0.28));
  else handleTrousers(scene, ramp(t, 0.5, 0.88), t < 0.66);
};

const topOn: ClothesShow = (scene) => {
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

const shoesOn: ClothesShow = ({ bench, props, t }) => {
  if (t > 0.05 && t < 0.86) {
    const down = during(t, 0.08, 0.92, 0.25);
    bothOnBody(bench, [0.1, 0.16 + (1 - down) * 0.5, 0.16], [0, -0.7, -0.6], 0.5);
  }
  if (t < 0.6) props.shoes.object.visible = true;
};

export const CLOTHES_ACTS: Readonly<Record<UndressStepId, ClothesShow>> = {
  'shoes-off': shoesOff,
  'top-off': topOff,
  'top-down': topDown,
  'bottom-off': bottomOff,
  'bottom-down': bottomDown,
  'bottom-on': bottomOn,
  'top-on': topOn,
  'shoes-on': shoesOn,
};
