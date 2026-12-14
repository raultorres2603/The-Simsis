import type { FixtureKind } from '@the-simsis/game-config';
import * as THREE from 'three';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import { PartBuilder, hashString, seededRandom, type SlotGeometries } from './geometryKit';

/**
 * Shapes of the non-seating fixtures. Local frame: origin at the footprint centre, +Y up,
 * footprint `halfX` x `halfZ` along x and z. Vegetation is seeded from the fixture id, so
 * every client plants the same garden.
 */

export interface FixtureShape {
  readonly id: string;
  readonly kind: FixtureKind;
  readonly halfX: number;
  readonly halfZ: number;
}

/** Counts per detail level for plants, flowers and small props. */
const DENSITY: Record<DetailLevel, { shrubs: number; flowers: number; props: number }> = {
  low: { shrubs: 4, flowers: 0, props: 0 },
  medium: { shrubs: 8, flowers: 18, props: 1 },
  high: { shrubs: 14, flowers: 60, props: 2 },
  ultra: { shrubs: 22, flowers: 140, props: 3 },
};

function tree(
  builder: PartBuilder,
  x: number,
  z: number,
  height: number,
  random: () => number,
  detail: DetailLevel,
): void {
  builder.cylinder('woodDark', 0.07, 0.11, height * 0.55, { x, y: (height * 0.55) / 2, z }, 8);
  const lobes = detail === 'low' ? 2 : detail === 'medium' ? 4 : 7;
  for (let index = 0; index < lobes; index += 1) {
    const angle = (index / lobes) * Math.PI * 2 + random();
    const spread = index === 0 ? 0 : 0.35 + random() * 0.25;
    builder.sphere(
      index % 2 === 0 ? 'leaf' : 'leafLight',
      0.55 + random() * 0.25,
      {
        x: x + Math.cos(angle) * spread,
        y: height * 0.7 + random() * 0.35,
        z: z + Math.sin(angle) * spread,
      },
      [1, 0.85, 1],
    );
  }
}

function buildGardenBed(builder: PartBuilder, shape: FixtureShape): void {
  const { halfX, halfZ } = shape;
  const random = seededRandom(hashString(shape.id));
  const curb = 0.22;
  const curbHeight = 0.32;
  const density = DENSITY[builder.level];

  // Stone curb, soil and lawn.
  builder.box(
    'stone',
    halfX * 2,
    curbHeight,
    curb,
    { y: curbHeight / 2, z: -halfZ + curb / 2 },
    0.03,
  );
  builder.box(
    'stone',
    halfX * 2,
    curbHeight,
    curb,
    { y: curbHeight / 2, z: halfZ - curb / 2 },
    0.03,
  );
  builder.box(
    'stone',
    curb,
    curbHeight,
    halfZ * 2 - curb * 2,
    { x: -halfX + curb / 2, y: curbHeight / 2 },
    0.03,
  );
  builder.box(
    'stone',
    curb,
    curbHeight,
    halfZ * 2 - curb * 2,
    { x: halfX - curb / 2, y: curbHeight / 2 },
    0.03,
  );
  builder.box('soil', halfX * 2 - curb * 2, 0.26, halfZ * 2 - curb * 2, { y: 0.13 });
  builder.floorPlane('lawn', halfX * 2 - curb * 2, halfZ * 2 - curb * 2, { y: 0.27 });

  const innerX = halfX - curb - 0.3;
  const innerZ = halfZ - curb - 0.3;

  // Trees sit on a loose grid so large beds read as planted, not scattered.
  // Canopies stay inside the curb so they never reach over the benches around the bed.
  const treeX = Math.max(0, halfX - curb - 1.0);
  const treeZ = Math.max(0, halfZ - curb - 1.0);
  const trees = Math.max(1, Math.round((halfX * halfZ) / 9));
  for (let index = 0; index < trees; index += 1) {
    const t = trees === 1 ? 0.5 : index / (trees - 1);
    tree(
      builder,
      (random() - 0.5) * treeX * 1.2,
      -treeZ + t * treeZ * 2,
      2.1 + random() * 0.6,
      random,
      builder.level,
    );
  }

  for (let index = 0; index < density.shrubs; index += 1) {
    const radius = 0.2 + random() * 0.22;
    builder.sphere(
      index % 3 === 0 ? 'leafLight' : 'leaf',
      radius,
      {
        x: (random() * 2 - 1) * (innerX - 0.2),
        y: 0.27 + radius * 0.6,
        z: (random() * 2 - 1) * (innerZ - 0.2),
      },
      [1, 0.8, 1],
    );
  }

  for (let index = 0; index < density.flowers; index += 1) {
    const x = (random() * 2 - 1) * innerX;
    const z = (random() * 2 - 1) * innerZ;
    builder.cylinder('leaf', 0.006, 0.006, 0.18, { x, y: 0.36, z }, 4);
    builder.sphere(index % 2 === 0 ? 'flowerA' : 'flowerB', 0.045, { x, y: 0.46, z }, [1, 0.7, 1]);
  }
}

function buildPlanter(builder: PartBuilder, shape: FixtureShape): void {
  const { halfX, halfZ } = shape;
  const random = seededRandom(hashString(shape.id));
  builder.box('stone', halfX * 2, 0.72, halfZ * 2, { y: 0.36 }, 0.05);
  builder.box('soil', halfX * 2 - 0.12, 0.04, halfZ * 2 - 0.12, { y: 0.72 });
  const leaves = builder.level === 'low' ? 3 : 7;
  for (let index = 0; index < leaves; index += 1) {
    builder.sphere(
      index % 2 === 0 ? 'leaf' : 'leafLight',
      0.22 + random() * 0.14,
      {
        x: (random() - 0.5) * halfX * 1.4,
        y: 0.95 + random() * 0.35,
        z: (random() - 0.5) * halfZ * 1.4,
      },
      [1, 1.2, 1],
    );
  }
  if (builder.level === 'high' || builder.level === 'ultra') {
    builder.cylinder('woodDark', 0.03, 0.04, 0.7, { y: 1.05 }, 8);
  }
}

function buildCafeTable(builder: PartBuilder, shape: FixtureShape): void {
  const radius = Math.min(shape.halfX, shape.halfZ);
  const random = seededRandom(hashString(shape.id));
  builder.cylinder('stone', radius, radius, 0.035, { y: 0.74 });
  builder.cylinder('metal', radius + 0.005, radius + 0.005, 0.012, { y: 0.722 });
  builder.cylinder('metal', 0.028, 0.028, 0.7, { y: 0.37 }, 10);
  builder.cylinder('metal', 0.22, 0.24, 0.025, { y: 0.0125 });
  const density = DENSITY[builder.level];
  if (density.props >= 1) {
    // A cup and saucer, offset a little differently on every table.
    const angle = random() * Math.PI * 2;
    const x = Math.cos(angle) * radius * 0.4;
    const z = Math.sin(angle) * radius * 0.4;
    builder.cylinder('ceramic', 0.06, 0.06, 0.005, { x, y: 0.7575, z });
    builder.cylinder('ceramic', 0.036, 0.028, 0.055, { x, y: 0.785, z });
    builder.cylinder('woodDark', 0.032, 0.032, 0.004, { x, y: 0.8, z }, 12);
  }
  if (density.props >= 2) {
    builder.cylinder('glass', 0.025, 0.03, 0.1, { x: -radius * 0.1, y: 0.8, z: radius * 0.05 }, 10);
    builder.sphere('flowerA', 0.035, { x: -radius * 0.1, y: 0.87, z: radius * 0.05 });
  }
  if (density.props >= 3) {
    builder.box(
      'ceramic',
      0.12,
      0.015,
      0.09,
      { x: radius * 0.1, y: 0.7625, z: -radius * 0.35, ry: 0.4 },
      0.004,
    );
  }
}

function buildCoffeeTable(builder: PartBuilder, shape: FixtureShape): void {
  const { halfX, halfZ } = shape;
  builder.box('wood', halfX * 2, 0.05, halfZ * 2, { y: 0.4 }, 0.02);
  builder.box('woodDark', halfX * 2 - 0.2, 0.025, halfZ * 2 - 0.2, { y: 0.15 }, 0.01);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      builder.box('metal', 0.035, 0.38, 0.035, {
        x: sx * (halfX - 0.06),
        y: 0.19,
        z: sz * (halfZ - 0.06),
      });
    }
  }
  const density = DENSITY[builder.level];
  if (density.props >= 1) {
    builder.box('cloth1', 0.28, 0.035, 0.2, { x: -0.18, y: 0.4425, z: 0.03, ry: 0.2 }, 0.004);
    builder.box('cloth3', 0.26, 0.03, 0.19, { x: -0.18, y: 0.4745, z: 0.03, ry: 0.35 }, 0.004);
  }
  if (density.props >= 2) {
    builder.cylinder('ceramic', 0.07, 0.05, 0.09, { x: 0.25, y: 0.49, z: -0.05 }, 12);
    builder.sphere('leaf', 0.08, { x: 0.25, y: 0.58, z: -0.05 });
  }
}

function buildRug(builder: PartBuilder, shape: FixtureShape): void {
  builder.floorPlane('rug', shape.halfX * 2, shape.halfZ * 2, { y: 0.012 });
}

function buildCafeCounter(builder: PartBuilder, shape: FixtureShape): void {
  const { halfX, halfZ } = shape;
  const width = halfX * 2;
  const random = seededRandom(hashString(shape.id));
  // Fluted wooden front, stone top, brass foot rail.
  builder.box('woodDark', width, 1.0, halfZ * 2, { y: 0.5 }, 0.02);
  const flutes = Math.round(width / 0.12);
  if (builder.level !== 'low') {
    for (let index = 0; index < flutes; index += 1) {
      builder.box(
        'wood',
        0.07,
        0.92,
        0.03,
        {
          x: -halfX + 0.06 + index * ((width - 0.12) / (flutes - 1)),
          y: 0.5,
          z: halfZ + 0.005,
        },
        0.012,
      );
    }
  }
  builder.box('stone', width + 0.2, 0.05, halfZ * 2 + 0.25, { y: 1.025, z: 0.1 }, 0.015);
  builder.cylinder(
    'brass',
    0.02,
    0.02,
    width - 0.2,
    { y: 0.14, z: halfZ + 0.14, rz: Math.PI / 2 },
    10,
  );

  // Espresso machine at the left, grinder, cups; pastry case on the right.
  const top = 1.05;
  builder.box('metal', 0.9, 0.36, 0.5, { x: -1.15, y: top + 0.18, z: -0.1 }, 0.03);
  builder.box('brass', 0.9, 0.04, 0.52, { x: -1.15, y: top + 0.38, z: -0.1 }, 0.01);
  for (const x of [-1.4, -1.15, -0.9]) {
    builder.cylinder('metal', 0.018, 0.018, 0.1, { x, y: top + 0.12, z: 0.18 }, 8);
    builder.cylinder('dark', 0.02, 0.025, 0.07, { x, y: top + 0.05, z: 0.2 }, 8);
  }
  builder.cylinder('dark', 0.07, 0.09, 0.3, { x: -0.3, y: top + 0.15, z: -0.1 }, 12);
  builder.sphere('ceramic', 0.075, { x: -0.3, y: top + 0.36, z: -0.1 }, [1, 0.8, 1]);
  const cups = builder.level === 'low' ? 3 : 8;
  for (let index = 0; index < cups; index += 1) {
    builder.cylinder(
      'ceramic',
      0.035,
      0.028,
      0.06,
      { x: 0.15 + (index % 4) * 0.09, y: top + 0.03 + Math.floor(index / 4) * 0.062, z: -0.2 },
      10,
    );
  }
  // Glass pastry case.
  builder.box('glass', 1.1, 0.4, 0.45, { x: 1.2, y: top + 0.22, z: 0.0 });
  builder.box('stone', 1.1, 0.03, 0.45, { x: 1.2, y: top + 0.03, z: 0.0 });
  const pastries = DENSITY[builder.level].props * 3 + 2;
  for (let index = 0; index < pastries; index += 1) {
    builder.sphere(
      index % 2 === 0 ? 'cloth4' : 'woodDark',
      0.045,
      { x: 0.8 + random() * 0.8, y: top + 0.1, z: (random() - 0.5) * 0.3 },
      [1.3, 0.7, 1],
    );
  }
  // Pendant lights above the bar.
  for (const x of [-1.4, 0, 1.4]) {
    builder.cylinder('metal', 0.006, 0.006, 1.2, { x, y: 3.2, z: 0 }, 4);
    builder.cylinder('metal', 0.05, 0.22, 0.2, { x, y: 2.5, z: 0 });
    builder.sphere('light', 0.07, { x, y: 2.42, z: 0 });
  }
}

function buildDisplayUnit(builder: PartBuilder, shape: FixtureShape): void {
  const { halfX, halfZ } = shape;
  const height = 4.5;
  const frontZ = halfZ; // the street-facing side is +z
  const windowHalf = halfX - 1.0;
  // Solid shell with a recessed window wall.
  builder.box('plaster', halfX * 2, height, halfZ * 2 - 0.4, { y: height / 2, z: -0.2 });
  builder.box('plaster', halfX * 2, 0.9, 0.3, { y: 0.45, z: frontZ - 0.15 });
  builder.box('plaster', halfX - windowHalf, height, 0.3, {
    x: -(halfX - (halfX - windowHalf) / 2),
    y: height / 2,
    z: frontZ - 0.15,
  });
  builder.box('plaster', halfX - windowHalf, height, 0.3, {
    x: halfX - (halfX - windowHalf) / 2,
    y: height / 2,
    z: frontZ - 0.15,
  });
  builder.box('plaster', halfX * 2, 1.0, 0.3, { y: height - 0.5, z: frontZ - 0.15 });
  builder.box('metal', windowHalf * 2, 0.06, 0.08, { y: 0.93, z: frontZ - 0.1 });
  builder.box('metal', windowHalf * 2, 0.06, 0.08, { y: height - 1.03, z: frontZ - 0.1 });
  const mullions = Math.max(2, Math.round(windowHalf / 1.6));
  for (let index = 0; index <= mullions; index += 1) {
    builder.box('metal', 0.06, height - 1.9, 0.08, {
      x: -windowHalf + (windowHalf * 2 * index) / mullions,
      y: 0.93 + (height - 1.9) / 2,
      z: frontZ - 0.1,
    });
  }
  builder.box('glass', windowHalf * 2, height - 1.95, 0.02, {
    y: 0.93 + (height - 1.95) / 2,
    z: frontZ - 0.1,
  });
  // Warmly lit back wall and a staged display behind the glass.
  builder.box('light', windowHalf * 2 - 0.2, height - 2.1, 0.04, { y: 2.3, z: frontZ - 1.8 });
  builder.box('woodDark', windowHalf * 2 - 0.6, 0.06, 0.45, { y: 1.55, z: frontZ - 1.55 });
  builder.box('woodDark', windowHalf * 2 - 0.6, 0.06, 0.45, { y: 2.45, z: frontZ - 1.55 });
  const items = builder.level === 'low' ? 3 : 8;
  const random = seededRandom(hashString(shape.id));
  const clothSlots = ['cloth1', 'cloth2', 'cloth3', 'cloth4'] as const;
  for (let index = 0; index < items; index += 1) {
    const x = -windowHalf + 0.6 + (index / Math.max(1, items - 1)) * (windowHalf * 2 - 1.2);
    const top = index % 2 === 0;
    builder.box(
      clothSlots[(index + Math.floor(random() * 3)) % 4]!,
      0.5,
      0.4 + random() * 0.4,
      0.3,
      {
        x,
        y: (top ? 2.45 : 1.55) + 0.25,
        z: frontZ - 1.55,
      },
      0.04,
    );
  }
  // Roof slab so the closed unit reads solid from above.
  builder.box('plaster', halfX * 2, 0.2, halfZ * 2, { y: height + 0.1 });
}

function buildAtriumVoid(builder: PartBuilder, shape: FixtureShape): void {
  const { halfX, halfZ } = shape;
  const shaftDepth = 4.4;
  // Shaft walls seen from above, and the ground-floor tiles far below.
  builder.wallPlane('plaster', halfX * 2, shaftDepth, { y: -shaftDepth / 2, z: -halfZ });
  builder.add('plaster', rotated(halfX * 2, shaftDepth, Math.PI), { y: -shaftDepth / 2, z: halfZ });
  builder.add('plaster', rotated(halfZ * 2, shaftDepth, Math.PI / 2), {
    x: -halfX,
    y: -shaftDepth / 2,
  });
  builder.add('plaster', rotated(halfZ * 2, shaftDepth, -Math.PI / 2), {
    x: halfX,
    y: -shaftDepth / 2,
  });
  builder.floorPlane('rug', halfX * 2, halfZ * 2, { y: -shaftDepth });

  // Glass balustrade with a brass handrail and steel posts.
  const rail = 1.05;
  const sides: [number, number, number, number][] = [
    [0, -halfZ, halfX * 2, 0],
    [0, halfZ, halfX * 2, 0],
    [-halfX, 0, halfZ * 2, Math.PI / 2],
    [halfX, 0, halfZ * 2, Math.PI / 2],
  ];
  for (const [x, z, length, turn] of sides) {
    builder.box('glass', length, rail - 0.1, 0.02, { x, y: 0.1 + (rail - 0.1) / 2, z, ry: turn });
    builder.cylinder(
      'brass',
      0.025,
      0.025,
      length,
      { x, y: rail, z, ry: turn, rz: Math.PI / 2 },
      12,
    );
    builder.box('metal', length, 0.05, 0.06, { x, y: 0.05, z, ry: turn });
    const posts = Math.max(2, Math.round(length / 1.8));
    for (let index = 0; index <= posts; index += 1) {
      const offset = -length / 2 + (length * index) / posts;
      builder.box('metal', 0.05, rail, 0.05, {
        x: x + (turn === 0 ? offset : 0),
        y: rail / 2,
        z: z + (turn === 0 ? 0 : offset),
      });
    }
  }
}

function rotated(width: number, height: number, ry: number): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(width, height);
  geometry.rotateY(ry);
  return geometry;
}

/**
 * Escalator between the floors. `up` rises toward -z (ground floor, ends under the first
 * floor slab); `down` descends into a floor opening (first floor).
 */
export function buildEscalatorGeometry(
  shape: FixtureShape,
  direction: 'up' | 'down',
  detail: DetailLevel,
): SlotGeometries {
  const builder = new PartBuilder(detail);
  const { halfX, halfZ } = shape;
  const sign = direction === 'up' ? 1 : -1;
  const steps = detail === 'low' ? 10 : 16;
  const run = (halfZ * 2 - 0.4) / steps;
  const rise = 0.19 * sign;
  const startZ = halfZ - 0.2; // landing at the street end
  const treadWidth = halfX * 2 - 0.5;

  for (let index = 0; index < steps; index += 1) {
    const z = startZ - run * (index + 0.5);
    const y = rise * (index + 1);
    builder.box('dark', treadWidth, 0.04, run - 0.01, { y, z });
    builder.box('metal', treadWidth, Math.abs(rise), 0.02, {
      y: y - rise / 2,
      z: z + run / 2 - 0.01,
    });
    if (detail !== 'low') {
      // Comb grooves on each tread.
      for (let groove = 0; groove < 6; groove += 1) {
        builder.box('metal', 0.012, 0.012, run - 0.03, {
          x: -treadWidth / 2 + 0.1 + (groove * (treadWidth - 0.2)) / 5,
          y: y + 0.024,
          z,
        });
      }
    }
  }

  const totalRise = rise * steps;
  const slopeLength = Math.hypot(run * steps, totalRise);
  const angle = Math.atan2(Math.abs(totalRise), run * steps) * sign;
  const midZ = startZ - (run * steps) / 2;
  for (const side of [-1, 1]) {
    const x = side * (halfX - 0.12);
    // Steel truss, glass balustrade and a rubber handrail, all parallel to the slope.
    builder.box('metal', 0.14, 0.5, slopeLength, {
      x,
      y: totalRise / 2 - sign * 0.2,
      z: midZ,
      rx: angle,
    });
    builder.box('glass', 0.025, 0.95, slopeLength, {
      x,
      y: totalRise / 2 + sign * 0.5,
      z: midZ,
      rx: angle,
    });
    builder.box(
      'dark',
      0.09,
      0.07,
      slopeLength,
      { x, y: totalRise / 2 + sign * 1.02, z: midZ, rx: angle },
      0.03,
    );
  }
  if (direction === 'up') {
    // Slab of the first floor over the top of the escalator.
    builder.box('plaster', halfX * 2 + 0.4, 0.3, 1.6, { y: totalRise + 1.6, z: -halfZ + 0.8 });
  }
  return builder.build();
}

const BUILDERS: Record<
  Exclude<FixtureKind, 'escalator'>,
  (builder: PartBuilder, shape: FixtureShape) => void
> = {
  cafeTable: buildCafeTable,
  coffeeTable: buildCoffeeTable,
  planter: buildPlanter,
  gardenBed: buildGardenBed,
  atriumVoid: buildAtriumVoid,
  displayUnit: buildDisplayUnit,
  cafeCounter: buildCafeCounter,
  rug: buildRug,
};

/** Builds the merged per-slot geometry of one fixture. The caller owns disposal. */
export function buildFixtureGeometry(
  shape: FixtureShape,
  detail: DetailLevel,
  direction: 'up' | 'down' = 'up',
): SlotGeometries {
  if (shape.kind === 'escalator') return buildEscalatorGeometry(shape, direction, detail);
  const builder = new PartBuilder(detail);
  BUILDERS[shape.kind](builder, shape);
  return builder.build();
}
