import { useEffect, useMemo } from 'react';
import { useGameStore } from '../../../state/useGameStore';
import { getGraphicsConfig } from '../../settings/GraphicsConfig';
import { createMallMaterials, type MallMaterials } from '../mall/mallMaterials';
import { FinishMaterials } from './finishMaterials';

/** The furniture materials of the shopping centre, reused by the street and the flat. */
export function useHomeMaterials(): MallMaterials {
  const {
    materialQuality: quality,
    anisotropy,
    textureScale,
  } = getGraphicsConfig(useGameStore((state) => state.graphics));
  const materials = useMemo(
    () => createMallMaterials({ quality, anisotropy, textureScale }),
    [quality, anisotropy, textureScale],
  );
  useEffect(() => () => materials.dispose(), [materials]);
  return materials;
}

/** Pixels across the drawn finishes: a metre of them fills about 170 at the closest zoom. */
const PATTERN_SIDE = { basic: 256, standard: 512, physical: 512 } as const;

/** The walls, floors and ceilings of the flat (TASK-077). */
export function useFinishMaterials(): FinishMaterials {
  const {
    materialQuality: quality,
    anisotropy,
    textureScale,
  } = getGraphicsConfig(useGameStore((state) => state.graphics));
  const finishes = useMemo(
    () =>
      new FinishMaterials({
        quality,
        anisotropy,
        textureScale,
        patternSide: PATTERN_SIDE[quality],
        relief: quality !== 'basic',
      }),
    [quality, anisotropy, textureScale],
  );
  useEffect(() => finishes.hold(), [finishes]);
  return finishes;
}
