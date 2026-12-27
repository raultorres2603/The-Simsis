import type { FixtureKind } from '@the-simsis/game-config';
import type { MallSlot, PartBuilder } from '../mall/geometryKit';
import { BOARD, back, drawer, shelf, sides, type Carcass } from './cabinet';

/**
 * Everyday pieces of a flat (TASK-084), in the frame of every fixture: origin at the centre of the
 * footprint, +Y up and +Z the front. The ones that come in parts add each step in the order they are put
 * together.
 */
export type EverydayFixtureKind = Extract<
  FixtureKind,
  | 'cubeShelf'
  | 'desk'
  | 'dresser'
  | 'wasteBin'
  | 'toaster'
  | 'bathroomCabinet'
  | 'laundryBasket'
  | 'shoeCabinet'
  | 'coatRack'
  | 'floorMirror'
  | 'wallShelf'
  | 'abstractPicture'
  | 'botanicalPicture'
>;

interface Footprint {
  readonly halfX: number;
  readonly halfZ: number;
}

/** A small round knob on a front. */
function knob(builder: PartBuilder, slot: MallSlot, x: number, y: number, z: number): void {
  if (builder.level === 'low') return;
  builder.cylinder(slot, 0.012, 0.009, 0.02, { x, y, z: z + 0.018, rx: Math.PI / 2 }, 14);
}

// ---------------------------------------------------------------------------
// In parts
// ---------------------------------------------------------------------------

/** Four cubes: two open, one with a fabric box and one with a door. */
function buildCubeShelf(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const height = 0.79;
  const thick = 0.038;
  const inner = halfX * 2 - thick * 2;
  const depth = halfZ * 2;
  const middle = height / 2;
  const cube = (height - thick * 3) / 2;
  const [low, high] = [thick + cube / 2, height - thick - cube / 2];
  const upright = (y: number) =>
    builder.box('ceramic', 0.016, cube, depth - 0.02, { y, z: -0.004 });

  builder.step();
  builder.box('ceramic', inner, thick, depth, { y: thick / 2 }, 0.004);
  for (const side of [-1, 1]) {
    builder.step();
    const x = side * (halfX - thick / 2);
    builder.box('ceramic', thick, height, depth, { x, y: middle }, 0.004);
  }
  builder.step();
  builder.box('taupe', inner, height - thick * 2, 0.006, { y: middle, z: -halfZ + 0.006 });
  builder.step();
  upright(low);
  builder.step();
  builder.box('ceramic', inner, thick * 0.6, depth - 0.01, { y: middle });
  builder.step();
  upright(high);
  builder.step();
  builder.box('ceramic', inner, thick, depth, { y: height - thick / 2 }, 0.004);
  const [x, wide] = [inner / 4 + 0.004, inner / 2 - 0.024];
  builder.step({ fix: 'slide' });
  builder.box('cloth2', wide, cube - 0.02, depth - 0.05, { x: -x, y: low - 0.006 }, 0.012);
  if (builder.level !== 'low') {
    builder.box('dark', 0.08, 0.022, 0.004, { x: -x, y: low + 0.08, z: halfZ - 0.024 });
  }
  builder.step();
  builder.box('wood', wide + 0.008, cube - 0.008, 0.016, { x, y: high, z: halfZ - 0.012 }, 0.003);
  knob(builder, 'brass', x - wide / 2 + 0.03, high, halfZ - 0.012);
}

/** A top on four square legs with a drawer. It is built upside down. */
function buildDesk(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const height = 0.75;
  const [x, z] = [halfX - 0.04, halfZ - 0.04];
  const under = height - 0.03;
  builder.step();
  builder.box('wood', halfX * 2, 0.03, halfZ * 2, { y: height - 0.015 }, 0.008);
  builder.step();
  for (const side of [-1, 1]) {
    builder.box('metal', 0.025, 0.04, z * 2 - 0.035, { x: side * x, y: under - 0.02 });
  }
  builder.box('metal', x * 2, 0.04, 0.02, { y: under - 0.02, z: -z });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      builder.step();
      builder.box('metal', 0.035, under, 0.035, { x: sx * x, y: under / 2, z: sz * z }, 0.004);
    }
  }
  builder.step({ turnsOver: true });
  builder.step({ fix: 'slide' });
  const front = { x: 0.3, y: under - 0.055, z: halfZ - 0.03, width: 0.46, height: 0.095 };
  drawer(builder, 'ceramic', front, halfZ * 2 - 0.12);
  if (builder.level === 'low') return;
  builder.box('metal', 0.14, 0.012, 0.018, { x: 0.3, y: under - 0.055, z: halfZ - 0.012 });
}

/** Two small drawers over two wide ones. */
function buildDresser(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const height = 0.82;
  const carcass: Carcass = {
    halfX,
    bottom: 0.08,
    top: height - 0.022,
    back: -halfZ,
    front: halfZ - 0.02,
    slot: 'wood',
  };
  builder.step();
  builder.box('woodDark', halfX * 2 - 0.08, 0.08, halfZ * 2 - 0.08, { y: 0.04, z: -0.01 });
  shelf(builder, carcass, 0.08 + BOARD / 2);
  sides(builder, carcass);
  back(builder, carcass);
  builder.step();
  builder.inside(() => shelf(builder, carcass, 0.57, { inset: 0.02 }));
  builder.step();
  builder.box('wood', halfX * 2 + 0.01, 0.022, halfZ * 2, { y: height - 0.011 }, 0.006);
  const half = halfX - 0.012;
  const z = halfZ - 0.012;
  const fronts = [
    { x: 0, y: 0.21, width: half * 2, height: 0.23 },
    { x: 0, y: 0.45, width: half * 2, height: 0.23 },
    { x: -half / 2 - 0.002, y: 0.68, width: half - 0.006, height: 0.215 },
    { x: half / 2 + 0.002, y: 0.68, width: half - 0.006, height: 0.215 },
  ];
  for (const front of fronts) {
    builder.step({ fix: 'slide' });
    drawer(builder, 'ceramic', { ...front, z }, halfZ * 2 - 0.05);
    const spread = front.width > half ? [-0.24, 0.24] : [0];
    for (const dx of spread) knob(builder, 'woodDark', front.x + dx, front.y, z);
  }
}

/** Tall and narrow: a door, an open shelf and another door. */
function buildBathroomCabinet(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const height = 1.8;
  const carcass: Carcass = {
    halfX,
    bottom: 0.06,
    top: height,
    back: -halfZ,
    front: halfZ - 0.018,
    slot: 'ceramic',
  };
  builder.step();
  builder.box('metal', halfX * 2 - 0.05, 0.06, halfZ * 2 - 0.07, { y: 0.03 });
  shelf(builder, carcass, 0.06 + BOARD / 2);
  sides(builder, carcass);
  back(builder, carcass);
  // The two of the open part, and one behind the upper door.
  const [lower, upper] = [0.86, 1.16];
  for (const y of [lower, upper]) {
    builder.step();
    shelf(builder, carcass, y);
  }
  builder.step();
  builder.inside(() => shelf(builder, carcass, 1.48, { inset: 0.02 }));
  builder.step();
  shelf(builder, carcass, height - BOARD / 2);
  for (const [from, to] of [
    [0.07, lower],
    [upper, height - 0.006],
  ] as const) {
    builder.step();
    builder.box(
      'ceramic',
      halfX * 2 - 0.006,
      to - from,
      0.016,
      { y: (from + to) / 2, z: halfZ - 0.009 },
      0.004,
    );
    if (builder.level === 'low') continue;
    const y = from === upper ? from + 0.14 : to - 0.14;
    builder.box('chrome', 0.01, 0.12, 0.018, { x: halfX - 0.045, y, z: halfZ + 0.006 });
  }
  if (builder.level === 'low') return;
  builder.dressing(() => {
    const top = lower + BOARD / 2;
    builder.box('cloth2', 0.2, 0.05, 0.2, { x: -0.04, y: top + 0.025 }, 0.02);
    builder.box('ceramic', 0.2, 0.05, 0.2, { x: -0.04, y: top + 0.075 }, 0.02);
    builder.cylinder('cloth4', 0.024, 0.024, 0.13, { x: 0.12, y: top + 0.065, z: 0.03 }, 14);
  });
}

/** Three flaps that tip out, for the hall. */
function buildShoeCabinet(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const height = 1.15;
  const carcass: Carcass = {
    halfX,
    bottom: 0.05,
    top: height - 0.022,
    back: -halfZ,
    front: halfZ - 0.018,
    slot: 'wood',
  };
  builder.step();
  builder.box('woodDark', halfX * 2 - 0.05, 0.05, halfZ * 2 - 0.06, { y: 0.025 });
  shelf(builder, carcass, 0.05 + BOARD / 2);
  sides(builder, carcass);
  back(builder, carcass);
  const flap = (height - 0.022 - 0.06) / 3;
  for (const index of [1, 2]) {
    builder.step();
    builder.inside(() => shelf(builder, carcass, 0.06 + flap * index, { inset: 0.02 }));
  }
  builder.step();
  builder.box('wood', halfX * 2 + 0.008, 0.022, halfZ * 2, { y: height - 0.011 }, 0.005);
  for (const index of [0, 1, 2]) {
    const y = 0.06 + flap * (index + 0.5);
    builder.step();
    builder.box('ceramic', halfX * 2 - 0.008, flap - 0.008, 0.016, { y, z: halfZ - 0.009 }, 0.004);
    if (builder.level === 'low') continue;
    builder.box('dark', 0.12, 0.016, 0.004, { y: y + flap / 2 - 0.045, z: halfZ });
  }
}

/** Two arms of hooks across each other, slightly up. */
function hooks(builder: PartBuilder, y: number, turn: number): void {
  builder.box('woodDark', 0.42, 0.022, 0.022, { y, ry: turn }, 0.008);
  for (const side of [-1, 1]) {
    builder.cylinder('woodDark', 0.011, 0.011, 0.075, {
      x: side * Math.cos(turn) * 0.2,
      y: y + 0.03,
      z: -side * Math.sin(turn) * 0.2,
    });
  }
}

function buildCoatRack(builder: PartBuilder, { halfX }: Footprint): void {
  const middle = 0.88;
  builder.step();
  builder.cylinder('metal', halfX - 0.015, halfX, 0.026, { y: 0.013 });
  builder.step({ fix: 'twist' });
  builder.cylinder('woodDark', 0.018, 0.018, middle - 0.026, { y: (middle + 0.026) / 2 }, 16);
  builder.step({ fix: 'twist' });
  builder.cylinder('woodDark', 0.018, 0.018, 0.84, { y: middle + 0.42 }, 16);
  builder.cylinder('brass', 0.021, 0.021, 0.03, { y: middle }, 16);
  builder.step();
  hooks(builder, 1.36, 0);
  builder.step();
  hooks(builder, 1.6, Math.PI / 2);
  builder.step({ fix: 'twist' });
  builder.sphere('brass', 0.03, { y: 1.72 });
}

// ---------------------------------------------------------------------------
// Whole
// ---------------------------------------------------------------------------

/** A pedal bin of brushed steel. */
function buildWasteBin(builder: PartBuilder, { halfX }: Footprint): void {
  builder.cylinder('dark', halfX - 0.012, halfX - 0.008, 0.03, { y: 0.015 });
  builder.cylinder('steel', halfX - 0.012, halfX - 0.012, 0.5, { y: 0.28 });
  builder.cylinder('dark', halfX - 0.009, halfX - 0.009, 0.018, { y: 0.539 });
  builder.cylinder('steel', halfX - 0.05, halfX - 0.01, 0.045, { y: 0.57 });
  builder.box('dark', 0.09, 0.014, 0.06, { y: 0.018, z: halfX - 0.005 }, 0.005);
}

/** Two slots, a lever and a dial. */
function buildToaster(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  builder.box('dark', halfX * 2 - 0.03, 0.016, halfZ * 2 - 0.03, { y: 0.008 });
  builder.box('steel', halfX * 2 - 0.02, 0.172, halfZ * 2 - 0.02, { y: 0.1 }, 0.035);
  for (const z of [-0.028, 0.028]) {
    builder.box('dark', halfX * 2 - 0.1, 0.004, 0.026, { y: 0.1855, z });
  }
  if (builder.level === 'low') return;
  builder.box('dark', 0.004, 0.09, 0.016, { x: halfX - 0.011, y: 0.11 });
  builder.box('chrome', 0.022, 0.014, 0.034, { x: halfX - 0.004, y: 0.14 }, 0.005);
  builder.cylinder('chrome', 0.014, 0.016, 0.012, {
    x: halfX - 0.007,
    y: 0.05,
    rz: -Math.PI / 2,
  });
}

/** Woven, with a linen lining folded over the rim. */
function buildLaundryBasket(builder: PartBuilder, { halfX }: Footprint): void {
  const rings = builder.level === 'low' ? 1 : 9;
  const height = 0.47;
  const step = height / rings;
  for (let ring = 0; ring < rings; ring += 1) {
    const radius = halfX - 0.045 + (0.04 * (ring + 0.5)) / rings;
    builder.cylinder('wood', radius + 0.004, radius - 0.002, step * 0.93, {
      y: step * (ring + 0.5),
    });
  }
  builder.cylinder('taupe', halfX, halfX - 0.004, 0.06, { y: height + 0.02 });
  builder.sphere('cloth2', halfX - 0.03, { y: height + 0.035 }, [1, 0.24, 1]);
  if (builder.level === 'low') return;
  builder.sphere('ceramic', 0.09, { x: 0.06, y: height + 0.05, z: 0.04 }, [1, 0.35, 0.8]);
}

/** Full length and leaning back a little on its stand. */
function buildFloorMirror(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const height = 1.63;
  const lean = -0.1;
  builder.group({ y: 0.012, z: halfZ - 0.02, rx: lean }, () => {
    for (const side of [-1, 1]) {
      const x = side * (halfX - 0.02);
      builder.box('woodDark', 0.04, height, 0.03, { x, y: height / 2 }, 0.008);
      builder.box('woodDark', halfX * 2 - 0.08, 0.04, 0.03, {
        y: side < 0 ? 0.02 : height - 0.02,
      });
    }
    // Pale panel under glass, as the mirror of the washbasin.
    const [width, tall] = [halfX * 2 - 0.07, height - 0.07];
    builder.box('ceramic', width, tall, 0.012, { y: height / 2 });
    builder.box('glass', width, tall, 0.005, { y: height / 2, z: 0.01 });
  });
  for (const side of [-1, 1]) {
    builder.box('woodDark', 0.025, 1.12, 0.02, {
      x: side * (halfX - 0.07),
      y: 0.55,
      z: -0.075,
      rx: 0.12,
    });
  }
}

/** A thick board with a few things on it. */
function buildWallShelf(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const y = 1.52;
  const top = y + 0.019;
  builder.box('wood', halfX * 2, 0.038, halfZ * 2, { y }, 0.006);
  if (builder.level === 'low') return;
  const books: readonly (readonly [MallSlot, number, number])[] = [
    ['cloth1', 0.03, 0.21],
    ['taupe', 0.036, 0.23],
    ['cloth4', 0.026, 0.19],
    ['cloth2', 0.034, 0.22],
  ];
  let x = -halfX + 0.06;
  for (const [slot, thickness, tall] of books) {
    builder.box(slot, thickness, tall, 0.15, { x: x + thickness / 2, y: top + tall / 2, z: -0.02 });
    x += thickness + 0.003;
  }
  builder.cylinder('ceramic', 0.05, 0.036, 0.09, { x: 0.12, y: top + 0.045 }, 20);
  builder.sphere('leaf', 0.07, { x: 0.12, y: top + 0.125 }, [1, 0.8, 1]);
  builder.sphere('leafLight', 0.045, { x: 0.155, y: top + 0.155, z: 0.03 }, [1, 0.9, 1]);
  builder.sphere('brass', 0.035, { x: 0.3, y: top + 0.035 });
}

/** Frame, white mount and the paper inside: its half size and depth of the front. */
function framed(
  builder: PartBuilder,
  { halfX, halfZ }: Footprint,
  at: { y: number; halfY: number; frame: MallSlot },
): number {
  const { y, halfY, frame } = at;
  const bar = 0.022;
  for (const side of [-1, 1]) {
    builder.box(frame, halfX * 2, bar, halfZ * 2, { y: y + side * (halfY - bar / 2) }, 0.003);
    builder.box(
      frame,
      bar,
      halfY * 2 - bar * 2,
      halfZ * 2,
      { x: side * (halfX - bar / 2), y },
      0.003,
    );
  }
  builder.box('ceramic', halfX * 2 - bar, halfY * 2 - bar, halfZ, { y, z: -halfZ / 2 });
  return 0.001;
}

/** Flat shapes over each other, in the colours of the flat. */
function buildAbstractPicture(builder: PartBuilder, shape: Footprint): void {
  const y = 1.75;
  const z = framed(builder, shape, { y, halfY: 0.3, frame: 'woodDark' });
  const disc = (slot: MallSlot, radius: number, x: number, dy: number, layer: number) =>
    builder.cylinder(slot, radius, radius, 0.002, {
      x,
      y: y + dy,
      z: z + layer * 0.0015,
      rx: Math.PI / 2,
    });
  builder.box('taupe', 0.66, 0.46, 0.002, { y, z });
  disc('cloth3', 0.13, 0.14, 0.07, 1);
  builder.box('cloth2', 0.3, 0.17, 0.002, { x: -0.13, y: y - 0.11, z: z + 0.003 });
  disc('cloth1', 0.1, -0.12, 0.05, 3);
  builder.box('ceramic', 0.4, 0.012, 0.002, { x: 0.08, y: y - 0.15, z: z + 0.006 });
  builder.box('dark', 0.006, 0.34, 0.002, { x: 0.05, y: y - 0.01, z: z + 0.0075, rz: 0.4 });
}

/** A stem with its leaves, as in an old herbarium. */
function buildBotanicalPicture(builder: PartBuilder, shape: Footprint): void {
  const y = 1.75;
  const z = framed(builder, shape, { y, halfY: 0.34, frame: 'brass' });
  builder.box('plaster', 0.36, 0.54, 0.002, { y, z });
  builder.box('leaf', 0.005, 0.42, 0.002, { y: y - 0.02, z: z + 0.0015 });
  const pairs = builder.level === 'low' ? 2 : 5;
  for (let pair = 0; pair < pairs; pair += 1) {
    const height = y - 0.15 + (0.3 * pair) / (pairs - 1);
    const length = 0.09 - (0.04 * pair) / (pairs - 1);
    for (const side of [-1, 1]) {
      builder.group(
        { x: side * length * 0.72, y: height + 0.03, z: z + 0.002, rz: side * 0.6 },
        () => builder.sphere(pair % 2 === 0 ? 'leaf' : 'leafLight', length, {}, [1, 0.36, 0.02]),
      );
    }
  }
  builder.sphere('cloth1', 0.028, { y: y + 0.2, z: z + 0.002 }, [1, 1, 0.06]);
}

export const EVERYDAY_FIXTURE_BUILDERS: Record<
  EverydayFixtureKind,
  (builder: PartBuilder, shape: Footprint) => void
> = {
  cubeShelf: buildCubeShelf,
  desk: buildDesk,
  dresser: buildDresser,
  wasteBin: buildWasteBin,
  toaster: buildToaster,
  bathroomCabinet: buildBathroomCabinet,
  laundryBasket: buildLaundryBasket,
  shoeCabinet: buildShoeCabinet,
  coatRack: buildCoatRack,
  floorMirror: buildFloorMirror,
  wallShelf: buildWallShelf,
  abstractPicture: buildAbstractPicture,
  botanicalPicture: buildBotanicalPicture,
};
