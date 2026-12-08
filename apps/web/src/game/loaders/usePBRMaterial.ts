import { useTexture } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import {
  getTextureFilePaths,
  selectTextureVariant,
  type TextureAsset,
  type TextureResolution,
} from './assetManifest';
import { createTextureLifetimeRegistry } from './pbrTextureLifetime';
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
  /** Clamp wrapping instead of repeat; defaults to the asset's canonical wrap. */
  clamp?: boolean;
  /** Multiplier on the sampled roughness map; defaults to 1. */
  roughness?: number;
  /** Emissive color; defaults to black. */
  emissive?: THREE.ColorRepresentation;
  /** Emissive intensity; defaults to 1. */
  emissiveIntensity?: number;
  /** Flat-shaded silhouette; defaults to false. */
  flatShading?: boolean;
}

const loadedTextures = new Map<string, THREE.Texture>();

/**
 * Shared-URL lifetime. The 1K and 512 variants share their 512 normal and
 * roughness files, so a texture is only disposed and removed from the drei
 * cache when the last mounted material releases it.
 */
const textureLifetime = createTextureLifetimeRegistry((url) => {
  loadedTextures.get(url)?.dispose();
  loadedTextures.delete(url);
  useTexture.clear(url);
});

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
 * Each mounted material retains its three selected URLs in an effect and
 * releases them on cleanup; only a zero-user URL is disposed and evicted.
 *
 * The hook suspends until the three maps are available. Wrap it in a local
 * `<AssetBoundary>` (or use `ParkedPBRMaterial`) so a missing map keeps the
 * previous procedural/flat material visible.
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
  const clamp = options.clamp ?? asset.wrap === 'clamp';
  const roughness = options.roughness ?? 1;
  const emissive = options.emissive ?? '#000000';
  const emissiveIntensity = options.emissiveIntensity ?? 1;
  const flatShading = options.flatShading ?? false;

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
      roughness,
      metalness,
      envMapIntensity,
      alphaTest,
      side,
      emissive,
      emissiveIntensity,
      flatShading,
    });
  }, [
    alphaTest,
    anisotropy,
    clamp,
    color,
    emissive,
    emissiveIntensity,
    envMapIntensity,
    flatShading,
    metalness,
    normalScale,
    repeatX,
    repeatY,
    roughness,
    side,
    textures,
  ]);

  useEffect(() => {
    const selectedUrls = [urls.albedo, urls.normal, urls.roughness];
    for (const url of selectedUrls) {
      textureLifetime.retain(url);
    }
    trackTexture(urls.albedo, textures.albedo);
    trackTexture(urls.normal, textures.normal);
    trackTexture(urls.roughness, textures.roughness);

    return () => {
      for (const url of selectedUrls) {
        textureLifetime.release(url);
      }
    };
  }, [textures, urls.albedo, urls.normal, urls.roughness]);

  useEffect(() => () => material.dispose(), [material]);

  return material;
}

/**
 * Releases the cached textures for one whole texture asset. Call only after all
 * materials using the set have unmounted; ordinary tier swaps must let the
 * per-URL lifetime release them instead.
 */
export function disposePBRTextureAsset(asset: TextureAsset): void {
  const paths = getTextureFilePaths(asset);
  if (paths.length === 0) {
    return;
  }

  textureLifetime.retire(paths);
  clearAssetCachePaths(paths, (path) => useTexture.clear(path));
}

/** Current retained-user count for a URL; development/testing evidence only. */
export function getPBRTextureUsers(url: string): number {
  return textureLifetime.users(url);
}
