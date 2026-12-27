import {
  CAFE_TABLE_TOP_Y,
  MALL_PAVILION,
  type FixtureKind,
  type WorldFixture,
} from '@the-simsis/game-config';
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import { HOME_FIXTURE_BUILDERS } from '../home/homeFixtures';
import {
  PartBuilder,
  hashString,
  seededRandom,
  type MallSlot,
  type SlotGeometries,
} from './geometryKit';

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

/** Depth of the bumps of a crown, as a share of its radius. */
const LUMP_DEPTH = 0.13;
const LUMP_DETAIL: Record<DetailLevel, number> = { low: 0, medium: 2, high: 3, ultra: 4 };

const lumpBalls = new Map<number, THREE.BufferGeometry>();

/**
 * A ball whose triangles share their corners, so its normals can be smooth: polyhedra come in loose
 * triangles. Joining them is slow and there are hundreds of lumps, so each ball is joined once.
 */
function lumpBall(detail: number): THREE.BufferGeometry {
  const ready = lumpBalls.get(detail);
  if (ready) return ready;
  const loose = new THREE.IcosahedronGeometry(1, detail);
  loose.deleteAttribute('normal');
  loose.deleteAttribute('uv');
  const ball = mergeVertices(loose, 1e-4);
  loose.dispose();
  // Nothing reads it, but the parts of a slot are merged and must have the same attributes.
  const uv = new Float32Array(ball.getAttribute('position').count * 2);
  ball.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  lumpBalls.set(detail, ball);
  return ball;
}

/** A ball of leaves with bumps and hollows, never the same twice. A plain ball on Low. */
function leafLump(
  builder: PartBuilder,
  slot: 'leaf' | 'leafLight',
  radius: number,
  center: { x: number; y: number; z: number },
  scale: [number, number, number],
): void {
  if (builder.level === 'low') {
    builder.sphere(slot, radius, center, scale);
    return;
  }
  const lump = lumpBall(LUMP_DETAIL[builder.level]).clone();
  const position = lump.getAttribute('position');
  const point = new THREE.Vector3();
  for (let index = 0; index < position.count; index += 1) {
    point.fromBufferAttribute(position, index);
    const x = point.x * 3.1 + center.x * 5;
    const y = point.y * 3.1 + center.y * 5;
    const z = point.z * 3.1 + center.z * 5;
    const bump =
      Math.sin(x + Math.sin(z * 1.3)) * Math.sin(y * 1.2 + 1) + Math.sin(z * 1.7 + y) / 2;
    point.multiplyScalar(radius * (1 + bump * LUMP_DEPTH));
    position.setXYZ(index, point.x * scale[0], point.y * scale[1], point.z * scale[2]);
  }
  lump.computeVertexNormals();
  builder.add(slot, lump, center);
}

/** Lights a card of loose leaves like the ball it sticks out of, not like a sheet of paper. */
function facingOutwards(card: THREE.BufferGeometry): THREE.BufferGeometry {
  const position = card.getAttribute('position');
  const out = new THREE.Vector3();
  for (let index = 0; index < position.count; index += 1) {
    out.fromBufferAttribute(position, index);
    out.y += out.length() * 0.6;
    out.normalize();
    card.getAttribute('normal').setXYZ(index, out.x, out.y, out.z);
  }
  return card;
}

/** Crossed alpha-cut leaf cards break the smooth canopy core into individual leaf silhouettes. */
function leafCards(
  builder: PartBuilder,
  x: number,
  y: number,
  z: number,
  radius: number,
  random: () => number,
): void {
  if (builder.level === 'low') return;
  const size = radius * 2.35;
  const turn = random() * Math.PI;
  const upright = (ry: number) => {
    builder.add('leafCard', facingOutwards(new THREE.PlaneGeometry(size, size)), { x, y, z, ry });
  };
  upright(turn);
  upright(turn + Math.PI / 2);
  if (builder.level === 'high' || builder.level === 'ultra') {
    const flat = new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2);
    builder.add('leafCard', facingOutwards(flat), { x, y: y + radius * 0.12, z });
  }
}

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
    const radius = 0.55 + random() * 0.25;
    const center = {
      x: x + Math.cos(angle) * spread,
      y: height * 0.7 + random() * 0.35,
      z: z + Math.sin(angle) * spread,
    };
    leafLump(builder, index % 2 === 0 ? 'leaf' : 'leafLight', radius * 0.85, center, [1, 0.85, 1]);
    leafCards(builder, center.x, center.y, center.z, radius, random);
  }
}

/** A mature shade tree: forked trunk and a layered, wide crown. Reads as a landmark. */
function bigTree(
  builder: PartBuilder,
  x: number,
  z: number,
  height: number,
  random: () => number,
  baseY = 0,
): void {
  const detail = builder.level;
  builder.cylinder('woodDark', 0.1, 0.17, height * 0.5, { x, y: baseY + height * 0.25, z }, 10);
  const forks = detail === 'low' ? 2 : 3;
  for (let index = 0; index < forks; index += 1) {
    const angle = (index / forks) * Math.PI * 2 + 0.6;
    builder.cylinder(
      'woodDark',
      0.04,
      0.08,
      height * 0.35,
      {
        x: x + Math.cos(angle) * 0.18,
        y: baseY + height * 0.62,
        z: z + Math.sin(angle) * 0.18,
        rx: Math.sin(angle) * 0.45,
        rz: -Math.cos(angle) * 0.45,
      },
      6,
    );
  }
  const lobes = detail === 'low' ? 4 : detail === 'medium' ? 8 : detail === 'high' ? 13 : 18;
  for (let index = 0; index < lobes; index += 1) {
    const layer = index % 3;
    const angle = (index / lobes) * Math.PI * 2 + random() * 0.8;
    const spread = index === 0 ? 0 : 0.55 + random() * 0.55;
    const radius = 0.62 + random() * 0.32;
    const center = {
      x: x + Math.cos(angle) * spread,
      y: baseY + height * (0.72 + layer * 0.11) + random() * 0.3,
      z: z + Math.sin(angle) * spread,
    };
    leafLump(
      builder,
      index % 2 === 0 ? 'leaf' : 'leafLight',
      radius * 0.84,
      center,
      [1.05, 0.82, 1.05],
    );
    leafCards(builder, center.x, center.y, center.z, radius, random);
  }
}

/** Ground with its UVs in metres, so the grass has one size in every bed. */
function lawnPlane(width: number, depth: number): THREE.BufferGeometry {
  const plane = new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2);
  const uv = plane.getAttribute('uv');
  for (let index = 0; index < uv.count; index += 1) {
    uv.setXY(index, uv.getX(index) * width, uv.getY(index) * depth);
  }
  return plane;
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
  builder.add('lawn', lawnPlane(halfX * 2 - curb * 2, halfZ * 2 - curb * 2), { y: 0.27 });

  const innerX = halfX - curb - 0.3;
  const innerZ = halfZ - curb - 0.3;

  // Trees sit on a loose grid so large beds read as planted, not scattered.
  // Canopies stay inside the curb so they never reach over the benches around the bed.
  const treeX = Math.max(0, halfX - curb - 1.0);
  const treeZ = Math.max(0, halfZ - curb - 1.0);
  const trees = Math.max(1, Math.round((halfX * halfZ) / 9));
  if (shape.id.includes('atrium')) {
    // The sculpture stands in the middle; shade trees frame it on the diagonal.
    bigTree(builder, -treeX * 0.85, treeZ * 0.45, 3.4 + random() * 0.4, random, 0.27);
    bigTree(builder, treeX * 0.85, -treeZ * 0.5, 3.2 + random() * 0.4, random, 0.27);
  } else {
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
  }
  // Clipped box hedge hugging the inside of the curb, with a pale coping on top of it.
  if (builder.level !== 'low') {
    const hx = halfX - curb - 0.14;
    const hz = halfZ - curb - 0.14;
    builder.box('leaf', hx * 2, 0.34, 0.26, { y: 0.44, z: -hz }, 0.1);
    builder.box('leaf', hx * 2, 0.34, 0.26, { y: 0.44, z: hz }, 0.1);
    builder.box('leaf', 0.26, 0.34, hz * 2 - 0.5, { x: -hx, y: 0.44 }, 0.1);
    builder.box('leaf', 0.26, 0.34, hz * 2 - 0.5, { x: hx, y: 0.44 }, 0.1);
  }

  for (let index = 0; index < density.shrubs; index += 1) {
    const radius = 0.2 + random() * 0.22;
    const center = {
      x: (random() * 2 - 1) * (innerX - 0.2),
      y: 0.27 + radius * 0.6,
      z: (random() * 2 - 1) * (innerZ - 0.2),
    };
    leafLump(builder, index % 3 === 0 ? 'leafLight' : 'leaf', radius * 0.86, center, [1, 0.8, 1]);
    if (index % 2 === 0) leafCards(builder, center.x, center.y, center.z, radius * 1.25, random);
  }

  const flowerSlots = ['flowerA', 'flowerB', 'flowerC'] as const;
  for (let index = 0; index < density.flowers; index += 1) {
    const x = (random() * 2 - 1) * innerX;
    const z = (random() * 2 - 1) * innerZ;
    const height = 0.16 + random() * 0.1;
    builder.cylinder('leaf', 0.006, 0.006, height, { x, y: 0.27 + height / 2, z }, 4);
    builder.sphere(
      flowerSlots[index % flowerSlots.length]!,
      0.045 + random() * 0.018,
      {
        x,
        y: 0.29 + height,
        z,
      },
      [1, 0.55, 1],
    );
  }
}

function buildPlanter(builder: PartBuilder, shape: FixtureShape): void {
  const { halfX, halfZ } = shape;
  const random = seededRandom(hashString(shape.id));
  builder.box('stone', halfX * 2, 0.72, halfZ * 2, { y: 0.36 }, 0.05);
  builder.box('soil', halfX * 2 - 0.12, 0.04, halfZ * 2 - 0.12, { y: 0.72 });
  const leaves = builder.level === 'low' ? 3 : 7;
  for (let index = 0; index < leaves; index += 1) {
    const radius = 0.22 + random() * 0.14;
    const center = {
      x: (random() - 0.5) * halfX * 1.4,
      y: 0.95 + random() * 0.35,
      z: (random() - 0.5) * halfZ * 1.4,
    };
    leafLump(builder, index % 2 === 0 ? 'leaf' : 'leafLight', radius * 0.86, center, [1, 1.2, 1]);
    leafCards(builder, center.x, center.y, center.z, radius, random);
  }
  if (builder.level === 'high' || builder.level === 'ultra') {
    builder.cylinder('woodDark', 0.03, 0.04, 0.7, { y: 1.05 }, 8);
  }
}

function buildCafeTable(builder: PartBuilder, shape: FixtureShape): void {
  const radius = Math.min(shape.halfX, shape.halfZ);
  const random = seededRandom(hashString(shape.id));
  builder.cylinder('stone', radius, radius, 0.035, { y: CAFE_TABLE_TOP_Y - 0.0175 });
  builder.cylinder('metal', radius + 0.005, radius + 0.005, 0.012, { y: 0.722 });
  builder.cylinder('metal', 0.028, 0.028, 0.7, { y: 0.37 }, 10);
  builder.cylinder('metal', 0.22, 0.24, 0.025, { y: 0.0125 });
  const density = DENSITY[builder.level];
  const side = random() < 0.5 ? -1 : 1;
  if (density.props >= 1) {
    // A cup and saucer to one side: the north and south edges belong to the diners' plates.
    const angle = (random() - 0.5) * 0.5 + (side < 0 ? Math.PI : 0);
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
      { x: -side * radius * 0.5, y: 0.7625, z: 0, ry: 0.4 },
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
function buildEscalatorGeometry(
  shape: FixtureShape,
  direction: 'up' | 'down',
  detail: DetailLevel,
): SlotGeometries {
  const builder = new PartBuilder(detail);
  addEscalator(builder, shape, direction, direction === 'up');
  return builder.build();
}

function addEscalator(
  builder: PartBuilder,
  shape: FixtureShape,
  direction: 'up' | 'down',
  withSlab: boolean,
): void {
  const detail = builder.level;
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
  if (withSlab) {
    // Slab of the first floor over the top of the escalator.
    builder.box('plaster', halfX * 2 + 0.4, 0.3, 1.6, { y: totalRise + 1.6, z: -halfZ + 0.8 });
  }
}

// ---------------------------------------------------------------------------------------------
// TASK-042 atrium dressing
// ---------------------------------------------------------------------------------------------

/**
 * Glass-walled café pavilion: black steel frame, glass on the east, west and south sides, a solid
 * back bar on the north side and a planted roof rim. The door in the south side sits where
 * `MALL_PAVILION` says, so the collider and the picture agree.
 */
function buildPavilion(builder: PartBuilder, shape: FixtureShape): void {
  const { halfX, halfZ } = shape;
  const height = 3.5;
  const frame = 0.07;
  const doorHalf = MALL_PAVILION.doorHalfWidth;
  const doorAt = MALL_PAVILION.doorCenterX - (MALL_PAVILION.minX + MALL_PAVILION.maxX) / 2;

  const wall = (
    length: number,
    at: { x: number; z: number },
    turn: number,
    withBase = true,
  ): void => {
    const common = { x: at.x, z: at.z, ry: turn };
    builder.box('glass', length, height - 0.2, 0.025, { ...common, y: 0.2 + (height - 0.2) / 2 });
    builder.box('dark', length, frame, 0.09, { ...common, y: height });
    if (withBase) builder.box('dark', length, 0.2, 0.1, { ...common, y: 0.1 });
    builder.box('dark', length, 0.05, 0.07, { ...common, y: 2.2 });
    const posts = Math.max(1, Math.round(length / 1.9));
    for (let index = 0; index <= posts; index += 1) {
      const offset = -length / 2 + (length * index) / posts;
      builder.box('dark', frame, height, 0.09, {
        x: at.x + (turn === 0 ? offset : 0),
        y: height / 2,
        z: at.z + (turn === 0 ? 0 : offset),
      });
    }
  };

  // East and west walls.
  wall(halfZ * 2, { x: halfX - 0.05, z: 0 }, Math.PI / 2);
  wall(halfZ * 2, { x: -halfX + 0.05, z: 0 }, Math.PI / 2);
  // South wall with the door gap.
  const gapStart = doorAt - doorHalf;
  const gapEnd = doorAt + doorHalf;
  wall(gapStart + halfX, { x: (-halfX + gapStart) / 2, z: halfZ - 0.05 }, 0);
  wall(halfX - gapEnd, { x: (gapEnd + halfX) / 2, z: halfZ - 0.05 }, 0);
  builder.box('dark', doorHalf * 2, 0.7, 0.12, { x: doorAt, y: height - 0.35, z: halfZ - 0.05 });
  for (const side of [-1, 1]) {
    builder.box('dark', 0.1, height, 0.12, {
      x: doorAt + side * doorHalf,
      y: height / 2,
      z: halfZ - 0.05,
    });
  }
  // North side: the solid back bar wall with a warm wood face and a steel cap.
  builder.box('woodDark', halfX * 2, height, 0.2, { y: height / 2, z: -halfZ + 0.1 });
  builder.box('dark', halfX * 2 + 0.1, 0.1, 0.3, { y: height + 0.05, z: -halfZ + 0.1 });

  // Roof rim: a dark slab all round with a planted strip, so the cafe reads from above.
  const rim = 0.8;
  const roofY = height + 0.1;
  builder.box('dark', halfX * 2 + rim, 0.14, rim, { y: roofY, z: halfZ + rim / 2 - 0.2 });
  builder.box('dark', rim, 0.14, halfZ * 2 + rim, { x: halfX + rim / 2 - 0.2, y: roofY });
  builder.box('dark', rim, 0.14, halfZ * 2 + rim, { x: -halfX - rim / 2 + 0.2, y: roofY });
  const random = seededRandom(hashString(shape.id));
  const strip = (x: number, z: number, w: number, d: number): void => {
    builder.box('soil', w, 0.2, d, { x, y: roofY + 0.17, z });
    const lumps = builder.level === 'low' ? 3 : Math.round((w * d) / 0.18);
    for (let index = 0; index < lumps; index += 1) {
      builder.sphere(
        index % 3 === 0 ? 'leafLight' : 'leaf',
        0.16 + random() * 0.1,
        {
          x: x + (random() - 0.5) * w,
          y: roofY + 0.36 + random() * 0.08,
          z: z + (random() - 0.5) * d,
        },
        [1.1, 0.8, 1.1],
      );
    }
  };
  strip(0, halfZ + rim / 2 - 0.2, halfX * 2 + rim - 0.2, 0.5);
  strip(halfX + rim / 2 - 0.2, 0, 0.5, halfZ * 2 + rim - 0.2);
  strip(-halfX - rim / 2 + 0.2, 0, 0.5, halfZ * 2 + rim - 0.2);
  // Sign slab over the door; the lettering comes from the sign layer.
  builder.box('dark', 4.2, 0.9, 0.16, { x: doorAt, y: height + 0.75, z: halfZ + 0.2 });

  // Open roof grid so the camera still sees the interior.
  const rafters = builder.level === 'low' ? 3 : 6;
  for (let index = 0; index < rafters; index += 1) {
    const x = -halfX + 0.4 + (index * (halfX * 2 - 0.8)) / (rafters - 1);
    builder.box('dark', 0.07, 0.08, halfZ * 2 - 0.2, { x, y: height + 0.04 });
  }
  if (builder.level !== 'low') {
    for (let index = 0; index < 6; index += 1) {
      const x = -halfX + 1.2 + (index * (halfX * 2 - 2.4)) / 5;
      for (const z of [-halfZ + 1.4, halfZ - 1.4]) {
        builder.cylinder('metal', 0.005, 0.005, 0.5, { x, y: height - 0.2, z }, 4);
        builder.sphere('light', 0.11, { x, y: height - 0.55, z });
      }
    }
  }
  // Planters flanking the door outside.
  for (const side of [-1, 1]) {
    builder.box(
      'stone',
      0.7,
      0.55,
      0.45,
      { x: doorAt + side * (doorHalf + 0.85), y: 0.275, z: halfZ + 0.3 },
      0.04,
    );
    builder.sphere(
      'leaf',
      0.3,
      { x: doorAt + side * (doorHalf + 0.85), y: 0.8, z: halfZ + 0.3 },
      [1, 1.1, 1],
    );
  }
}

/** A polished chrome ring on a stone plinth. */
function buildSculpture(builder: PartBuilder, shape: FixtureShape): void {
  const radius = Math.min(shape.halfX, shape.halfZ) * 0.95;
  builder.cylinder('stone', radius * 0.75, radius * 0.85, 0.42, { y: 0.21 });
  builder.cylinder('metal', radius * 0.2, radius * 0.2, 0.8, { y: 0.78 }, 10);
  const sides = roundnessTubular(builder.level);
  builder.add('chrome', new THREE.TorusGeometry(radius, 0.1, sides.tube, sides.ring), {
    y: 0.7 + radius,
    ry: 0.65,
  });
  builder.sphere('chrome', 0.2, { x: 0.12, y: 0.75 + radius, z: -0.08 });
}

function roundnessTubular(detail: DetailLevel): { tube: number; ring: number } {
  switch (detail) {
    case 'low':
      return { tube: 6, ring: 16 };
    case 'medium':
      return { tube: 8, ring: 28 };
    case 'high':
      return { tube: 12, ring: 44 };
    default:
      return { tube: 16, ring: 64 };
  }
}

/** Round information desk with a lit hoop above it. */
function buildInfoDesk(builder: PartBuilder, shape: FixtureShape): void {
  const radius = Math.min(shape.halfX, shape.halfZ) - 0.1;
  builder.cylinder('dark', radius, radius, 0.12, { y: 0.06 });
  builder.cylinder('ceramic', radius - 0.08, radius - 0.08, 0.92, { y: 0.58 });
  builder.cylinder('woodDark', radius - 0.05, radius - 0.05, 0.3, { y: 0.4 });
  builder.cylinder('stone', radius + 0.1, radius + 0.1, 0.06, { y: 1.07 });
  // Staff-side monitor, brochure rack and a bell.
  builder.box('dark', 0.5, 0.32, 0.04, { x: 0, y: 1.3, z: -radius * 0.45, rx: -0.2 }, 0.01);
  builder.cylinder('metal', 0.02, 0.02, 0.18, { y: 1.19, z: -radius * 0.45 }, 6);
  builder.cylinder('brass', 0.05, 0.05, 0.03, { x: 0.5, y: 1.12, z: radius * 0.3 }, 10);
  for (let index = 0; index < 3; index += 1) {
    builder.box('red', 0.1, 0.14, 0.02, { x: -0.5 + index * 0.13, y: 1.17, z: radius * 0.35 });
  }
  // Lit hoop on four slim posts, text comes from the sign layer.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      builder.cylinder(
        'metal',
        0.02,
        0.02,
        1.7,
        { x: sx * radius * 0.7, y: 1.9, z: sz * radius * 0.7 },
        6,
      );
    }
  }
  const ring = roundnessTubular(builder.level);
  builder.add('light', new THREE.TorusGeometry(radius * 0.95, 0.045, 6, ring.ring), {
    y: 2.75,
    rx: Math.PI / 2,
  });
}

/** Round pool with jets and a wide stone seat edge. */
function buildFountainPool(builder: PartBuilder, shape: FixtureShape): void {
  const { halfX, halfZ } = shape;
  const rim = 0.32;
  const rimHeight = 0.48;
  builder.box('ceramic', halfX * 2 - rim, 0.3, halfZ * 2 - rim, { y: 0.15 });
  builder.box('stone', halfX * 2, rimHeight, rim, { y: rimHeight / 2, z: -halfZ + rim / 2 }, 0.04);
  builder.box('stone', halfX * 2, rimHeight, rim, { y: rimHeight / 2, z: halfZ - rim / 2 }, 0.04);
  builder.box(
    'stone',
    rim,
    rimHeight,
    halfZ * 2 - rim * 2,
    { x: -halfX + rim / 2, y: rimHeight / 2 },
    0.04,
  );
  builder.box(
    'stone',
    rim,
    rimHeight,
    halfZ * 2 - rim * 2,
    { x: halfX - rim / 2, y: rimHeight / 2 },
    0.04,
  );
  builder.box('water', halfX * 2 - rim * 2, 0.02, halfZ * 2 - rim * 2, { y: 0.38 });
  // Jets down the long axis, tallest in the middle.
  const jets = builder.level === 'low' ? 3 : 7;
  for (let index = 0; index < jets; index += 1) {
    const t = (index / (jets - 1)) * 2 - 1;
    const x = t * (halfX - 0.9);
    const jet = 0.55 + (1 - Math.abs(t)) * 0.95;
    builder.cylinder('chrome', 0.04, 0.05, 0.12, { x, y: 0.4 }, 8);
    builder.cylinder('water', 0.012, 0.035, jet, { x, y: 0.42 + jet / 2 }, 8);
    if (builder.level !== 'low') {
      builder.sphere('water', 0.055, { x, y: 0.44 + jet }, [1, 0.8, 1]);
      builder.floorPlane('water', 0.7, 0.7, { x, y: 0.385 });
    }
  }
  // A few coins on the pool floor for the wishing.
  if (builder.level === 'high' || builder.level === 'ultra') {
    for (let index = 0; index < 6; index += 1) {
      builder.cylinder(
        'brass',
        0.03,
        0.03,
        0.006,
        { x: -1.8 + index * 0.7, y: 0.31, z: index % 2 ? 0.5 : -0.4 },
        10,
      );
    }
  }
}

/**
 * Decorative escalator deck: a low stone plinth ringed by a glass balustrade with a slim
 * escalator rising towards -z. Solid, never a floor opening.
 */
function buildEscalatorWell(builder: PartBuilder, shape: FixtureShape): void {
  const { halfX, halfZ } = shape;
  builder.box('stone', halfX * 2, 0.16, halfZ * 2, { y: 0.08 }, 0.03);
  const rail = 1.05;
  const sides: [number, number, number, number][] = [
    [0, -halfZ + 0.06, halfX * 2, 0],
    [0, halfZ - 0.06, halfX * 2, 0],
    [-halfX + 0.06, 0, halfZ * 2, Math.PI / 2],
    [halfX - 0.06, 0, halfZ * 2, Math.PI / 2],
  ];
  for (const [x, z, length, turn] of sides) {
    builder.box('glass', length, rail - 0.2, 0.02, { x, y: 0.16 + (rail - 0.2) / 2, z, ry: turn });
    builder.cylinder(
      'metal',
      0.022,
      0.022,
      length,
      { x, y: rail, z, ry: turn, rz: Math.PI / 2 },
      10,
    );
    const posts = Math.max(2, Math.round(length / 1.8));
    for (let index = 0; index <= posts; index += 1) {
      const offset = -length / 2 + (length * index) / posts;
      builder.box('metal', 0.05, rail - 0.1, 0.05, {
        x: x + (turn === 0 ? offset : 0),
        y: 0.16 + (rail - 0.1) / 2,
        z: z + (turn === 0 ? 0 : offset),
      });
    }
  }
  const inner = {
    id: shape.id,
    kind: shape.kind,
    halfX: Math.min(halfX - 0.3, 1.3),
    halfZ: halfZ - 0.3,
  };
  const lift = new PartBuilder(builder.level);
  addEscalator(lift, inner, 'up', false);
  const built = lift.build();
  for (const slot of Object.keys(built) as MallSlot[]) {
    const geometry = built[slot];
    if (geometry) builder.add(slot, geometry, { y: 0.16 });
  }
}

/** Burger-style food kiosk: red body, canopy, menu board. Front faces +z. */
function buildFoodKiosk(builder: PartBuilder, shape: FixtureShape): void {
  const { halfX, halfZ } = shape;
  builder.box('red', halfX * 2, 1.05, halfZ * 2 - 0.2, { y: 0.525, z: -0.1 }, 0.05);
  builder.box('stone', halfX * 2 + 0.2, 0.06, halfZ * 2 + 0.2, { y: 1.08, z: -0.05 }, 0.02);
  builder.box('dark', halfX * 2, 0.12, 0.1, { y: 0.06, z: halfZ - 0.05 });
  // Back wall, canopy and menu panels.
  builder.box('dark', halfX * 2 - 0.1, 2.6, 0.12, { y: 1.3 + 0.05, z: -halfZ + 0.12 });
  builder.box('red', halfX * 2, 0.34, halfZ * 2 - 0.1, { y: 2.85, z: -0.1 }, 0.05);
  builder.box('red', halfX * 2 - 0.2, 0.06, halfZ * 2 - 0.3, { y: 3.04, z: -0.1 });
  for (const side of [-1, 1]) {
    builder.cylinder(
      'metal',
      0.04,
      0.04,
      2.8,
      { x: side * (halfX - 0.08), y: 1.4, z: halfZ - 0.2 },
      8,
    );
  }
  const panels = Math.max(3, Math.floor((halfX * 2 - 1) / 1.3));
  const pitch = (halfX * 2 - 1.4) / Math.max(1, panels - 1);
  for (let index = 0; index < panels; index += 1) {
    builder.box('light', 0.95, 0.55, 0.04, {
      x: -halfX + 0.7 + index * pitch,
      y: 1.95,
      z: -halfZ + 0.22,
    });
  }
  // Warmers, a fryer basket and trays on the counter.
  builder.box('metal', 0.6, 0.3, 0.4, { x: -halfX + 0.8, y: 1.26, z: -0.15 }, 0.03);
  builder.box('metal', 0.5, 0.2, 0.4, { x: halfX - 0.8, y: 1.21, z: -0.15 }, 0.03);
  if (builder.level !== 'low') {
    for (let index = 0; index < 5; index += 1) {
      builder.cylinder('cloth4', 0.07, 0.07, 0.05, { x: -0.6 + index * 0.3, y: 1.14, z: 0.15 }, 10);
      builder.cylinder(
        'woodDark',
        0.065,
        0.065,
        0.03,
        { x: -0.6 + index * 0.3, y: 1.18, z: 0.15 },
        10,
      );
    }
  }
}

/** White tech demo island: a low plinth with tablets and a hero display. */
function buildKioskIsland(builder: PartBuilder, shape: FixtureShape): void {
  const { halfX, halfZ } = shape;
  builder.box('dark', halfX * 2 - 0.1, 0.12, halfZ * 2 - 0.1, { y: 0.06 }, 0.02);
  builder.box('ceramic', halfX * 2, 0.78, halfZ * 2, { y: 0.51 }, 0.07);
  builder.box('stone', halfX * 2 + 0.06, 0.04, halfZ * 2 + 0.06, { y: 0.92 }, 0.02);
  const devices = Math.max(2, Math.round((halfX * 2) / 0.7));
  for (let index = 0; index < devices; index += 1) {
    const x = -halfX + 0.4 + (index * (halfX * 2 - 0.8)) / Math.max(1, devices - 1);
    builder.box('dark', 0.36, 0.02, 0.24, { x, y: 0.96, z: halfZ * 0.15, rx: -0.15 }, 0.01);
    builder.box('light', 0.32, 0.005, 0.2, { x, y: 0.975, z: halfZ * 0.15 - 0.002, rx: -0.15 });
    builder.box('metal', 0.04, 0.12, 0.04, { x, y: 1.0, z: -halfZ * 0.4 });
  }
  // Hero screen on a stand at the back of the island.
  builder.box('metal', 0.06, 0.55, 0.06, { y: 1.2, z: -halfZ * 0.55 });
  builder.box('dark', 0.9, 0.52, 0.04, { y: 1.65, z: -halfZ * 0.55 }, 0.01);
  builder.box('light', 0.82, 0.44, 0.01, { y: 1.65, z: -halfZ * 0.55 + 0.025 });
}

/** Fenced play area: rubber tiles, a slide tower, springers and a low climbing arch. */
function buildPlayground(builder: PartBuilder, shape: FixtureShape): void {
  const { halfX, halfZ } = shape;
  builder.box('cloth2', halfX * 2 - 0.2, 0.06, halfZ * 2 - 0.2, { y: 0.03 });
  builder.box('cloth3', halfX * 1.1, 0.065, halfZ * 1.1, { y: 0.032, x: -0.6, z: 0.4 });
  // Fence: posts, a rail and a gap for the entrance at the front.
  const post = 0.05;
  const rail = (length: number, at: { x: number; z: number }, turn: number): void => {
    builder.box('woodDark', length, 0.06, 0.05, { ...at, y: 1.0, ry: turn });
    builder.box('woodDark', length, 0.06, 0.05, { ...at, y: 0.55, ry: turn });
    const slats = Math.max(2, Math.round(length / 0.35));
    if (builder.level === 'low') return;
    for (let index = 0; index <= slats; index += 1) {
      const offset = -length / 2 + (length * index) / slats;
      builder.box('wood', post, 0.95, post, {
        x: at.x + (turn === 0 ? offset : 0),
        y: 0.5,
        z: at.z + (turn === 0 ? 0 : offset),
      });
    }
  };
  rail(halfX * 2 - 0.2, { x: 0, z: -halfZ + 0.12 }, 0);
  rail(halfX * 2 - 0.2, { x: 0, z: halfZ - 0.12 }, 0);
  rail(halfZ * 2 - 0.5, { x: -halfX + 0.12, z: 0 }, Math.PI / 2);
  rail(halfZ * 2 - 0.5, { x: halfX - 0.12, z: 0 }, Math.PI / 2);

  // Tower with a slide.
  const towerX = -halfX * 0.45;
  const towerZ = -halfZ * 0.35;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      builder.box('metal', 0.1, 2.1, 0.1, { x: towerX + sx * 0.7, y: 1.05, z: towerZ + sz * 0.7 });
    }
  }
  builder.box('woodDark', 1.5, 0.08, 1.5, { x: towerX, y: 1.2, z: towerZ });
  builder.box('red', 1.9, 0.16, 1.9, { x: towerX, y: 2.18, z: towerZ }, 0.05);
  builder.cylinder('cloth3', 0, 1.15, 0.7, { x: towerX, y: 2.55, z: towerZ }, 4);
  const slide = 3.1;
  builder.box(
    'cloth4',
    0.7,
    0.07,
    slide,
    {
      x: towerX + 1.9 * 0 + 0,
      y: 1.1,
      z: towerZ + 0.95 + (slide / 2) * 0.92,
      rx: 0.62,
    },
    0.02,
  );
  for (const side of [-1, 1]) {
    builder.box('red', 0.06, 0.2, slide, {
      x: towerX + side * 0.36,
      y: 1.2,
      z: towerZ + 0.95 + (slide / 2) * 0.92,
      rx: 0.62,
    });
  }
  // Ladder.
  for (let index = 0; index < 6; index += 1) {
    builder.box('metal', 0.55, 0.035, 0.035, {
      x: towerX,
      y: 0.25 + index * 0.33,
      z: towerZ - 0.85,
    });
  }
  // Spring riders.
  for (let index = 0; index < 3; index += 1) {
    const x = halfX * 0.2 + index * 1.2;
    builder.cylinder('metal', 0.03, 0.03, 0.5, { x, y: 0.3, z: halfZ * 0.4 }, 6);
    builder.sphere(
      index % 2 ? 'cloth1' : 'red',
      0.26,
      { x, y: 0.7, z: halfZ * 0.4 },
      [1.3, 0.9, 0.8],
    );
    builder.sphere('cloth4', 0.12, { x: x + 0.28, y: 0.86, z: halfZ * 0.4 });
  }
  // Climbing arch.
  builder.add('metal', new THREE.TorusGeometry(0.8, 0.04, 6, 20, Math.PI), {
    x: halfX * 0.5,
    y: 0.04,
    z: -halfZ * 0.4,
  });
}

/** Large shade tree in a stone planter with up-lighting. */
function buildTreePlanter(builder: PartBuilder, shape: FixtureShape): void {
  const { halfX, halfZ } = shape;
  const random = seededRandom(hashString(shape.id));
  builder.box('stone', halfX * 2, 0.55, halfZ * 2, { y: 0.275 }, 0.06);
  builder.box('stone', halfX * 2 + 0.1, 0.06, halfZ * 2 + 0.1, { y: 0.58 }, 0.02);
  builder.box('soil', halfX * 2 - 0.2, 0.04, halfZ * 2 - 0.2, { y: 0.58 });
  bigTree(builder, 0, 0, 3.1 + random() * 0.5, random, 0.5);
  if (builder.level !== 'low') {
    for (let index = 0; index < 8; index += 1) {
      const angle = (index / 8) * Math.PI * 2;
      const x = Math.cos(angle) * (halfX - 0.2);
      const z = Math.sin(angle) * (halfZ - 0.2);
      builder.sphere(index % 3 === 0 ? 'flowerC' : index % 2 ? 'flowerA' : 'flowerB', 0.07, {
        x,
        y: 0.66,
        z,
      });
      if (index % 2 === 0) {
        builder.cylinder('metal', 0.045, 0.055, 0.08, { x: x * 0.72, y: 0.62, z: z * 0.72 }, 8);
        builder.sphere('light', 0.035, { x: x * 0.72, y: 0.68, z: z * 0.72 });
      }
    }
  }
}

/** Slim lamp post with a warm lantern head. */
function buildLampPost(builder: PartBuilder, shape: FixtureShape): void {
  const radius = Math.min(shape.halfX, shape.halfZ);
  builder.cylinder('metal', radius, radius * 1.15, 0.12, { y: 0.06 }, 10);
  builder.cylinder('metal', radius * 0.38, radius * 0.5, 3.6, { y: 1.9 }, 8);
  builder.cylinder('brass', radius * 0.6, radius * 0.6, 0.06, { y: 3.65 }, 10);
  builder.cylinder('light', radius * 0.9, radius * 0.9, 0.34, { y: 3.85 }, 10);
  builder.cylinder('metal', 0, radius * 1.2, 0.14, { y: 4.1 }, 10);
}

/** Directory totem: a tall slim screen with a lit face towards +z. */
function buildTotem(builder: PartBuilder, shape: FixtureShape): void {
  const { halfX, halfZ } = shape;
  builder.box('dark', halfX * 2, 0.12, halfZ * 2, { y: 0.06 });
  builder.box('metal', halfX * 2 - 0.06, 2.05, halfZ * 2 - 0.04, { y: 1.1 }, 0.03);
  builder.box('light', halfX * 2 - 0.2, 1.55, 0.02, { y: 1.35, z: halfZ - 0.02 });
  builder.box('dark', halfX * 2 - 0.14, 0.28, 0.02, { y: 0.45, z: halfZ - 0.005 });
  builder.box('dark', halfX * 2, 0.08, halfZ * 2, { y: 2.16 });
}

type ShopTheme = 'tech' | 'fashion' | 'home' | 'books' | 'toys';

function shopTheme(id: string): ShopTheme {
  for (const theme of ['tech', 'fashion', 'books', 'toys'] as const) {
    if (id.includes(theme)) return theme;
  }
  return 'home';
}

/**
 * Walk-in shop block in a side wall (window shopping, no entry). Faces +x; the long axis runs
 * along z and the block is `2 * halfX` deep. Dark fascia, glass front and a themed interior
 * (tech islands under blue neon, fashion rails, sofas and lamps, bookcases, toy bins) so the
 * hall reads like a real mall. The lettering comes from the sign layer.
 */
function buildShopWindow(builder: PartBuilder, shape: FixtureShape): void {
  const { halfX, halfZ } = shape;
  const length = halfZ * 2;
  const height = 4.6;
  const front = halfX - 0.05;
  const theme = shopTheme(shape.id);
  const random = seededRandom(hashString(shape.id));
  const shell =
    (slot: 'dark' | 'plaster' | 'metal' | 'light' | 'glass' | 'woodDark') =>
    (w: number, h: number, d: number, at: { x?: number; y?: number; z?: number }) =>
      builder.box(slot, d, h, w, at);
  const dark = shell('dark');
  const glass = shell('glass');
  const light = shell('light');
  const metal = shell('metal');
  const wood = shell('woodDark');
  const plaster = shell('plaster');
  const cloths = ['cloth1', 'cloth2', 'cloth3', 'cloth4'] as const;
  const lowDetail = builder.level === 'low';
  const depth = halfX * 2 - 0.3;

  // Dark fascia, kick plate and the pilasters at each end.
  dark(length, 1.3, 0.24, { x: front - 0.1, y: height - 0.65 });
  dark(length, 0.7, 0.2, { x: front - 0.1, y: 0.35 });
  for (const side of [-1, 1]) {
    dark(0.5, height, 0.26, { x: front - 0.1, y: height / 2, z: side * (halfZ - 0.25) });
  }
  // Glass front with a transom and mullions.
  const glassTop = height - 1.3;
  glass(length - 1.0, glassTop - 0.7, 0.02, { x: front - 0.02, y: 0.7 + (glassTop - 0.7) / 2 });
  metal(length - 1.0, 0.06, 0.07, { x: front - 0.02, y: 0.7 });
  metal(length - 1.0, 0.06, 0.07, { x: front - 0.02, y: glassTop - 0.05 });
  const bays = Math.max(2, Math.round(length / 1.8));
  for (let index = 1; index < bays; index += 1) {
    metal(0.06, glassTop - 0.7, 0.07, {
      x: front - 0.02,
      y: 0.7 + (glassTop - 0.7) / 2,
      z: -halfZ + 0.5 + (index * (length - 1.0)) / bays,
    });
  }

  // Interior shell: warm floor, side walls and a lit back wall.
  builder.floorPlane('wood', depth, length - 0.4, { x: -0.05, y: 0.03 });
  for (const side of [-1, 1]) {
    plaster(0.16, height, depth, { x: -0.1, y: height / 2, z: side * (halfZ - 0.08) });
  }
  light(length - 1.0, height - 1.9, 0.04, { x: -halfX + 0.12, y: 2.55 });
  for (const lane of [-1, 1]) {
    builder.box('light', depth - 0.5, 0.06, 0.04, {
      x: -0.1,
      y: height - 1.35,
      z: lane * (halfZ - 0.5),
    });
  }

  // Shelving on the back wall with staged goods.
  const items = lowDetail ? 4 : 11;
  const shelfRows = theme === 'books' ? [0.55, 1.1, 1.65, 2.2, 2.75] : [1.1, 1.9, 2.7];
  for (const shelfY of shelfRows) {
    wood(length - 1.2, 0.05, 0.4, { x: -halfX + 0.35, y: shelfY });
    for (let index = 0; index < items; index += 1) {
      const slot = cloths[Math.floor(random() * 4)]!;
      const tall = theme === 'books' ? 0.32 : 0.25 + random() * 0.25;
      builder.box(
        slot,
        theme === 'books' ? 0.11 : 0.3,
        tall,
        theme === 'books' ? 0.26 : 0.24,
        {
          x: -halfX + 0.35,
          y: shelfY + 0.03 + tall / 2,
          z: -halfZ + 0.8 + (index * (length - 1.6)) / Math.max(1, items - 1),
        },
        0.02,
      );
    }
  }

  // Themed floor furniture.
  const lanes = [-halfZ * 0.55, 0, halfZ * 0.55];
  if (theme === 'tech') {
    for (const [index, z] of lanes.entries()) {
      const x = index === 1 ? -0.4 : 0.5;
      builder.box('ceramic', 2.2, 0.85, 1.0, { x, y: 0.45, z }, 0.06);
      builder.box('stone', 2.26, 0.04, 1.06, { x, y: 0.9, z });
      if (lowDetail) continue;
      for (let device = 0; device < 3; device += 1) {
        builder.box('dark', 0.28, 0.02, 0.2, { x: x - 0.7 + device * 0.7, y: 0.94, z, rx: -0.15 });
        builder.box('light', 0.24, 0.005, 0.16, {
          x: x - 0.7 + device * 0.7,
          y: 0.955,
          z: z - 0.002,
          rx: -0.15,
        });
      }
      builder.box('dark', 0.9, 0.5, 0.04, { x: x - 0.9, y: 1.55, z, ry: 0 }, 0.01);
      builder.box('neon', 0.82, 0.42, 0.01, { x: x - 0.88, y: 1.55, z });
    }
    builder.box('neon', 0.05, 0.05, length - 1.2, { x: front - 0.4, y: height - 1.45 });
    builder.box('neon', 0.05, 1.5, 0.05, { x: -halfX + 0.14, y: 2.9, z: -halfZ * 0.4 });
    builder.box('neon', 0.05, 1.5, 0.05, { x: -halfX + 0.14, y: 2.9, z: halfZ * 0.4 });
  } else if (theme === 'fashion') {
    for (const [index, z] of lanes.entries()) {
      const x = index === 1 ? 0 : 0.9;
      builder.cylinder('metal', 0.02, 0.02, 1.5, { x, y: 0.75, z: z - 0.9 }, 6);
      builder.cylinder('metal', 0.02, 0.02, 1.5, { x, y: 0.75, z: z + 0.9 }, 6);
      builder.cylinder('metal', 0.018, 0.018, 1.8, { x, y: 1.5, z, rx: Math.PI / 2 }, 6);
      const garments = lowDetail ? 4 : 9;
      for (let garment = 0; garment < garments; garment += 1) {
        builder.box(
          cloths[(garment + index) % 4]!,
          0.08,
          0.7 + random() * 0.15,
          0.34,
          { x, y: 1.1, z: z - 0.8 + (garment * 1.6) / Math.max(1, garments - 1) },
          0.02,
        );
      }
    }
    for (const z of [-halfZ * 0.3, halfZ * 0.3]) {
      builder.cylinder('metal', 0.18, 0.2, 0.05, { x: -1.7, y: 0.05, z }, 12);
      builder.cylinder('ceramic', 0.1, 0.14, 1.15, { x: -1.7, y: 0.65, z }, 10);
      builder.sphere('ceramic', 0.1, { x: -1.7, y: 1.35, z });
    }
  } else if (theme === 'books') {
    for (const z of [-halfZ * 0.4, halfZ * 0.4]) {
      builder.box('woodDark', 3.0, 1.7, 0.5, { x: -0.3, y: 0.85, z }, 0.03);
      for (let row = 0; row < 3; row += 1) {
        const spines = lowDetail ? 5 : 14;
        for (let spine = 0; spine < spines; spine += 1) {
          builder.box(
            cloths[Math.floor(random() * 4)]!,
            0.1,
            0.3,
            0.22,
            { x: -1.7 + (spine * 2.8) / Math.max(1, spines - 1), y: 0.55 + row * 0.5, z },
            0.01,
          );
        }
      }
    }
    builder.box('wood', 1.0, 0.7, 1.6, { x: 1.0, y: 0.35, z: 0 }, 0.04);
  } else if (theme === 'toys') {
    for (const z of lanes) {
      builder.box('cloth1', 1.4, 0.5, 1.0, { x: 0.2, y: 0.27, z }, 0.05);
      for (let toy = 0; toy < (lowDetail ? 3 : 7); toy += 1) {
        builder.sphere(cloths[toy % 4]!, 0.14 + random() * 0.08, {
          x: -0.3 + random() * 1.0,
          y: 0.6,
          z: z + (random() - 0.5) * 0.7,
        });
      }
    }
  } else {
    // Home & living: a sofa group on a rug, a floor lamp and a sideboard.
    builder.floorPlane('rug', 3.2, 3.0, { x: 0.5, y: 0.04, z: -halfZ * 0.3 });
    builder.box('fabric', 0.9, 0.5, 2.4, { x: 1.6, y: 0.32, z: -halfZ * 0.3 }, 0.1);
    builder.box('fabric', 0.3, 0.7, 2.4, { x: 2.0, y: 0.5, z: -halfZ * 0.3 }, 0.08);
    builder.box('wood', 0.7, 0.35, 1.0, { x: 0.3, y: 0.18, z: -halfZ * 0.3 }, 0.04);
    builder.cylinder('metal', 0.02, 0.02, 1.7, { x: 1.4, y: 0.85, z: halfZ * 0.1 }, 6);
    builder.sphere('light', 0.2, { x: 1.4, y: 1.8, z: halfZ * 0.1 }, [1, 0.8, 1]);
    builder.box('woodDark', 0.5, 0.8, 2.2, { x: -1.4, y: 0.4, z: halfZ * 0.45 }, 0.03);
    builder.box('wood', 1.1, 0.4, 1.4, { x: 0.6, y: 0.2, z: halfZ * 0.55 }, 0.04);
  }

  // Pendant downlights.
  if (!lowDetail) {
    for (let index = 0; index < 5; index += 1) {
      builder.sphere('light', 0.08, {
        x: front - 0.9,
        y: height - 1.5,
        z: -halfZ + 0.9 + (index * (length - 1.8)) / 4,
      });
    }
  }
}

/**
 * Open bed showroom (TASK-055): floor, three walls and front piers that mirror the explicit
 * colliders in the world config, plus wall lamps and nightstands. The beds are seating.
 */
function buildShowroom(builder: PartBuilder, shape: FixtureShape): void {
  const { halfX, halfZ } = shape;
  const height = 4.5;
  const wall = 0.25;
  const pier = 1.2;
  builder.floorPlane('wood', halfX * 2 - wall * 2, halfZ * 2 - wall, { y: 0.02, z: wall / 2 });
  builder.box('plaster', halfX * 2, height, wall, { y: height / 2, z: -halfZ + wall / 2 });
  for (const side of [-1, 1]) {
    builder.box('plaster', wall, height, halfZ * 2, {
      x: side * (halfX - wall / 2),
      y: height / 2,
    });
    builder.box('plaster', pier, height, 0.3, {
      x: side * (halfX - pier / 2),
      y: height / 2,
      z: halfZ - 0.15,
    });
  }
  builder.box('plaster', halfX * 2, 1.0, 0.3, { y: height - 0.5, z: halfZ - 0.15 });
  // Warm accent band on the back wall behind the headboards.
  builder.box('light', halfX * 2 - 1.2, 0.08, 0.04, { y: 2.6, z: -halfZ + wall + 0.03 });
  const lowDetail = builder.level === 'low';
  for (const x of [-2.6, 0, 2.6]) {
    builder.floorPlane('rug', 2.6, 1.6, { x, y: 0.03, z: -halfZ + 1.45 });
    if (!lowDetail) {
      builder.sphere('light', 0.12, { x: x - 0.75, y: 1.9, z: -halfZ + wall + 0.15 }, [1, 0.7, 1]);
    }
  }
  for (const x of [-1.3, 1.3]) {
    builder.box('woodDark', 0.4, 0.45, 0.32, { x, y: 0.225, z: -halfZ + wall + 0.2 }, 0.02);
  }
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
  pavilion: buildPavilion,
  sculpture: buildSculpture,
  infoDesk: buildInfoDesk,
  fountainPool: buildFountainPool,
  foodKiosk: buildFoodKiosk,
  kioskIsland: buildKioskIsland,
  playground: buildPlayground,
  treePlanter: buildTreePlanter,
  lampPost: buildLampPost,
  totem: buildTotem,
  shopWindow: buildShopWindow,
  escalatorWell: buildEscalatorWell,
  showroom: buildShowroom,
  ...HOME_FIXTURE_BUILDERS,
};

/** The shape in its own frame: a quarter turn swaps the sides of the world footprint. */
export function localFixtureShape(item: WorldFixture): FixtureShape {
  const { id, kind, halfX, halfZ, rotation = 0 } = item;
  const quarter = Math.abs(Math.sin(rotation)) > 0.5;
  return { id, kind, halfX: quarter ? halfZ : halfX, halfZ: quarter ? halfX : halfZ };
}

/** Adds one fixture to a builder. */
export function drawFixture(
  builder: PartBuilder,
  shape: FixtureShape & { readonly kind: Exclude<FixtureKind, 'escalator'> },
): void {
  BUILDERS[shape.kind](builder, shape);
}

/** Builds the merged per-slot geometry of one fixture. The caller owns disposal. */
export function buildFixtureGeometry(
  shape: FixtureShape,
  detail: DetailLevel,
  direction: 'up' | 'down' = 'up',
): SlotGeometries {
  if (shape.kind === 'escalator') return buildEscalatorGeometry(shape, direction, detail);
  if (shape.kind === 'foodKiosk' && shape.halfZ > shape.halfX) {
    // A restaurant that runs along z faces +x: build it along x and turn it a quarter.
    const builder = new PartBuilder(detail);
    buildFoodKiosk(builder, { ...shape, halfX: shape.halfZ, halfZ: shape.halfX });
    const slots = builder.build();
    for (const geometry of Object.values(slots)) geometry?.rotateY(Math.PI / 2);
    return slots;
  }
  const builder = new PartBuilder(detail);
  BUILDERS[shape.kind](builder, shape);
  return builder.build();
}
