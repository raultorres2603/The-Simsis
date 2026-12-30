import type { FixtureKind } from '@the-simsis/game-config';
import * as THREE from 'three';
import type { LeafMotion, PartBuilder } from '../mall/geometryKit';

/**
 * The shower, the toilet and the bathtub (TASK-073, TASK-091), in the frame of `homeFixtures.ts`. The sizes that who
 * uses them needs are here too, so that the hands find what is drawn.
 */
export type BathroomFixtureKind = Extract<FixtureKind, 'shower' | 'toilet' | 'bathtub'>;

interface Footprint {
  readonly halfX: number;
  readonly halfZ: number;
}

/** Height of what one stands on, and where the water comes from and is turned on. */
export const SHOWER = {
  tray: 0.08,
  head: { y: 2.01, z: 0.3 },
  /** From the back of the piece. */
  tap: { y: 1.1, z: 0.1 },
} as const;

function buildShower(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const { tray, head, tap } = SHOWER;
  builder.box('ceramic', halfX * 2, tray, halfZ * 2, { y: tray / 2 }, 0.02);
  builder.cylinder('chrome', 0.05, 0.05, 0.006, { y: tray + 0.004 });
  // Glass on the two open sides, low enough to see the shower behind it.
  builder.box('glass', 0.012, 1.8, halfZ * 2 - 0.04, { x: halfX - 0.02, y: 0.98 });
  builder.box('glass', halfX * 0.9, 1.8, 0.012, { x: -halfX * 0.5, y: 0.98, z: halfZ - 0.02 });
  builder.box('chrome', 0.025, 0.025, halfZ * 2, { x: halfX - 0.02, y: 1.89 });
  builder.box('chrome', halfX * 2, 0.025, 0.025, { y: 1.89, z: halfZ - 0.02 });
  builder.cylinder('chrome', 0.012, 0.012, 1.1, { y: 1.5, z: -halfZ + 0.05 }, 8);
  builder.box('chrome', 0.02, 0.02, 0.26, { y: 2.04, z: -halfZ + 0.17 });
  builder.cylinder('chrome', 0.1, 0.1, 0.02, { y: head.y + 0.01, z: -halfZ + head.z });
  builder.box('chrome', 0.2, 0.05, 0.05, { y: tap.y, z: -halfZ + tap.z - 0.04 }, 0.01);
}

/** The lid is at the height of a chair. The bowl is round, `ahead` of the middle of the piece. */
export const TOILET = {
  seat: 0.43,
  lid: 0.455,
  ahead: 0.1,
  water: 0.2,
  button: 0.812,
  tankFromBack: 0.095,
} as const;

export const TOILET_LID = {
  id: 'lid',
  hinge: [0, TOILET.lid, -0.11],
  motion: { axis: 'x', angle: -1.66 },
  handle: [0, TOILET.lid + 0.01, 0.29],
} as const satisfies LeafMotion;

function buildToilet(builder: PartBuilder, { halfX, halfZ }: Footprint): void {
  const width = halfX * 2;
  const bowl = width / 2 - 0.02;
  const sides = builder.level === 'low' ? 14 : 32;
  const { seat, lid, ahead: z, water, button } = TOILET;
  builder.box(
    'ceramic',
    width - 0.06,
    0.4,
    0.17,
    { y: 0.6, z: -halfZ + TOILET.tankFromBack },
    0.03,
  );
  builder.hollow(
    () => {
      builder.box('ceramic', width - 0.16, 0.38, 0.34, { y: 0.19, z: -0.06 }, 0.06);
      builder.cylinder('ceramic', bowl - 0.01, bowl - 0.08, 0.16, { y: 0.32, z }, sides);
      builder.cylinder('ceramic', bowl, bowl, 0.03, { y: 0.415, z }, sides);
    },
    () => {
      // Lower than the closed one: what is inside the bowl is over it.
      builder.box('ceramic', width - 0.16, water - 0.02, 0.34, { y: water / 2, z: -0.06 }, 0.06);
      builder.box('ceramic', width - 0.16, 0.36, 0.1, { y: 0.2, z: -0.18 }, 0.04);
      const profile = [
        [0, water - 0.03],
        [bowl - 0.12, water - 0.03],
        [bowl - 0.045, seat - 0.05],
        [bowl - 0.045, seat - 0.005],
        [bowl - 0.03, seat],
        [bowl, seat - 0.005],
        [bowl, seat - 0.03],
        [bowl - 0.015, seat - 0.04],
        [bowl - 0.08, 0.2],
        [bowl - 0.1, 0.05],
      ].map(([x, y]) => new THREE.Vector2(x, y));
      builder.add('ceramic', new THREE.LatheGeometry(profile.reverse(), sides), { z });
      builder.cylinder('water', bowl - 0.1, bowl - 0.1, 0.004, { y: water, z }, sides);
    },
  );
  builder.leaf(TOILET_LID, () => {
    builder.cylinder('ceramic', bowl, bowl, 0.022, { y: lid, z }, sides);
    builder.box('ceramic', width * 0.6, 0.026, 0.07, { y: lid, z: -0.09 }, 0.008);
  });
  builder.cylinder('chrome', 0.025, 0.025, 0.012, {
    y: button - 0.006,
    z: -halfZ + TOILET.tankFromBack,
  });
  if (builder.level === 'low') return;
  const roll = { x: halfX + 0.08, y: 0.66, z: -halfZ + 0.07, rz: Math.PI / 2 };
  builder.cylinder('ceramic', 0.05, 0.05, 0.1, roll, 14);
}

/** The bottom is where one stands and lies; the tap is on the edge of the front. */
export const BATHTUB = {
  rim: 0.58,
  floor: 0.13,
  tap: { x: 0.42, y: 0.74, z: 0.31 },
  full: 0.43,
} as const;

/** A rounded rectangle, `power` from an ellipse (2) towards a box. */
function tubRing(halfX: number, halfZ: number, y: number, sides: number): THREE.Vector3[] {
  const power = 3.4;
  return Array.from({ length: sides }, (_, side) => {
    const angle = (side / sides) * Math.PI * 2;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const bend = (value: number) => Math.sign(value) * Math.abs(value) ** (2 / power);
    return new THREE.Vector3(bend(cos) * halfX, y, bend(sin) * halfZ);
  });
}

/** Size of the inside of the bathtub at a height, from its bottom to its edge. */
export function insideTub(y: number, { halfX, halfZ }: Footprint): Footprint {
  const share = THREE.MathUtils.clamp(
    (y - BATHTUB.floor) / (BATHTUB.rim - 0.03 - BATHTUB.floor),
    0,
    1,
  );
  // The sides are steep and curve in at the bottom.
  const curve = share ** 0.45;
  return { halfX: halfX - 0.3 + 0.235 * curve, halfZ: halfZ - 0.15 + 0.095 * curve };
}

/** Rings from the ground outside, over the edge and down to the bottom inside. */
function tubShell(shape: Footprint, sides: number): THREE.BufferGeometry {
  const { halfX, halfZ } = shape;
  const { rim, floor } = BATHTUB;
  const inner = [rim - 0.03, 0.4, 0.27, 0.18, floor + 0.015, floor].map((y) => {
    const size = insideTub(y, shape);
    return tubRing(size.halfX, size.halfZ, y, sides);
  });
  const rings = [
    tubRing(halfX - 0.13, halfZ - 0.08, 0, sides),
    tubRing(halfX - 0.1, halfZ - 0.06, 0.06, sides),
    tubRing(halfX - 0.05, halfZ - 0.035, 0.34, sides),
    tubRing(halfX - 0.03, halfZ - 0.02, rim - 0.045, sides),
    tubRing(halfX, halfZ, rim - 0.03, sides),
    tubRing(halfX, halfZ, rim - 0.01, sides),
    tubRing(halfX - 0.015, halfZ - 0.015, rim, sides),
    tubRing(halfX - 0.055, halfZ - 0.045, rim, sides),
    ...inner,
    tubRing(0.001, 0.001, floor, sides),
  ];
  const points = rings.flat();
  const position = new Float32Array(points.length * 3);
  const uv = new Float32Array(points.length * 2);
  points.forEach((point, index) => {
    point.toArray(position, index * 3);
    uv.set([(index % sides) / sides, Math.floor(index / sides) / rings.length], index * 2);
  });
  const index: number[] = [];
  for (let ring = 0; ring + 1 < rings.length; ring += 1) {
    for (let side = 0; side < sides; side += 1) {
      const next = (side + 1) % sides;
      const [a, b] = [ring * sides + side, ring * sides + next];
      index.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function buildBathtub(builder: PartBuilder, shape: Footprint): void {
  const sides = { low: 20, medium: 36, high: 56, ultra: 72 }[builder.level];
  builder.add('ceramic', tubShell(shape, sides));
  const { tap, rim, floor } = BATHTUB;
  builder.cylinder('chrome', 0.03, 0.03, 0.006, { x: 0.45, y: floor + 0.004 });
  // On the edge: two feet, the bar with its handles, and the spout over the water.
  for (const x of [tap.x - 0.07, tap.x + 0.07]) {
    builder.cylinder(
      'chrome',
      0.013,
      0.018,
      tap.y - rim,
      { x, y: (tap.y + rim) / 2, z: tap.z },
      12,
    );
  }
  builder.cylinder('chrome', 0.018, 0.018, 0.2, { ...tap, rz: Math.PI / 2 }, 14);
  for (const x of [tap.x - 0.12, tap.x + 0.12]) {
    builder.cylinder('chrome', 0.026, 0.026, 0.035, { ...tap, x, rz: Math.PI / 2 }, 14);
  }
  builder.box('chrome', 0.03, 0.024, 0.15, { x: tap.x, y: tap.y - 0.012, z: tap.z - 0.08 }, 0.008);
}

export const BATHROOM_FIXTURE_BUILDERS: Record<
  BathroomFixtureKind,
  (builder: PartBuilder, shape: Footprint) => void
> = { shower: buildShower, toilet: buildToilet, bathtub: buildBathtub };
