import * as THREE from 'three';
import { ramp } from '../delivery/jobTimeline';
import type { ActMoment, ActShow, StageProps } from './ActivityStage';
import type { Act } from './activityPlan';
import type { ArticulatedPiece } from './articulated';
import { workCabinet, workDoor } from './doors';
import {
  boardSpot,
  carried,
  dishSpotOn,
  foodSpot,
  fridgeShelf,
  knifeSpot,
  onBoard,
  onLeftHand,
  ovenInside,
  ovenKnob,
  ovenMouth,
  parcelSpot,
  pileSpot,
  ringSpot,
  toolsSpot,
} from './places';
import { BOARD_SIZE, PAN, type SlicedIngredient } from './props';
import { arc, type Workbench } from './Workbench';

/** Every act of cooking (TASK-087), from the fridge to the dish on the worktop. */

type CookingAct = Extract<
  Act,
  | 'take-food'
  | 'put-food'
  | 'take-tools'
  | 'put-tools'
  | 'chop'
  | 'lift-pan'
  | 'stir'
  | 'pan-off'
  | 'pour'
  | 'garnish'
  | 'lift-dish'
  | 'load-oven'
  | 'watch-oven'
  | 'empty-oven'
  | 'put-dish'
>;

const QUARTER = Math.PI / 2;

/** Share of what is cooked that comes in the parcel, and not from the board. */
const FROM_PARCEL = 0.25;

/** Between two angles, the short way round. */
const between = (from: number, to: number, amount: number): number =>
  from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * amount;

const raised = (point: THREE.Vector3, up: number): THREE.Vector3 => {
  point.y += up;
  return point;
};

/** What is being made, in the pan or in its dish: `main` and `cut` from 0 to 1. */
function fill({ pan, dish, ovenLight }: StageProps, servings: number, main: number, cut: number) {
  pan?.show(cut, 0, 0);
  // What goes into the oven goes in raw.
  const cooked = ovenLight ? 0 : 1;
  dish?.show({ servings, main: pan ? 0 : main, cut: pan ? 0 : cut, cooked });
}

// ---------------------------------------------------------------------------
// Getting ready
// ---------------------------------------------------------------------------

/** What comes out of the fridge, in the arms: the parcel below and the rest on it. */
const inArms = (bench: Workbench, index: number): THREE.Vector3 =>
  index < 0 ? bench.onBody(0, 0.99, 0.37) : bench.onBody(0.075 - index * 0.075, 1.055, 0.36);

/** The parcel is number -1, and the last one that is taken. */
function foodInOrder(props: StageProps): { object: THREE.Object3D; index: number }[] {
  const { parcel, ingredients } = props;
  return [
    ...(parcel ? [{ object: parcel, index: -1 }] : []),
    ...ingredients.map(({ object }, index) => ({ object, index })),
  ];
}

const showWhole = (ingredients: readonly SlicedIngredient[]): void => {
  for (const ingredient of ingredients) ingredient.show(0, 0, new THREE.Vector3());
};

const takeFood: ActShow = ({ bench, props, t }) => {
  const fridge = bench.piece('fridge');
  const isAtDoor = workDoor(bench, fridge, t, { opens: [0.08, 0.28], closes: [0.8, 0.97] });
  showWhole(props.ingredients);
  let reached: THREE.Vector3 | null = null;
  foodInOrder(props).forEach(({ object, index }, order) => {
    const from = 0.32 + order * 0.11;
    const taken = ramp(t, from, from + 0.13);
    const shelf =
      index < 0 ? fridge.point(0.1, 1.36, 0.1) : fridgeShelf(fridge, -0.17 + index * 0.13);
    const at = arc(shelf, inArms(bench, index), taken, 0.05);
    bench.put(object, at, bench.heading + (index < 0 ? 0 : QUARTER * (1 - taken)));
    if (t >= from && t < from + 0.13) reached = at;
  });
  if (t >= 0.32) bench.support('left', bench.onBody(0.04, 0.965, 0.36));
  if (!isAtDoor) bench.touch('right', reached ?? inArms(bench, -1), [0.3, -0.3, 0.8], 0.45);
};

const putFood: ActShow = ({ bench, props, t }) => {
  const worktop = bench.piece('worktop');
  showWhole(props.ingredients);
  foodInOrder(props).forEach(({ object, index }, order) => {
    const down = ramp(t, 0.06 + order * 0.13, 0.32 + order * 0.13);
    const spot = index < 0 ? parcelSpot(worktop) : foodSpot(worktop, index);
    const at = arc(inArms(bench, index), spot, down, 0.05);
    // The long ones lie away from the front.
    const lies = worktop.rotation + (index < 0 ? 0 : QUARTER);
    bench.put(object, at, between(bench.heading, lies, down));
    if (down < 1 && t < 0.72) bench.touch(order % 2 ? 'left' : 'right', at, [0, -0.6, 0.5], 0.4);
  });
};

/** The board below, the dish on it and the pan on top. */
function putTools(
  { bench, props, servings }: ActMoment,
  board: THREE.Vector3,
  dish: THREE.Vector3,
  yaw: number,
): void {
  if (props.board) bench.put(props.board, board, yaw);
  if (props.knife) bench.put(props.knife, raised(board.clone(), BOARD_SIZE.thick), yaw);
  if (props.dish) bench.put(props.dish.object, dish, yaw);
  if (props.pan) bench.put(props.pan.object, raised(dish.clone(), 0.012), yaw);
  fill(props, servings, 0, 0);
}

const takeTools: ActShow = (moment) => {
  const { bench, props, t, cleanPlates } = moment;
  const cupboard = bench.piece('cupboard');
  const hand = workCabinet(bench, cupboard, t, { opens: [0.06, 0.28], closes: [0.76, 0.95] });
  if (props.pile) {
    bench.put(props.pile.object, pileSpot(cupboard), cupboard.rotation);
    props.pile.show(cleanPlates);
  }
  const board = arc(toolsSpot(cupboard), carried(bench), ramp(t, 0.36, 0.62), 0.04);
  putTools(moment, board, raised(board.clone(), BOARD_SIZE.thick), bench.heading + Math.PI);
  if (hand === null) bench.carry(raised(board.clone(), 0.01), 0.16);
  else if (hand === 'close') bench.support('left', raised(board.clone(), -0.01));
};

const layTools: ActShow = (moment) => {
  const { bench, props, t, servings } = moment;
  const worktop = bench.piece('worktop');
  const board = arc(carried(bench), boardSpot(worktop), ramp(t, 0.02, 0.34), 0.03);
  const onTop = raised(board.clone(), BOARD_SIZE.thick);
  const dish = arc(onTop, dishSpotOn(worktop), ramp(t, 0.36, 0.62), 0.06);
  putTools(moment, board, dish, worktop.rotation);
  const { knife, parcel } = props;
  if (knife) {
    const start = raised(board.clone(), BOARD_SIZE.thick);
    bench.put(
      knife,
      arc(start, knifeSpot(worktop), ramp(t, 0.36, 0.5), 0.03),
      worktop.rotation - QUARTER,
    );
  }
  // What the parcel has goes in first.
  const opened = ramp(t, 0.68, 0.92);
  const over = raised(dishSpotOn(worktop), 0.12);
  const at = arc(parcelSpot(worktop), over, opened, 0.06);
  if (parcel) {
    bench.put(parcel, at, worktop.rotation, { z: -opened * 0.9 });
    parcel.visible = t < 0.94;
  }
  const poured = ramp(t, 0.86, 1);
  fill(props, servings, poured, poured * FROM_PARCEL);
  if (t < 0.36) bench.carry(raised(board.clone(), 0.01), 0.16);
  else if (t < 0.64) bench.carry(raised(dish.clone(), 0.02), 0.15);
  else if (t < 0.95) bench.carry(raised(at.clone(), 0.03), 0.09);
};

// ---------------------------------------------------------------------------
// Cutting
// ---------------------------------------------------------------------------

/** Shares of the time of each ingredient: to the board, the knife, and into the dish. */
const TO_BOARD = 0.13;
const CUT_UNTIL = 0.76;
/** How high the knife goes between two cuts. */
const KNIFE_LIFT = 0.052;

const isBusy = (t: number, index: number, count: number): number =>
  Math.min(1, Math.max(0, t * count - index));

const chop: ActShow = ({ bench, props, t, servings }) => {
  const worktop = bench.piece('worktop');
  const { ingredients, knife } = props;
  const board = raised(boardSpot(worktop), BOARD_SIZE.thick);
  const over = raised(dishSpotOn(worktop), 0.06);
  const count = ingredients.length;
  const now = Math.min(count - 1, Math.floor(t * count));
  let swept = 0;
  ingredients.forEach((ingredient, index) => {
    const u = isBusy(t, index, count);
    const moved = ramp(u, 0, TO_BOARD);
    const at = arc(foodSpot(worktop, index), board, moved, 0.05);
    bench.put(ingredient.object, at, worktop.rotation + QUARTER * (1 - moved));
    const cut = Math.min(1, Math.max(0, (u - TO_BOARD) / (CUT_UNTIL - TO_BOARD)));
    const sweep = ramp(u, CUT_UNTIL + 0.04, 0.98);
    swept += sweep;
    // In the frame of the ingredient, which lies as the worktop does.
    const target = over
      .clone()
      .sub(at)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), -worktop.rotation);
    ingredient.show(cut, sweep, target);
    if (index === now && knife)
      cutWith({ bench, worktop, knife, ingredient, board, over, u, cut, sweep });
  });
  if (knife && t === 1) bench.put(knife, knifeSpot(worktop), worktop.rotation - QUARTER);
  fill(props, servings, 1, FROM_PARCEL + ((1 - FROM_PARCEL) * swept) / count);
};

interface Cut {
  readonly bench: Workbench;
  readonly worktop: ArticulatedPiece;
  readonly knife: THREE.Object3D;
  readonly ingredient: SlicedIngredient;
  /** On the board, and over the dish. */
  readonly board: THREE.Vector3;
  readonly over: THREE.Vector3;
  readonly u: number;
  readonly cut: number;
  readonly sweep: number;
}

/** The knife in the right hand goes down at each slice, and the left one holds what is left. */
function cutWith({ bench, worktop, knife, ingredient, board, over, u, cut, sweep }: Cut): void {
  const slices = cut * 9;
  const edge = ingredient.edge(slices);
  const across = new THREE.Vector3(1, 0, 0).applyAxisAngle(
    new THREE.Vector3(0, 1, 0),
    worktop.rotation,
  );
  const isCutting = u >= TO_BOARD && u <= CUT_UNTIL;
  const lift = isCutting ? (KNIFE_LIFT / 2) * (1 - Math.cos(slices * Math.PI * 2)) : KNIFE_LIFT;
  const blade = board.clone().addScaledVector(across, edge);
  blade.y += lift + 0.001;
  const ready = ramp(u, 0, TO_BOARD);
  const at = arc(knifeSpot(worktop), blade, ready, 0.04);
  // At the end the blade pushes the slices to the dish.
  const pushing = board.clone().lerp(over, sweep * 0.7);
  pushing.y = board.y + 0.012 + Math.sin(sweep * Math.PI) * 0.03;
  if (u > CUT_UNTIL) at.lerp(pushing, ramp(u, CUT_UNTIL, CUT_UNTIL + 0.05));
  bench.put(knife, at, worktop.rotation - QUARTER, { z: lift * 1.4 });
  const handle = new THREE.Vector3(0.12, 0.035, 0).applyAxisAngle(
    new THREE.Vector3(0, 1, 0),
    worktop.rotation - QUARTER,
  );
  bench.pinch('right', at.clone().add(handle));
  // The middle of what is not cut yet, never under the knife.
  const rest = Math.max(-ingredient.length / 2 + 0.012, (edge - ingredient.length / 2) / 2 - 0.02);
  const held = board.clone().addScaledVector(across, u > CUT_UNTIL ? -0.05 : rest);
  held.y += ingredient.radius * 1.7;
  bench.touch('left', held, [-0.15, -1, 0.1], 0.5);
}

// ---------------------------------------------------------------------------
// On the hob
// ---------------------------------------------------------------------------

/** The hands on a pan: the left one on its handle and the right one on its side. */
function holdPan(bench: Workbench, at: THREE.Vector3): void {
  const handle = bench.onBody(0, 0, 0).sub(at).setY(0).normalize();
  const grip = at.clone().addScaledVector(handle, PAN.radius + 0.1);
  grip.y += PAN.wall;
  bench.touch('left', grip, [-0.3, -0.7, 0.4], 0.75);
  bench.touch(
    'right',
    at.clone().add(bench.onBody(-PAN.radius, 0.03, 0).sub(bench.onBody(0, 0, 0))),
    [0.9, 0.1, 0.1],
    0.3,
  );
}

const panInHands = (bench: Workbench): THREE.Vector3 => bench.onBody(0, 1.0, 0.42);

const liftPan: ActShow = ({ bench, props, t }) => {
  const worktop = bench.piece('worktop');
  if (!props.pan) return;
  const at = arc(raised(dishSpotOn(worktop), 0.012), panInHands(bench), ramp(t, 0.2, 0.9), 0.05);
  bench.put(props.pan.object, at, bench.heading + Math.PI);
  holdPan(bench, at);
};

/** Turns of the spatula while it cooks. */
const STIRS = 9;

const stir: ActShow = ({ bench, props, t, clock }) => {
  const hob = bench.piece('hob');
  const { pan, ring, spatula, steam } = props;
  if (!pan) return;
  const spot = ringSpot(hob);
  const at = arc(panInHands(bench), spot, ramp(t, 0, 0.09), 0.03);
  bench.put(pan.object, at, hob.rotation);
  pan.show(1, ramp(t, 0.12, 0.95), t * STIRS);
  if (ring && t > 0.08) {
    bench.put(ring, raised(spot.clone(), 0.0006), hob.rotation, { x: -QUARTER });
  }
  if (steam) {
    bench.put(steam.object, raised(spot.clone(), PAN.wall), 0);
    steam.show(clock, ramp(t, 0.2, 0.45));
  }
  if (t < 0.1 || !spatula) {
    holdPan(bench, at);
    return;
  }
  const angle = t * STIRS * Math.PI * 1.7;
  const blade = spot
    .clone()
    .add(new THREE.Vector3(Math.cos(angle) * 0.05, PAN.floor + 0.008, Math.sin(angle) * 0.05));
  bench.put(spatula, blade, hob.rotation - 0.35, { x: 0.55 });
  spatula.updateMatrix();
  bench.pinch('right', new THREE.Vector3(0, 0.24, 0).applyMatrix4(spatula.matrix));
  const handle = hob.point(-0.15, 0.94, 0.11 + PAN.radius + 0.12);
  bench.touch('left', handle, [-0.3, -0.7, 0.4], 0.75);
};

const panOff: ActShow = ({ bench, props, t }) => {
  const { pan, ring, spatula, steam } = props;
  if (!pan) return;
  if (ring) ring.visible = false;
  if (spatula) spatula.visible = false;
  if (steam) steam.object.visible = false;
  const at = arc(ringSpot(bench.piece('hob')), panInHands(bench), ramp(t, 0.15, 0.9), 0.05);
  bench.put(pan.object, at, bench.heading + Math.PI);
  pan.show(1, 1, STIRS);
  holdPan(bench, at);
};

const pour: ActShow = ({ bench, props, t, servings }) => {
  const worktop = bench.piece('worktop');
  const { pan, dish } = props;
  if (!pan || !dish) return;
  const over = raised(dishSpotOn(worktop), 0.17).add(
    worktop.point(-0.1, 0, 0).sub(worktop.point(0, 0, 0)),
  );
  const aside = ramp(t, 0.78, 0.97);
  const at = arc(
    arc(panInHands(bench), over, ramp(t, 0, 0.26), 0.03),
    onBoard(worktop),
    aside,
    0.03,
  );
  const tilt = ramp(t, 0.24, 0.44) * (1 - ramp(t, 0.68, 0.82));
  bench.put(pan.object, at, worktop.rotation, { z: -tilt * 1.15 });
  const poured = ramp(t, 0.38, 0.7);
  pan.show(1 - poured, 1, STIRS);
  // What goes to the oven is not done yet.
  dish.show({ servings, main: poured, cut: poured, cooked: props.ovenLight ? 0.15 : 1 });
  if (t < 0.97) holdPan(bench, at);
};

const garnish: ActShow = ({ bench, props, t, clock, servings }) => {
  const worktop = bench.piece('worktop');
  props.dish?.show({ servings, main: 1, cut: 1, cooked: 1 });
  if (t > 0.88) return;
  const over = raised(dishSpotOn(worktop), 0.15);
  for (const [side, phase] of [
    ['right', 0],
    ['left', 1.7],
  ] as const) {
    const swing = new THREE.Vector3(
      Math.cos(clock * 2.6 + phase) * 0.055,
      Math.sin(clock * 11 + phase) * 0.012,
      Math.sin(clock * 2.6 + phase) * 0.045,
    );
    const away = side === 'right' ? 0.05 : -0.05;
    const at = over
      .clone()
      .add(worktop.point(away, 0, 0).sub(worktop.point(0, 0, 0)))
      .add(swing);
    bench.touch(side, at, [0, -1, 0.1], 0.6);
  }
};

// ---------------------------------------------------------------------------
// In the oven
// ---------------------------------------------------------------------------

/** Metres from the middle of a dish to each hand. */
const DISH_GRIP = 0.165;

const dishInHands = (bench: Workbench): THREE.Vector3 => bench.onBody(0, 1.0, 0.41);

const liftDish: ActShow = ({ bench, props, t }) => {
  if (!props.dish) return;
  const from = dishSpotOn(bench.piece('worktop'));
  const at = arc(from, dishInHands(bench), ramp(t, 0.15, 0.9), 0.05);
  bench.put(props.dish.object, at, bench.heading + Math.PI);
  bench.carry(raised(at.clone(), 0.03), DISH_GRIP);
};

function showOvenLight({ bench, props, clock }: ActMoment, isOn: boolean): void {
  const { ovenLight } = props;
  if (!ovenLight) return;
  const oven = bench.piece('oven');
  bench.put(ovenLight.object, oven.point(0, 0, 0), oven.rotation);
  ovenLight.object.visible = isOn;
  ovenLight.show(clock);
}

/** From the hands into the oven, by its mouth. `amount` from 0 to 1. */
function throughMouth(bench: Workbench, amount: number): THREE.Vector3 {
  const oven = bench.piece('oven');
  const mouth = ovenMouth(oven);
  return amount < 0.5
    ? dishInHands(bench).lerp(mouth, amount * 2)
    : mouth.lerp(ovenInside(oven), amount * 2 - 1);
}

const loadOven: ActShow = (moment) => {
  const { bench, props, t, servings } = moment;
  const oven = bench.piece('oven');
  if (!props.dish) return;
  const isAtDoor = workDoor(bench, oven, t, { opens: [0.05, 0.22], closes: [0.6, 0.78] });
  const at = throughMouth(bench, ramp(t, 0.26, 0.56));
  // On the left hand while the right one opens.
  const aside = 1 - ramp(t, 0.18, 0.3);
  at.lerp(onLeftHand(bench), aside * 0.8 * ramp(t, 0, 0.05));
  bench.put(props.dish.object, at, oven.rotation);
  props.dish.show({ servings, main: 1, cut: 1, cooked: props.pan ? 0.15 : 0 });
  showOvenLight(moment, t > 0.88);
  if (t < 0.24) bench.support('left', raised(at.clone(), -0.005));
  if (isAtDoor) return;
  if (t < 0.6) bench.carry(raised(at.clone(), 0.03), DISH_GRIP);
  else if (t > 0.8 && t < 0.97) bench.pinch('right', ovenKnob(oven));
};

const watchOven: ActShow = (moment) => {
  const { bench, props, t, servings } = moment;
  const oven = bench.piece('oven');
  if (!props.dish) return;
  bench.put(props.dish.object, ovenInside(oven), oven.rotation);
  props.dish.show({ servings, main: 1, cut: 1, cooked: ramp(t, 0, 0.95) });
  showOvenLight(moment, true);
  // Bends to look through the glass, with the hands on the knees, and again near the end.
  const isLooking = (t > 0.12 && t < 0.42) || (t > 0.72 && t < 0.95);
  if (!isLooking) return;
  bench.touch('left', bench.onBody(0.15, 0.66, 0.24), [0, -1, 0.1], 0.3);
  bench.touch('right', bench.onBody(-0.15, 0.66, 0.24), [0, -1, 0.1], 0.3);
};

function steamOver({ bench, props, clock }: ActMoment, at: THREE.Vector3, amount: number): void {
  if (!props.steam) return;
  bench.put(props.steam.object, raised(at.clone(), 0.05), 0);
  props.steam.show(clock, amount);
}

const emptyOven: ActShow = (moment) => {
  const { bench, props, t, servings } = moment;
  const oven = bench.piece('oven');
  if (!props.dish) return;
  const isAtDoor = workDoor(bench, oven, t, { opens: [0.14, 0.3], closes: [0.72, 0.9] });
  const at = throughMouth(bench, 1 - ramp(t, 0.36, 0.66));
  at.lerp(onLeftHand(bench), 0.8 * ramp(t, 0.66, 0.74) * (1 - ramp(t, 0.9, 1)));
  bench.put(props.dish.object, at, oven.rotation);
  props.dish.show({ servings, main: 1, cut: 1, cooked: 1 });
  showOvenLight(moment, t < 0.08);
  steamOver(moment, at, ramp(t, 0.3, 0.5));
  if (t < 0.1) bench.pinch('right', ovenKnob(oven));
  else if (!isAtDoor) bench.carry(raised(at.clone(), 0.03), DISH_GRIP);
  else if (t > 0.6) bench.support('left', raised(at.clone(), -0.005));
};

const putDish: ActShow = (moment) => {
  const { bench, props, t } = moment;
  if (!props.dish) return;
  const worktop = bench.piece('worktop');
  const at = arc(dishInHands(bench), dishSpotOn(worktop), ramp(t, 0.06, 0.6), 0.03);
  bench.put(props.dish.object, at, worktop.rotation);
  steamOver(moment, at, 1);
  if (t < 0.66) bench.carry(raised(at.clone(), 0.03), DISH_GRIP);
};

export const KITCHEN_ACTS: Readonly<Record<CookingAct, ActShow>> = {
  'take-food': takeFood,
  'put-food': putFood,
  'take-tools': takeTools,
  'put-tools': layTools,
  chop,
  'lift-pan': liftPan,
  stir,
  'pan-off': panOff,
  pour,
  garnish,
  'lift-dish': liftDish,
  'load-oven': loadOven,
  'watch-oven': watchOven,
  'empty-oven': emptyOven,
  'put-dish': putDish,
};
