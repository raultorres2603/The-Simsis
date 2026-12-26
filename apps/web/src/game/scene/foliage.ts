/**
 * Pure foliage layout, level-of-detail, and authored-coverage helpers.
 *
 * The nine trees and seven bushes keep their authored positions, cluster
 * offsets, scales, and palette indices. This module expands those definitions
 * into world-space instanced transforms, selects deterministic leaf-card
 * clusters per LOD level, and computes the authored area ratios that bound
 * overdraw. It performs no rendering and holds no React state.
 */

import * as THREE from 'three';

export type FoliageLevel = 'near' | 'mid' | 'far';

export type FoliageKind = 'tree' | 'bush';

/** Existing canopy palette; the only canopy colour source. */
export const GREEN_CANOPIES = ['#6fa564', '#7fb36f', '#5f9558', '#8cbc77', '#77aa66'] as const;
export const PINK_CANOPIES = [
  '#f2a9bd',
  '#f7c2cf',
  '#eb92ab',
  '#f9d3dc',
  '#e88aa6',
  '#fbdde5',
] as const;

export interface CanopyClusterDefinition {
  readonly position: readonly [number, number, number];
  readonly scale: readonly [number, number, number];
  readonly material: number;
}

/** Fixed green canopy clusters, authored in tree-local space. */
export const SHADE_CLUSTERS: readonly CanopyClusterDefinition[] = [
  { position: [0, 2.28, 0], scale: [1.05, 0.95, 1], material: 0 },
  { position: [0.72, 2.55, 0.18], scale: [0.8, 0.75, 0.8], material: 1 },
  { position: [-0.62, 2.42, -0.18], scale: [0.76, 0.72, 0.74], material: 2 },
  { position: [0.06, 2.98, -0.05], scale: [0.7, 0.65, 0.7], material: 3 },
  { position: [0.32, 2.0, -0.62], scale: [0.62, 0.58, 0.6], material: 4 },
  { position: [-0.34, 1.96, 0.56], scale: [0.56, 0.52, 0.54], material: 1 },
];

/** Fixed cherry canopy clusters, authored in tree-local space. */
export const CHERRY_CLUSTERS: readonly CanopyClusterDefinition[] = [
  { position: [0, 2.32, 0], scale: [1.08, 1.0, 1.05], material: 5 },
  { position: [0.72, 2.6, 0.18], scale: [0.84, 0.8, 0.84], material: 6 },
  { position: [-0.66, 2.46, -0.18], scale: [0.82, 0.78, 0.8], material: 7 },
  { position: [0.1, 3.06, -0.06], scale: [0.76, 0.7, 0.76], material: 8 },
  { position: [0.38, 2.06, -0.62], scale: [0.64, 0.6, 0.62], material: 9 },
  { position: [-0.46, 2.12, 0.58], scale: [0.62, 0.58, 0.6], material: 10 },
  { position: [0.96, 2.16, 0.5], scale: [0.52, 0.5, 0.52], material: 6 },
  { position: [-0.94, 2.96, 0.14], scale: [0.46, 0.44, 0.46], material: 8 },
  { position: [0.56, 3.26, 0.04], scale: [0.42, 0.4, 0.42], material: 9 },
  { position: [-0.18, 3.4, -0.1], scale: [0.38, 0.36, 0.38], material: 10 },
];

/** Fixed bush clusters, authored in bush-local space. */
export const BUSH_CLUSTERS: readonly CanopyClusterDefinition[] = [
  { position: [0, 0.34, 0], scale: [1.1, 0.8, 1], material: 0 },
  { position: [0.38, 0.3, 0.12], scale: [0.85, 0.7, 0.8], material: 1 },
  { position: [-0.32, 0.26, -0.08], scale: [0.8, 0.65, 0.75], material: 2 },
  { position: [0.05, 0.56, -0.18], scale: [0.56, 0.5, 0.56], material: 1 },
];

/** The existing bush placement rotation rule: index * 0.9 radians. */
const BUSH_ROTATION_STEP = 0.9;

/** Authored coverage bounds from the specification. */
export const MAX_CARD_AREA_RATIO = 1.25;
export const MAX_NEAR_COMBINED_RATIO = 1.75;

export const FOLIAGE_CORE_SCALE: Readonly<Record<FoliageLevel, number>> = {
  near: 0.7,
  mid: 0.85,
  far: 1,
};

/**
 * Base icosahedron radius used by the opaque core instances. The authored
 * core scales multiply this inner radius so the core stays a smaller mass
 * inside the card cross; a radius-1 base would fully contain the cards and
 * hide every leaf silhouette at near/mid detail.
 */
export const FOLIAGE_CORE_BASE_RADIUS = 0.5;

/** Two world units of hysteresis on both LOD thresholds. */
const FOLIAGE_LOD_HYSTERESIS = 2;

/** Card dimensions relative to the original cluster ellipse. */
const CARD_WIDTH_FACTOR = 1.35;
const CARD_HEIGHT_FACTOR = 1.15;

/** Deterministic golden-angle rotation step per cluster card. */
const CARD_ROTATION_STEP = 2.399963229728653;

export interface FoliageTreePlacement {
  readonly key: string;
  readonly position: readonly [number, number];
  readonly scale?: number;
  readonly rotation?: number;
  readonly pink?: boolean;
}

export interface FoliageBushPlacement {
  readonly position: readonly [number, number];
  readonly scale?: number;
  readonly pink?: boolean;
}

/**
 * The nine trees and seven bushes of the plaza. Positions are world X/Z; the
 * values, scales, rotations, and palette flags are the original authored
 * placements and must not drift.
 */
export const TREES: readonly FoliageTreePlacement[] = [
  { key: 'cherry-west', position: [-14.2, -1.1], scale: 1.35, rotation: 0.4, pink: true },
  { key: 'west-1', position: [-15.4, 3.8], scale: 1.1, rotation: 1.8 },
  { key: 'west-2', position: [-14.6, 12.4], scale: 1.25, rotation: 0.9 },
  { key: 'east-1', position: [14.6, 0.8], scale: 1.2, rotation: 2.3 },
  { key: 'east-2', position: [15.1, 12.2], scale: 1.05, rotation: 1.2 },
  { key: 'north-east', position: [5.2, -14.3], scale: 1.15, rotation: 2.9 },
  { key: 'north-west', position: [-4.5, -14.6], scale: 1.25, rotation: 0.2 },
  { key: 'south-center', position: [3.1, 15.2], scale: 1.0, rotation: 1.4, pink: true },
  { key: 'south-west', position: [-15.2, 17.8], scale: 1.2, rotation: 2.2 },
];

export const BUSHES: readonly FoliageBushPlacement[] = [
  { position: [-5.2, -3.7], scale: 0.85 },
  { position: [-12.6, 3.2], scale: 1.0 },
  { position: [6.2, 4.1], scale: 0.72, pink: true },
  { position: [13.9, 4.6], scale: 0.9 },
  { position: [-7.4, 11.6], scale: 0.8 },
  { position: [4.8, 12.9], scale: 0.75 },
  { position: [12.4, -2.6], scale: 0.65 },
];

export interface FoliageInstance {
  readonly position: readonly [number, number, number];
  readonly quaternion: readonly [number, number, number, number];
  readonly scale: readonly [number, number, number];
  readonly color: string;
}

export interface FoliageClusterInstance extends FoliageInstance {
  readonly placementIndex: number;
  readonly placementKey: string;
  readonly kind: FoliageKind;
  readonly clusterIndex: number;
  readonly cardRotationY: number;
}

export interface FoliagePlacementLayout {
  readonly key: string;
  readonly kind: FoliageKind;
  readonly position: readonly [number, number];
  readonly clusters: readonly FoliageClusterInstance[];
}

export interface FoliageLayout {
  readonly placements: readonly FoliagePlacementLayout[];
  readonly clusters: readonly FoliageClusterInstance[];
  readonly trunks: readonly FoliageInstance[];
  readonly branches: readonly FoliageInstance[];
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);

function colorForMaterial(material: number): string {
  if (material >= 5) {
    return PINK_CANOPIES[material - 5] ?? PINK_CANOPIES[0];
  }
  return GREEN_CANOPIES[material] ?? GREEN_CANOPIES[0];
}

function bushColorForCluster(clusterIndex: number, pink: boolean): string {
  // The original bush meshes indexed a combined 11-entry material array.
  const palette: readonly string[] = [...GREEN_CANOPIES, ...PINK_CANOPIES];
  const offset = pink ? 5 : 0;
  const localIndex = clusterIndex === 1 || clusterIndex === 3 ? 1 : clusterIndex === 2 ? 2 : 0;
  return palette[offset + localIndex] ?? palette[0]!;
}

interface Decomposed {
  readonly position: [number, number, number];
  readonly quaternion: [number, number, number, number];
  readonly scale: [number, number, number];
}

function decompose(matrix: THREE.Matrix4): Decomposed {
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  matrix.decompose(position, quaternion, scale);
  return {
    position: [position.x, position.y, position.z],
    quaternion: [quaternion.x, quaternion.y, quaternion.z, quaternion.w],
    scale: [scale.x, scale.y, scale.z],
  };
}

function parentMatrix(
  placement: FoliageTreePlacement | FoliageBushPlacement,
  rotation: number,
  scale: number,
): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(placement.position[0], 0, placement.position[1]),
    new THREE.Quaternion().setFromAxisAngle(Y_AXIS, rotation),
    new THREE.Vector3(scale, scale, scale),
  );
}

/**
 * Expands the fixed tree and bush definitions into world-space instanced
 * transforms. Order is stable: trees first, then bushes; clusters keep their
 * authored order.
 */
export function createFoliageLayout(
  trees: readonly FoliageTreePlacement[],
  bushes: readonly FoliageBushPlacement[],
): FoliageLayout {
  const placements: FoliagePlacementLayout[] = [];
  const clusters: FoliageClusterInstance[] = [];
  const trunks: FoliageInstance[] = [];
  const branches: FoliageInstance[] = [];

  const trunkGeometryMatrix = new THREE.Matrix4();
  const branchMatrices = [
    new THREE.Matrix4().compose(
      new THREE.Vector3(0.16, 1.6, 0),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -0.55)),
      new THREE.Vector3(0.85, 0.95, 0.85),
    ),
    new THREE.Matrix4().compose(
      new THREE.Vector3(-0.18, 1.55, 0.05),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, 0, 0.65)),
      new THREE.Vector3(0.8, 0.85, 0.8),
    ),
    new THREE.Matrix4().compose(
      new THREE.Vector3(0, 1.48, -0.18),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.72, 0, 0)),
      new THREE.Vector3(0.7, 0.75, 0.7),
    ),
  ];

  trees.forEach((tree, placementIndex) => {
    const scale = tree.scale ?? 1;
    const rotation = tree.rotation ?? 0;
    const parent = parentMatrix(tree, rotation, scale);
    const placementClusters: FoliageClusterInstance[] = [];
    const definitions = tree.pink ? CHERRY_CLUSTERS : SHADE_CLUSTERS;

    definitions.forEach((cluster, clusterIndex) => {
      const local = new THREE.Matrix4().compose(
        new THREE.Vector3(cluster.position[0], cluster.position[1], cluster.position[2]),
        new THREE.Quaternion(),
        new THREE.Vector3(cluster.scale[0], cluster.scale[1], cluster.scale[2]),
      );
      const instance = decompose(parent.clone().multiply(local));
      const value: FoliageClusterInstance = {
        ...instance,
        placementIndex,
        placementKey: tree.key,
        kind: 'tree',
        clusterIndex,
        cardRotationY: rotation + clusterIndex * CARD_ROTATION_STEP,
        color: colorForMaterial(cluster.material),
      };
      placementClusters.push(value);
      clusters.push(value);
    });

    trunks.push({
      ...decompose(parent.clone().multiply(trunkGeometryMatrix.clone().makeTranslation(0, 0.9, 0))),
      color: '#7b5a43',
    });
    for (const branchMatrix of branchMatrices) {
      branches.push({
        ...decompose(parent.clone().multiply(branchMatrix)),
        color: '#7b5a43',
      });
    }

    placements.push({
      key: tree.key,
      kind: 'tree',
      position: tree.position,
      clusters: placementClusters,
    });
  });

  bushes.forEach((bush, bushIndex) => {
    const scale = bush.scale ?? 1;
    const rotation = bushIndex * BUSH_ROTATION_STEP;
    const parent = parentMatrix(bush, rotation, scale);
    const placementIndex = trees.length + bushIndex;
    const placementClusters: FoliageClusterInstance[] = [];

    BUSH_CLUSTERS.forEach((cluster, clusterIndex) => {
      const local = new THREE.Matrix4().compose(
        new THREE.Vector3(cluster.position[0], cluster.position[1], cluster.position[2]),
        new THREE.Quaternion(),
        new THREE.Vector3(cluster.scale[0], cluster.scale[1], cluster.scale[2]),
      );
      const instance = decompose(parent.clone().multiply(local));
      const value: FoliageClusterInstance = {
        ...instance,
        placementIndex,
        placementKey: `bush-${bushIndex}`,
        kind: 'bush',
        clusterIndex,
        cardRotationY: rotation + clusterIndex * CARD_ROTATION_STEP,
        color: bushColorForCluster(clusterIndex, bush.pink ?? false),
      };
      placementClusters.push(value);
      clusters.push(value);
    });

    placements.push({
      key: `bush-${bushIndex}`,
      kind: 'bush',
      position: bush.position,
      clusters: placementClusters,
    });
  });

  return { placements, clusters, trunks, branches };
}

/**
 * Resolves one placement's LOD with two world units of hysteresis. Passing the
 * previous level keeps the state from oscillating inside the band.
 */
export function resolveFoliageLod(
  distance: number,
  previous: FoliageLevel | null,
  thresholds: readonly [number, number],
  hysteresis = FOLIAGE_LOD_HYSTERESIS,
): FoliageLevel {
  const [near, far] = thresholds;

  if (previous === 'near') {
    if (distance <= near + hysteresis) return 'near';
    return distance > far ? 'far' : 'mid';
  }
  if (previous === 'far') {
    if (distance > far - hysteresis) return 'far';
    return distance <= near ? 'near' : 'mid';
  }
  // Mid or the first sample.
  if (distance <= near) return 'near';
  if (distance > far) return 'far';
  return 'mid';
}

/** Squared XZ distance from the follow target to a placement. */
function placementDistanceSquared(
  placement: FoliagePlacementLayout,
  followX: number,
  followZ: number,
): number {
  const dx = placement.position[0] - followX;
  const dz = placement.position[1] - followZ;
  return dx * dx + dz * dz;
}

/**
 * Recomputes every placement level and reports whether anything changed, so
 * the renderer can skip matrix work on unchanged samples.
 */
export function assignFoliageLevels(
  layout: FoliageLayout,
  followX: number,
  followZ: number,
  thresholds: readonly [number, number],
  previous: readonly FoliageLevel[] | null,
): { levels: FoliageLevel[]; changed: boolean } {
  let changed = previous === null || previous.length !== layout.placements.length;
  const levels = layout.placements.map((placement, index) => {
    const distance = Math.sqrt(placementDistanceSquared(placement, followX, followZ));
    const level = resolveFoliageLod(distance, previous?.[index] ?? null, thresholds);
    if (level !== previous?.[index]) changed = true;
    return level;
  });
  return { levels, changed };
}

/** Resolution and resource partition for the near GLB replacements. */
export interface FoliagePartition {
  /** Placement indices whose procedural geometry is replaced by a ready GLB. */
  readonly hiddenPlacements: ReadonlySet<number>;
  /** Trunk instances that remain procedural, in authored order. */
  readonly trunks: readonly FoliageInstance[];
  /** Branch instances that remain procedural, in authored order. */
  readonly branches: readonly FoliageInstance[];
  /** Clusters whose placement remains procedural (mid/far/loading/error). */
  readonly clusters: readonly FoliageClusterInstance[];
}

/**
 * Removes the procedural instances of near placements whose GLB is ready.
 * Authored placements, cluster order, and every non-hidden instance stay
 * byte-for-byte identical; only the compacted active arrays change.
 */
export function partitionFoliageInstances(
  layout: FoliageLayout,
  levels: readonly FoliageLevel[],
  readyNearPlacementIndices: readonly number[],
): FoliagePartition {
  const hidden = new Set<number>();
  for (const index of readyNearPlacementIndices) {
    if (levels[index] === 'near') hidden.add(index);
  }

  const trunks: FoliageInstance[] = [];
  const branches: FoliageInstance[] = [];
  layout.placements.forEach((placement, placementIndex) => {
    if (hidden.has(placementIndex)) return;
    if (placement.kind === 'tree') {
      const trunk = layout.trunks[placementIndex];
      if (trunk) trunks.push(trunk);
      for (let branch = 0; branch < 3; branch += 1) {
        const value = layout.branches[placementIndex * 3 + branch];
        if (value) branches.push(value);
      }
    }
  });

  return {
    hiddenPlacements: hidden,
    trunks,
    branches,
    clusters: layout.clusters.filter((cluster) => !hidden.has(cluster.placementIndex)),
  };
}

/** Deterministic card selection: all, even cluster indices, or none. */
export function selectCardClusters(
  clusters: readonly FoliageClusterInstance[],
  levels: readonly FoliageLevel[],
): readonly FoliageClusterInstance[] {
  return clusters.filter((cluster) => {
    const level = levels[cluster.placementIndex] ?? 'far';
    if (level === 'near') return true;
    if (level === 'mid') return cluster.clusterIndex % 2 === 0;
    return false;
  });
}

/** Core scale for the resolved level. */
export function coreScaleForLevel(level: FoliageLevel): number {
  return FOLIAGE_CORE_SCALE[level];
}

export function foliageCardWidth(cluster: FoliageClusterInstance): number {
  return CARD_WIDTH_FACTOR * cluster.scale[0];
}

export function foliageCardHeight(cluster: FoliageClusterInstance): number {
  return CARD_HEIGHT_FACTOR * Math.max(cluster.scale[1], cluster.scale[2]);
}

/**
 * Sum of card quad areas divided by the sum of the original cluster ellipse
 * areas. Authored overdraw proxy, not a GPU measurement.
 */
export function cardAreaRatio(clusters: readonly FoliageClusterInstance[]): number {
  let cardArea = 0;
  let ellipseArea = 0;
  for (const cluster of clusters) {
    cardArea += 2 * foliageCardWidth(cluster) * foliageCardHeight(cluster);
    ellipseArea += Math.PI * cluster.scale[0] * cluster.scale[1];
  }
  return cardArea / ellipseArea;
}

/**
 * Combined authored near coverage: opaque core (0.70 scale) plus both card
 * quads over the original ellipse area.
 */
export function nearCombinedRatio(clusters: readonly FoliageClusterInstance[]): number {
  let combinedArea = 0;
  let ellipseArea = 0;
  const coreScale = FOLIAGE_CORE_SCALE.near * FOLIAGE_CORE_BASE_RADIUS;
  for (const cluster of clusters) {
    const ellipse = Math.PI * cluster.scale[0] * cluster.scale[1];
    const core = Math.PI * cluster.scale[0] * coreScale * cluster.scale[1] * coreScale;
    combinedArea += core + 2 * foliageCardWidth(cluster) * foliageCardHeight(cluster);
    ellipseArea += ellipse;
  }
  return combinedArea / ellipseArea;
}

/** Shared two-quad vertical cross: four triangles, complete six-leaf atlas. */
export function createFoliageCardGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [
        // Quad A, facing local Z.
        -0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0,
        // Quad B, facing local X.
        0, -0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0, 0.5, -0.5,
      ],
      3,
    ),
  );
  geometry.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      // Out of the crown and up, as if each corner were on a ball of leaves (TASK-083).
      [
        -0.5, 0.35, 0.8, 0.5, 0.35, 0.8, 0.5, 0.85, 0.2, -0.5, 0.85, 0.2, 0.8, 0.35, -0.5, 0.8,
        0.35, 0.5, 0.2, 0.85, 0.5, 0.2, 0.85, -0.5,
      ],
      3,
    ),
  );
  geometry.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1], 2),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  geometry.computeBoundingSphere();
  return geometry;
}
