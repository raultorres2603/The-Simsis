import { useLayoutEffect, useMemo, useState } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { StagedGLB } from '../loaders/StagedGLB';
import { forgetFailedAsset } from '../loaders/useAssetGLTF';
import { ASSET_PATHS } from '../loaders/assetManifest';
import { getGraphicsConfig, type GraphicsSetting } from '../settings/GraphicsConfig';
import {
  GROUND_PLACEMENT_CAPACITY,
  GROUND_MODULE_ROLES,
  groundModulePlacements,
  type GroundModuleKey,
} from './groundModules';
import { InstancedGLB, type InstancedRoleOverrides } from './InstancedGLB';

const MODEL_PATHS: Readonly<Record<GroundModuleKey, string>> = {
  streetRoadSection: ASSET_PATHS.streetRoadSection,
  streetRoadGully: ASSET_PATHS.streetRoadGully,
};

const MODELS: readonly GroundModuleKey[] = ['streetRoadSection', 'streetRoadGully'];

/**
 * Shadow-role resolvers authored from the accepted intake records; materials
 * stay `preserve` (no palette tint on the realistic-tagged modules). Exported
 * so the DEV asset probe stages the modules identically for visual-fit
 * evidence.
 */
export const GROUND_ROLE_OVERRIDES: Readonly<Record<GroundModuleKey, InstancedRoleOverrides>> = {
  streetRoadSection: {
    materialRole: () => 'preserve',
    shadowRole: (materialName) =>
      GROUND_MODULE_ROLES.streetRoadSection.shadows[materialName ?? ''] ?? 'cast',
    hidden: () => false,
  },
  streetRoadGully: {
    materialRole: () => 'preserve',
    shadowRole: (materialName) =>
      GROUND_MODULE_ROLES.streetRoadGully.shadows[materialName ?? ''] ?? 'cast',
    hidden: () => false,
  },
};

/**
 * Applies the tier anisotropy to the modules' base-colour textures. Sampling
 * only: no bytes, no material replacement, no per-frame work (tier changes
 * re-run this effect once).
 */
function GroundTextureAnisotropy({
  scene,
  tier,
}: {
  readonly scene: THREE.Object3D;
  readonly tier: GraphicsSetting;
}) {
  const gl = useThree((state) => state.gl);
  useLayoutEffect(() => {
    const level = Math.min(getGraphicsConfig(tier).anisotropy, gl.capabilities.getMaxAnisotropy());
    scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (material instanceof THREE.MeshStandardMaterial && material.map) {
          material.map.anisotropy = level;
          material.map.needsUpdate = true;
        }
      }
    });
  }, [gl, scene, tier]);
  return null;
}

/**
 * TASK-021 kerbed road modules over the two outer roads. Purely additive: the
 * retained flat road/sidewalk/lane meshes stay mounted underneath, so a
 * loading, failed, or blocked module leaves the exact current flat road on
 * every frame. Nothing mounts on Low, which issues zero ground-GLB requests.
 */
export function GroundModules({ tier }: { readonly tier: GraphicsSetting }) {
  /** The gully is conditional: until its GLB stages, all 50 slots stay plain. */
  const [gullyReady, setGullyReady] = useState(false);

  const placements = useMemo(() => groundModulePlacements(gullyReady), [gullyReady]);

  const handleGullyReady = (ready: boolean) => {
    setGullyReady((previous) => (previous === ready ? previous : ready));
  };

  if (tier === 'low') return null;

  const plainInstances = placements.plain.map((matrix, index) => ({
    key: `plain-${index}`,
    matrix: matrix.elements,
    variant: 'green' as const,
    active: true,
  }));
  const gullyInstances = placements.gully.map((matrix, index) => ({
    key: `gully-${index}`,
    matrix: matrix.elements,
    variant: 'green' as const,
    active: true,
  }));

  return (
    <group>
      {MODELS.map((model) => {
        const isGully = model === 'streetRoadGully';
        return (
          <StagedGLB
            key={model}
            path={MODEL_PATHS[model]}
            onReady={isGully ? () => handleGullyReady(true) : undefined}
            onError={
              isGully
                ? () => {
                    forgetFailedAsset(MODEL_PATHS[model]);
                    handleGullyReady(false);
                  }
                : undefined
            }
          >
            {(gltf) => (
              <>
                <InstancedGLB
                  model={model}
                  scene={gltf.scene}
                  roles={GROUND_ROLE_OVERRIDES[model]}
                  authoredCapacity={{
                    green: GROUND_PLACEMENT_CAPACITY[model],
                    pink: 0,
                  }}
                  placements={isGully ? gullyInstances : plainInstances}
                />
                <GroundTextureAnisotropy scene={gltf.scene} tier={tier} />
              </>
            )}
          </StagedGLB>
        );
      })}
    </group>
  );
}
