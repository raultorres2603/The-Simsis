import type { FixtureKind } from '@the-simsis/game-config';
import type { MallSlot, PartBuilder } from '../mall/geometryKit';

/**
 * Furniture and appliances of a basic flat (TASK-073). Local frame as every fixture: origin at the
 * footprint centre, +Y up, +Z the front; the back stands against a wall. Sizes are real ones.
 */
export type HomeFixtureKind = Extract<
  FixtureKind,
  | 'kitchenCounter'
  | 'fridge'
  | 'shower'
  | 'toilet'
  | 'washbasin'
  | 'wardrobe'
  | 'nightstand'
  | 'tvUnit'
  | 'bookshelf'
>;

interface Footprint {
  readonly halfX: number;
  readonly halfZ: number;
}

const WORKTOP = 0.9;

/** A row of doors on the front plane, each with a slim handle. */
function doors(
  builder: PartBuilder,
  slot: MallSlot,
  row: { from: number; to: number; count: number; y: number; height: number; front: number },
): void {
  const width = (row.to - row.from) / row.count;
  for (let index = 0; index < row.count; index += 1) {
    const x = row.from + width * (index + 0.5);
    builder.box(slot, width - 0.015, row.height, 0.02, { x, y: row.y, z: row.front }, 0.004);
    if (builder.level === 'low') continue;
    const side = index % 2 === 0 ? 1 : -1;
    builder.box('metal', 0.015, Math.min(0.22, row.height * 0.5), 0.025, {
      x: x + side * (width / 2 - 0.06),
      y: row.y,
      z: row.front + 0.02,
    });
  }
}

function buildKitchenCounter(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const width = halfX * 2;
  const detailed = builder.level !== 'low';
  const front = halfZ - 0.04;
  const ovenX = halfX * 0.42;

  // Base units on a recessed plinth, with the oven under the hob.
  builder.box('dark', width - 0.04, 0.1, halfZ * 2 - 0.12, { y: 0.05, z: -0.04 });
  builder.box('ceramic', width, WORKTOP - 0.14, halfZ * 2 - 0.06, {
    y: 0.1 + (WORKTOP - 0.14) / 2,
    z: -0.03,
  });
  const y = 0.1 + (WORKTOP - 0.14) / 2;
  const height = WORKTOP - 0.18;
  doors(builder, 'wood', { from: -halfX, to: ovenX - 0.3, count: 3, y, height, front });
  doors(builder, 'wood', { from: ovenX + 0.3, to: halfX, count: 1, y, height, front });
  builder.box('dark', 0.56, 0.52, 0.025, { x: ovenX, y: 0.42, z: front }, 0.01);
  builder.box('chrome', 0.56, 0.12, 0.025, { x: ovenX, y: 0.76, z: front }, 0.005);
  builder.cylinder(
    'chrome',
    0.01,
    0.01,
    0.46,
    { x: ovenX, y: 0.66, z: front + 0.035, rz: Math.PI / 2 },
    8,
  );
  builder.box('stone', width, 0.04, halfZ * 2, { y: WORKTOP - 0.02 }, 0.008);

  // Hob and sink.
  builder.box('dark', 0.56, 0.01, 0.48, { x: ovenX, y: WORKTOP + 0.005 }, 0.004);
  const sinkX = -halfX * 0.36;
  builder.box('chrome', 0.52, 0.012, 0.42, { x: sinkX, y: WORKTOP + 0.004 }, 0.005);
  builder.box('dark', 0.42, 0.014, 0.32, { x: sinkX, y: WORKTOP + 0.006 }, 0.005);
  builder.cylinder('chrome', 0.014, 0.018, 0.26, { x: sinkX, y: 1.03, z: -halfZ + 0.1 }, 10);
  builder.box('chrome', 0.022, 0.022, 0.17, { x: sinkX, y: 1.16, z: -halfZ + 0.18 });

  // Tiled splashback, wall units and the extractor hood.
  builder.box('ceramic', width, 0.56, 0.02, { y: WORKTOP + 0.28, z: -halfZ + 0.01 });
  const wallDepth = 0.32;
  const wallZ = -halfZ + wallDepth / 2;
  const unitFront = -halfZ + wallDepth + 0.01;
  const spans: [number, number, number][] = [
    [-halfX, ovenX - 0.3, 3],
    [ovenX + 0.3, halfX, 1],
  ];
  for (const [from, to, count] of spans) {
    builder.box('ceramic', to - from, 0.66, wallDepth, { x: (from + to) / 2, y: 1.8, z: wallZ });
    doors(builder, 'wood', { from, to, count, y: 1.8, height: 0.64, front: unitFront });
  }
  builder.box('chrome', 0.58, 0.08, 0.44, { x: ovenX, y: 1.52, z: -halfZ + 0.22 }, 0.01);
  builder.box('chrome', 0.24, 0.6, 0.22, { x: ovenX, y: 1.84, z: -halfZ + 0.11 });
  if (!detailed) return;

  // Hob rings, oven knobs, a strip light, and what is left out on a real worktop.
  for (const [dx, dz, radius] of [
    [-0.14, -0.1, 0.075],
    [0.14, -0.1, 0.09],
    [-0.14, 0.12, 0.09],
    [0.14, 0.12, 0.075],
  ] as const) {
    builder.cylinder('metal', radius, radius, 0.004, { x: ovenX + dx, y: WORKTOP + 0.012, z: dz });
  }
  for (const dx of [-0.2, -0.1, 0.1, 0.2]) {
    builder.cylinder(
      'dark',
      0.018,
      0.018,
      0.02,
      { x: ovenX + dx, y: 0.77, z: front + 0.02, rx: Math.PI / 2 },
      10,
    );
  }
  builder.box('light', ovenX - 0.3 + halfX - 0.1, 0.015, 0.03, {
    x: (-halfX + ovenX - 0.3) / 2,
    y: 1.46,
    z: -halfZ + 0.24,
  });
  builder.cylinder('red', 0.09, 0.1, 0.15, { x: ovenX - 0.14, y: WORKTOP + 0.09, z: -0.1 });
  builder.sphere('dark', 0.018, { x: ovenX - 0.14, y: WORKTOP + 0.175, z: -0.1 });
  builder.box('woodDark', 0.24, 0.3, 0.02, {
    x: -halfX + 0.3,
    y: 1.06,
    z: -halfZ + 0.06,
    rx: -0.1,
  });
  builder.cylinder('ceramic', 0.07, 0.06, 0.14, { x: -halfX + 0.62, y: 0.97, z: -halfZ + 0.12 });
  for (const [dx, lean] of [
    [-0.02, 0.18],
    [0.02, -0.14],
    [0, 0.04],
  ] as const) {
    builder.box('wood', 0.018, 0.24, 0.012, {
      x: -halfX + 0.62 + dx,
      y: 1.1,
      z: -halfZ + 0.12,
      rz: lean,
    });
  }
}

function buildFridge(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const depth = halfZ * 2 - 0.05;
  builder.box('ceramic', halfX * 2 - 0.02, 1.82, depth, { y: 0.94, z: -0.02 }, 0.02);
  builder.box('dark', halfX * 2 - 0.06, 0.05, depth - 0.04, { y: 0.025, z: -0.02 });
  const front = halfZ - 0.045;
  // Freezer drawer below, fridge above: the dark line between them.
  builder.box('dark', halfX * 2 - 0.03, 0.012, 0.012, { y: 0.68, z: front });
  for (const [y, height] of [
    [0.95, 0.34],
    [0.5, 0.2],
  ] as const) {
    builder.box('chrome', 0.022, height, 0.03, { x: halfX - 0.08, y, z: front + 0.02 }, 0.008);
  }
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

function buildWardrobe(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const height = 2.1;
  builder.box('woodDark', halfX * 2 - 0.06, 0.07, halfZ * 2 - 0.06, { y: 0.035 });
  builder.box('wood', halfX * 2, height - 0.07, halfZ * 2 - 0.03, {
    y: 0.07 + (height - 0.07) / 2,
    z: -0.015,
  });
  doors(builder, 'ceramic', {
    from: -halfX + 0.02,
    to: halfX - 0.02,
    count: 2,
    y: 1.12,
    height: height - 0.2,
    front: halfZ - 0.02,
  });
  if (builder.level === 'low') return;
  builder.box('cloth3', 0.5, 0.24, 0.36, { x: -0.18, y: height + 0.12 }, 0.03);
}

function buildNightstand(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  builder.box('wood', halfX * 2 - 0.02, 0.44, halfZ * 2 - 0.04, { y: 0.27, z: -0.01 }, 0.012);
  builder.box('ceramic', halfX * 2 - 0.07, 0.17, 0.015, { y: 0.34, z: halfZ - 0.028 }, 0.004);
  builder.sphere('brass', 0.013, { y: 0.34, z: halfZ - 0.015 });
  builder.cylinder('brass', 0.05, 0.06, 0.015, { x: 0.04, y: 0.5, z: -0.03 });
  builder.cylinder('brass', 0.009, 0.009, 0.2, { x: 0.04, y: 0.6, z: -0.03 }, 8);
  builder.cylinder('light', 0.065, 0.095, 0.15, { x: 0.04, y: 0.76, z: -0.03 });
  if (builder.level !== 'low') {
    builder.box('cloth2', 0.13, 0.025, 0.18, { x: -0.11, y: 0.503, z: 0.05, ry: 0.25 }, 0.004);
  }
}

function buildTvUnit(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const height = 0.46;
  builder.box('woodDark', halfX * 2 - 0.1, 0.08, halfZ * 2 - 0.08, { y: 0.04 });
  builder.box('wood', halfX * 2, height - 0.08, halfZ * 2 - 0.03, {
    y: 0.08 + (height - 0.08) / 2,
    z: -0.015,
  });
  doors(builder, 'ceramic', {
    from: -halfX + 0.02,
    to: halfX - 0.02,
    count: 3,
    y: 0.27,
    height: height - 0.14,
    front: halfZ - 0.02,
  });
  // A 50-inch screen on its foot.
  builder.box('metal', 0.36, 0.015, 0.2, { y: height + 0.008, z: -0.04 });
  builder.box('metal', 0.06, 0.1, 0.03, { y: height + 0.06, z: -0.07 });
  builder.box('dark', 1.12, 0.64, 0.03, { y: height + 0.42, z: -0.06 }, 0.006);
  builder.box('glass', 1.08, 0.6, 0.004, { y: height + 0.42, z: -0.042 });
  if (builder.level !== 'low') {
    builder.cylinder('ceramic', 0.055, 0.04, 0.09, { x: halfX - 0.14, y: height + 0.045 });
    builder.sphere('leaf', 0.08, { x: halfX - 0.14, y: height + 0.15 }, [1, 0.9, 1]);
  }
}

const BOOK_SLOTS: readonly MallSlot[] = ['cloth1', 'cloth2', 'cloth3', 'cloth4', 'dark', 'taupe'];

function buildBookshelf(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const height = 1.9;
  const board = 0.03;
  const depth = halfZ * 2 - 0.02;
  for (const side of [-1, 1]) {
    builder.box('wood', board, height, depth, { x: side * (halfX - board / 2), y: height / 2 });
  }
  builder.box('woodDark', halfX * 2 - board * 2, height, 0.015, {
    y: height / 2,
    z: -halfZ + 0.02,
  });
  const shelves = 5;
  const gap = (height - 0.06) / shelves;
  for (let shelf = 0; shelf <= shelves; shelf += 1) {
    builder.box('wood', halfX * 2 - board * 2, board, depth, { y: 0.04 + shelf * gap });
  }
  if (builder.level === 'low') return;
  // Rows of books with a gap or an ornament, the same ones on every load.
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
  kitchenCounter: buildKitchenCounter,
  fridge: buildFridge,
  shower: buildShower,
  toilet: buildToilet,
  washbasin: buildWashbasin,
  wardrobe: buildWardrobe,
  nightstand: buildNightstand,
  tvUnit: buildTvUnit,
  bookshelf: buildBookshelf,
};
