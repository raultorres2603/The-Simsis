import { useEffect, useMemo } from 'react';
import { useGameStore } from '../../../state/useGameStore';
import { getGraphicsConfig } from '../../settings/GraphicsConfig';
import { createMallMaterials, type MallMaterials } from '../mall/mallMaterials';
import { applyMallPhotoTextures } from '../mall/mallPhotoTextures';

/** The furniture and floor materials of the shopping centre, reused by the street and the flat. */
export function useHomeMaterials(photoFloors: boolean): MallMaterials {
  const {
    materialQuality: quality,
    anisotropy,
    textureScale,
  } = getGraphicsConfig(useGameStore((state) => state.graphics));
  const materials = useMemo(
    () => createMallMaterials({ quality, anisotropy, textureScale }),
    [quality, anisotropy, textureScale],
  );
  useEffect(() => {
    const stop = photoFloors
      ? applyMallPhotoTextures(materials, { quality, anisotropy, textureScale })
      : undefined;
    return () => {
      stop?.();
      materials.dispose();
    };
  }, [materials, photoFloors, quality, anisotropy, textureScale]);
  return materials;
}
