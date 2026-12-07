import { useTexture } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { selectTextureVariant, type TextureAsset, type TextureResolution } from './assetManifest';
import { clearAssetCachePaths } from './useAssetGLTF';

export interface UsePBRMaterialOptions {
  resolution?: TextureResolution;
  anisotropy?: number;
  repeat?: readonly [number, number];
  color?: THREE.ColorRepresentation;
}

const loadedTextures = new Map<string, THREE.Texture>();

function configureTexture(
  texture: THREE.Texture,
  colorSpace: THREE.ColorSpace,
  repeat: readonly [number, number],
  anisotropy: number,
): void {
  texture.colorSpace = colorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat[0], repeat[1]);
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
}

function trackTexture(path: string, texture: THREE.Texture): void {
  loadedTextures.set(path, texture);
}

/**
 * Loads a resolution-selected PBR texture set and builds a MeshStandardMaterial.
 *
 * - Albedo is tagged sRGB; normal and roughness maps stay linear.
 * - All maps repeat with clamped anisotropic filtering.
 * - Roughness is driven entirely by the map (`roughness = 1`).
 *
 * Texture objects are shared per URL by the suspense cache, so repeat and
 * anisotropy are applied to the asset's canonical transform. Use a dedicated
 * texture set if a future surface needs a different tiling.
 *
 * The hook suspends until the three maps are available. Wrap it in
 * `<AssetBoundary>` so a missing map renders a visible fallback.
 */
export function usePBRMaterial(
  asset: TextureAsset,
  options: UsePBRMaterialOptions = {},
): THREE.MeshStandardMaterial {
  const gl = useThree((state) => state.gl);
  const selected = selectTextureVariant(asset, options.resolution ?? '1k');

  const urls = useMemo(
    () => ({
      albedo: selected.variant.albedo,
      normal: selected.variant.normal,
      roughness: selected.variant.roughness,
    }),
    [selected.variant.albedo, selected.variant.normal, selected.variant.roughness],
  );
  const textures = useTexture(urls);

  const repeatX = options.repeat?.[0] ?? asset.repeat[0];
  const repeatY = options.repeat?.[1] ?? asset.repeat[1];
  const anisotropy = Math.max(
    1,
    Math.min(options.anisotropy ?? 4, gl.capabilities.getMaxAnisotropy()),
  );
  const color = options.color ?? '#ffffff';

  const material = useMemo(() => {
    configureTexture(textures.albedo, THREE.SRGBColorSpace, [repeatX, repeatY], anisotropy);
    configureTexture(textures.normal, THREE.NoColorSpace, [repeatX, repeatY], anisotropy);
    configureTexture(textures.roughness, THREE.NoColorSpace, [repeatX, repeatY], anisotropy);

    return new THREE.MeshStandardMaterial({
      color,
      map: textures.albedo,
      normalMap: textures.normal,
      roughnessMap: textures.roughness,
      roughness: 1,
      metalness: 0,
    });
  }, [anisotropy, color, repeatX, repeatY, textures]);

  useEffect(() => {
    trackTexture(selected.variant.albedo, textures.albedo);
    trackTexture(selected.variant.normal, textures.normal);
    trackTexture(selected.variant.roughness, textures.roughness);
  }, [selected.variant.albedo, selected.variant.normal, selected.variant.roughness, textures]);

  useEffect(() => () => material.dispose(), [material]);

  return material;
}

/**
 * Releases the cached textures for one texture asset. Call only after all
 * materials using the set have unmounted.
 */
export function disposePBRTextureAsset(asset: TextureAsset): void {
  const paths = Object.values(asset.variants).flatMap((variant) =>
    variant ? [variant.albedo, variant.normal, variant.roughness] : [],
  );
  if (paths.length === 0) {
    return;
  }

  for (const path of paths) {
    loadedTextures.get(path)?.dispose();
    loadedTextures.delete(path);
  }
  clearAssetCachePaths(paths, (path) => useTexture.clear(path));
}
