import { useFrame } from '@react-three/fiber';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { AssetBoundary } from '../loaders/AssetErrorBoundary';
import { ASSET_ENTRIES, resolutionForTextureScale } from '../loaders/assetManifest';
import { usePBRMaterial } from '../loaders/usePBRMaterial';
import { getGraphicsConfig, type GraphicsSetting } from '../settings/GraphicsConfig';
import { localPlayerRuntime } from '../systems/localPlayer';
import {
  BUSHES,
  TREES,
  assignFoliageLevels,
  FOLIAGE_CORE_BASE_RADIUS,
  coreScaleForLevel,
  createFoliageCardGeometry,
  createFoliageLayout,
  foliageCardHeight,
  foliageCardWidth,
  selectCardClusters,
  type FoliageBushPlacement,
  type FoliageClusterInstance,
  type FoliageInstance,
  type FoliageLevel,
  type FoliageTreePlacement,
} from './foliage';

/**
 * Instanced trunks, branches, opaque canopy cores, and alpha-tested leaf cards.
 *
 * - One draw per category; the topiary keeps its authored cluster volumes.
 * - Level of detail follows the camera's follow target at 4 Hz with two world
 *   units of hysteresis; matrices and colors change only when a level changes.
 * - Low/Medium: cores cast the simplified canopy shadow, cards do not cast.
 * - High/Ultra: cards cast an alpha-matched depth shadow and near/mid cores are
 *   discarded from the shadow pass so nothing double-darkens.
 */

const FOLLOW_FACTOR = 0.32;
const LOD_SAMPLE_SECONDS = 0.25;

export interface FoliageProps {
  trees?: readonly FoliageTreePlacement[];
  bushes?: readonly FoliageBushPlacement[];
  /** Probe override: forces one level for every placement. */
  lodOverride?: FoliageLevel;
  tierOverride?: GraphicsSetting;
}

interface BarkBatchProps {
  trunkGeometry: THREE.BufferGeometry;
  branchGeometry: THREE.BufferGeometry;
  trunkCount: number;
  branchCount: number;
  attachTrunk: (mesh: THREE.InstancedMesh | null) => void;
  attachBranch: (mesh: THREE.InstancedMesh | null) => void;
  material: THREE.Material;
}

function BarkBatches({
  trunkGeometry,
  branchGeometry,
  trunkCount,
  branchCount,
  attachTrunk,
  attachBranch,
  material,
}: BarkBatchProps) {
  return (
    <>
      <instancedMesh
        ref={attachTrunk}
        args={[trunkGeometry, material, trunkCount]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={attachBranch}
        args={[branchGeometry, material, branchCount]}
        castShadow
        receiveShadow
      />
    </>
  );
}

interface PhotographicBarkProps extends Omit<BarkBatchProps, 'material'> {
  resolution: ReturnType<typeof resolutionForTextureScale>;
  anisotropy: number;
}

function PhotographicBark({ resolution, anisotropy, ...batches }: PhotographicBarkProps) {
  const material = usePBRMaterial(ASSET_ENTRIES.bark, {
    resolution,
    anisotropy,
    repeat: [2, 3],
    color: '#a67c5b',
    normalScale: 0.9,
    envMapIntensity: 0.2,
  });
  return <BarkBatches {...batches} material={material} />;
}

interface CardBatchProps {
  geometry: THREE.BufferGeometry;
  maxCount: number;
  resolution: ReturnType<typeof resolutionForTextureScale>;
  anisotropy: number;
  castShadow: boolean;
  attach: (mesh: THREE.InstancedMesh | null) => void;
}

/** Leaf cards with the photographic alpha atlas and a matching depth shadow. */
function PhotographicCards({
  geometry,
  maxCount,
  resolution,
  anisotropy,
  castShadow,
  attach,
}: CardBatchProps) {
  const material = usePBRMaterial(ASSET_ENTRIES.foliage, {
    resolution,
    anisotropy,
    repeat: [1, 1],
    clamp: true,
    color: '#ffffff',
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    metalness: 0,
    envMapIntensity: 0.2,
  });

  const depthMaterial = useMemo(
    () =>
      new THREE.MeshDepthMaterial({
        map: material.map,
        alphaTest: 0.45,
        side: THREE.DoubleSide,
        depthPacking: THREE.RGBADepthPacking,
      }),
    [material.map],
  );

  useEffect(() => () => depthMaterial.dispose(), [depthMaterial]);

  return (
    <instancedMesh
      ref={attach}
      args={[geometry, material, maxCount]}
      castShadow={castShadow}
      receiveShadow
      customDepthMaterial={castShadow ? depthMaterial : undefined}
    />
  );
}

function useFoliageCoreDepthMaterial(tier: GraphicsSetting): THREE.MeshDepthMaterial | null {
  const needsPerInstanceDiscard = tier === 'high' || tier === 'ultra';

  const material = useMemo(() => {
    if (!needsPerInstanceDiscard) return null;
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depth.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute float aShadowCaster;\nvarying float vShadowCaster;',
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvShadowCaster = aShadowCaster;',
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vShadowCaster;')
        .replace('void main() {', 'void main() {\n  if (vShadowCaster < 0.5) discard;');
    };
    depth.customProgramCacheKey = () => 'foliage-core-shadow';
    return depth;
  }, [needsPerInstanceDiscard]);

  useEffect(() => () => material?.dispose(), [material]);

  return material;
}

function composeMatrix(
  matrix: THREE.Matrix4,
  position: readonly [number, number, number],
  quaternion: THREE.Quaternion,
  scale: readonly [number, number, number],
): THREE.Matrix4 {
  matrix.compose(
    new THREE.Vector3(position[0], position[1], position[2]),
    quaternion,
    new THREE.Vector3(scale[0], scale[1], scale[2]),
  );
  return matrix;
}

export function Foliage({
  trees = TREES,
  bushes = BUSHES,
  lodOverride,
  tierOverride,
}: FoliageProps) {
  const graphics = useGameStore((state) => state.graphics);
  const tier = tierOverride ?? graphics;
  const config = getGraphicsConfig(tier);
  const resolution = resolutionForTextureScale(config.textureScale);
  const layout = useMemo(() => createFoliageLayout(trees, bushes), [trees, bushes]);

  const trunkGeometry = useMemo(() => new THREE.CylinderGeometry(0.17, 0.27, 1.8, 8), []);
  const branchGeometry = useMemo(() => new THREE.CylinderGeometry(0.07, 0.13, 1, 6), []);
  const coreGeometry = useMemo(() => {
    const geometry = new THREE.IcosahedronGeometry(1, 1);
    const shadowAttribute = new THREE.InstancedBufferAttribute(
      new Float32Array(layout.clusters.length).fill(1),
      1,
    );
    shadowAttribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aShadowCaster', shadowAttribute);
    return geometry;
  }, [layout.clusters.length]);
  const cardGeometry = useMemo(() => createFoliageCardGeometry(), []);

  const coreMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.88,
        metalness: 0,
        envMapIntensity: 0.25,
      }),
    [],
  );
  const fallbackBarkMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#7b5a43',
        roughness: 0.92,
        metalness: 0,
        envMapIntensity: 0.2,
      }),
    [],
  );

  useEffect(
    () => () => {
      trunkGeometry.dispose();
      branchGeometry.dispose();
      coreGeometry.dispose();
      cardGeometry.dispose();
      coreMaterial.dispose();
      fallbackBarkMaterial.dispose();
    },
    [branchGeometry, cardGeometry, coreGeometry, coreMaterial, fallbackBarkMaterial, trunkGeometry],
  );

  const trunksRef = useRef<THREE.InstancedMesh | null>(null);
  const branchesRef = useRef<THREE.InstancedMesh | null>(null);
  const coresRef = useRef<THREE.InstancedMesh | null>(null);
  const cardsRef = useRef<THREE.InstancedMesh | null>(null);

  const initialLevels = useMemo(() => {
    if (lodOverride) {
      return layout.placements.map(() => lodOverride);
    }
    return assignFoliageLevels(
      layout,
      localPlayerRuntime.position.x * FOLLOW_FACTOR,
      localPlayerRuntime.position.z * FOLLOW_FACTOR,
      config.lodDistances,
      null,
    ).levels;
  }, [config.lodDistances, layout, lodOverride]);
  const levelsRef = useRef<FoliageLevel[]>(initialLevels);

  const scratch = useMemo(
    () => ({
      matrix: new THREE.Matrix4(),
      quaternion: new THREE.Quaternion(),
      up: new THREE.Vector3(0, 1, 0),
      color: new THREE.Color(),
      scale: [1, 1, 1] as [number, number, number],
    }),
    [],
  );

  const writeStatic = useCallback(
    (mesh: THREE.InstancedMesh, instances: readonly FoliageInstance[]) => {
      instances.forEach((instance, index) => {
        scratch.quaternion.set(
          instance.quaternion[0],
          instance.quaternion[1],
          instance.quaternion[2],
          instance.quaternion[3],
        );
        composeMatrix(scratch.matrix, instance.position, scratch.quaternion, instance.scale);
        mesh.setMatrixAt(index, scratch.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    },
    [scratch],
  );

  const writeCards = useCallback(
    (levels: readonly FoliageLevel[]) => {
      const cards = cardsRef.current;
      if (!cards) return;
      const active = selectCardClusters(layout.clusters, levels);
      cards.count = active.length;
      active.forEach((cluster, index) => {
        scratch.quaternion.setFromAxisAngle(scratch.up, cluster.cardRotationY);
        scratch.scale[0] = foliageCardWidth(cluster);
        scratch.scale[1] = foliageCardHeight(cluster);
        scratch.scale[2] = foliageCardWidth(cluster);
        composeMatrix(scratch.matrix, cluster.position, scratch.quaternion, scratch.scale);
        cards.setMatrixAt(index, scratch.matrix);
        scratch.color.set(cluster.color);
        cards.setColorAt(index, scratch.color);
      });
      cards.instanceMatrix.needsUpdate = true;
      if (cards.instanceColor) cards.instanceColor.needsUpdate = true;
      cards.computeBoundingSphere();
    },
    [layout.clusters, scratch],
  );

  const writeCores = useCallback(
    (levels: readonly FoliageLevel[]) => {
      const cores = coresRef.current;
      if (!cores) return;
      const shadowAttribute = coreGeometry.getAttribute('aShadowCaster');
      layout.clusters.forEach((cluster, index) => {
        const level = levels[cluster.placementIndex] ?? 'far';
        const coreScale = coreScaleForLevel(level) * FOLIAGE_CORE_BASE_RADIUS;
        scratch.quaternion.set(
          cluster.quaternion[0],
          cluster.quaternion[1],
          cluster.quaternion[2],
          cluster.quaternion[3],
        );
        scratch.scale[0] = cluster.scale[0] * coreScale;
        scratch.scale[1] = cluster.scale[1] * coreScale;
        scratch.scale[2] = cluster.scale[2] * coreScale;
        composeMatrix(scratch.matrix, cluster.position, scratch.quaternion, scratch.scale);
        cores.setMatrixAt(index, scratch.matrix);
        scratch.color.set(cluster.color);
        cores.setColorAt(index, scratch.color);
        if (shadowAttribute) {
          shadowAttribute.setX(index, level === 'far' ? 1 : 0);
        }
      });
      cores.instanceMatrix.needsUpdate = true;
      if (cores.instanceColor) cores.instanceColor.needsUpdate = true;
      if (shadowAttribute) shadowAttribute.needsUpdate = true;
      cores.computeBoundingSphere();
    },
    [coreGeometry, layout.clusters, scratch],
  );

  const writeFoliage = useCallback(
    (levels: readonly FoliageLevel[]) => {
      writeCores(levels);
      writeCards(levels);
    },
    [writeCards, writeCores],
  );

  const attachTrunk = useCallback(
    (mesh: THREE.InstancedMesh | null) => {
      trunksRef.current = mesh;
      if (mesh) writeStatic(mesh, layout.trunks);
    },
    [layout.trunks, writeStatic],
  );
  const attachBranch = useCallback(
    (mesh: THREE.InstancedMesh | null) => {
      branchesRef.current = mesh;
      if (mesh) writeStatic(mesh, layout.branches);
    },
    [layout.branches, writeStatic],
  );
  const attachCores = useCallback(
    (mesh: THREE.InstancedMesh | null) => {
      coresRef.current = mesh;
      if (mesh) writeCores(levelsRef.current);
    },
    [writeCores],
  );
  const attachCards = useCallback(
    (mesh: THREE.InstancedMesh | null) => {
      cardsRef.current = mesh;
      if (mesh) writeCards(levelsRef.current);
    },
    [writeCards],
  );

  useLayoutEffect(() => {
    levelsRef.current = initialLevels;
    writeFoliage(initialLevels);
  }, [initialLevels, writeFoliage]);

  const lodAccumulator = useRef(0);

  useFrame((_, delta) => {
    if (lodOverride) return;
    lodAccumulator.current += Math.min(delta, 0.25);
    if (lodAccumulator.current < LOD_SAMPLE_SECONDS) return;
    lodAccumulator.current = 0;

    const result = assignFoliageLevels(
      layout,
      localPlayerRuntime.position.x * FOLLOW_FACTOR,
      localPlayerRuntime.position.z * FOLLOW_FACTOR,
      config.lodDistances,
      levelsRef.current,
    );
    if (!result.changed) return;

    levelsRef.current = result.levels;
    writeFoliage(result.levels);
  });

  const cardsCastShadow = tier === 'high' || tier === 'ultra';
  const coreDepthMaterial = useFoliageCoreDepthMaterial(tier);

  return (
    <group>
      <AssetBoundary
        resetKey={`${ASSET_ENTRIES.bark.id}:${resolution}`}
        loadingFallback={
          <BarkBatches
            trunkGeometry={trunkGeometry}
            branchGeometry={branchGeometry}
            trunkCount={layout.trunks.length}
            branchCount={layout.branches.length}
            attachTrunk={attachTrunk}
            attachBranch={attachBranch}
            material={fallbackBarkMaterial}
          />
        }
        errorFallback={
          <BarkBatches
            trunkGeometry={trunkGeometry}
            branchGeometry={branchGeometry}
            trunkCount={layout.trunks.length}
            branchCount={layout.branches.length}
            attachTrunk={attachTrunk}
            attachBranch={attachBranch}
            material={fallbackBarkMaterial}
          />
        }
      >
        <PhotographicBark
          trunkGeometry={trunkGeometry}
          branchGeometry={branchGeometry}
          trunkCount={layout.trunks.length}
          branchCount={layout.branches.length}
          attachTrunk={attachTrunk}
          attachBranch={attachBranch}
          resolution={resolution}
          anisotropy={config.anisotropy}
        />
      </AssetBoundary>

      <instancedMesh
        ref={attachCores}
        args={[coreGeometry, coreMaterial, layout.clusters.length]}
        castShadow
        receiveShadow
        customDepthMaterial={coreDepthMaterial ?? undefined}
      />

      <AssetBoundary resetKey={`${ASSET_ENTRIES.foliage.id}:${resolution}`} errorFallback={null}>
        <PhotographicCards
          geometry={cardGeometry}
          maxCount={layout.clusters.length}
          resolution={resolution}
          anisotropy={config.anisotropy}
          castShadow={cardsCastShadow}
          attach={attachCards}
        />
      </AssetBoundary>
    </group>
  );
}

/** Probe helper: expands one tree definition for the development probe. */
export function createProbeTree(
  key: string,
  position: readonly [number, number],
  scale: number,
  rotation = 0,
): FoliageTreePlacement {
  return { key, position, scale, rotation };
}

export type { FoliageClusterInstance };
