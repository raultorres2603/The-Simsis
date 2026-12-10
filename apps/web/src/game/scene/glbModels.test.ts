import { describe, expect, it } from 'vitest';
import {
  BUSHES,
  TREES,
  assignFoliageLevels,
  createFoliageLayout,
  resolveFoliageLod,
} from './foliage';
import { getGraphicsConfig, type GraphicsSetting } from '../settings/GraphicsConfig';
import {
  BUSH_MODEL_KEY,
  FOLIAGE_TARGET_HEIGHT,
  GLB_TEXTURE_BUDGET_BYTES,
  INSTANCE_CAPACITY,
  INSTANCE_MATRIX_BYTES,
  LOW_TEXTURE_BASELINE_BYTES,
  MODEL_ROLES,
  PALETTE_MATERIALS,
  PLACEMENT_CAPACITY,
  PROP_FITS,
  RESOURCE_BUDGET,
  SOURCE_BOUNDS,
  TASK_019_ANIMATION_MIXER_COUNT,
  TEXTURE_STEADY_BOUND_BYTES,
  TREE_MODEL_MAP,
  type Bounds3,
  bushFinalHeight,
  bushLeafVariant,
  computeFit,
  computeFlowerBedFit,
  lampFacingRotation,
  modelForTree,
  nearFoliageSelection,
  placementMatrix,
  roleForMaterial,
  shadowRoleForMaterial,
  treeFinalHeight,
} from './glbModels';

const FOLLOW = { x: 0.8 * 0.32, z: 5.4 * 0.32 } as const;

function transformPoint(elements: readonly number[], point: readonly [number, number, number]) {
  const [x, y, z] = point;
  return [
    elements[0]! * x + elements[4]! * y + elements[8]! * z + elements[12]!,
    elements[1]! * x + elements[5]! * y + elements[9]! * z + elements[13]!,
    elements[2]! * x + elements[6]! * y + elements[10]! * z + elements[14]!,
  ] as const;
}

function levelsFor(tier: GraphicsSetting) {
  const layout = createFoliageLayout(TREES, BUSHES);
  const config = getGraphicsConfig(tier);
  return assignFoliageLevels(layout, FOLLOW.x, FOLLOW.z, config.lodDistances, null);
}

/** Near keys that actually mount a GLB source (broadleaf is procedural now). */
function glbNearTrees(selection: { readonly treeKeys: readonly string[] }): readonly string[] {
  return selection.treeKeys.filter((key) => modelForTree(key) !== null);
}

describe('TASK-019 authored tree and bush mapping', () => {
  it('maps only the two cherry placements to a near GLB source', () => {
    expect(TREE_MODEL_MAP['cherry-west']).toBe('cherryBlossom');
    expect(TREE_MODEL_MAP['south-center']).toBe('cherryBlossom');
    expect(Object.keys(TREE_MODEL_MAP).sort()).toEqual(['cherry-west', 'south-center']);
    for (const key of TREES.map((tree) => tree.key)) {
      if (key === 'cherry-west' || key === 'south-center') continue;
      expect(modelForTree(key)).toBeNull();
    }
    expect(TREES.filter((tree) => tree.pink).map((tree) => tree.key)).toEqual([
      'cherry-west',
      'south-center',
    ]);
  });

  it('computes the cherry §4.4 final heights and leaves broadleaf without a GLB fit', () => {
    const cherryHeights = {
      'cherry-west': 4.884975,
      'south-center': 3.6185,
    } as const;
    for (const tree of TREES) {
      const height = treeFinalHeight(tree.key, tree.scale ?? 1);
      if (tree.key === 'cherry-west' || tree.key === 'south-center') {
        expect(height).toBeCloseTo(cherryHeights[tree.key], 6);
      } else {
        // Broadleaf keeps the procedural leaf-card + core path until TASK-024.
        expect(height).toBe(0);
      }
    }
    const bushHeights = [0.77775, 0.915, 0.6588, 0.8235, 0.732, 0.68625, 0.59475];
    BUSHES.forEach((bush, index) => {
      expect(bushFinalHeight(bush.scale ?? 1)).toBeCloseTo(bushHeights[index]!, 6);
    });
  });

  it('uses the locked base target heights and the pink bush variant', () => {
    expect(FOLIAGE_TARGET_HEIGHT).toEqual({
      cherryBlossom: 3.6185,
      paddockTree: 3.3825,
      shrubClump: 0.915,
    });
    expect(BUSH_MODEL_KEY).toBe('shrubClump');
    expect(bushLeafVariant(2, false)).toBe('pink');
    expect(bushLeafVariant(2, true)).toBe('pink');
    expect(bushLeafVariant(0, false)).toBe('green');
    expect(BUSHES[2]?.pink).toBe(true);
  });

  it('centres the XZ footprint and grounds the lowest point at the anchor', () => {
    const bounds: Bounds3 = SOURCE_BOUNDS.cherryBlossom;
    const fit = computeFit(bounds, FOLIAGE_TARGET_HEIGHT.cherryBlossom, 1.35);
    const matrix = placementMatrix(fit, [-14.2, -1.1], 0.4, 1.35);
    const centerX = (bounds.min[0] + bounds.max[0]) / 2;
    const centerZ = (bounds.min[2] + bounds.max[2]) / 2;
    const centre = transformPoint(matrix.elements, [centerX, bounds.min[1], centerZ]);
    expect(centre[0]).toBeCloseTo(-14.2, 6);
    expect(centre[1]).toBeCloseTo(0, 6);
    expect(centre[2]).toBeCloseTo(-1.1, 6);
    const top = transformPoint(matrix.elements, [centerX, bounds.max[1], centerZ]);
    expect(top[1]).toBeCloseTo(4.884975, 6);
    // Uniform fit: the rotated horizontal basis has the same scale as Y.
    expect(Math.hypot(matrix.elements[0]!, matrix.elements[2]!)).toBeCloseTo(
      matrix.elements[5]!,
      10,
    );
    expect(matrix.elements[0]! ** 2 + matrix.elements[2]! ** 2).toBeCloseTo(
      matrix.elements[5]! ** 2,
      10,
    );
  });

  it('keeps the prop fits and lamp facing rule', () => {
    expect(PROP_FITS.parkLampPost.targetHeight).toBe(3.93);
    expect(PROP_FITS.parkSwingSet.targetHeight).toBe(2.645);
    expect(PROP_FITS.parkSeesaw.targetHeight).toBe(0.675);
    expect(PROP_FITS.parkSeesaw.localPosition).toEqual([-0.2, 0, -1.45]);
    expect(PROP_FITS.parkSeesaw.rotation).toBeCloseTo(Math.PI / 2 + 0.25, 10);
    expect(PROP_FITS.circularFlowerBed.footprint).toBe(2.48);
    expect(lampFacingRotation([8.8, 8.8])).toBeCloseTo(Math.atan2(-8.8, -8.8), 10);
    const lampFit = computeFit(SOURCE_BOUNDS.parkLampPost, PROP_FITS.parkLampPost.targetHeight);
    expect(lampFit.finalHeight).toBeCloseTo(3.93, 10);
    const bedFit = computeFlowerBedFit(
      SOURCE_BOUNDS.circularFlowerBed,
      PROP_FITS.circularFlowerBed.footprint,
    );
    expect(SOURCE_BOUNDS.circularFlowerBed.max[0] - SOURCE_BOUNDS.circularFlowerBed.min[0]).toBe(3);
    expect(bedFit.scale).toBeCloseTo(2.48 / 3, 10);
    expect(bedFit.finalHeight).toBeCloseTo(0.736104 * (2.48 / 3), 6);
  });
});

describe('TASK-019 near LOD partitions', () => {
  it('matches the locked Medium/High/Ultra near and mid counts at spawn', () => {
    const layout = createFoliageLayout(TREES, BUSHES);

    const low = levelsFor('low');
    expect(low.levels.filter((level) => level === 'near')).toHaveLength(2);
    const lowSelection = nearFoliageSelection(layout.placements, low.levels);
    expect(lowSelection.treeKeys).toEqual([]);
    expect(lowSelection.bushIndices).toEqual([0, 2]);

    const medium = levelsFor('medium');
    const mediumSelection = nearFoliageSelection(layout.placements, medium.levels);
    expect(mediumSelection.treeKeys).toHaveLength(3);
    expect(glbNearTrees(mediumSelection)).toHaveLength(2);
    expect(
      glbNearTrees(mediumSelection).every((key) => modelForTree(key) === 'cherryBlossom'),
    ).toBe(true);
    expect(
      mediumSelection.treeKeys.filter((key) => modelForTree(key) === 'paddockTree'),
    ).toHaveLength(0);
    expect(medium.levels.filter((level) => level === 'mid')).toHaveLength(6);
    expect(medium.levels.filter((level) => level === 'far')).toHaveLength(0);
    expect(mediumSelection.bushIndices).toHaveLength(7);

    const high = levelsFor('high');
    const highSelection = nearFoliageSelection(layout.placements, high.levels);
    expect(highSelection.treeKeys).toHaveLength(8);
    expect(glbNearTrees(highSelection)).toHaveLength(2);
    expect(glbNearTrees(highSelection).every((key) => modelForTree(key) === 'cherryBlossom')).toBe(
      true,
    );
    const highMid = high.levels
      .map((level, index) => ({ level, placement: layout.placements[index]! }))
      .filter((entry) => entry.level === 'mid');
    expect(highMid).toHaveLength(1);
    expect(highMid[0]?.placement.key).toBe('south-west');
    expect(highSelection.bushIndices).toHaveLength(7);

    const ultra = levelsFor('ultra');
    const ultraSelection = nearFoliageSelection(layout.placements, ultra.levels);
    expect(ultraSelection.treeKeys).toHaveLength(9);
    expect(glbNearTrees(ultraSelection)).toHaveLength(2);
    expect(glbNearTrees(ultraSelection).every((key) => modelForTree(key) === 'cherryBlossom')).toBe(
      true,
    );
    expect(ultra.levels.filter((level) => level === 'mid')).toHaveLength(0);
    expect(ultraSelection.bushIndices).toHaveLength(7);
  });

  it('does not oscillate inside the two-unit hysteresis band', () => {
    const config = getGraphicsConfig('medium');
    const [near, far] = config.lodDistances;
    expect(near).toBe(15);
    expect(far).toBe(30);
    let level = resolveFoliageLod(near, null, config.lodDistances);
    expect(level).toBe('near');
    for (const distance of [near + 0.1, near + 1.9, near + 0.4, near + 1.99, near + 0.2]) {
      level = resolveFoliageLod(distance, level, config.lodDistances);
      expect(level).toBe('near');
    }
    const swapped = resolveFoliageLod(near + 2.1, level, config.lodDistances);
    expect(swapped).toBe('mid');

    let farLevel = resolveFoliageLod(far + 1, null, config.lodDistances);
    expect(farLevel).toBe('far');
    for (const distance of [far - 0.1, far - 1.9, far - 0.4, far - 1.99]) {
      farLevel = resolveFoliageLod(distance, farLevel, config.lodDistances);
      expect(farLevel).toBe('far');
    }
  });
});

describe('TASK-019 instance and resource budgets', () => {
  it('uses exactly 4,672 bytes of maximum instance-matrix storage', () => {
    expect(INSTANCE_CAPACITY).toEqual({
      cherryBlossom: 6,
      paddockTree: 21,
      shrubClump: 14,
      parkLampPost: 8,
      circularFlowerBed: 24,
    });
    expect(INSTANCE_MATRIX_BYTES).toBe(4_672);
    expect(RESOURCE_BUDGET).toEqual({
      sourceGeometries: 28,
      nonDepthMaterialVariants: 25,
      uniqueTextures: 3,
      instanceMatrixBytes: 4_672,
    });
    expect(PLACEMENT_CAPACITY.cherryBlossom).toEqual({ green: 2, pink: 0 });
    expect(PLACEMENT_CAPACITY.shrubClump).toEqual({ green: 6, pink: 1 });
    expect(PLACEMENT_CAPACITY.parkLampPost).toEqual({ green: 4, pink: 0 });
    expect(PLACEMENT_CAPACITY.circularFlowerBed).toEqual({ green: 4, pink: 0 });
  });

  it('reproduces the three-texture 16 MiB bound and steady ceilings', () => {
    expect(GLB_TEXTURE_BUDGET_BYTES).toBe(16_777_216);
    expect(TEXTURE_STEADY_BOUND_BYTES).toBe(196_782_804);
    expect(LOW_TEXTURE_BASELINE_BYTES).toBe(144_354_004);
    expect(3 * 1024 * 1024 * 4 * (4 / 3)).toBe(GLB_TEXTURE_BUDGET_BYTES);
  });

  it('creates no TASK-019 animation mixer', () => {
    expect(TASK_019_ANIMATION_MIXER_COUNT).toBe(0);
  });
});

describe('TASK-019 palette and shadow roles', () => {
  it('maps the validated material names to the locked palette roles', () => {
    expect(roleForMaterial('cherryBlossom', 'timber')).toBe('bark');
    expect(roleForMaterial('cherryBlossom', 'blossom')).toBe('blossomPrimary');
    expect(roleForMaterial('cherryBlossom', 'concrete')).toBe('pavement');
    expect(roleForMaterial('paddockTree', 'timber')).toBe('bark');
    expect(roleForMaterial('paddockTree', 'green')).toBe('broadleaf');
    expect(roleForMaterial('paddockTree', 'turfDark')).toBe('grassCollar');
    expect(roleForMaterial('shrubClump', 'grass', 'green')).toBe('shrubGreen');
    expect(roleForMaterial('shrubClump', 'grass', 'pink')).toBe('shrubPink');
    expect(roleForMaterial('shrubClump', 'charcoal', 'pink')).toBe('shrubWoody');
    expect(roleForMaterial('parkLampPost', 'sunflower')).toBe('lens');
    expect(roleForMaterial('parkLampPost', 'charcoal')).toBe('preserve');
    expect(roleForMaterial('circularFlowerBed', 'paving')).toBe('preserve');
    expect(roleForMaterial('parkSwingSet', 'azure')).toBe('preserve');
    expect(roleForMaterial('parkSeesaw', 'poppy')).toBe('preserve');
  });

  it('reuses the existing canopy arrays and marks receive-only collars/lenses', () => {
    expect(PALETTE_MATERIALS.bark.color).toBe('#7b5a43');
    expect(PALETTE_MATERIALS.broadleaf.color).toBe('#6fa564');
    expect(PALETTE_MATERIALS.shrubGreen.color).toBe('#6fa564');
    expect(PALETTE_MATERIALS.shrubPink.color).toBe('#f2a9bd');
    expect(PALETTE_MATERIALS.blossomPrimary.color).toBe('#f2a9bd');
    expect(PALETTE_MATERIALS.blossomSecondary.color).toBe('#f7c2cf');
    expect(PALETTE_MATERIALS.grassCollar.color).toBe('#8cb873');
    expect(PALETTE_MATERIALS.pavement.color).toBe('#d8c5aa');
    expect(PALETTE_MATERIALS.lens.emissive).toBe('#ffc76a');
    expect(PALETTE_MATERIALS.lens.emissiveIntensity).toBe(1.6);
    expect(shadowRoleForMaterial('cherryBlossom', 'concrete')).toBe('receive-only');
    expect(shadowRoleForMaterial('paddockTree', 'turfDark')).toBe('receive-only');
    expect(shadowRoleForMaterial('parkLampPost', 'sunflower')).toBe('receive-only');
    expect(shadowRoleForMaterial('cherryBlossom', 'blossom')).toBe('cast');
    expect(Object.keys(MODEL_ROLES)).toHaveLength(7);
  });
});
