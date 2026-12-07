import { useLayoutEffect, type ReactNode } from 'react';
import * as THREE from 'three';
import { AssetBoundary, AssetErrorPlaceholder } from './AssetErrorBoundary';
import { useGLTFInstance } from './useAssetGLTF';

export interface GLTFModelProps {
  path: string;
  castShadow?: boolean;
  receiveShadow?: boolean;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  errorFallback?: ReactNode;
  loadingFallback?: ReactNode;
}

function GLTFModelContent({
  path,
  castShadow = true,
  receiveShadow = true,
  position,
  rotation,
  scale,
}: Omit<GLTFModelProps, 'errorFallback' | 'loadingFallback'>) {
  const { scene } = useGLTFInstance(path);

  useLayoutEffect(() => {
    scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.castShadow = castShadow;
        object.receiveShadow = receiveShadow;
        object.geometry.computeBoundingSphere();
      }
    });
  }, [castShadow, receiveShadow, scene]);

  return (
    <group position={position} rotation={rotation} scale={scale}>
      <primitive object={scene} />
    </group>
  );
}

/**
 * Renders a cloned GLB with Suspense and a visible error fallback. Use this for
 * static props. Animated characters should call `useGLTFInstance` directly so
 * they can bind an AnimationMixer to the cloned root.
 */
export function GLTFModel({ path, errorFallback, loadingFallback, ...props }: GLTFModelProps) {
  return (
    <AssetBoundary
      resetKey={path}
      errorFallback={errorFallback ?? <AssetErrorPlaceholder />}
      loadingFallback={loadingFallback}
    >
      <GLTFModelContent path={path} {...props} />
    </AssetBoundary>
  );
}
