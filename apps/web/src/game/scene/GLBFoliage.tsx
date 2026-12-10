import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { StagedGLB } from '../loaders/StagedGLB';
import { ASSET_PATHS } from '../loaders/assetManifest';
import { BUSHES, TREES } from './foliage';
import {
  BUSH_MODEL_KEY,
  FOLIAGE_GROUND_SINK,
  FOLIAGE_TARGET_HEIGHT,
  PLACEMENT_CAPACITY,
  SOURCE_BOUNDS,
  bushLeafVariant,
  computeFit,
  isCompositeModel,
  modelForTree,
  placementMatrix,
  type GLBFoliageModelKey,
} from './glbModels';
import { InstancedGLB, type GLBPlacement } from './InstancedGLB';
import type { NearFoliageSelection } from './glbModels';

export interface GLBFoliageProps {
  readonly tier: string;
  readonly near: NearFoliageSelection;
  readonly onModelReady: (model: GLBFoliageModelKey, ready: boolean) => void;
  /** Staged composite card + garden materials, for the readiness coupling. */
  readonly compositeMaterialsReady: boolean;
}

const MODEL_PATHS: Readonly<Record<GLBFoliageModelKey, string>> = {
  cherryBlossom: ASSET_PATHS.cherryBlossom,
  oliveTree: ASSET_PATHS.oliveTree,
  figTree: ASSET_PATHS.figTree,
  shrubClump: ASSET_PATHS.shrubClump,
};

const MODELS: readonly GLBFoliageModelKey[] = [
  'cherryBlossom',
  'oliveTree',
  'figTree',
  'shrubClump',
];

export function GLBFoliage({ tier, near, onModelReady, compositeMaterialsReady }: GLBFoliageProps) {
  const nearTrees = useMemo(() => new Set(near.treeKeys), [near.treeKeys]);
  const nearBushes = useMemo(() => new Set(near.bushIndices), [near.bushIndices]);

  /** Models whose GLB parsed and uploaded; feeds the readiness coupling. */
  const [parsed, setParsed] = useState<ReadonlySet<GLBFoliageModelKey>>(() => new Set());

  const treePlacements = useMemo(() => {
    const byModel = new Map<GLBFoliageModelKey, GLBPlacement[]>();
    for (const model of MODELS) byModel.set(model, []);
    TREES.forEach((tree) => {
      const model = modelForTree(tree.key);
      if (!model) return;
      const fit = computeFit(
        SOURCE_BOUNDS[model],
        FOLIAGE_TARGET_HEIGHT[model],
        tree.scale ?? 1,
        FOLIAGE_GROUND_SINK[model],
      );
      const matrix = placementMatrix(fit, tree.position, tree.rotation ?? 0, tree.scale ?? 1);
      byModel.get(model)?.push({
        key: tree.key,
        matrix: matrix.elements,
        variant: 'green',
        active: nearTrees.has(tree.key),
      });
    });
    return byModel;
  }, [nearTrees]);

  const bushPlacements = useMemo(() => {
    return BUSHES.map((bush, bushIndex): GLBPlacement => {
      const fit = computeFit(
        SOURCE_BOUNDS[BUSH_MODEL_KEY],
        FOLIAGE_TARGET_HEIGHT[BUSH_MODEL_KEY],
        bush.scale ?? 1,
        FOLIAGE_GROUND_SINK[BUSH_MODEL_KEY],
      );
      const matrix = placementMatrix(fit, bush.position, bushIndex * 0.9, bush.scale ?? 1);
      return {
        key: `bush-${bushIndex}`,
        matrix: matrix.elements,
        variant: bushLeafVariant(bushIndex, bush.pink ?? false),
        active: nearBushes.has(bushIndex),
      };
    });
  }, [nearBushes]);

  const handleError = useCallback(
    (model: GLBFoliageModelKey) => () => {
      setParsed((previous) => {
        if (!previous.has(model)) return previous;
        const next = new Set(previous);
        next.delete(model);
        return next;
      });
      onModelReady(model, false);
    },
    [onModelReady],
  );

  const handleParsed = useCallback((model: GLBFoliageModelKey) => {
    setParsed((previous) => {
      if (previous.has(model)) return previous;
      const next = new Set(previous);
      next.add(model);
      return next;
    });
  }, []);

  useLayoutEffect(() => {
    // A remount (for example Low -> Medium) must not hide the procedural
    // copies until the staged source is parsed and uploaded again.
    for (const model of MODELS) onModelReady(model, false);
  }, [onModelReady]);

  useEffect(
    () => () => {
      for (const model of MODELS) onModelReady(model, false);
    },
    [onModelReady],
  );

  /**
   * Readiness coupling (section 4.10): a composite model is ready only when
   * its GLB parsed **and** the staged composite materials exist, so the trunk
   * and its composite are written in the same React commit. The cherry is
   * unaffected and keeps its GLB-only readiness.
   */
  useEffect(() => {
    for (const model of MODELS) {
      const ready = parsed.has(model) && (!isCompositeModel(model) || compositeMaterialsReady);
      onModelReady(model, ready);
    }
  }, [compositeMaterialsReady, onModelReady, parsed]);

  if (tier === 'low') return null;

  return (
    <group>
      {MODELS.map((model) => (
        <StagedGLB
          key={model}
          path={MODEL_PATHS[model]}
          onReady={() => handleParsed(model)}
          onError={handleError(model)}
        >
          {(gltf) => (
            <InstancedGLB
              model={model}
              scene={gltf.scene}
              authoredCapacity={PLACEMENT_CAPACITY[model]}
              placements={
                model === BUSH_MODEL_KEY ? bushPlacements : (treePlacements.get(model) ?? [])
              }
            />
          )}
        </StagedGLB>
      ))}
    </group>
  );
}
