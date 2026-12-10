import { useCallback, useEffect, useLayoutEffect, useMemo } from 'react';
import { StagedGLB } from '../loaders/StagedGLB';
import { ASSET_PATHS } from '../loaders/assetManifest';
import { BUSHES, TREES } from './foliage';
import {
  BUSH_MODEL_KEY,
  FOLIAGE_TARGET_HEIGHT,
  PLACEMENT_CAPACITY,
  SOURCE_BOUNDS,
  bushLeafVariant,
  computeFit,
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
}

/**
 * Near-LOD models this component mounts. The broadleaf `paddockTree` source is
 * deliberately absent until TASK-024 ships its hybrid foliage, so its asset is
 * never requested at runtime; the asset/manifest entries remain authored.
 */
type MountedFoliageModelKey = Exclude<GLBFoliageModelKey, 'paddockTree'>;

const MODEL_PATHS: Readonly<Record<MountedFoliageModelKey, string>> = {
  cherryBlossom: ASSET_PATHS.cherryBlossom,
  shrubClump: ASSET_PATHS.shrubClump,
};

const MODELS: readonly MountedFoliageModelKey[] = ['cherryBlossom', 'shrubClump'];

export function GLBFoliage({ tier, near, onModelReady }: GLBFoliageProps) {
  const nearTrees = useMemo(() => new Set(near.treeKeys), [near.treeKeys]);
  const nearBushes = useMemo(() => new Set(near.bushIndices), [near.bushIndices]);

  const treePlacements = useMemo(() => {
    const byModel = new Map<GLBFoliageModelKey, GLBPlacement[]>();
    for (const model of MODELS) byModel.set(model, []);
    TREES.forEach((tree) => {
      const model = modelForTree(tree.key);
      if (!model) return;
      const fit = computeFit(SOURCE_BOUNDS[model], FOLIAGE_TARGET_HEIGHT[model], tree.scale ?? 1);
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
    (model: GLBFoliageModelKey) => () => onModelReady(model, false),
    [onModelReady],
  );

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

  if (tier === 'low') return null;

  return (
    <group>
      {MODELS.map((model) => (
        <StagedGLB
          key={model}
          path={MODEL_PATHS[model]}
          onReady={() => onModelReady(model, true)}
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
