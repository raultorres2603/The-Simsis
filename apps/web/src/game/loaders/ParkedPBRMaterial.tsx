import { useTexture } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type * as THREE from 'three';
import { AssetBoundary } from './AssetErrorBoundary';
import { selectTextureVariant, type TextureAsset } from './assetManifest';
import { usePBRMaterial, type UsePBRMaterialOptions } from './usePBRMaterial';

/**
 * Local staged loading for one photographic PBR material.
 *
 * The component renders no geometry. It starts the selected URLs through the
 * drei suspense cache, resolves them through `usePBRMaterial`, uploads the maps
 * to the GPU, and only then reports the material through `onMaterial`. The
 * caller keeps its procedural/flat fallback attached until that readiness
 * event, so a first load or a tier swap never suspends or blanks an already
 * visible surface.
 *
 * On a target change, the previously active material stays mounted and
 * attached while the new variant stages. Its owning loader remains mounted
 * until the new material is ready, at which point the new material becomes
 * active and only then does the old loader unmount, dispose its material, and
 * release its URLs. A failed target keeps the old/procedural material and
 * reports a local error.
 */

export interface ParkedPBRMaterialProps {
  asset: TextureAsset;
  options?: UsePBRMaterialOptions;
  /** Called with the staged material once its maps are uploaded. */
  onMaterial: (material: THREE.MeshStandardMaterial) => void;
  /** Local error report; the previous material stays attached. */
  onError?: (error: Error) => void;
}

interface StagedTarget {
  readonly key: string;
  readonly options: UsePBRMaterialOptions;
}

function targetKey(asset: TextureAsset, options: UsePBRMaterialOptions): string {
  return `${asset.id}|${JSON.stringify(options)}`;
}

interface StagedMaterialProps {
  asset: TextureAsset;
  options: UsePBRMaterialOptions;
  onReady: (material: THREE.MeshStandardMaterial) => void;
}

/**
 * Starts the suspense preload, then resolves the material and uploads its maps.
 * The readiness effect fires after `gl.initTexture`, so the caller never swaps
 * an unuploaded texture into a visible material. It reports each material
 * exactly once even when the parent re-renders with a new callback identity.
 */
function StagedMaterial({ asset, options, onReady }: StagedMaterialProps) {
  const gl = useThree((state) => state.gl);
  const selected = selectTextureVariant(asset, options.resolution ?? '1k');
  const urls = useMemo(
    () => [selected.variant.albedo, selected.variant.normal, selected.variant.roughness],
    [selected.variant.albedo, selected.variant.normal, selected.variant.roughness],
  );

  for (const url of urls) useTexture.preload(url);
  const material = usePBRMaterial(asset, options);
  const reported = useRef<THREE.MeshStandardMaterial | null>(null);

  useEffect(() => {
    if (reported.current === material) return;
    reported.current = material;
    if (material.map) gl.initTexture(material.map);
    if (material.normalMap) gl.initTexture(material.normalMap);
    if (material.roughnessMap) gl.initTexture(material.roughnessMap);
    onReady(material);
  }, [gl, material, onReady]);

  return null;
}

export function ParkedPBRMaterial({
  asset,
  options = {},
  onMaterial,
  onError,
}: ParkedPBRMaterialProps) {
  const key = targetKey(asset, options);
  const [targets, setTargets] = useState<StagedTarget[]>([{ key, options }]);

  if (!targets.some((target) => target.key === key)) {
    // Adjust state during render (React's documented prop-change pattern) so
    // the new target mounts in the same render as the prop change instead of
    // cascading through an effect. The readiness guard also makes this
    // idempotent under StrictMode's double render.
    setTargets((previous) =>
      previous.some((target) => target.key === key) ? previous : [...previous, { key, options }],
    );
  }

  const handleReady = useCallback(
    (readyKey: string, material: THREE.MeshStandardMaterial) => {
      // A target that finished staging after the requested tier changed again
      // must not replace the current material; unmount it so its resources are
      // released instead of accumulating across rapid swaps.
      if (readyKey !== key) {
        setTargets((previous) => previous.filter((target) => target.key !== readyKey));
        return;
      }
      setTargets((previous) => previous.filter((target) => target.key === readyKey));
      onMaterial(material);
    },
    [key, onMaterial],
  );

  return (
    <>
      {targets.map((target) => (
        <AssetBoundary
          key={target.key}
          resetKey={target.key}
          errorFallback={null}
          onError={onError}
        >
          <StagedMaterial
            asset={asset}
            options={target.options}
            onReady={(material) => handleReady(target.key, material)}
          />
        </AssetBoundary>
      ))}
    </>
  );
}
