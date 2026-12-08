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
  /** Scales the normal map; defaults to 1. */
  normalScale?: number;
  /** Defaults to 0. Paint uses 0.45. */
  metalness?: number;
  /** Defaults to the Three.js material default (1). */
  envMapIntensity?: number;
  /** Defaults to 0. Leaf cards use 0.45. */
  alphaTest?: number;
  /** Defaults to THREE.FrontSide. */
  side?: THREE.Side;
  /** Clamp wrapping instead of repeat; car paint uses clamped UVs. */
  clamp?: boolean;
}

const loadedTextures = new Map<string, THREE.Texture>();

function configureTexture(
  texture: THREE.Texture,
  colorSpace: THREE.ColorSpace,
  repeat: readonly [number, number],
  anisotropy: number,
  clamp: boolean,
): void {
  texture.colorSpace = colorSpace;
  const wrap = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  texture.wrapS = wrap;
  texture.wrapT = wrap;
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
  const normalScale = options.normalScale ?? 1;
  const metalness = options.metalness ?? 0;
  const envMapIntensity = options.envMapIntensity ?? 1;
  const alphaTest = options.alphaTest ?? 0;
  const side = options.side ?? THREE.FrontSide;
  const clamp = options.clamp ?? false;

  const material = useMemo(() => {
    configureTexture(textures.albedo, THREE.SRGBColorSpace, [repeatX, repeatY], anisotropy, clamp);
    configureTexture(textures.normal, THREE.NoColorSpace, [repeatX, repeatY], anisotropy, clamp);
    configureTexture(textures.roughness, THREE.NoColorSpace, [repeatX, repeatY], anisotropy, clamp);

    return new THREE.MeshStandardMaterial({
      color,
      map: textures.albedo,
      normalMap: textures.normal,
      normalScale: new THREE.Vector2(normalScale, normalScale),
      roughnessMap: textures.roughness,
      roughness: 1,
      metalness,
      envMapIntensity,
      alphaTest,
      side,
    });
  }, [
    alphaTest,
    anisotropy,
    clamp,
    color,
    envMapIntensity,
    metalness,
    normalScale,
    repeatX,
    repeatY,
    side,
    textures,
  ]);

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
