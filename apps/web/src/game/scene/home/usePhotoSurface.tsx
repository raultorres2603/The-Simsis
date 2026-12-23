import { useState, type ReactNode } from 'react';
import type * as THREE from 'three';
import { useGameStore } from '../../../state/useGameStore';
import { ParkedPBRMaterial } from '../../loaders/ParkedPBRMaterial';
import { resolutionForTextureScale } from '../../loaders/assetManifest';
import { getGraphicsConfig } from '../../settings/GraphicsConfig';
import {
  buildingSurfaceLevel,
  useBuildingSurface,
  type BuildingSurfaceKind,
} from '../buildingSurface';
import {
  PROP_MATERIAL_PRESETS,
  propMaterialOptions,
  useFlatMaterial,
  type PropPresetId,
} from '../propMaterials';

/**
 * A photographic surface mapped in metres, whatever the geometry's own UVs: the preset's texture
 * set at the resolution of the graphics tier, over a flat colour until it has loaded. Render
 * `loader` anywhere in the scene.
 */
export function usePhotoSurface(
  preset: PropPresetId,
  color: string,
  kind: BuildingSurfaceKind,
): { material: THREE.MeshStandardMaterial; loader: ReactNode } {
  const graphics = useGameStore((state) => state.graphics);
  const config = getGraphicsConfig(graphics);
  const [photo, setPhoto] = useState<THREE.MeshStandardMaterial | null>(null);
  const flat = useFlatMaterial(color, { roughness: 0.95 });
  const material = useBuildingSurface(photo ?? flat, kind, buildingSurfaceLevel(graphics));
  return {
    material,
    loader: (
      <ParkedPBRMaterial
        asset={PROP_MATERIAL_PRESETS[preset].asset}
        options={propMaterialOptions(preset, {
          resolution: resolutionForTextureScale(config.textureScale),
          anisotropy: config.anisotropy,
          color,
        })}
        onMaterial={setPhoto}
      />
    ),
  };
}
