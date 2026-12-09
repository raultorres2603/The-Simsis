import { useThree } from '@react-three/fiber';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { AssetBoundary } from './AssetErrorBoundary';
import { useAssetGLTF } from './useAssetGLTF';

type AssetGLTF = ReturnType<typeof useAssetGLTF>;

export interface StagedGLBProps {
  readonly path: string;
  /** Boundary identity; changing it explicitly remounts a failed load. */
  readonly resetKey?: string;
  readonly onReady?: () => void;
  readonly onError?: (error: Error) => void;
  /** Rendered only after every source texture is uploaded. */
  readonly children: (gltf: AssetGLTF) => ReactNode;
}

function collectTextures(root: THREE.Object3D): readonly THREE.Texture[] {
  const textures = new Set<THREE.Texture>();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) textures.add(value);
      }
    }
  });
  return [...textures];
}

function StagedGLBContent({
  path,
  onReady,
  children,
}: Pick<StagedGLBProps, 'path' | 'onReady' | 'children'>) {
  const gltf = useAssetGLTF(path);
  const gl = useThree((state) => state.gl);
  const [ready, setReady] = useState(false);
  const initialized = useRef<AssetGLTF | null>(null);

  useEffect(() => {
    if (initialized.current === gltf) return;
    initialized.current = gltf;
    // Upload every shared source texture before swapping the procedural
    // subtree. `initTexture` is Three's immediate upload path; the old
    // geometry remains attached until this effect completes and React paints
    // the GLB, so there is no blank intermediate frame.
    for (const texture of collectTextures(gltf.scene)) {
      gl.initTexture(texture);
    }
    setReady(true);
    onReady?.();
  }, [gl, gltf, onReady]);

  return ready ? children(gltf) : null;
}

/**
 * TASK-019 local staging boundary. The caller keeps its procedural subtree
 * mounted outside this boundary until `onReady`, so loading and failure never
 * blank or duplicate a placement.
 */
export function StagedGLB({ path, resetKey, onReady, onError, children }: StagedGLBProps) {
  return (
    <AssetBoundary
      resetKey={`${path}:${resetKey ?? ''}`}
      errorFallback={null}
      loadingFallback={null}
      onError={onError}
    >
      <StagedGLBContent path={path} onReady={onReady}>
        {children}
      </StagedGLBContent>
    </AssetBoundary>
  );
}
