/**
 * TASK-024 composite canopy: pure envelope, cluster, card, core, hash, count,
 * and coverage helpers (spec sections 4.4 and 8.2).
 *
 * Pure TypeScript: no React, no loader, no network, no DOM, no `Math.random`,
 * no `Date`/`performance`, and no `Math.sin`-based hashing. Every export is
 * deterministic and side-effect free, so a higher tier strictly adds cards in
 * directions the lower tier already used and never moves an existing card.
 */

import { GREEN_CANOPIES, PINK_CANOPIES } from './foliage';
import {
  CANOPY_CARD_COUNTS,
  CANOPY_CARD_EDGE_RATIO,
  CANOPY_CARD_REACH_FACTOR,
  CANOPY_CLUSTER_COUNT,
  CANOPY_ENVELOPE,
  CANOPY_SHELL_COUNT,
  CANOPY_SHELL_RADIUS_FACTORS,
  CARD_TILT_MAX,
  COMPOSITE_CORE_SCALE,
  COMPOSITE_KIND,
  MODEL_SEED,
  type Bounds3,
  type CanopyTier,
  type CompositeModelKey,
} from './glbModels';

export type { CompositeModelKey, CanopyTier, Bounds3 } from './glbModels';

export {
  CANOPY_CARD_COUNTS,
  CANOPY_CARD_EDGE_RATIO,
  CANOPY_CARD_REACH_FACTOR,
  CANOPY_CLUSTER_COUNT,
  CANOPY_COVERAGE_BAND,
  CANOPY_SHELL_COUNT,
  CANOPY_SHELL_RADIUS_FACTORS,
  CARD_TILT_MAX,
  COMPOSITE_CORE_SCALE,
  MODEL_SEED,
} from './glbModels';

/**
 * Golden-angle rotation step. `foliage.ts` keeps the same literal as a
 * module-private `CARD_ROTATION_STEP` (it is not exported, so the authored
 * procedural path stays byte-identical); a unit test reads that source and
 * fails if the two literals ever drift apart.
 */
const CARD_ROTATION_STEP = 2.399963229728653;
/** Second, independent golden-ratio sequence for the yaw. */
const YAW_SEQUENCE = 0.7548776662466927;
/** Third golden-ratio sequence for the vertical direction. */
const DIRECTION_SEQUENCE = 0.6180339887498949;

/** Lowest allowed normalised vertical direction, so cards do not hang below. */
const Y_NORM_FLOOR = -0.35;

export type CompositeVariant = 'green' | 'pink';

export interface CanopyClusterDefinition {
  /** Normalised centre offset in the inner-envelope space, `[-1, 1]^3`. */
  readonly u: readonly [number, number, number];
  /** Normalised radius triple in the inner-envelope space, `(0, 1]^3`. */
  readonly s: readonly [number, number, number];
}

/**
 * Cluster tables in normalized inner-envelope space (locked). The invariant
 * `|u_i| + s_i <= 1` holds on every axis, and the extreme clusters satisfy
 * equality on the axes that let the composite reach the fitted envelope.
 */
export const CANOPY_CLUSTER_LAYOUT: Readonly<
  Record<'tree' | 'shrub', readonly CanopyClusterDefinition[]>
> = {
  tree: [
    { u: [0, 0.1, 0], s: [0.66, 0.7, 0.66] },
    { u: [0.46, 0.26, 0.1], s: [0.54, 0.52, 0.52] },
    { u: [-0.46, 0.22, -0.12], s: [0.54, 0.5, 0.52] },
    { u: [0.04, 0.54, -0.04], s: [0.46, 0.46, 0.46] },
    { u: [0.2, -0.16, -0.48], s: [0.44, 0.42, 0.52] },
    { u: [-0.22, -0.2, 0.48], s: [0.42, 0.4, 0.52] },
  ],
  shrub: [
    { u: [0, 0.06, 0], s: [0.64, 0.66, 0.64] },
    { u: [0.44, 0.12, 0.44], s: [0.56, 0.54, 0.56] },
    { u: [-0.44, 0.02, -0.44], s: [0.56, 0.52, 0.56] },
    { u: [0.05, 0.48, -0.16], s: [0.44, 0.52, 0.44] },
  ],
};

export interface CanopyEnvelopeDerived {
  readonly center: readonly [number, number, number];
  readonly radii: readonly [number, number, number];
  readonly meanRadius: number;
  readonly cardEdge: number;
  readonly reach: number;
  readonly innerRadii: readonly [number, number, number];
}

export interface CompositeCardInstance {
  readonly position: readonly [number, number, number];
  readonly quaternion: readonly [number, number, number, number];
  readonly scale: readonly [number, number, number];
  readonly color: string;
}

export interface CompositeCoreInstance {
  readonly position: readonly [number, number, number];
  readonly scale: readonly [number, number, number];
  readonly color: string;
}

/** Derives the inner envelope from the static canopy bounds. */
export function canopyEnvelope(bounds: Bounds3, edgeRatio: number): CanopyEnvelopeDerived {
  const center: [number, number, number] = [
    (bounds.min[0] + bounds.max[0]) / 2,
    (bounds.min[1] + bounds.max[1]) / 2,
    (bounds.min[2] + bounds.max[2]) / 2,
  ];
  const radii: [number, number, number] = [
    (bounds.max[0] - bounds.min[0]) / 2,
    (bounds.max[1] - bounds.min[1]) / 2,
    (bounds.max[2] - bounds.min[2]) / 2,
  ];
  const meanRadius = (radii[0] + radii[1] + radii[2]) / 3;
  const cardEdge = edgeRatio * meanRadius;
  const reach = (cardEdge / 2) * CANOPY_CARD_REACH_FACTOR;
  const innerRadii: [number, number, number] = [
    radii[0] - reach,
    radii[1] - reach,
    radii[2] - reach,
  ];
  return { center, radii, meanRadius, cardEdge, reach, innerRadii };
}

function fract(value: number): number {
  return value - Math.floor(value);
}

/**
 * Deterministic 32-bit hash of `(model, clusterIndex, cardIndex)` using only
 * `Math.imul` and bit operations, so the value is bit-identical on every
 * JavaScript engine. Returns `h` in `[0, 1)`.
 */
export function canopyHash(
  model: CompositeModelKey,
  clusterIndex: number,
  cardIndex: number,
): number {
  let x =
    (MODEL_SEED[model] ^
      Math.imul(clusterIndex + 1, 0x9e3779b1) ^
      Math.imul(cardIndex + 1, 0x85ebca6b)) >>>
    0;
  x ^= x >>> 15;
  x = Math.imul(x, 0x2c1b3c6d) >>> 0;
  x ^= x >>> 12;
  x = Math.imul(x, 0x297a2d39) >>> 0;
  x ^= x >>> 15;
  return (x >>> 0) / 4294967296;
}

function outerColor(variant: CompositeVariant): string {
  return variant === 'pink' ? PINK_CANOPIES[1] : GREEN_CANOPIES[1];
}

function innerColor(variant: CompositeVariant): string {
  return variant === 'pink' ? PINK_CANOPIES[0] : GREEN_CANOPIES[0];
}

/** Number of cards a placement receives on a tier. */
export function canopyCardCount(model: CompositeModelKey, tier: CanopyTier): number {
  return CANOPY_CARD_COUNTS[COMPOSITE_KIND[model]][tier];
}

/**
 * Builds every card and core instance for one placement, in **source units**.
 * The direction, yaw, and tilt depend only on the card index `i`, never on the
 * card count `N`, so a higher tier adds outer cards without moving the inner
 * ones.
 */
export function canopyClusterInstances(
  model: CompositeModelKey,
  tier: CanopyTier,
  variant: CompositeVariant,
): { cards: readonly CompositeCardInstance[]; cores: readonly CompositeCoreInstance[] } {
  const kind = COMPOSITE_KIND[model];
  const layout = CANOPY_CLUSTER_LAYOUT[kind];
  const clusterCount = CANOPY_CLUSTER_COUNT[kind];
  const count = canopyCardCount(model, tier);
  const envelope = canopyEnvelope(CANOPY_ENVELOPE[model], CANOPY_CARD_EDGE_RATIO[model]);
  const { center, innerRadii, cardEdge } = envelope;

  const clusterCenters = layout.map(
    (cluster) =>
      [
        center[0] + cluster.u[0] * innerRadii[0],
        center[1] + cluster.u[1] * innerRadii[1],
        center[2] + cluster.u[2] * innerRadii[2],
      ] as const,
  );
  const clusterRadii = layout.map(
    (cluster) =>
      [
        cluster.s[0] * innerRadii[0],
        cluster.s[1] * innerRadii[1],
        cluster.s[2] * innerRadii[2],
      ] as const,
  );

  const cards: CompositeCardInstance[] = [];
  for (let i = 0; i < count; i += 1) {
    const clusterIndex = i % clusterCount;
    const shellIndex = Math.floor(i / clusterCount) % CANOPY_SHELL_COUNT;
    const phi = i * CARD_ROTATION_STEP;
    let yNorm = 1 - 2 * fract(i * DIRECTION_SEQUENCE);
    if (yNorm < Y_NORM_FLOOR) yNorm = Y_NORM_FLOOR;
    const r = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
    const d: readonly [number, number, number] = [r * Math.cos(phi), yNorm, r * Math.sin(phi)];
    const shell = CANOPY_SHELL_RADIUS_FACTORS[shellIndex]!;
    const clusterCenter = clusterCenters[clusterIndex]!;
    const radii = clusterRadii[clusterIndex]!;
    const position: readonly [number, number, number] = [
      clusterCenter[0] + d[0] * radii[0] * shell,
      clusterCenter[1] + d[1] * radii[1] * shell,
      clusterCenter[2] + d[2] * radii[2] * shell,
    ];

    const yaw = fract(i * YAW_SEQUENCE) * Math.PI * 2;
    const tilt = (canopyHash(model, clusterIndex, i) - 0.5) * 2 * CARD_TILT_MAX;
    // Q = Q_y(yaw) * Q_x(tilt)
    const halfTilt = tilt / 2;
    const halfYaw = yaw / 2;
    const sx = Math.sin(halfTilt);
    const cx = Math.cos(halfTilt);
    const sy = Math.sin(halfYaw);
    const cy = Math.cos(halfYaw);
    const quaternion: readonly [number, number, number, number] = [
      sx * cy,
      cx * sy,
      -sx * sy,
      cx * cy,
    ];

    cards.push({
      position,
      quaternion,
      scale: [cardEdge, cardEdge, cardEdge],
      color: shellIndex === 0 ? outerColor(variant) : innerColor(variant),
    });
  }

  const cores: CompositeCoreInstance[] = clusterCenters.map((clusterCenter, index) => {
    const radii = clusterRadii[index]!;
    return {
      position: clusterCenter,
      scale: [
        radii[0] * COMPOSITE_CORE_SCALE,
        radii[1] * COMPOSITE_CORE_SCALE,
        radii[2] * COMPOSITE_CORE_SCALE,
      ],
      color: innerColor(variant),
    };
  });

  return { cards, cores };
}

/**
 * Authored overdraw proxy in the sense of `cardAreaRatio`: the two card quads
 * of `createFoliageCardGeometry` are counted separately. It is not a GPU
 * measurement and does not replace the frame-time gate.
 */
export function canopyCoverageRatio(model: CompositeModelKey, tier: CanopyTier): number {
  const count = canopyCardCount(model, tier);
  const ratio = CANOPY_CARD_EDGE_RATIO[model];
  return (count * 2 * ratio * ratio) / (4 * Math.PI);
}

/** Corner points of the shared two-quad vertical card cross, before scaling. */
const CARD_CORNERS: readonly (readonly [number, number, number])[] = [
  [-0.5, -0.5, 0],
  [0.5, -0.5, 0],
  [0.5, 0.5, 0],
  [-0.5, 0.5, 0],
  [0, -0.5, -0.5],
  [0, -0.5, 0.5],
  [0, 0.5, 0.5],
  [0, 0.5, -0.5],
];

function rotate(
  q: readonly [number, number, number, number],
  v: readonly [number, number, number],
): readonly [number, number, number] {
  const [x, y, z, w] = q;
  const [vx, vy, vz] = v;
  const tx = 2 * (y * vz - z * vy);
  const ty = 2 * (z * vx - x * vz);
  const tz = 2 * (x * vy - y * vx);
  return [
    vx + w * tx + (y * tz - z * ty),
    vy + w * ty + (z * tx - x * tz),
    vz + w * tz + (x * ty - y * tx),
  ];
}

/**
 * Axis-aligned bounding box of every card corner and core extent, in source
 * units. Used by the containment test and by the evidence.
 */
export function canopyBoundingBox(model: CompositeModelKey, tier: CanopyTier): Bounds3 {
  const { cards, cores } = canopyClusterInstances(model, tier, 'green');
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const grow = (x: number, y: number, z: number) => {
    min[0] = Math.min(min[0], x);
    min[1] = Math.min(min[1], y);
    min[2] = Math.min(min[2], z);
    max[0] = Math.max(max[0], x);
    max[1] = Math.max(max[1], y);
    max[2] = Math.max(max[2], z);
  };
  for (const card of cards) {
    for (const corner of CARD_CORNERS) {
      const scaled: readonly [number, number, number] = [
        corner[0] * card.scale[0],
        corner[1] * card.scale[1],
        corner[2] * card.scale[2],
      ];
      const rotated = rotate(card.quaternion, scaled);
      grow(
        card.position[0] + rotated[0],
        card.position[1] + rotated[1],
        card.position[2] + rotated[2],
      );
    }
  }
  for (const core of cores) {
    // The core is a unit icosahedron scaled per axis, so its AABB half-extent
    // on each axis is exactly that axis scale.
    grow(
      core.position[0] - core.scale[0],
      core.position[1] - core.scale[1],
      core.position[2] - core.scale[2],
    );
    grow(
      core.position[0] + core.scale[0],
      core.position[1] + core.scale[1],
      core.position[2] + core.scale[2],
    );
  }
  return { min, max };
}
