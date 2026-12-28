import * as THREE from 'three';
import { ramp } from '../delivery/jobTimeline';
import { WORKTOP } from '../homeFixtures';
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
import { BOARD_SIZE, PAN, carriedSlices, type SlicedIngredient } from './props';
import { arc, raised, type Workbench } from './Workbench';

/**
 * Every act of cooking (TASK-087), from the fridge to the dish on the worktop. Nothing moves before a hand has
 * got to it: a hand is told where it goes some tenths of a second before what it takes begins to move, and the way
 * there is of `HandPath` (TASK-090). `contact.test.ts` checks it for every act.
 */

const QUARTER = Math.PI / 2;
const UP = new THREE.Vector3(0, 1, 0);
/** The knife lies on the right end of the board, and what is carried over them does not touch it. */
const KNIFE_ON_BOARD = new THREE.Vector3(0.13, BOARD_SIZE.thick, 0.0);
const OVER_KNIFE = BOARD_SIZE.thick + 0.02;

/** Share of what is cooked that comes in the parcel, and not from the board. */
const FROM_PARCEL = 0.25;

/** Between two angles, the short way round. */
const between = (from: number, to: number, amount: number): number =>
  from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * amount;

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

/** What comes out of the fridge, on the left arm: the parcel below and the rest on it. */
const inArms = (bench: Workbench, index: number): THREE.Vector3 =>
  index < 0 ? bench.onChest(0.06, 0.99, 0.35) : bench.onChest(0.115 - index * 0.055, 1.055, 0.35);

const underParcel = (bench: Workbench): THREE.Vector3 => raised(inArms(bench, -1), -0.02);

const showWhole = (ingredients: readonly SlicedIngredient[]): void => {
  for (const ingredient of ingredients) ingredient.show(0, 0, new THREE.Vector3());
};

/** Over the middle of a row of things, where one hand takes all of them. */
function handful(points: readonly THREE.Vector3[]): THREE.Vector3 {
  const middle = new THREE.Vector3();
  for (const point of points) middle.add(point);
  return raised(middle.divideScalar(Math.max(1, points.length)), 0.035);
}

const takeFood: ActShow = ({ bench, props, t }) => {
  const fridge = bench.piece('fridge');
  const isAtDoor = workDoor(bench, fridge, t, { opens: [0.05, 0.24], closes: [0.83, 0.98] });
  showWhole(props.ingredients);
  const parcel = arc(fridge.point(0.1, 1.36, 0.1), inArms(bench, -1), ramp(t, 0.35, 0.48), 0.02);
  if (props.parcel) bench.put(props.parcel, parcel);
  // The rest in one go, and it comes together in the hand.
  const taken = ramp(t, 0.63, 0.78);
  const food = props.ingredients.map(({ object }, index) => {
    const at = arc(fridgeShelf(fridge, -0.17 + index * 0.075), inArms(bench, index), taken, 0.05);
    bench.put(object, at, bench.heading + QUARTER * (1 - taken));
    return at;
  });
  if (t > 0.3) bench.support('left', underParcel(bench));
  if (isAtDoor) return;
  if (t < 0.49) bench.touch('right', raised(parcel.clone(), 0.045), [0.2, -0.75, 0.5], 0.5);
  else if (t < 0.79) bench.touch('right', handful(food), [0.1, -0.8, 0.4], 0.55);
};

const putFood: ActShow = ({ bench, props, t }) => {
  const worktop = bench.piece('worktop');
  showWhole(props.ingredients);
  const down = ramp(t, 0.02, 0.34);
  const food = props.ingredients.map(({ object, length }, index) => {
    const at = arc(inArms(bench, index), foodSpot(worktop, index, length), down, 0.05);
    // The long ones lie away from the front.
    bench.put(object, at, between(bench.heading, worktop.rotation + QUARTER, down));
    return at;
  });
  const laid = ramp(t, 0.59, 0.9);
  const parcel = arc(inArms(bench, -1), parcelSpot(worktop), laid, 0.03);
  if (props.parcel) bench.put(props.parcel, parcel, between(bench.heading, worktop.rotation, laid));
  if (t < 0.36) bench.touch('right', handful(food), [0.1, -0.8, 0.4], 0.45);
  else if (t < 0.92) bench.touch('right', raised(parcel.clone(), 0.045), [0.2, -0.75, 0.5], 0.45);
  if (t < 0.72) bench.support('left', raised(parcel.clone(), -0.02));
};

/** The board below with the knife on it, the dish over them and the pan on top. */
function putTools(
  { bench, props, servings }: ActMoment,
  board: THREE.Vector3,
  dish: THREE.Vector3,
  yaw: number,
): void {
  if (props.board) bench.put(props.board, board, yaw);
  if (props.knife) {
    const onIt = KNIFE_ON_BOARD.clone().applyAxisAngle(UP, yaw).add(board);
    layKnife(bench, props.knife, onIt, yaw);
  }
  if (props.dish) bench.put(props.dish.object, dish, yaw);
  if (props.pan) bench.put(props.pan.object, raised(dish.clone(), 0.012), yaw);
  if (props.pan && props.spatula)
    laySpatula(bench, props.spatula, raised(dish.clone(), 0.012), yaw);
  fill(props, servings, 0, 0);
}

/** Flat, with its handle to who cooks. */
function layKnife(bench: Workbench, knife: THREE.Object3D, at: THREE.Vector3, yaw: number): void {
  bench.put(knife, raised(at.clone(), 0.009), yaw - QUARTER, { x: QUARTER });
}

/** In the pan, with its handle over the edge to the right. */
function laySpatula(
  bench: Workbench,
  spatula: THREE.Object3D,
  pan: THREE.Vector3,
  yaw: number,
): void {
  const at = new THREE.Vector3(-0.045, PAN.floor + 0.012, -0.02).applyAxisAngle(UP, yaw).add(pan);
  bench.put(spatula, at, yaw, { z: -1.18 });
}

const takeTools: ActShow = (moment) => {
  const { bench, props, t, cleanPlates } = moment;
  const cupboard = bench.piece('cupboard');
  const inside = toolsSpot(cupboard);
  // Down once: the doors are closed on the way up.
  bench.stoop(inside, ramp(t, 0, 0.2) * (1 - 0.5 * ramp(t, 0.42, 0.62)) * (1 - ramp(t, 0.74, 1)));
  const hand = workCabinet(bench, cupboard, t, { opens: [0.04, 0.2], closes: [0.66, 0.82] });
  if (props.pile) {
    bench.put(props.pile.object, pileSpot(cupboard), cupboard.rotation);
    props.pile.show(cleanPlates);
  }
  const board = takenOut(moment, inside, [0.32, 0.55]);
  board.lerp(onLeftHand(bench), ramp(t, 0.55, 0.63) * (1 - ramp(t, 0.83, 1)));
  const yaw = between(cupboard.rotation, bench.heading + Math.PI, ramp(t, 0.32, 0.55));
  putTools(moment, board, raised(board.clone(), OVER_KNIFE), yaw);
  const grip = raised(board.clone(), 0.01);
  if (hand === null) bench.carry(grip, 0.16);
  else if (hand === 'close') bench.support('left', raised(board.clone(), -0.01));
};

/** From inside a cabinet to before the chest: first out of it, and then up. */
function takenOut(
  { bench, t }: ActMoment,
  inside: THREE.Vector3,
  [from, to]: readonly [number, number],
): THREE.Vector3 {
  const middle = from + (to - from) * 0.55;
  const out = inside.clone().lerp(carried(bench), 0.6);
  out.y = inside.y + 0.05;
  const way = inside.clone().lerp(out, ramp(t, from, middle));
  return way.lerp(carried(bench), ramp(t, from + (to - from) * 0.3, to));
}

const layTools: ActShow = (moment) => {
  const { bench, props, t } = moment;
  const worktop = bench.piece('worktop');
  const board = arc(carried(bench), boardSpot(worktop), ramp(t, 0.02, 0.4), 0.02);
  const onTop = raised(board.clone(), OVER_KNIFE);
  const dish = arc(onTop, dishSpotOn(worktop), ramp(t, 0.56, 0.86), 0.05);
  putTools(moment, board, dish, worktop.rotation);
  if (props.parcel) bench.put(props.parcel, parcelSpot(worktop), worktop.rotation);
  if (t < 0.42) bench.carry(raised(board.clone(), 0.01), 0.16);
  else if (t < 0.89) bench.carry(raised(dish.clone(), 0.02), 0.15);
};

// ---------------------------------------------------------------------------
// Cutting
// ---------------------------------------------------------------------------

/** Shares of the cutting that go in opening the parcel, and in putting the knife down at the end. */
const PARCEL_UNTIL = 0.17;
const KNIFE_DOWN_FROM = 0.95;
/** Shares of the time of each ingredient: taken, on the board, cut and gathered. */
const FOOD = { taken: 0.1, onBoard: 0.22, cutFrom: 0.27, cutTo: 0.74, sweepFrom: 0.79 } as const;
/** How high the handle goes between two cuts, in radians: the point stays on the board. */
const ROCK = 0.3;

/** What the parcel has goes in the dish, and the paper is made a ball. */
function openParcel({ bench, props, servings }: ActMoment, t: number): void {
  const worktop = bench.piece('worktop');
  const over = raised(dishSpotOn(worktop), 0.13);
  const at = arc(parcelSpot(worktop), over, ramp(t, 0.3, 0.52), 0.05);
  const tip = ramp(t, 0.46, 0.68);
  const crumple = ramp(t, 0.76, 0.94);
  at.lerp(bench.onBody(-0.1, 1.04, 0.3), ramp(t, 0.74, 0.96));
  if (props.parcel) {
    bench.put(props.parcel, at, worktop.rotation, { z: -tip * (1 - crumple) * 1.1 });
    props.parcel.scale.setScalar(1 - crumple * 0.72);
    props.parcel.visible = t < 0.96;
  }
  const poured = ramp(t, 0.52, 0.8);
  fill(props, servings, poured, poured * FROM_PARCEL);
  const half = 0.085 * (1 - crumple * 0.6);
  if (t > 0.02 && t < 0.95) bench.carry(raised(at.clone(), 0.03 * (1 - crumple)), half);
}

const isBusy = (t: number, index: number, count: number): number =>
  Math.min(1, Math.max(0, t * count - index));

const chop: ActShow = (moment) => {
  const { bench, props, t, servings } = moment;
  const { ingredients, knife } = props;
  const working = (t - PARCEL_UNTIL) / (KNIFE_DOWN_FROM - PARCEL_UNTIL);
  const count = ingredients.length;
  const now = Math.min(count - 1, Math.max(0, Math.floor(working * count)));
  let swept = 0;
  ingredients.forEach((ingredient, index) => {
    const u = isBusy(working, index, count);
    const cut = cutAt(bench, ingredient, index, u);
    swept += ramp(cut.sweep, 0.8, 1);
    if (index === now && working >= 0 && knife && t < KNIFE_DOWN_FROM)
      cutWith({ ...cut, bench, knife, ingredient, u, isFirst: index === 0 });
  });
  if (knife && (working < 0 || t >= KNIFE_DOWN_FROM)) putKnifeDown(bench, knife, t);
  if (t < PARCEL_UNTIL) openParcel(moment, t / PARCEL_UNTIL);
  else fill(props, servings, 1, FROM_PARCEL + ((1 - FROM_PARCEL) * swept) / count);
};

const knifeRest = (worktop: ArticulatedPiece): THREE.Vector3 =>
  KNIFE_ON_BOARD.clone().applyAxisAngle(UP, worktop.rotation).add(boardSpot(worktop));

/** Where the knife waits in the hand between two things to cut. */
const knifeReady = (worktop: ArticulatedPiece): THREE.Vector3 =>
  worktop.point(-0.06, WORKTOP + 0.1, 0.14);

/** On its side on the board: before the cutting, and at the end from the hand. */
function putKnifeDown(bench: Workbench, knife: THREE.Object3D, t: number): void {
  const worktop = bench.piece('worktop');
  const isOver = t >= KNIFE_DOWN_FROM;
  const down = isOver ? ramp(t, KNIFE_DOWN_FROM, 0.985) : 1;
  const at = knifeReady(worktop).lerp(raised(knifeRest(worktop), 0.009), down);
  bench.put(knife, at, worktop.rotation - QUARTER, { x: QUARTER * down });
  if (isOver && t < 0.99) bench.pinch('right', handleOf(knife));
}

/** The middle of the handle of the knife, wherever it is. */
function handleOf(knife: THREE.Object3D): THREE.Vector3 {
  knife.updateMatrix();
  return new THREE.Vector3(0.12, 0.03, 0).applyMatrix4(knife.matrix);
}

interface CutMoment {
  /** On the board, and over the dish. */
  readonly at: THREE.Vector3;
  readonly over: THREE.Vector3;
  readonly board: THREE.Vector3;
  readonly cut: number;
  readonly sweep: number;
}

/** Puts an ingredient where it is at a share `u` of its time, as cut as it is. */
function cutAt(
  bench: Workbench,
  ingredient: SlicedIngredient,
  index: number,
  u: number,
): CutMoment {
  const worktop = bench.piece('worktop');
  const board = raised(boardSpot(worktop), BOARD_SIZE.thick);
  const over = raised(dishSpotOn(worktop), 0.06);
  const moved = ramp(u, FOOD.taken, FOOD.onBoard);
  const at = arc(foodSpot(worktop, index, ingredient.length), board, moved, 0.05);
  bench.put(ingredient.object, at, worktop.rotation + QUARTER * (1 - moved));
  const cut = Math.min(1, Math.max(0, (u - FOOD.cutFrom) / (FOOD.cutTo - FOOD.cutFrom)));
  const sweep = Math.min(1, Math.max(0, (u - FOOD.sweepFrom) / (0.99 - FOOD.sweepFrom)));
  // In the frame of the ingredient, which lies as the worktop does.
  const target = over.clone().sub(at).applyAxisAngle(UP, -worktop.rotation);
  ingredient.show(cut, sweep, target);
  return { at, over, board, cut, sweep };
}

interface Cut extends CutMoment {
  readonly bench: Workbench;
  readonly knife: THREE.Object3D;
  readonly ingredient: SlicedIngredient;
  readonly u: number;
  /** The knife is still on the board. */
  readonly isFirst: boolean;
}

/** The knife rocks on its point at each slice, and the fingers of the left hand go back before it. */
function cutWith(moment: Cut): void {
  const { bench, knife, ingredient, board, over, u, cut, sweep, isFirst } = moment;
  const worktop = bench.piece('worktop');
  const slices = cut * 9;
  const edge = ingredient.edge(slices);
  const across = new THREE.Vector3(1, 0, 0).applyAxisAngle(UP, worktop.rotation);
  const isCutting = u >= FOOD.cutFrom && u <= FOOD.cutTo;
  const up = isCutting ? (1 - Math.cos(slices * Math.PI * 2)) / 2 : 1;
  const blade = board.clone().addScaledVector(across, edge);
  blade.y += 0.004 + up * Math.min(0.02, ingredient.radius);
  const ready = knifeReady(worktop);
  const from = isFirst ? raised(knifeRest(worktop), 0.009) : ready.clone();
  const lifted = isFirst ? ramp(u, FOOD.taken, FOOD.onBoard) : 1;
  const at = arc(from, ready, lifted, 0.02).lerp(blade, ramp(u, FOOD.onBoard, FOOD.cutFrom));
  // At the end the blade takes the slices to the dish against the other hand.
  const pile = carriedSlices(board, over, sweep);
  const beside = pile.clone().addScaledVector(across, 0.05);
  at.lerp(beside, ramp(u, FOOD.cutTo, FOOD.sweepFrom) * (1 - ramp(u, 0.96, 1)));
  at.lerp(ready, ramp(u, 0.96, 1));
  bench.put(knife, at, worktop.rotation - QUARTER, {
    x: QUARTER * (1 - lifted),
    z: isCutting ? up * ROCK : ROCK * 0.4,
  });
  if (!isFirst || u > 0.01) bench.pinch('right', handleOf(knife));
  if (u < FOOD.cutFrom) {
    bench.touch('left', raised(moment.at.clone(), ingredient.radius * 1.6), [-0.1, -1, 0.2], 0.5);
  } else if (u < FOOD.cutTo) {
    // The middle of what is not cut yet, never under the knife.
    const rest = Math.max(
      -ingredient.length / 2 + 0.012,
      (edge - ingredient.length / 2) / 2 - 0.02,
    );
    const held = board.clone().addScaledVector(across, rest);
    bench.touch('left', raised(held, ingredient.radius * 1.7), [-0.15, -1, 0.1], 0.6);
  } else if (u < 0.97) {
    const side = pile.clone().addScaledVector(across, -0.055);
    bench.touch('left', raised(side, 0.02), [-0.85, -0.5, 0], 0.35);
  }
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
  const side = bench.onBody(-PAN.radius, 0.03, 0).sub(bench.onBody(0, 0, 0));
  bench.touch('right', at.clone().add(side), [0.9, 0.1, 0.1], 0.3);
}

const panInHands = (bench: Workbench): THREE.Vector3 => bench.onBody(0, 1.0, 0.42);

const liftPan: ActShow = ({ bench, props, t }) => {
  const worktop = bench.piece('worktop');
  if (!props.pan) return;
  const at = arc(raised(dishSpotOn(worktop), 0.012), panInHands(bench), ramp(t, 0.3, 0.95), 0.04);
  bench.put(props.pan.object, at, bench.heading + Math.PI);
  if (props.spatula) laySpatula(bench, props.spatula, at, bench.heading + Math.PI);
  holdPan(bench, at);
};

/** Turns of the food in the pan while it cooks. */
const STIRS = 6;
/** What is done at the hob, in shares of it. Between these, the spatula stirs. */
const HOB = {
  placed: 0.09,
  spatula: [0.13, 0.19],
  shake: [0.4, 0.5],
  season: [0.62, 0.76],
  putAway: [0.91, 0.97],
} as const;

/** 1 inside a stretch of time, with soft ends. */
const within = (t: number, [from, to]: readonly [number, number], soft = 0.025): number =>
  ramp(t, from, from + soft) * (1 - ramp(t, to - soft, to));

/** Where the end of the spatula is over the floor of the pan: rounds, and to and fro across it. */
function stirring(seconds: number): THREE.Vector3 {
  const round = seconds * 3.4 + Math.sin(seconds * 0.9) * 0.8;
  const scrape = (1 + Math.sin(seconds * 0.7)) / 2;
  return new THREE.Vector3(
    Math.cos(round) * 0.052,
    PAN.floor + 0.008 + Math.max(0, Math.sin(round * 0.5)) * 0.012,
    Math.sin(round) * (0.052 - scrape * 0.03),
  );
}

const stir: ActShow = (moment) => {
  const { bench, props, t, clock } = moment;
  const hob = bench.piece('hob');
  const { pan, ring, steam } = props;
  if (!pan) return;
  const spot = ringSpot(hob);
  const at = arc(panInHands(bench), spot, ramp(t, 0, HOB.placed), 0.03);
  const shake = within(t, HOB.shake);
  at.add(hob.point(0, 0, Math.sin(clock * 13) * 0.022 * shake).sub(hob.point(0, 0, 0)));
  bench.put(pan.object, at, hob.rotation);
  pan.show(1, ramp(t, 0.12, 0.95), t * STIRS + Math.sin(clock * 13) * 0.12 * shake);
  if (ring && t > HOB.placed - 0.01) {
    bench.put(ring, raised(spot.clone(), 0.0006), hob.rotation, { x: -QUARTER });
  }
  if (steam) {
    bench.put(steam.object, raised(spot.clone(), PAN.wall), 0);
    steam.show(clock, ramp(t, 0.2, 0.45));
  }
  moveSpatula(moment, at);
  if (t < HOB.placed) return holdPan(bench, at);
  const grip = hob
    .point(0, PAN.wall, PAN.radius + 0.12)
    .sub(hob.point(0, 0, 0))
    .add(at);
  const season = within(t, HOB.season, 0.05);
  if (season > 0) seasonOver(bench, at, clock);
  else bench.touch('left', grip, [-0.3, -0.7, 0.4], 0.75);
};

/** A pinch of salt from above, with the fingers rubbing it. */
function seasonOver(bench: Workbench, pan: THREE.Vector3, clock: number): void {
  const rub = new THREE.Vector3(Math.cos(clock * 2.2) * 0.04, Math.sin(clock * 15) * 0.006, 0.02);
  const hand = raised(pan.clone(), 0.27).add(rub);
  bench.touch('left', hand, [-0.15, -1, 0.1], 0.7);
}

/** Out of the pan, round in it, and beside it at the end. */
function moveSpatula({ bench, props, t, clock }: ActMoment, pan: THREE.Vector3): void {
  const { spatula } = props;
  if (!spatula) return;
  const hob = bench.piece('hob');
  if (t < HOB.spatula[0]) {
    laySpatula(bench, spatula, pan, hob.rotation);
  } else {
    laySpatula(bench, spatula, pan, hob.rotation);
    const [lying, lyingTurn] = [spatula.position.clone(), spatula.quaternion.clone()];
    // It waits over the edge while the pan is shaken.
    const waits = within(t, HOB.shake, 0.02);
    const end = stirring(clock).lerp(new THREE.Vector3(0.1, 0.1, 0.04), waits);
    end.applyAxisAngle(UP, hob.rotation).add(pan);
    bench.put(spatula, end, hob.rotation - 0.35, {
      x: 0.5,
      z: -0.12 + Math.sin(clock * 3.4) * 0.1,
    });
    const held = ramp(t, ...HOB.spatula);
    spatula.position.lerp(lying, 1 - held);
    spatula.quaternion.slerp(lyingTurn, 1 - held);
  }
  const away = ramp(t, ...HOB.putAway);
  if (away > 0) {
    const [end, endTurn] = [spatula.position.clone(), spatula.quaternion.clone()];
    laySpatulaAway(bench, spatula);
    spatula.position.lerp(end, 1 - away);
    spatula.position.y += Math.sin(away * Math.PI) * 0.05;
    spatula.quaternion.slerp(endTurn, 1 - away);
  }
  if (t < HOB.placed || t > HOB.putAway[1] + 0.005) return;
  spatula.updateMatrix();
  bench.pinch('right', new THREE.Vector3(0, 0.21, 0).applyMatrix4(spatula.matrix));
}

/** On the worktop beside the hob, once it is not needed. */
function laySpatulaAway(bench: Workbench, spatula: THREE.Object3D): void {
  const hob = bench.piece('hob');
  bench.put(spatula, hob.point(0.17, WORKTOP + 0.018, -0.05), hob.rotation, { x: QUARTER });
}

const panOff: ActShow = ({ bench, props, t }) => {
  const { pan, ring, spatula, steam } = props;
  if (!pan) return;
  if (ring) ring.visible = false;
  if (spatula) laySpatulaAway(bench, spatula);
  if (steam) steam.object.visible = false;
  const at = arc(ringSpot(bench.piece('hob')), panInHands(bench), ramp(t, 0.3, 0.95), 0.04);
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

/** Tossing with both hands, one after the other, and a last look with the hands on the worktop. */
const garnish: ActShow = ({ bench, props, t, clock, servings }) => {
  const worktop = bench.piece('worktop');
  props.dish?.show({ servings, main: 1, cut: 1, cooked: 1 });
  const dish = dishSpotOn(worktop);
  const aside = (metres: number) => worktop.point(metres, 0, 0).sub(worktop.point(0, 0, 0));
  if (t > 0.78) {
    if (t > 0.95) return;
    bench.touch('left', worktop.point(-0.2, WORKTOP + 0.012, 0.25), [0, -1, 0.1], 0.12);
    bench.touch('right', worktop.point(0.24, WORKTOP + 0.012, 0.25), [0, -1, 0.1], 0.12);
    bench.look(dish);
    return;
  }
  for (const [side, away, phase] of [
    ['right', 0.065, 0],
    ['left', -0.065, Math.PI],
  ] as const) {
    const toss = clock * 4.2 + phase;
    const lift = Math.max(0, Math.sin(toss));
    const at = raised(dish.clone(), 0.085 + lift * 0.075).add(
      aside(away * (1 - lift * 0.45) + Math.cos(clock * 1.3) * 0.02),
    );
    at.add(worktop.point(0, 0, Math.cos(toss) * 0.035).sub(worktop.point(0, 0, 0)));
    bench.touch(side, at, [0.45, -0.85, 0.1], 0.35 + lift * 0.35);
  }
};

// ---------------------------------------------------------------------------
// In the oven
// ---------------------------------------------------------------------------

/** Metres from the middle of a dish to each hand. */
const DISH_GRIP = 0.165;

const dishInHands = (bench: Workbench): THREE.Vector3 => bench.onChest(0, 1.0, 0.41);

const liftDish: ActShow = ({ bench, props, t }) => {
  if (!props.dish) return;
  const from = dishSpotOn(bench.piece('worktop'));
  const at = arc(from, dishInHands(bench), ramp(t, 0.28, 0.95), 0.04);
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
  // Down with the door, and up once it is closed.
  bench.stoop(ovenMouth(oven), ramp(t, 0.03, 0.3) * (1 - ramp(t, 0.74, 0.9)));
  const isAtDoor = workDoor(bench, oven, t, { opens: [0.1, 0.25], closes: [0.68, 0.82] });
  const at = throughMouth(bench, ramp(t, 0.36, 0.58));
  // On the left hand while the right one opens.
  const aside = ramp(t, 0, 0.06) * (1 - ramp(t, 0.24, 0.35));
  at.lerp(onLeftHand(bench), aside * 0.8);
  bench.put(props.dish.object, at, oven.rotation);
  props.dish.show({ servings, main: 1, cut: 1, cooked: props.pan ? 0.15 : 0 });
  showOvenLight(moment, t > 0.94);
  if (isAtDoor) {
    if (t < 0.5) bench.support('left', raised(at.clone(), -0.005));
  } else if (t < 0.59) bench.carry(raised(at.clone(), 0.03), DISH_GRIP);
  else if (t > 0.84 && t < 0.98) bench.pinch('right', ovenKnob(oven));
};

const watchOven: ActShow = (moment) => {
  const { bench, props, t, servings } = moment;
  const oven = bench.piece('oven');
  if (!props.dish) return;
  const inside = ovenInside(oven);
  bench.put(props.dish.object, inside, oven.rotation);
  props.dish.show({ servings, main: 1, cut: 1, cooked: ramp(t, 0, 0.95) });
  showOvenLight(moment, true);
  // Bends to look through the glass, with the hands on the knees, and again near the end.
  const looking = within(t, [0.1, 0.4], 0.08) + within(t, [0.7, 0.95], 0.08);
  bench.look(inside);
  bench.stoop(ovenMouth(oven), looking * 0.55);
  if (looking > 0.05) {
    bench.touch('left', bench.onBody(0.15, 0.62, 0.22), [0, -1, 0.1], 0.3);
    bench.touch('right', bench.onBody(-0.15, 0.62, 0.22), [0, -1, 0.1], 0.3);
  } else if (t > 0.42 && t < 0.68) {
    // One hand in the other meanwhile.
    bench.touch('left', bench.onBody(0.035, 0.97, 0.2), [-0.5, 0.2, -0.85], 0.45);
    bench.touch('right', bench.onBody(-0.035, 0.98, 0.235), [0.5, 0, -0.85], 0.4);
  }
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
  bench.stoop(ovenMouth(oven), ramp(t, 0.12, 0.34) * (1 - ramp(t, 0.84, 0.97)));
  const isAtDoor = workDoor(bench, oven, t, { opens: [0.2, 0.34], closes: [0.78, 0.92] });
  const at = throughMouth(bench, 1 - ramp(t, 0.46, 0.68));
  at.lerp(onLeftHand(bench), 0.8 * ramp(t, 0.66, 0.76) * (1 - ramp(t, 0.93, 1)));
  bench.put(props.dish.object, at, oven.rotation);
  props.dish.show({ servings, main: 1, cut: 1, cooked: 1 });
  showOvenLight(moment, t < 0.1);
  steamOver(moment, at, ramp(t, 0.3, 0.5));
  if (t < 0.11) bench.pinch('right', ovenKnob(oven));
  else if (!isAtDoor) bench.carry(raised(at.clone(), 0.03), DISH_GRIP);
  else if (t > 0.6) bench.support('left', raised(at.clone(), -0.005));
};

const putDish: ActShow = (moment) => {
  const { bench, props, t } = moment;
  if (!props.dish) return;
  const worktop = bench.piece('worktop');
  const at = arc(dishInHands(bench), dishSpotOn(worktop), ramp(t, 0.06, 0.62), 0.03);
  bench.put(props.dish.object, at, worktop.rotation);
  steamOver(moment, at, 1);
  if (t < 0.67) bench.carry(raised(at.clone(), 0.03), DISH_GRIP);
};

export const KITCHEN_ACTS = {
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
} satisfies Partial<Record<Act, ActShow>>;
