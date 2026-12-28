import { CAFE_TABLE_TOP_Y, type FixtureKind } from '@the-simsis/game-config';
import type { LeafMotion, MallSlot, PartBuilder } from '../mall/geometryKit';
import { BOARD, back, divider, drawer, shelf, sides, type Carcass } from './cabinet';
import { EVERYDAY_FIXTURE_BUILDERS, type EverydayFixtureKind } from './everydayFixtures';

/**
 * Furniture and appliances of a home (TASK-073, TASK-076). Local frame as every fixture: origin at the
 * footprint centre, +Y up, +Z the front; the back stands against a wall. Sizes are real ones.
 */
export type HomeFixtureKind = Extract<
  FixtureKind,
  | 'fridge'
  | 'shower'
  | 'toilet'
  | 'washbasin'
  | 'wardrobe'
  | 'bookshelf'
  | 'lowTable'
  | 'mediaUnit'
  | 'diningTable'
  | 'bedsideTable'
  | 'kitchenBase'
  | 'kitchenSink'
  | 'kitchenWallUnit'
  | 'ovenHob'
  | 'extractorHood'
  | 'dishwasher'
  | 'washingMachine'
  | 'microwave'
  | 'coffeeMachine'
  | 'television'
  | 'floorLamp'
  | 'tableLamp'
  | EverydayFixtureKind
>;

interface Footprint {
  readonly halfX: number;
  readonly halfZ: number;
}

export const WORKTOP = 0.9;

interface DoorRow {
  readonly from: number;
  readonly to: number;
  readonly count: number;
  readonly y: number;
  readonly height: number;
  readonly front: number;
}

/** Across, the middle of the handle of a door: on the side where two of them meet. */
function handleOf(row: DoorRow, index: number): number {
  const width = (row.to - row.from) / row.count;
  const side = index % 2 === 0 ? 1 : -1;
  return row.from + width * (index + 0.5) + side * (width / 2 - 0.06);
}

/** How far a cabinet door opens: clear of what is inside, and not into the next one. */
const DOOR_ANGLE = 1.85;

/** Each door hangs from the side away from its handle. */
function doorMotion(row: DoorRow, index: number): LeafMotion {
  const width = (row.to - row.from) / row.count;
  const isLeft = index % 2 === 0;
  return {
    id: `door-${index}`,
    hinge: [row.from + width * (index + (isLeft ? 0 : 1)), row.y, row.front - 0.01],
    motion: { axis: 'y', angle: isLeft ? -DOOR_ANGLE : DOOR_ANGLE },
    handle: [handleOf(row, index), row.y, row.front + 0.035],
  };
}

function doorHandle(builder: PartBuilder, row: DoorRow, index: number): void {
  builder.box('metal', 0.015, Math.min(0.22, row.height * 0.5), 0.025, {
    x: handleOf(row, index),
    y: row.y,
    z: row.front + 0.02,
  });
}

/** A row of doors on the front plane, each with a slim handle: a step for each one. */
function doors(
  builder: PartBuilder,
  slot: MallSlot,
  // Bare doors get their handles later.
  row: DoorRow & { readonly bare?: boolean },
): void {
  const width = (row.to - row.from) / row.count;
  for (let index = 0; index < row.count; index += 1) {
    const x = row.from + width * (index + 0.5);
    builder.step();
    builder.leaf(doorMotion(row, index), () => {
      builder.box(slot, width - 0.015, row.height, 0.02, { x, y: row.y, z: row.front }, 0.004);
      if (builder.level !== 'low' && !row.bare) doorHandle(builder, row, index);
    });
  }
}

/** The room inside an appliance: its walls are what is left of the block around it. */
interface Cavity {
  readonly halfX: number;
  readonly from: number;
  readonly to: number;
  readonly slot: MallSlot;
}

/** A block with a cavity open to the front, in the frame of the piece. */
function hollowBlock(
  builder: PartBuilder,
  block: { halfX: number; bottom: number; top: number; back: number; front: number },
  { halfX, from, to, slot }: Cavity,
): void {
  const depth = block.front - block.back;
  const z = (block.front + block.back) / 2;
  const wall = block.halfX - halfX;
  for (const side of [-1, 1]) {
    const x = side * (block.halfX - wall / 2);
    const y = (block.top + block.bottom) / 2;
    builder.box('ceramic', wall, block.top - block.bottom, depth, { x, y, z });
    builder.box(slot, 0.004, to - from, depth - 0.02, { x: side * halfX, y: (from + to) / 2, z });
  }
  for (const [low, high] of [
    [block.bottom, from],
    [to, block.top],
  ] as const) {
    builder.box('ceramic', halfX * 2, high - low, depth, { y: (low + high) / 2, z });
  }
  for (const y of [from, to]) builder.box(slot, halfX * 2, 0.004, depth - 0.02, { y, z });
  builder.box(slot, halfX * 2, to - from, 0.02, { y: (from + to) / 2, z: block.back + 0.03 });
}

/** Carcass, recessed plinth and worktop of a kitchen unit; the front is the caller's. */
function kitchenUnit(
  builder: PartBuilder,
  { halfX, halfZ }: Footprint,
  cavity: Cavity,
  worktop = true,
): number {
  const width = halfX * 2;
  builder.box('dark', width, 0.1, halfZ * 2 - 0.12, { y: 0.05, z: -0.04 });
  const block = { halfX, bottom: 0.1, top: WORKTOP - 0.04, back: -halfZ, front: halfZ - 0.06 };
  builder.hollow(
    () =>
      builder.box('ceramic', width, WORKTOP - 0.14, halfZ * 2 - 0.06, {
        y: 0.1 + (WORKTOP - 0.14) / 2,
        z: -0.03,
      }),
    () => hollowBlock(builder, block, cavity),
  );
  // Flush ends, so the worktops of a row read as one.
  if (worktop) builder.box('stone', width, 0.04, halfZ * 2, { y: WORKTOP - 0.02 });
  return halfZ - 0.04;
}

/** A horizontal bar handle on a front plane. */
function barHandle(
  builder: PartBuilder,
  at: { x?: number; y: number; z: number },
  length: number,
): void {
  const { x = 0, y, z } = at;
  builder.cylinder('chrome', 0.008, 0.008, length, { x, y, z: z + 0.035, rz: Math.PI / 2 }, 10);
  if (builder.level === 'low') return;
  for (const side of [-1, 1]) {
    builder.box('chrome', 0.012, 0.012, 0.035, {
      x: x + side * (length / 2 - 0.03),
      y,
      z: z + 0.018,
    });
  }
}

/** Round control knobs in a row, facing the front. */
function knobs(builder: PartBuilder, xs: readonly number[], y: number, z: number): void {
  if (builder.level === 'low') return;
  for (const x of xs) {
    builder.cylinder('metal', 0.017, 0.019, 0.022, { x, y, z: z + 0.011, rx: Math.PI / 2 }, 16);
    builder.box('chrome', 0.003, 0.014, 0.003, { x, y: y + 0.004, z: z + 0.023 });
  }
}

/** Five steps: the plinth and the boards of a unit without its top. The result is its front plane. */
function kitchenCarcass(builder: PartBuilder, { halfX, halfZ }: Footprint): number {
  const carcass: Carcass = {
    halfX,
    bottom: 0.1,
    top: WORKTOP - 0.04,
    back: -halfZ,
    front: halfZ - 0.06,
    slot: 'ceramic',
  };
  builder.step();
  builder.box('dark', halfX * 2, 0.1, halfZ * 2 - 0.12, { y: 0.05, z: -0.04 });
  sides(builder, carcass);
  back(builder, carcass);
  builder.step();
  shelf(builder, carcass, 0.1 + BOARD / 2);
  return halfZ - 0.04;
}

function kitchenWorktop(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  builder.step();
  builder.box('stone', halfX * 2, 0.04, halfZ * 2, { y: WORKTOP - 0.02 });
}

/** Top of the shelf in the middle of a base unit. */
export const BASE_UNIT_SHELF = 0.429;

/** Wood inside a white cabinet, so that what is in it is seen. */
function lining(
  builder: PartBuilder,
  { halfX, halfZ }: Footprint,
  levels: readonly number[],
): void {
  builder.hollow(
    () => undefined,
    () => {
      for (const y of levels) {
        builder.box('woodDark', (halfX - BOARD) * 2, 0.004, halfZ * 2 - 0.09, { y, z: -0.02 });
      }
    },
  );
}

function buildKitchenBase(builder: PartBuilder, shape: Footprint): void {
  const front = kitchenCarcass(builder, shape);
  const { halfX, halfZ } = shape;
  lining(builder, shape, [0.1 + BOARD + 0.002, BASE_UNIT_SHELF - 0.001]);
  builder.step();
  builder.box('ceramic', halfX * 2 - BOARD * 2, BOARD, halfZ * 2 - 0.14, {
    y: BASE_UNIT_SHELF - BOARD / 2,
    z: -0.03,
  });
  kitchenWorktop(builder, shape);
  // A drawer over two doors.
  const width = halfX * 2 - 0.012;
  builder.step({ fix: 'slide' });
  drawer(builder, 'wood', { y: 0.775, z: front, width, height: 0.15 }, halfZ * 2 - 0.08);
  barHandle(builder, { y: 0.775, z: front + 0.01 }, 0.28);
  doors(builder, 'wood', {
    from: -shape.halfX,
    to: shape.halfX,
    count: 2,
    y: 0.405,
    height: 0.57,
    front,
  });
}

function buildKitchenSink(builder: PartBuilder, shape: Footprint): void {
  const { halfX, halfZ } = shape;
  const front = kitchenCarcass(builder, shape);
  kitchenWorktop(builder, shape);
  // Inset steel bowl: rim, walls going down into the unit and the drain.
  const y = WORKTOP;
  builder.step({ fix: 'press' });
  builder.box('steel', 0.6, 0.008, 0.44, { y: y + 0.003, z: 0.02 }, 0.004);
  builder.box('metal', 0.5, 0.01, 0.34, { y: y + 0.004, z: 0.03 }, 0.004);
  builder.box('steel', 0.47, 0.01, 0.31, { y: y + 0.006, z: 0.03 }, 0.004);
  if (builder.level !== 'low') {
    builder.cylinder('chrome', 0.035, 0.035, 0.004, { y: y + 0.013, z: 0.03 }, 20);
    builder.dressing(() => {
      const soap = { x: 0.27, z: -halfZ + 0.09 };
      builder.cylinder('cloth4', 0.028, 0.032, 0.15, { ...soap, y: y + 0.075 }, 14);
      builder.cylinder('ceramic', 0.01, 0.01, 0.03, { ...soap, y: y + 0.165 }, 8);
    });
  }
  // Tall mixer tap: column, arc and lever.
  builder.step({ fix: 'twist' });
  const tap = -halfZ + 0.09;
  builder.cylinder('chrome', 0.022, 0.024, 0.03, { y: y + 0.015, z: tap }, 16);
  builder.cylinder('chrome', 0.012, 0.012, 0.22, { y: y + 0.13, z: tap }, 12);
  const arc = builder.level === 'low' ? 3 : 8;
  const radius = 0.075;
  for (let step = 0; step < arc; step += 1) {
    const angle = (Math.PI * (step + 0.5)) / arc;
    builder.cylinder(
      'chrome',
      0.012,
      0.012,
      (Math.PI * radius) / arc + 0.006,
      {
        y: y + 0.24 + Math.sin(angle) * radius,
        z: tap + radius - Math.cos(angle) * radius,
        rx: Math.PI / 2 - angle + Math.PI / 2,
      },
      10,
    );
  }
  builder.cylinder('chrome', 0.013, 0.013, 0.05, { y: y + 0.215, z: tap + radius * 2 }, 10);
  builder.box('chrome', 0.07, 0.01, 0.014, { x: 0.045, y: y + 0.07, z: tap, rz: 0.25 }, 0.004);
  doors(builder, 'wood', { from: -halfX, to: halfX, count: 2, y: 0.49, height: 0.74, front });
}

const WALL_UNIT_BOTTOM = 1.47;
/** Top of the lower board of a wall unit, and of the shelf in its middle. */
export const WALL_UNIT_FLOOR = WALL_UNIT_BOTTOM + BOARD;
const WALL_UNIT_SHELF = 1.79;

function buildKitchenWallUnit(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const width = halfX * 2;
  const carcass: Carcass = {
    halfX,
    bottom: WALL_UNIT_BOTTOM,
    top: 2.13,
    back: -halfZ,
    front: halfZ - 0.02,
    slot: 'ceramic',
  };
  builder.hollow(
    () => builder.box('ceramic', width, 0.66, halfZ * 2 - 0.02, { y: 1.8, z: -0.01 }),
    () => {
      sides(builder, carcass);
      back(builder, carcass);
      for (const y of [
        WALL_UNIT_BOTTOM + BOARD / 2,
        WALL_UNIT_SHELF - BOARD / 2,
        2.13 - BOARD / 2,
      ]) {
        shelf(builder, carcass, y);
      }
    },
  );
  lining(builder, { halfX, halfZ }, [WALL_UNIT_FLOOR + 0.001, WALL_UNIT_SHELF + 0.001]);
  doors(builder, 'wood', {
    from: -halfX,
    to: halfX,
    count: 2,
    y: 1.8,
    height: 0.64,
    front: halfZ - 0.01,
  });
  // Tiled splashback down to the worktop, lit from under the unit.
  builder.box('ceramic', width, 0.56, 0.012, { y: WORKTOP + 0.28, z: -halfZ + 0.006 });
  builder.box('light', width - 0.08, 0.012, 0.03, { y: 1.463, z: 0.05 });
}

/** The inside of the oven, half as wide as `halfX` says, and the height of its rack. */
const OVEN_CAVITY = { halfX: 0.25, from: 0.29, to: 0.69 } as const;
export const OVEN_RACK = 0.335;

/** The door with a window that is seen through: the same outline as the closed one. */
function ovenDoorFrame(builder: PartBuilder, width: number, front: number): void {
  const [halfWindow, low, high] = [0.21, 0.33, 0.6];
  const side = width / 2 - halfWindow;
  for (const sign of [-1, 1]) {
    const x = sign * (halfWindow + side / 2);
    builder.box('dark', side, 0.47, 0.026, { x, y: 0.49, z: front });
  }
  builder.box('dark', halfWindow * 2, low - 0.255, 0.026, { y: (low + 0.255) / 2, z: front });
  builder.box('dark', halfWindow * 2, 0.725 - high, 0.026, { y: (high + 0.725) / 2, z: front });
}

function buildOvenHob(builder: PartBuilder, shape: Footprint): void {
  const { halfX } = shape;
  const front = kitchenUnit(builder, shape, { ...OVEN_CAVITY, slot: 'dark' });
  const width = 0.6;
  // Fillers beside the 60 cm oven, a drawer below it.
  builder.box('wood', halfX * 2 - 0.012, 0.13, 0.02, { y: 0.175, z: front }, 0.004);
  for (const side of [-1, 1]) {
    builder.box('wood', halfX - width / 2 - 0.006, 0.6, 0.02, {
      x: side * (halfX + width / 2) * 0.5,
      y: 0.55,
      z: front,
    });
  }
  // Oven: steel control panel with a clock, glass door with a visible tray, bar handle.
  builder.box('steel', width - 0.006, 0.11, 0.024, { y: 0.795, z: front }, 0.004);
  builder.box('dark', 0.13, 0.05, 0.004, { y: 0.795, z: front + 0.013 });
  builder.box('neon', 0.05, 0.014, 0.002, { y: 0.795, z: front + 0.016 });
  knobs(builder, [-0.23, -0.15, 0.15, 0.23], 0.795, front + 0.012);
  builder.hollow(
    () => undefined,
    () => {
      for (const x of [-0.2, -0.12, -0.04, 0.04, 0.12, 0.2]) {
        builder.box('chrome', 0.005, 0.005, 0.48, { x, y: OVEN_RACK - 0.004, z: -0.02 });
      }
      builder.box('chrome', 0.48, 0.006, 0.006, { y: OVEN_RACK - 0.004, z: front - 0.05 });
    },
  );
  const door: LeafMotion = {
    id: 'door',
    hinge: [0, 0.258, front],
    motion: { axis: 'x', angle: 1.5 },
    handle: [0, 0.68, front + 0.05],
  };
  builder.leaf(door, () => {
    builder.hollow(
      () => {
        builder.box('dark', width - 0.006, 0.47, 0.026, { y: 0.49, z: front }, 0.006);
        builder.box('metal', 0.42, 0.26, 0.004, { y: 0.46, z: front + 0.013 }, 0.002);
      },
      () => ovenDoorFrame(builder, width - 0.006, front),
    );
    builder.box('glass', width - 0.02, 0.45, 0.004, { y: 0.49, z: front + 0.017 });
    barHandle(builder, { y: 0.68, z: front + 0.012 }, 0.46);
    if (builder.level === 'low') return;
    for (const y of [0.4, 0.5]) {
      // Seen through the glass of the closed one; the one that opens has its own rack.
      builder.hollow(
        () => builder.box('chrome', 0.38, 0.004, 0.004, { y, z: front + 0.016 }),
        () => undefined,
      );
    }
  });
  // Ceramic hob flush on the worktop, with its cooking zones.
  builder.box('dark', 0.58, 0.008, 0.5, { y: WORKTOP + 0.004 }, 0.003);
  for (const [x, z, radius] of [
    [-0.15, -0.11, 0.075],
    [0.15, -0.11, 0.095],
    [-0.15, 0.11, 0.095],
    [0.15, 0.11, 0.075],
  ] as const) {
    builder.cylinder('metal', radius, radius, 0.002, { x, y: WORKTOP + 0.009, z });
    if (builder.level !== 'low') {
      builder.cylinder('dark', radius - 0.006, radius - 0.006, 0.002, {
        x,
        y: WORKTOP + 0.0096,
        z,
      });
    }
  }
  if (builder.level !== 'low') {
    for (const x of [-0.06, -0.02, 0.02, 0.06]) {
      builder.cylinder('ceramic', 0.006, 0.006, 0.001, { x, y: WORKTOP + 0.0085, z: 0.225 }, 10);
    }
  }
}

function buildExtractorHood(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const width = halfX * 2;
  builder.box('steel', width, 0.05, halfZ * 2, { y: 1.53 }, 0.006);
  // The canopy narrows towards the flue.
  for (const [y, scale] of [
    [1.575, 0.86],
    [1.615, 0.68],
    [1.655, 0.52],
  ] as const) {
    builder.box('steel', width * scale, 0.042, halfZ * 2 * scale, {
      y,
      z: -halfZ * (1 - scale),
    });
  }
  builder.box('steel', 0.26, 0.55, 0.24, { y: 1.93, z: -halfZ + 0.12 }, 0.004);
  builder.box('metal', width - 0.08, 0.006, halfZ * 2 - 0.08, { y: 1.503 });
  builder.box('ceramic', 0.75, 0.6, 0.012, { y: WORKTOP + 0.3, z: -halfZ + 0.006 });
  if (builder.level === 'low') return;
  for (const x of [-0.18, 0.18]) {
    builder.cylinder('light', 0.03, 0.03, 0.006, { x, y: 1.5, z: 0.06 }, 16);
  }
  for (const x of [-0.05, 0, 0.05]) {
    builder.cylinder(
      'metal',
      0.007,
      0.007,
      0.004,
      { x, y: 1.53, z: halfZ + 0.001, rx: Math.PI / 2 },
      10,
    );
  }
}

/** The inside of the dishwasher, and the height of the bottom of its rack. */
const DISHWASHER_CAVITY = { halfX: 0.29, from: 0.16, to: 0.72 } as const;
export const DISHWASHER_RACK = 0.24;

function buildDishRack(builder: PartBuilder): void {
  const y = DISHWASHER_RACK;
  for (const side of [-1, 1]) {
    builder.box('chrome', 0.006, 0.09, 0.46, { x: side * 0.26, y: y + 0.04, z: -0.04 });
    builder.box('chrome', 0.52, 0.09, 0.006, { y: y + 0.04, z: side * 0.23 - 0.04 });
  }
  // The pegs that keep the plates upright.
  for (let peg = 0; peg < 9; peg += 1) {
    builder.box('chrome', 0.5, 0.004, 0.004, { y, z: -0.24 + peg * 0.05 });
    for (const x of [-0.12, 0.12]) {
      builder.box('chrome', 0.004, 0.09, 0.004, { x, y: y + 0.045, z: -0.24 + peg * 0.05 });
    }
  }
}

function buildDishwasher(builder: PartBuilder, shape: Footprint): void {
  const front = kitchenUnit(builder, shape, { ...DISHWASHER_CAVITY, slot: 'steel' });
  const width = shape.halfX * 2 - 0.012;
  builder.hollow(
    () => undefined,
    () =>
      builder.leaf(
        { id: 'rack', hinge: [0, 0, 0], motion: { slide: 0.4 }, handle: [0, 0.33, 0.19] },
        () => buildDishRack(builder),
      ),
  );
  const door: LeafMotion = {
    id: 'door',
    hinge: [0, 0.13, front],
    motion: { axis: 'x', angle: 1.52 },
    handle: [0, 0.7, front + 0.05],
  };
  builder.leaf(door, () => {
    builder.box('ceramic', width, 0.63, 0.024, { y: 0.435, z: front }, 0.006);
    builder.box('steel', width, 0.105, 0.026, { y: 0.81, z: front }, 0.006);
    barHandle(builder, { y: 0.7, z: front + 0.01 }, 0.5);
    if (builder.level === 'low') return;
    builder.box('dark', 0.11, 0.035, 0.004, { x: 0.2, y: 0.815, z: front + 0.014 });
    builder.box('neon', 0.04, 0.012, 0.002, { x: 0.2, y: 0.815, z: front + 0.017 });
    for (const x of [-0.28, -0.24, -0.2]) {
      builder.cylinder(
        'metal',
        0.008,
        0.008,
        0.006,
        { x, y: 0.815, z: front + 0.014, rx: Math.PI / 2 },
        12,
      );
    }
  });
}

function buildWashingMachine(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const width = halfX * 2;
  const depth = halfZ * 2 - 0.04;
  const front = halfZ - 0.04;
  builder.box('ceramic', width, 0.83, depth, { y: 0.435, z: -0.02 }, 0.018);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      builder.cylinder(
        'dark',
        0.022,
        0.026,
        0.02,
        { x: sx * 0.24, y: 0.01, z: sz * 0.22 - 0.02 },
        10,
      );
    }
  }
  // Porthole: chrome ring, rubber seal, dark drum behind the glass.
  const door = { y: 0.42, rx: Math.PI / 2 };
  builder.cylinder('ceramic', 0.205, 0.212, 0.02, { ...door, z: front + 0.008 }, 40);
  builder.cylinder('chrome', 0.186, 0.196, 0.026, { ...door, z: front + 0.014 }, 40);
  builder.cylinder('metal', 0.15, 0.15, 0.012, { ...door, z: front + 0.024 }, 36);
  builder.sphere('dark', 0.142, { y: 0.42, z: front + 0.02 }, [1, 1, 0.16]);
  builder.sphere('glass', 0.146, { y: 0.42, z: front + 0.022 }, [1, 1, 0.22]);
  // Control strip: detergent drawer, dial and display.
  builder.box('taupe', width - 0.03, 0.002, 0.004, { y: 0.715, z: front + 0.001 });
  builder.box('ceramic', 0.17, 0.085, 0.012, { x: -0.19, y: 0.775, z: front + 0.004 }, 0.006);
  builder.cylinder(
    'chrome',
    0.03,
    0.033,
    0.024,
    { x: 0.02, y: 0.775, z: front + 0.012, rx: Math.PI / 2 },
    24,
  );
  if (builder.level === 'low') return;
  builder.box('dark', 0.13, 0.045, 0.006, { x: 0.19, y: 0.78, z: front + 0.002 }, 0.002);
  builder.box('neon', 0.05, 0.016, 0.002, { x: 0.19, y: 0.782, z: front + 0.006 });
  builder.box('chrome', 0.016, 0.08, 0.03, { x: 0.185, y: 0.42, z: front + 0.03 }, 0.006);
  builder.box('ceramic', 0.13, 0.09, 0.004, { x: -0.2, y: 0.085, z: front + 0.001 }, 0.002);
}

function buildMicrowave(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const width = halfX * 2;
  const front = halfZ - 0.015;
  builder.box('steel', width, 0.27, halfZ * 2 - 0.03, { y: 0.15, z: -0.015 }, 0.01);
  for (const x of [-0.19, 0.19]) builder.box('dark', 0.03, 0.02, 0.28, { x, y: 0.01, z: -0.015 });
  builder.box('steel', width - 0.008, 0.262, 0.012, { y: 0.15, z: front }, 0.004);
  builder.box('dark', 0.31, 0.2, 0.006, { x: -0.06, y: 0.15, z: front + 0.008 }, 0.002);
  builder.box('glass', 0.31, 0.2, 0.003, { x: -0.06, y: 0.15, z: front + 0.013 });
  builder.box('chrome', 0.012, 0.19, 0.02, { x: 0.118, y: 0.15, z: front + 0.02 }, 0.005);
  builder.box('dark', 0.082, 0.235, 0.005, { x: 0.185, y: 0.15, z: front + 0.007 }, 0.002);
  if (builder.level === 'low') return;
  builder.box('neon', 0.05, 0.018, 0.002, { x: 0.185, y: 0.235, z: front + 0.011 });
  for (let row = 0; row < 4; row += 1) {
    for (const column of [-1, 0, 1]) {
      builder.box('taupe', 0.014, 0.01, 0.002, {
        x: 0.185 + column * 0.02,
        y: 0.19 - row * 0.022,
        z: front + 0.011,
      });
    }
  }
}

function buildCoffeeMachine(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const width = halfX * 2;
  builder.box('dark', width, 0.035, halfZ * 2 - 0.02, { y: 0.0175 }, 0.008);
  builder.box('steel', width, 0.3, 0.17, { y: 0.17, z: -halfZ + 0.1 }, 0.014);
  builder.box('steel', width, 0.09, halfZ * 2 - 0.06, { y: 0.275, z: -0.02 }, 0.014);
  builder.box('chrome', width - 0.03, 0.006, 0.13, { y: 0.04, z: 0.08 });
  builder.cylinder('chrome', 0.018, 0.022, 0.04, { y: 0.212, z: 0.07 }, 16);
  builder.box('chrome', width - 0.02, 0.006, 0.18, { y: 0.323, z: -0.05 }, 0.002);
  if (builder.level === 'low') return;
  builder.cylinder('ceramic', 0.034, 0.026, 0.055, { y: 0.071, z: 0.08 }, 18);
  builder.cylinder('woodDark', 0.03, 0.03, 0.002, { y: 0.095, z: 0.08 }, 16);
  for (const x of [-0.04, 0, 0.04]) {
    builder.cylinder('chrome', 0.01, 0.01, 0.006, { x, y: 0.28, z: 0.142, rx: Math.PI / 2 }, 14);
  }
  for (const x of [-0.045, 0.045]) {
    builder.cylinder('ceramic', 0.032, 0.024, 0.05, { x, y: 0.351, z: -0.06 }, 16);
  }
}

/** The part of the fridge over the freezer, and its three glass shelves. */
const FRIDGE_CAVITY = { from: 0.7, to: 1.78 } as const;
export const FRIDGE_SHELVES = [0.72, 1.04, 1.36] as const;

/** Lit, with glass shelves and what is always in a fridge. */
function buildFridgeInside(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const inner = halfX - 0.045;
  const block = {
    halfX: halfX - 0.005,
    bottom: 0.04,
    top: 1.84,
    back: -halfZ + 0.01,
    front: halfZ - 0.08,
  };
  hollowBlock(builder, block, { halfX: inner, ...FRIDGE_CAVITY, slot: 'ceramic' });
  builder.box('light', inner * 1.4, 0.008, 0.05, { y: FRIDGE_CAVITY.to - 0.008, z: 0.05 });
  for (const y of FRIDGE_SHELVES.slice(1)) {
    builder.box('glass', inner * 2, 0.008, halfZ * 2 - 0.18, { y: y - 0.004, z: -0.03 });
    builder.box('chrome', inner * 2, 0.01, 0.008, { y: y - 0.004, z: halfZ - 0.12 });
  }
  // A drawer of vegetables, jars and a bottle, at the back.
  builder.box('glass', inner * 1.9, 0.16, 0.02, { y: 0.8, z: halfZ - 0.13 });
  builder.sphere('leaf', 0.06, { x: -0.14, y: 0.78, z: -0.02 });
  builder.sphere('red', 0.045, { x: 0.02, y: 0.765, z: 0 });
  builder.sphere('flowerB', 0.045, { x: 0.13, y: 0.765, z: -0.03 });
  const jars: readonly (readonly [MallSlot, number, number, number])[] = [
    ['red', -0.2, 1.36, 0.1],
    ['flowerB', -0.11, 1.36, 0.08],
    ['cloth4', 0.2, 1.36, 0.13],
    ['ceramic', 0.2, 1.04, 0.18],
  ];
  for (const [slot, x, y, height] of jars) {
    builder.cylinder(slot, 0.034, 0.034, height, { x, y: y + height / 2, z: -0.16 }, 14);
    builder.cylinder('metal', 0.035, 0.035, 0.014, { x, y: y + height + 0.007, z: -0.16 }, 14);
  }
}

function buildFridge(builder: PartBuilder, shape: Footprint): void {
  const { halfX, halfZ } = shape;
  const width = halfX * 2;
  const depth = halfZ * 2 - 0.09;
  builder.hollow(
    () => builder.box('ceramic', width - 0.01, 1.8, depth, { y: 0.94, z: -0.035 }, 0.012),
    () => buildFridgeInside(builder, shape),
  );
  builder.box('dark', width - 0.05, 0.05, depth - 0.04, { y: 0.025, z: -0.035 });
  // Two thick doors, freezer below, with a dark gasket line round them.
  const front = halfZ - 0.045;
  builder.hollow(
    () => builder.box('dark', width - 0.03, 1.77, 0.012, { y: 0.94, z: front - 0.03 }),
    () => builder.box('dark', width - 0.03, 0.62, 0.012, { y: 0.35, z: front - 0.03 }),
  );
  const x = halfX - 0.06;
  const panel = (y: number, height: number, grip: readonly [number, number]): void => {
    builder.box('ceramic', width - 0.012, height, 0.045, { y, z: front }, 0.012);
    const [gripY, gripHeight] = grip;
    builder.box('chrome', 0.02, gripHeight, 0.014, { x, y: gripY, z: front + 0.05 }, 0.006);
    if (builder.level === 'low') return;
    for (const end of [-1, 1]) {
      builder.box('chrome', 0.014, 0.014, 0.03, {
        x,
        y: gripY + end * (gripHeight / 2 - 0.03),
        z: front + 0.034,
      });
    }
  };
  panel(0.345, 0.6, [0.5, 0.2]);
  const door: LeafMotion = {
    id: 'door',
    hinge: [-halfX + 0.01, 1.245, front],
    motion: { axis: 'y', angle: -1.8 },
    handle: [x, 1.02, front + 0.055],
  };
  builder.leaf(door, () => {
    panel(1.245, 1.18, [0.98, 0.42]);
    if (builder.level === 'low') return;
    builder.box('dark', 0.1, 0.05, 0.003, { x: -halfX + 0.14, y: 1.62, z: front + 0.024 }, 0.001);
    builder.box('neon', 0.05, 0.016, 0.002, { x: -halfX + 0.14, y: 1.622, z: front + 0.027 });
    // Racks on the inside, with bottles.
    builder.hollow(
      () => undefined,
      () => {
        for (const y of [0.76, 1.2]) {
          builder.box('glass', width - 0.12, 0.07, 0.008, { y: y + 0.035, z: front - 0.1 });
          builder.box('ceramic', width - 0.12, 0.01, 0.08, { y, z: front - 0.06 });
        }
        builder.cylinder('leafLight', 0.032, 0.032, 0.22, { x: -0.1, y: 0.88, z: front - 0.06 });
        builder.cylinder('ceramic', 0.036, 0.036, 0.2, { x: 0.02, y: 0.87, z: front - 0.06 });
        builder.cylinder('red', 0.026, 0.026, 0.15, { x: 0.06, y: 1.28, z: front - 0.06 });
      },
    );
  });
}

function buildShower(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  builder.box('ceramic', halfX * 2, 0.08, halfZ * 2, { y: 0.04 }, 0.02);
  builder.cylinder('chrome', 0.05, 0.05, 0.006, { y: 0.084 });
  // Glass on the two open sides, low enough to see the shower behind it.
  builder.box('glass', 0.012, 1.8, halfZ * 2 - 0.04, { x: halfX - 0.02, y: 0.98 });
  builder.box('glass', halfX * 0.9, 1.8, 0.012, { x: -halfX * 0.5, y: 0.98, z: halfZ - 0.02 });
  builder.box('chrome', 0.025, 0.025, halfZ * 2, { x: halfX - 0.02, y: 1.89 });
  builder.box('chrome', halfX * 2, 0.025, 0.025, { y: 1.89, z: halfZ - 0.02 });
  builder.cylinder('chrome', 0.012, 0.012, 1.1, { y: 1.5, z: -halfZ + 0.05 }, 8);
  builder.box('chrome', 0.02, 0.02, 0.26, { y: 2.04, z: -halfZ + 0.17 });
  builder.cylinder('chrome', 0.1, 0.1, 0.02, { y: 2.02, z: -halfZ + 0.3 });
  builder.box('chrome', 0.2, 0.05, 0.05, { y: 1.1, z: -halfZ + 0.06 }, 0.01);
}

function buildToilet(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const width = halfX * 2;
  builder.box('ceramic', width - 0.06, 0.4, 0.17, { y: 0.6, z: -halfZ + 0.095 }, 0.03);
  builder.box('ceramic', width - 0.16, 0.38, 0.34, { y: 0.19, z: -0.06 }, 0.06);
  builder.cylinder('ceramic', width / 2 - 0.03, width / 2 - 0.1, 0.16, { y: 0.32, z: 0.1 });
  builder.cylinder('ceramic', width / 2 - 0.02, width / 2 - 0.02, 0.03, { y: 0.415, z: 0.1 });
  builder.cylinder('chrome', 0.025, 0.025, 0.012, { y: 0.806, z: -halfZ + 0.095 });
  if (builder.level === 'low') return;
  builder.cylinder(
    'ceramic',
    0.05,
    0.05,
    0.1,
    { x: halfX + 0.08, y: 0.66, z: -halfZ + 0.07, rz: Math.PI / 2 },
    14,
  );
}

function buildWashbasin(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const width = halfX * 2;
  builder.box('wood', width - 0.04, 0.46, halfZ * 2 - 0.06, { y: 0.56, z: -0.03 }, 0.01);
  doors(builder, 'wood', {
    from: -halfX + 0.02,
    to: halfX - 0.02,
    count: 2,
    y: 0.56,
    height: 0.44,
    front: halfZ - 0.05,
  });
  builder.box('ceramic', width, 0.09, halfZ * 2, { y: 0.835 }, 0.025);
  builder.box('taupe', width * 0.6, 0.012, halfZ * 1.05, { y: 0.878, z: 0.03 }, 0.005);
  builder.cylinder('chrome', 0.014, 0.018, 0.15, { y: 0.95, z: -halfZ + 0.07 }, 10);
  builder.box('chrome', 0.022, 0.02, 0.12, { y: 1.02, z: -halfZ + 0.12 });
  // Mirror with a light over it.
  builder.box('metal', width - 0.1, 0.74, 0.02, { y: 1.55, z: -halfZ + 0.012 }, 0.006);
  // Pale panel under glass: chrome would mirror the dark side of the environment.
  builder.box('ceramic', width - 0.14, 0.7, 0.012, { y: 1.55, z: -halfZ + 0.024 });
  builder.box('glass', width - 0.14, 0.7, 0.006, { y: 1.55, z: -halfZ + 0.034 });
  builder.box('light', width - 0.3, 0.035, 0.05, { y: 1.98, z: -halfZ + 0.04 });
  if (builder.level === 'low') return;
  builder.cylinder('cloth3', 0.03, 0.03, 0.1, { x: halfX - 0.09, y: 0.93, z: -0.12 }, 12);
  builder.box('cloth2', 0.012, 0.05, 0.008, { x: halfX - 0.09, y: 1.0, z: -0.12, rz: 0.2 });
}

/** What is seen when a wardrobe is opened: clothes on the rail and folded on the shelves. */
function wardrobeClothes(builder: PartBuilder, right: number, end: number): void {
  const colours: readonly MallSlot[] = ['cloth1', 'taupe', 'cloth2', 'cloth4', 'dark', 'cloth3'];
  const count = builder.level === 'low' ? 4 : 9;
  for (let index = 0; index < count; index += 1) {
    const x = right + ((end - right) * (index + 0.7)) / (count + 0.4);
    const long = 0.62 + (index % 3) * 0.12;
    const slot = colours[index % colours.length]!;
    builder.box(slot, 0.03, long, 0.36, { x, y: 1.64 - long / 2, z: -0.02 }, 0.012);
    builder.box('chrome', 0.004, 0.05, 0.004, { x, y: 1.665, z: -0.02 });
  }
  for (const [shelfIndex, y] of [0.5, 0.88, 1.26].entries()) {
    for (const [pile, x] of [-0.42, -0.17].entries()) {
      for (let fold = 0; fold < 3; fold += 1) {
        const slot = colours[(shelfIndex * 2 + pile + fold) % colours.length]!;
        const at = { x, y: y + BOARD / 2 + 0.03 + fold * 0.055, z: 0.02 };
        builder.box(slot, 0.21, 0.05, 0.32, at, 0.018);
      }
    }
  }
}

/** Boards inside a wardrobe: shelves on the left, and a rail over two drawers on the right. */
function wardrobeInside(builder: PartBuilder, carcass: Carcass): void {
  const { halfX, bottom, top, front } = carcass;
  const [right, end] = [BOARD / 2, halfX - BOARD];
  builder.hollow(
    () => undefined,
    () => wardrobeClothes(builder, right, end),
  );
  builder.step();
  builder.inside(() => divider(builder, carcass, 0, bottom, top - BOARD));
  for (const y of [0.5, 0.88, 1.26, 1.64]) {
    builder.step();
    builder.inside(() => shelf(builder, carcass, y, { to: -BOARD / 2, inset: 0.03 }));
  }
  builder.step();
  builder.inside(() => shelf(builder, carcass, 1.76, { from: right, inset: 0.03 }));
  builder.step();
  builder.inside(() =>
    builder.cylinder('chrome', 0.012, 0.012, end - right, {
      x: (right + end) / 2,
      y: 1.68,
      z: -0.02,
      rz: Math.PI / 2,
    }),
  );
  for (const y of [0.22, 0.45]) {
    builder.step({ fix: 'slide' });
    builder.inside(() =>
      drawer(
        builder,
        'wood',
        { x: (right + end) / 2, y, z: front - 0.06, width: end - right - 0.01, height: 0.2 },
        0.42,
      ),
    );
  }
}

function buildWardrobe(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const height = 2.1;
  const carcass: Carcass = {
    halfX,
    bottom: 0.07,
    top: height,
    back: -halfZ,
    front: halfZ - 0.03,
    slot: 'wood',
  };
  builder.step();
  builder.box('woodDark', halfX * 2 - 0.06, 0.07, halfZ * 2 - 0.06, { y: 0.035 });
  builder.step();
  shelf(builder, carcass, 0.07 + BOARD / 2);
  sides(builder, carcass);
  back(builder, carcass, { to: 1.1 });
  back(builder, carcass, { from: 1.1 });
  wardrobeInside(builder, carcass);
  builder.step();
  shelf(builder, carcass, height - BOARD / 2);
  const row = {
    from: -halfX + 0.02,
    to: halfX - 0.02,
    count: 2,
    y: 1.12,
    height: height - 0.2,
    front: halfZ - 0.02,
  };
  doors(builder, 'ceramic', { ...row, bare: true });
  for (const index of [0, 1]) {
    builder.step();
    builder.leaf(doorMotion(row, index), () => doorHandle(builder, row, index));
  }
  if (builder.level === 'low') return;
  builder.dressing(() =>
    builder.box('cloth3', 0.5, 0.24, 0.36, { x: -0.18, y: height + 0.12 }, 0.03),
  );
}

function buildBedsideTable(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const width = halfX * 2;
  const carcass: Carcass = {
    halfX,
    bottom: 0.13,
    top: 0.47,
    back: -halfZ,
    front: halfZ - 0.03,
    slot: 'wood',
  };
  // The body comes glued; it waits upside down for its legs.
  builder.step();
  const depth = carcass.front - carcass.back;
  const z = (carcass.front + carcass.back) / 2;
  for (const side of [-1, 1]) {
    const x = side * (halfX - BOARD / 2);
    builder.box('wood', BOARD, 0.34, depth, { x, y: 0.3, z }, 0.006);
  }
  builder.box('wood', width - BOARD * 2, 0.34, BOARD, { y: 0.3, z: carcass.back + BOARD / 2 });
  shelf(builder, carcass, 0.13 + BOARD / 2);
  for (const side of [-1, 1]) {
    builder.step({ fix: 'twist' });
    for (const front of [-1, 1]) {
      builder.cylinder('woodDark', 0.016, 0.011, 0.14, {
        x: side * (halfX - 0.04),
        y: 0.07,
        z: front * (halfZ - 0.05),
      });
    }
  }
  builder.step({ turnsOver: true });
  builder.step();
  builder.box('wood', width + 0.01, 0.025, halfZ * 2, { y: 0.4875 }, 0.008);
  const fronts = [0.225, 0.385];
  for (const y of fronts) {
    builder.step({ fix: 'slide' });
    const front = { y, z: halfZ - 0.028, width: width - 0.05, height: 0.145 };
    drawer(builder, 'ceramic', front, halfZ * 2 - 0.04);
  }
  builder.step({ fix: 'twist' });
  for (const y of fronts) builder.sphere('brass', 0.013, { y, z: halfZ - 0.01 });
}

function buildMediaUnit(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const height = 0.46;
  const carcass: Carcass = {
    halfX,
    bottom: 0.08,
    top: height - BOARD,
    back: -halfZ,
    front: halfZ - 0.03,
    slot: 'wood',
  };
  builder.step();
  builder.box('woodDark', halfX * 2 - 0.1, 0.08, halfZ * 2 - 0.08, { y: 0.04 });
  shelf(builder, carcass, 0.08 + BOARD / 2);
  sides(builder, carcass);
  back(builder, carcass);
  builder.step();
  builder.inside(() => divider(builder, carcass, 0));
  builder.step();
  builder.box('wood', halfX * 2, BOARD, halfZ * 2 - 0.03, { y: height - BOARD / 2, z: -0.015 });
  doors(builder, 'ceramic', {
    from: -halfX + 0.02,
    to: halfX - 0.02,
    count: 4,
    y: 0.27,
    height: height - 0.14,
    front: halfZ - 0.02,
  });
}

function buildTelevision(builder: PartBuilder, { halfX }: Footprint): void {
  // A 50-inch screen on two slim feet.
  const width = halfX * 2;
  const centre = 0.075 + 0.325;
  builder.box('dark', width, 0.65, 0.022, { y: centre, z: 0.005 }, 0.006);
  builder.box('metal', width * 0.6, 0.36, 0.03, { y: centre - 0.05, z: -0.018 }, 0.01);
  builder.box('metal', width, 0.012, 0.026, { y: 0.077, z: 0.005 }, 0.003);
  builder.box('glass', width - 0.016, 0.63, 0.003, { y: centre + 0.004, z: 0.0185 });
  for (const side of [-1, 1]) {
    builder.box('metal', 0.02, 0.075, 0.02, { x: side * halfX * 0.72, y: 0.0425, z: 0.0 });
    builder.box('metal', 0.02, 0.01, 0.19, { x: side * halfX * 0.72, y: 0.005 }, 0.003);
  }
  if (builder.level !== 'low') {
    builder.box('red', 0.006, 0.003, 0.002, { x: halfX - 0.05, y: 0.078, z: 0.0195 });
  }
}

/** Four tapered legs under a top with softened edges; any size. It is built upside down. */
function buildDiningTable(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const top = CAFE_TABLE_TOP_Y;
  const inset = 0.07;
  builder.step();
  builder.box('wood', halfX * 2, 0.035, halfZ * 2, { y: top - 0.0175 }, 0.012);
  for (const side of [-1, 1]) {
    // A long rail comes with a short one.
    builder.step();
    builder.box('woodDark', (halfX - inset) * 2, 0.07, 0.022, {
      y: top - 0.07,
      z: side * (halfZ - inset),
    });
    builder.box('woodDark', 0.022, 0.07, (halfZ - inset) * 2, {
      x: side * (halfX - inset),
      y: top - 0.07,
    });
  }
  for (const side of [-1, 1]) {
    for (const front of [-1, 1]) {
      builder.step({ fix: 'twist' });
      builder.cylinder('woodDark', 0.032, 0.02, top - 0.035, {
        x: side * (halfX - inset),
        y: (top - 0.035) / 2,
        z: front * (halfZ - inset),
      });
    }
  }
  builder.step({ turnsOver: true });
}

/** Built upside down, from the top to the shelf. */
function buildLowTable(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const [x, z] = [halfX - 0.05, halfZ - 0.05];
  builder.step();
  builder.box('wood', halfX * 2, 0.04, halfZ * 2, { y: 0.4 }, 0.014);
  builder.step();
  for (const side of [-1, 1]) {
    builder.box('metal', x * 2 - 0.03, 0.02, 0.02, { y: 0.37, z: side * z });
    builder.box('metal', 0.02, 0.02, z * 2 - 0.03, { x: side * x, y: 0.37 });
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      builder.step();
      builder.box('metal', 0.03, 0.38, 0.03, { x: sx * x, y: 0.19, z: sz * z });
    }
  }
  builder.step();
  builder.box('woodDark', halfX * 2 - 0.16, 0.022, halfZ * 2 - 0.12, { y: 0.15 }, 0.008);
  builder.step({ turnsOver: true });
  if (builder.level === 'low') return;
  // Magazines on the shelf: the top is free for what the player puts there.
  builder.dressing(() => {
    builder.box('cloth1', 0.26, 0.02, 0.19, { x: -0.12, y: 0.171, ry: 0.15 }, 0.003);
    builder.box('cloth3', 0.25, 0.018, 0.18, { x: -0.12, y: 0.19, ry: 0.32 }, 0.003);
  });
}

function buildFloorLamp(builder: PartBuilder, { halfX }: Footprint): void {
  builder.cylinder('metal', 0.14, 0.15, 0.022, { y: 0.011 }, 32);
  builder.cylinder('brass', 0.011, 0.011, 1.3, { y: 0.67 }, 12);
  builder.cylinder('brass', 0.022, 0.022, 0.05, { y: 1.3 }, 16);
  // Linen shade: brighter inside, where the bulb is.
  builder.cylinder('light', halfX * 0.72, halfX * 0.98, 0.25, { y: 1.45 }, 32);
  builder.cylinder('brass', halfX * 0.725, halfX * 0.725, 0.008, { y: 1.577 }, 32);
  builder.cylinder('brass', halfX * 0.985, halfX * 0.985, 0.008, { y: 1.323 }, 32);
}

function buildTableLamp(builder: PartBuilder, { halfX }: Footprint): void {
  builder.sphere('ceramic', 0.055, { y: 0.075 }, [1, 1.25, 1]);
  builder.cylinder('brass', 0.045, 0.05, 0.012, { y: 0.006 }, 24);
  builder.cylinder('brass', 0.009, 0.009, 0.08, { y: 0.175 }, 10);
  builder.cylinder('light', halfX * 0.68, halfX * 0.98, 0.15, { y: 0.275 }, 28);
}

const BOOK_SLOTS: readonly MallSlot[] = ['cloth1', 'cloth2', 'cloth3', 'cloth4', 'dark', 'taupe'];

function buildBookshelf(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const height = 1.9;
  const board = 0.03;
  const depth = halfZ * 2 - 0.02;
  const shelves = 5;
  const gap = (height - 0.06) / shelves;
  const level = (index: number) => {
    builder.step();
    builder.box('wood', halfX * 2 - board * 2, board, depth, { y: 0.04 + index * gap });
  };
  level(0);
  for (const side of [-1, 1]) {
    builder.step();
    builder.box('wood', board, height, depth, { x: side * (halfX - board / 2), y: height / 2 });
  }
  for (const half of [0, 1]) {
    builder.step();
    builder.box('woodDark', halfX * 2 - board * 2, height / 2, 0.015, {
      y: height * (0.25 + half / 2),
      z: -halfZ + 0.02,
    });
  }
  for (let index = 1; index <= shelves; index += 1) level(index);
  if (builder.level === 'low') return;
  builder.dressing(() => buildBooks(builder, { halfX, board, shelves, gap }));
}

/** Rows of books with a gap or an ornament, the same ones on every load. */
function buildBooks(
  builder: PartBuilder,
  { halfX, board, shelves, gap }: { halfX: number; board: number; shelves: number; gap: number },
): void {
  const inner = halfX * 2 - board * 2 - 0.06;
  for (let shelf = 0; shelf < shelves; shelf += 1) {
    const base = 0.04 + shelf * gap + board / 2;
    let x = -inner / 2;
    for (let book = 0; x < inner / 2 - 0.06; book += 1) {
      const seed = (shelf * 7 + book * 13) % 11;
      if (seed === 3) {
        builder.sphere('ceramic', 0.055, { x: x + 0.07, y: base + 0.055, z: 0.02 });
        x += 0.18;
        continue;
      }
      const thickness = 0.026 + (seed % 4) * 0.008;
      const tall = 0.19 + (seed % 5) * 0.018;
      builder.box(BOOK_SLOTS[(shelf + book) % BOOK_SLOTS.length]!, thickness, tall, 0.15, {
        x: x + thickness / 2,
        y: base + tall / 2,
        z: -0.01,
      });
      x += thickness + 0.004;
    }
  }
}

export const HOME_FIXTURE_BUILDERS: Record<
  HomeFixtureKind,
  (builder: PartBuilder, shape: Footprint) => void
> = {
  fridge: buildFridge,
  shower: buildShower,
  toilet: buildToilet,
  washbasin: buildWashbasin,
  wardrobe: buildWardrobe,
  bookshelf: buildBookshelf,
  lowTable: buildLowTable,
  mediaUnit: buildMediaUnit,
  diningTable: buildDiningTable,
  bedsideTable: buildBedsideTable,
  kitchenBase: buildKitchenBase,
  kitchenSink: buildKitchenSink,
  kitchenWallUnit: buildKitchenWallUnit,
  ovenHob: buildOvenHob,
  extractorHood: buildExtractorHood,
  dishwasher: buildDishwasher,
  washingMachine: buildWashingMachine,
  microwave: buildMicrowave,
  coffeeMachine: buildCoffeeMachine,
  television: buildTelevision,
  floorLamp: buildFloorLamp,
  tableLamp: buildTableLamp,
  ...EVERYDAY_FIXTURE_BUILDERS,
};
