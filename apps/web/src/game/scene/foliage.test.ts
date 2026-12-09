import { describe, expect, it } from 'vitest';
import {
  BUSHES,
  BUSH_CLUSTERS,
  CHERRY_CLUSTERS,
  FOLIAGE_CORE_SCALE,
  MAX_CARD_AREA_RATIO,
  MAX_NEAR_COMBINED_RATIO,
  SHADE_CLUSTERS,
  TREES,
  assignFoliageLevels,
  cardAreaRatio,
  coreScaleForLevel,
  createFoliageCardGeometry,
  createFoliageLayout,
  foliageCardHeight,
  foliageCardWidth,
  nearCombinedRatio,
  partitionFoliageInstances,
  resolveFoliageLod,
  selectCardClusters,
  type FoliageLevel,
} from './foliage';

const LOD_PAIRS: readonly (readonly [number, number])[] = [
  [10, 20],
  [15, 30],
  [20, 40],
  [25, 50],
];

describe('foliage layout', () => {
  it('preserves the nine trees and seven bushes with 90 authored clusters', () => {
    const layout = createFoliageLayout(TREES, BUSHES);
    expect(layout.placements).toHaveLength(16);
    expect(layout.clusters).toHaveLength(90);
    expect(layout.clusters.filter((cluster) => cluster.kind === 'tree')).toHaveLength(62);
    expect(layout.clusters.filter((cluster) => cluster.kind === 'bush')).toHaveLength(28);
    expect(layout.trunks).toHaveLength(9);
    expect(layout.branches).toHaveLength(27);

    expect(SHADE_CLUSTERS).toHaveLength(6);
    expect(CHERRY_CLUSTERS).toHaveLength(10);
    expect(BUSH_CLUSTERS).toHaveLength(4);
    expect(TREES.map((tree) => tree.key)).toEqual([
      'cherry-west',
      'west-1',
      'west-2',
      'east-1',
      'east-2',
      'north-east',
      'north-west',
      'south-center',
      'south-west',
    ]);
    expect(TREES.filter((tree) => tree.pink)).toHaveLength(2);
    expect(BUSHES).toHaveLength(7);
  });

  it('applies the placement translation, rotation, and uniform scale to clusters', () => {
    const layout = createFoliageLayout(TREES, BUSHES);
    const westOne = layout.placements[1]!;
    const cluster = westOne.clusters[1]!;
    // local [0.72, 2.55, 0.18] * scale 1.1, rotated by 1.8 rad around Y.
    expect(cluster.position[0]).toBeCloseTo(-15.387, 3);
    expect(cluster.position[1]).toBeCloseTo(2.805, 3);
    expect(cluster.position[2]).toBeCloseTo(2.984, 3);
    expect(cluster.scale[0]).toBeCloseTo(0.8 * 1.1, 6);
    expect(cluster.scale[1]).toBeCloseTo(0.75 * 1.1, 6);
    expect(cluster.scale[2]).toBeCloseTo(0.8 * 1.1, 6);
  });

  it('keeps the first trunk at its authored height under each tree', () => {
    const layout = createFoliageLayout(TREES, BUSHES);
    expect(layout.trunks[1]!.position[0]).toBeCloseTo(-15.4, 6);
    expect(layout.trunks[1]!.position[1]).toBeCloseTo(0.9 * 1.1, 6);
    expect(layout.trunks[1]!.position[2]).toBeCloseTo(3.8, 6);
  });

  it('keeps bush rotation, positions, and pink/green palette mapping', () => {
    const layout = createFoliageLayout(TREES, BUSHES);
    const pinkBush = layout.placements[TREES.length + 2]!;
    expect(pinkBush.clusters).toHaveLength(4);
    expect(pinkBush.clusters[0]!.position[0]).toBeCloseTo(6.2, 6);
    expect(pinkBush.clusters[0]!.position[1]).toBeCloseTo(0.34 * 0.72, 6);
    expect(pinkBush.clusters[0]!.position[2]).toBeCloseTo(4.1, 6);
    // Pink bushes map to the pink palette.
    expect(pinkBush.clusters[0]!.color).toBe('#f2a9bd');
    expect(layout.placements[TREES.length]!.clusters[0]!.color).toBe('#6fa564');
  });

  it('keeps the existing green and cherry palette assignment', () => {
    const layout = createFoliageLayout(TREES, BUSHES);
    const cherry = layout.placements[0]!;
    expect(cherry.clusters).toHaveLength(10);
    expect(cherry.clusters[0]!.color).toBe('#f2a9bd');
    expect(cherry.clusters[1]!.color).toBe('#f7c2cf');
    expect(cherry.clusters[5]!.color).toBe('#fbdde5');
    const green = layout.placements[1]!;
    expect(green.clusters[0]!.color).toBe('#6fa564');
    expect(green.clusters[3]!.color).toBe('#8cbc77');
  });
});

describe('foliage LOD contract', () => {
  it('resolves near, mid, and far at every tier threshold pair', () => {
    for (const [near, far] of LOD_PAIRS) {
      expect(resolveFoliageLod(0, null, [near, far])).toBe('near');
      expect(resolveFoliageLod(near, null, [near, far])).toBe('near');
      expect(resolveFoliageLod(near + 0.01, null, [near, far])).toBe('mid');
      expect(resolveFoliageLod(far, null, [near, far])).toBe('mid');
      expect(resolveFoliageLod(far + 0.01, null, [near, far])).toBe('far');
    }
  });

  it('applies two world units of hysteresis on both thresholds', () => {
    for (const [near, far] of LOD_PAIRS) {
      expect(resolveFoliageLod(near + 1.999, 'near', [near, far])).toBe('near');
      expect(resolveFoliageLod(near + 2.001, 'near', [near, far])).toBe('mid');
      expect(resolveFoliageLod(far - 1.999, 'far', [near, far])).toBe('far');
      expect(resolveFoliageLod(far - 2.001, 'far', [near, far])).toBe('mid');
      expect(resolveFoliageLod(near - 0.001, 'mid', [near, far])).toBe('near');
      expect(resolveFoliageLod(far + 0.001, 'mid', [near, far])).toBe('far');
    }
  });

  it('does not oscillate inside the hysteresis band', () => {
    const [near, far] = LOD_PAIRS[2]!;
    let level: FoliageLevel = resolveFoliageLod(near, null, [near, far]);
    const band = [near + 0.1, near + 1.9, near + 0.4, near + 1.99, near + 0.2];
    for (const distance of band) {
      level = resolveFoliageLod(distance, level, [near, far]);
      expect(level).toBe('near');
    }

    level = resolveFoliageLod(far + 1, null, [near, far]);
    expect(level).toBe('far');
    for (const distance of [far - 0.1, far - 1.9, far - 0.4, far - 1.99]) {
      level = resolveFoliageLod(distance, level, [near, far]);
      expect(level).toBe('far');
    }
  });

  it('selects 90, 45, and 0 deterministic cards for all-near/mid/far states', () => {
    const layout = createFoliageLayout(TREES, BUSHES);
    const near = layout.placements.map(() => 'near' as const);
    const mid = layout.placements.map(() => 'mid' as const);
    const far = layout.placements.map(() => 'far' as const);

    expect(selectCardClusters(layout.clusters, near)).toHaveLength(90);
    expect(selectCardClusters(layout.clusters, mid)).toHaveLength(45);
    expect(selectCardClusters(layout.clusters, far)).toHaveLength(0);

    // Client-side dedup is fine within a cluster, but pid must stay unique.
    const again = createFoliageLayout(TREES, BUSHES);
    expect(
      selectCardClusters(again.clusters, mid).map(
        (cluster) => cluster.placementKey + cluster.clusterIndex,
      ),
    ).toEqual(
      selectCardClusters(layout.clusters, mid).map(
        (cluster) => cluster.placementKey + cluster.clusterIndex,
      ),
    );
  });

  it('uses 0.70, 0.85, and 1.0 core scales', () => {
    expect(coreScaleForLevel('near')).toBe(0.7);
    expect(coreScaleForLevel('mid')).toBe(0.85);
    expect(coreScaleForLevel('far')).toBe(1);
    expect(FOLIAGE_CORE_SCALE).toEqual({ near: 0.7, mid: 0.85, far: 1 });
  });

  it('reports changes only when a level actually changes', () => {
    const layout = createFoliageLayout(TREES, BUSHES);
    const first = assignFoliageLevels(layout, 0, 0, [10, 20], null);
    expect(first.levels).toHaveLength(16);
    const second = assignFoliageLevels(layout, 0, 0, [10, 20], first.levels);
    expect(second.changed).toBe(false);
    const third = assignFoliageLevels(layout, 0, 60, [10, 20], second.levels);
    expect(third.changed).toBe(true);
  });
});

describe('foliage near GLB partition', () => {
  it('keeps every instance when no near GLB is ready', () => {
    const layout = createFoliageLayout(TREES, BUSHES);
    const levels = layout.placements.map(() => 'near' as const);
    const partition = partitionFoliageInstances(layout, levels, []);
    expect(partition.hiddenPlacements.size).toBe(0);
    expect(partition.trunks).toHaveLength(9);
    expect(partition.branches).toHaveLength(27);
    expect(partition.clusters).toHaveLength(90);
  });

  it('removes exactly the ready near placements from both main and shadow lists', () => {
    const layout = createFoliageLayout(TREES, BUSHES);
    const levels = layout.placements.map(() => 'near' as const);
    const ready = [0, 1, 2, 9, 11, 15];
    const partition = partitionFoliageInstances(layout, levels, ready);
    expect([...partition.hiddenPlacements].sort((a, b) => a - b)).toEqual(ready);
    expect(partition.trunks).toHaveLength(9 - 3);
    expect(partition.branches).toHaveLength(27 - 3 * 3);
    expect(partition.clusters.some((cluster) => ready.includes(cluster.placementIndex))).toBe(
      false,
    );
    expect(partition.clusters).toHaveLength(90 - 10 - 6 - 6 - 4 - 4 - 4);
    // Authored order survives compaction.
    expect(partition.trunks[0]?.position).toEqual(layout.trunks[3]?.position);
  });

  it('does not hide a ready placement that is not near', () => {
    const layout = createFoliageLayout(TREES, BUSHES);
    const levels = layout.placements.map(() => 'mid' as const);
    const partition = partitionFoliageInstances(layout, levels, [0, 1, 2]);
    expect(partition.hiddenPlacements.size).toBe(0);
    expect(partition.trunks).toHaveLength(9);
    expect(partition.clusters).toHaveLength(90);
  });

  it('keeps the mid/far procedural cluster selection after near removal', () => {
    const layout = createFoliageLayout(TREES, BUSHES);
    const levels: FoliageLevel[] = layout.placements.map(() => 'mid');
    levels[0] = 'near';
    levels[1] = 'near';
    const partition = partitionFoliageInstances(layout, levels, [0, 1]);
    const active = selectCardClusters(partition.clusters, levels);
    expect(
      active.every((cluster) => cluster.placementIndex !== 0 && cluster.placementIndex !== 1),
    ).toBe(true);
    const expectedMidCards =
      layout.clusters.filter(
        (cluster) => cluster.placementIndex !== 0 && cluster.placementIndex !== 1,
      ).length / 2;
    expect(active).toHaveLength(expectedMidCards);
  });
});

describe('foliage authored coverage', () => {
  it('keeps the card-area ratio and near combined ratio inside the caps', () => {
    const layout = createFoliageLayout(TREES, BUSHES);
    const cardRatio = cardAreaRatio(layout.clusters);
    const combinedRatio = nearCombinedRatio(layout.clusters);
    expect(cardRatio).toBeLessThanOrEqual(MAX_CARD_AREA_RATIO);
    expect(combinedRatio).toBeLessThanOrEqual(MAX_NEAR_COMBINED_RATIO);
    expect(cardRatio).toBeCloseTo(1.0637, 3);
    expect(combinedRatio).toBeCloseTo(1.1862, 3);
  });

  it('sizes every card from the cluster scale', () => {
    const layout = createFoliageLayout(TREES, BUSHES);
    for (const cluster of layout.clusters) {
      expect(foliageCardWidth(cluster)).toBeCloseTo(1.35 * cluster.scale[0], 10);
      expect(foliageCardHeight(cluster)).toBeCloseTo(
        1.15 * Math.max(cluster.scale[1], cluster.scale[2]),
        10,
      );
    }
  });

  it('builds one shared two-quad cross with four triangles and the full atlas', () => {
    const geometry = createFoliageCardGeometry();
    try {
      expect(geometry.index?.count).toBe(12);
      expect(geometry.index!.count / 3).toBe(4);
      expect(geometry.getAttribute('position').count).toBe(8);
      const uv = geometry.getAttribute('uv');
      expect(uv.count).toBe(8);
      const uvs = Array.from(uv.array);
      expect(Math.min(...uvs)).toBe(0);
      expect(Math.max(...uvs)).toBe(1);
      // Each quad covers the entire six-leaf atlas.
      expect(uvs.slice(0, 8)).toEqual([0, 0, 1, 0, 1, 1, 0, 1]);
      expect(uvs.slice(8, 16)).toEqual([0, 0, 1, 0, 1, 1, 0, 1]);
    } finally {
      geometry.dispose();
    }
  });
});
