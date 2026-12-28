import * as THREE from 'three';
import { DISHWASHER_RACK, WORKTOP } from '../homeFixtures';
import { ramp } from '../delivery/jobTimeline';
import type { ActMoment, ActShow } from './ActivityStage';
import type { Act } from './activityPlan';
import { openness, workCabinet, workDoor } from './doors';
import {
  carried,
  dishSpotOn,
  fridgeShelf,
  onLeftHand,
  onPile,
  pileSpot,
  plateSpotOn,
} from './places';
import { arc, raised, type Workbench } from './Workbench';

/** Serving, storing, washing up and the wardrobe (TASK-087). */

/** From the middle of a plate to each hand. */
const PLATE_GRIP = 0.12;
const WHOLE = { main: 1, cut: 1, cooked: 1 } as const;

// ---------------------------------------------------------------------------
// Serving
// ---------------------------------------------------------------------------

const takePlate: ActShow = ({ bench, props, t, cleanPlates }) => {
  const cupboard = bench.piece('cupboard');
  const { pile, plate } = props;
  if (!pile || !plate) return;
  const inside = onPile(cupboard, cleanPlates - 1);
  bench.stoop(inside, ramp(t, 0, 0.2) * (1 - 0.5 * ramp(t, 0.42, 0.62)) * (1 - ramp(t, 0.74, 1)));
  const hand = workCabinet(bench, cupboard, t, { opens: [0.04, 0.2], closes: [0.66, 0.82] });
  bench.put(pile.object, pileSpot(cupboard), cupboard.rotation);
  pile.show(cleanPlates - 1);
  const at = arc(inside, carried(bench), ramp(t, 0.33, 0.55), 0.05);
  at.lerp(onLeftHand(bench), ramp(t, 0.55, 0.63) * (1 - ramp(t, 0.83, 1)));
  bench.put(plate.object, at);
  plate.show({});
  if (hand === null) bench.carry(at, PLATE_GRIP);
  else if (hand === 'close') bench.support('left', raised(at.clone(), -0.004));
};

const SCOOPS = 3;

/** Three spoonfuls from the dish to the plate. Returns how full the plate is. */
function scoop(
  { bench, props }: ActMoment,
  dish: THREE.Vector3,
  plate: THREE.Vector3,
  amount: number,
): number {
  const { spoon } = props;
  const u = Math.min(0.9999, Math.max(0, amount)) * SCOOPS;
  const index = Math.floor(u);
  const part = u - index;
  // It digs in, goes there with food, turns over and comes back without it.
  const digs = Math.sin(ramp(part, 0, 0.26) * Math.PI);
  const towards = ramp(part, 0.24, 0.56) * (1 - ramp(part, 0.72, 1));
  const tips = ramp(part, 0.5, 0.62) * (1 - ramp(part, 0.72, 0.9));
  const at = arc(raised(dish.clone(), 0.045), raised(plate.clone(), 0.045), towards, 0.07);
  if (spoon && amount > -0.12 && amount < 1.04) {
    raised(at, -0.022 * digs).addScaledVector(
      bench.onBody(0, 0, 1).sub(bench.onBody(0, 0, 0)),
      0.03 * digs,
    );
    bench.put(spoon, at, bench.heading + Math.PI, {
      x: 0.6 + digs * 0.3,
      z: -0.2 * towards - tips * 0.7,
    });
    spoon.updateMatrix();
    bench.pinch('right', new THREE.Vector3(0, 0.17, 0).applyMatrix4(spoon.matrix));
  }
  return amount >= 1 ? 1 : (index + ramp(part, 0.54, 0.7)) / SCOOPS;
}

const dishUp: ActShow = (moment) => {
  const { bench, props, t, servings } = moment;
  const worktop = bench.piece('worktop');
  const { dish, plate } = props;
  if (!dish || !plate) return;
  const from = dishSpotOn(worktop);
  const down = ramp(t, 0, 0.14);
  const up = ramp(t, 0.89, 1);
  const at = arc(arc(carried(bench), plateSpotOn(worktop), down, 0.03), carried(bench), up, 0.03);
  bench.put(dish.object, from, worktop.rotation);
  bench.put(plate.object, at, worktop.rotation);
  const full = scoop(moment, from, at, (t - 0.23) / 0.55);
  plate.show({ food: full });
  dish.show({ servings: full > 0.6 ? servings - 1 : servings, ...WHOLE });
  if (t < 0.15 || t > 0.8) bench.carry(at, PLATE_GRIP);
  else bench.touch('left', raised(at.clone(), 0.02).add(leftOf(bench, 0.1)), [-0.7, -0.4, 0], 0.3);
};

/** A distance to the left of the body, in the world. */
const leftOf = (bench: Workbench, metres: number): THREE.Vector3 =>
  bench.onBody(metres, 0, 0).sub(bench.onBody(0, 0, 0));

const dishUpInside: ActShow = (moment) => {
  const { bench, props, t, servings } = moment;
  const fridge = bench.piece('fridge');
  const { dish, plate } = props;
  if (!dish || !plate) return;
  const isAtDoor = workDoor(bench, fridge, t, { opens: [0.08, 0.2], closes: [0.88, 0.98] });
  const from = fridgeShelf(fridge, 0.02, 0.06);
  bench.put(dish.object, from, fridge.rotation);
  const aside = ramp(t, 0, 0.06) * (1 - ramp(t, 0.96, 1));
  const at = carried(bench).lerp(onLeftHand(bench), aside);
  bench.put(plate.object, at);
  const full = scoop(moment, from, at, (t - 0.31) / 0.46);
  plate.show({ food: full });
  dish.show({ servings: full > 0.6 ? servings - 1 : servings, ...WHOLE });
  bench.support('left', raised(at.clone(), -0.004));
  if (!isAtDoor && t >= 0.97) bench.carry(at, PLATE_GRIP);
};

const inRightHand = (bench: Workbench): THREE.Vector3 => bench.onChest(-0.14, 1.08, 0.36);

/** A baguette, from the dish to the hand. */
function takeInHand({ bench, props, t, servings }: ActMoment, from: THREE.Vector3): void {
  const { dish, portion } = props;
  if (!dish || !portion) return;
  dish.show({ servings: t > 0.4 ? servings - 1 : servings, ...WHOLE });
  const taken = ramp(t, 0.44, 0.78);
  const at = arc(raised(from.clone(), 0.05), inRightHand(bench), taken, 0.06);
  bench.put(portion.object, at, bench.heading + (Math.PI / 2) * (1 - taken));
  portion.object.visible = t > 0.4;
  bench.touch('right', at, [0.2, -0.6, 0.5], 0.55);
}

const takePortion: ActShow = (moment) => {
  const { bench, props } = moment;
  const worktop = bench.piece('worktop');
  const from = dishSpotOn(worktop);
  if (props.dish) bench.put(props.dish.object, from, worktop.rotation);
  takeInHand(moment, from);
};

const takePortionInside: ActShow = (moment) => {
  const { bench, props, t } = moment;
  const fridge = bench.piece('fridge');
  const times = { opens: [0.08, 0.26], closes: [0.8, 0.97] } as const;
  const from = fridgeShelf(fridge, 0.02, 0.06);
  if (props.dish) bench.put(props.dish.object, from, fridge.rotation);
  // The left hand closes: the right one has the baguette.
  if (t < times.opens[1]) workDoor(bench, fridge, t, times);
  else {
    fridge.open('door', openness(t, times));
    if (t > times.closes[0] - 0.12) bench.grip('left', fridge.handle('door', new THREE.Vector3()));
  }
  if (t >= times.opens[1]) takeInHand(moment, from);
  else props.dish?.show({ servings: moment.servings, ...WHOLE });
};

const storeDish: ActShow = ({ bench, props, t, servings }) => {
  const fridge = bench.piece('fridge');
  const { dish } = props;
  if (!dish) return;
  const isAtDoor = workDoor(bench, fridge, t, { opens: [0.1, 0.26], closes: [0.78, 0.95] });
  const held = bench
    .onChest(0, 1.0, 0.41)
    .lerp(onLeftHand(bench), ramp(t, 0, 0.07) * (1 - ramp(t, 0.26, 0.38)));
  const at = arc(held, fridgeShelf(fridge, 0.02, 0.06), ramp(t, 0.4, 0.64), 0.03);
  bench.put(dish.object, at, fridge.rotation);
  dish.show({ servings, ...WHOLE });
  if (isAtDoor && t < 0.27) bench.support('left', raised(at.clone(), -0.005));
  else if (!isAtDoor && t < 0.66) bench.carry(raised(at.clone(), 0.03), 0.16);
};

// ---------------------------------------------------------------------------
// Washing up
// ---------------------------------------------------------------------------

const pickPlate: ActShow = ({ bench, props, t, platePoint }) => {
  const { plate } = props;
  if (!plate || !platePoint) return;
  const at = arc(platePoint.clone(), carried(bench), ramp(t, 0.3, 0.92), 0.04);
  bench.put(plate.object, at);
  plate.show({ dirt: 1 });
  bench.carry(raised(at.clone(), 0.012), PLATE_GRIP);
};

/** Shares of the scrubbing: with the sponge, and then under the tap. */
const SCRUB = { from: 0.17, to: 0.66, rinsed: 0.84 } as const;

const scrub: ActShow = ({ bench, props, t, clock }) => {
  const sink = bench.piece('sink');
  const { plate, sponge, water } = props;
  if (!plate) return;
  const basin = sink.point(0, 0.985, 0.045);
  const isIn = ramp(t, 0.02, 0.14) * (1 - ramp(t, 0.88, 1));
  const at = carried(bench).lerp(basin, isIn);
  const rinse = ramp(t, SCRUB.to, SCRUB.to + 0.05) * (1 - ramp(t, SCRUB.rinsed, 0.9));
  at.addScaledVector(sink.point(0, 0, -0.07).sub(sink.point(0, 0, 0)), rinse);
  // It leans towards who washes it.
  bench.put(plate.object, at, sink.rotation, { x: isIn * (0.85 - rinse * 0.35) });
  plate.show({ dirt: 1 - ramp(t, SCRUB.from + 0.05, SCRUB.to) });
  if (water) {
    bench.put(water, sink.point(0, 1.0, -0.08), sink.rotation);
    water.visible = t > 0.1 && t < 0.86;
    water.scale.x = 1 + Math.sin(clock * 23) * 0.12;
  }
  const isScrubbing = t > SCRUB.from - 0.06 && t < SCRUB.to;
  if (isScrubbing && sponge) {
    // Rounds that grow and shrink, over all of the plate.
    const angle = clock * 6.5;
    const wide = 0.045 + Math.sin(clock * 1.1) * 0.025;
    plate.object.updateMatrix();
    const on = new THREE.Vector3(Math.cos(angle) * wide, 0.02, Math.sin(angle) * wide).applyMatrix4(
      plate.object.matrix,
    );
    // From the edge of the sink, where the hand goes for it.
    const fetched = ramp(t, SCRUB.from, SCRUB.from + 0.05);
    on.lerp(sink.point(0.24, WORKTOP, 0.16), 1 - fetched);
    bench.put(sponge, on, sink.rotation, { x: 0.85 });
    bench.touch('right', raised(on.clone(), 0.035), [0.1, -0.8, 0.5], 0.35);
    bench.touch('left', at.clone().add(leftOf(bench, 0.115)), [-0.9, 0, 0.1], 0.35);
  } else bench.carry(at, PLATE_GRIP);
};

const putPlate: ActShow = ({ bench, props, t, cleanPlates }) => {
  const cupboard = bench.piece('cupboard');
  const { pile, plate, sponge } = props;
  if (!pile || !plate) return;
  if (sponge) sponge.visible = false;
  const inside = onPile(cupboard, cleanPlates);
  bench.stoop(inside, ramp(t, 0.02, 0.28) * (1 - ramp(t, 0.8, 1)));
  const times = { opens: [0.1, 0.27], closes: [0.76, 0.93] } as const;
  const hand = workCabinet(bench, cupboard, t, times);
  bench.put(pile.object, pileSpot(cupboard), cupboard.rotation);
  pile.show(cleanPlates);
  // On the left hand while the doors open, and down on the pile it came from.
  const aside = ramp(t, 0, 0.07) * (1 - ramp(t, 0.27, 0.38));
  const held = carried(bench).lerp(onLeftHand(bench), aside);
  const at = arc(held, inside, ramp(t, 0.4, 0.62), 0.05);
  bench.put(plate.object, at);
  plate.show({});
  if (hand === 'open') bench.support('left', raised(at.clone(), -0.004));
  else if (hand === null && t < 0.64) bench.carry(at, PLATE_GRIP);
};

const loadPlate: ActShow = ({ bench, props, t }) => {
  const dishwasher = bench.piece('dishwasher');
  const { plate } = props;
  if (!plate) return;
  const rack = (out: number) => dishwasher.point(0, DISHWASHER_RACK + 0.1, 0.06 + out * 0.4);
  bench.stoop(rack(1), ramp(t, 0, 0.24) * (1 - ramp(t, 0.84, 1)));
  const isAtDoor = workDoor(bench, dishwasher, t, { opens: [0.08, 0.2], closes: [0.82, 0.95] });
  const out = ramp(t, 0.28, 0.38) * (1 - ramp(t, 0.68, 0.76));
  dishwasher.open('rack', out);
  // Between two pegs, on its edge, and it goes in with the rack.
  const slot = dishwasher.point(-0.12, DISHWASHER_RACK + 0.115, 0.06 + out * 0.4);
  const placed = ramp(t, 0.47, 0.61);
  const held = carried(bench).lerp(onLeftHand(bench), ramp(t, 0, 0.06) * (1 - ramp(t, 0.38, 0.46)));
  const at = arc(held, slot, placed, 0.04);
  bench.put(plate.object, at, dishwasher.rotation, { x: (placed * Math.PI) / 2 - placed * 0.12 });
  plate.show({ dirt: 1 });
  if (t === 0 && !isAtDoor) return bench.carry(at, PLATE_GRIP);
  if (t < 0.38) bench.support('left', raised(at.clone(), -0.004));
  if (isAtDoor) return;
  if (t < 0.39 || (t > 0.62 && t < 0.77)) {
    bench.grip('right', dishwasher.handle('rack', new THREE.Vector3()));
  } else if (t < 0.62) bench.touch('right', raised(at.clone(), 0.06), [0.2, -0.8, 0.4], 0.5);
};

// ---------------------------------------------------------------------------
// The wardrobe
// ---------------------------------------------------------------------------

/** Both doors of the wardrobe, with both hands. */
function wardrobe(bench: Workbench, amount: number, areHandsOn: boolean): void {
  const piece = bench.piece('wardrobe');
  piece.open('door-0', amount);
  piece.open('door-1', amount);
  if (!areHandsOn) return;
  bench.grip('left', piece.handle('door-0', new THREE.Vector3()));
  bench.grip('right', piece.handle('door-1', new THREE.Vector3()));
}

const openDoors: ActShow = ({ bench, t }) => wardrobe(bench, ramp(t, 0.1, 0.86), t < 0.9);
const closeDoors: ActShow = ({ bench, t }) => wardrobe(bench, 1 - ramp(t, 0.36, 0.9), t < 0.93);

export const TABLE_ACTS = {
  'take-plate': takePlate,
  'dish-up': dishUp,
  'dish-up-inside': dishUpInside,
  'take-portion': takePortion,
  'take-portion-inside': takePortionInside,
  'store-dish': storeDish,
  'pick-plate': pickPlate,
  scrub,
  'put-plate': putPlate,
  'load-plate': loadPlate,
  'open-doors': openDoors,
  'close-doors': closeDoors,
} satisfies Partial<Record<Act, ActShow>>;
