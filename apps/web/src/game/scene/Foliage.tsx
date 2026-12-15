import { useFrame } from '@react-three/fiber';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { ParkedPBRMaterial } from '../loaders/ParkedPBRMaterial';
import { ASSET_ENTRIES, resolutionForTextureScale } from '../loaders/assetManifest';
import { getGraphicsConfig, type GraphicsSetting } from '../settings/GraphicsConfig';
import { useEffectiveGraphicsConfig } from '../settings/useEffectiveGraphicsConfig';
import { localPlayerRuntime } from '../systems/localPlayer';
import { propMaterialOptions, useStagedTint } from './propMaterials';
import { GLBFoliage } from './GLBFoliage';
import { CompositeCanopy } from './CompositeCanopy';
import {
  modelForTree,
  nearFoliageSelection,
  type GLBFoliageModelKey,
  type NearFoliageSelection,
} from './glbModels';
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
  partitionFoliageInstances,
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

/** Stable comparison so a 4 Hz LOD sample only re-renders when it changed. */
function sameNearSelection(left: NearFoliageSelection, right: NearFoliageSelection): boolean {
  return (
    left.treeKeys.length === right.treeKeys.length &&
    left.treeKeys.every((key, index) => key === right.treeKeys[index]) &&
    left.bushIndices.length === right.bushIndices.length &&
    left.bushIndices.every((value, index) => value === right.bushIndices[index])
  );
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
  // Only the LOD distances adapt. Probes that pin a tier keep the preset values.
  const effectiveConfig = useEffectiveGraphicsConfig();
  const lodDistances = tierOverride ? config.lodDistances : effectiveConfig.lodDistances;
  const resolution = resolutionForTextureScale(config.textureScale);
  const layout = useMemo(() => createFoliageLayout(trees, bushes), [trees, bushes]);

  const trunkGeometry = useMemo(() => new THREE.CylinderGeometry(0.17, 0.27, 1.8, 8), []);
  const branchGeometry = useMemo(() => new THREE.CylinderGeometry(0.07, 0.13, 1, 6), []);
  const coreGeometry = useMemo(() => new THREE.IcosahedronGeometry(1, 1), []);
  // Medium keeps the cheap opaque canopy shadow, but a 20-face proxy carries
  // the shadow instead of the 90 detail-1 cores so the shadow pass submits
  // 1,800 triangles rather than 7,200. The proxy never writes colour or depth
  // in the main pass.
  const coreShadowGeometry = useMemo(() => new THREE.IcosahedronGeometry(1, 0), []);
  const coreShadowMaterial = useMemo(
    () =>
      // `visible: false` keeps the proxy out of the main render list while
      // Three's shadow pass still renders any visible object with castShadow.
      new THREE.MeshBasicMaterial({ visible: false }),
    [],
  );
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
      // The shadow proxy is only uploaded once a shadow pass draws it, so a
      // missing dispose here leaked one geometry per plaza visit (TASK-048).
      coreShadowGeometry.dispose();
      coreShadowMaterial.dispose();
      cardGeometry.dispose();
      coreMaterial.dispose();
      fallbackBarkMaterial.dispose();
    },
    [
      branchGeometry,
      cardGeometry,
      coreGeometry,
      coreMaterial,
      coreShadowGeometry,
      coreShadowMaterial,
      fallbackBarkMaterial,
      trunkGeometry,
    ],
  );

  const [barkMaterial, setBarkMaterial] = useState<THREE.MeshStandardMaterial | null>(null);
  const [cardMaterial, setCardMaterial] = useState<THREE.MeshStandardMaterial | null>(null);
  const [gardenMaterial, setGardenMaterial] = useState<THREE.MeshStandardMaterial | null>(null);
  const coreSurfaceMaterial = useStagedTint(gardenMaterial, coreMaterial, '#ffffff');
  /** The composite needs both staged materials before any trunk is shown. */
  const compositeMaterialsReady = cardMaterial !== null && gardenMaterial !== null;

  /** Alpha-matched depth material for the leaf cards; disposed with them. */
  const cardDepthMaterial = useMemo(() => {
    if (!cardMaterial) return null;
    return new THREE.MeshDepthMaterial({
      map: cardMaterial.map,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      depthPacking: THREE.RGBADepthPacking,
    });
  }, [cardMaterial]);

  useEffect(() => () => cardDepthMaterial?.dispose(), [cardDepthMaterial]);

  const trunksRef = useRef<THREE.InstancedMesh | null>(null);
  const branchesRef = useRef<THREE.InstancedMesh | null>(null);
  const coresRef = useRef<THREE.InstancedMesh | null>(null);
  const coreShadowRef = useRef<THREE.InstancedMesh | null>(null);
  const cardsRef = useRef<THREE.InstancedMesh | null>(null);

  const nearDistance = lodDistances[0];
  const farDistance = lodDistances[1];
  const [initialLevels] = useState<FoliageLevel[]>(() =>
    lodOverride !== undefined
      ? layout.placements.map(() => lodOverride as FoliageLevel)
      : assignFoliageLevels(
          layout,
          localPlayerRuntime.position.x * FOLLOW_FACTOR,
          localPlayerRuntime.position.z * FOLLOW_FACTOR,
          [nearDistance, farDistance],
          null,
        ).levels,
  );
  const levelsRef = useRef<FoliageLevel[]>(initialLevels);
  const [nearSelection, setNearSelection] = useState<NearFoliageSelection>(() =>
    nearFoliageSelection(layout.placements, initialLevels),
  );
  const [readyModels, setReadyModels] = useState<ReadonlySet<GLBFoliageModelKey>>(() => new Set());
  const readyModelsRef = useRef<ReadonlySet<GLBFoliageModelKey>>(readyModels);
  // Non-authoritative mirror. Gating and rendering MUST read the committed
  // `readyModels` state; this ref exists only to compare identity across
  // readiness flips without re-triggering committed-state writers.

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
    (mesh: THREE.InstancedMesh | null, instances: readonly FoliageInstance[]) => {
      if (!mesh) return;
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
      mesh.count = instances.length;
      mesh.visible = instances.length > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    },
    [scratch],
  );

  const writeCards = useCallback(
    (levels: readonly FoliageLevel[], clusters: readonly FoliageClusterInstance[]) => {
      const cards = cardsRef.current;
      if (!cards) return;
      const active = selectCardClusters(clusters, levels);
      cards.count = active.length;
      cards.visible = active.length > 0 && cardMaterial !== null;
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
    [cardMaterial, scratch],
  );

  const writeCores = useCallback(
    (levels: readonly FoliageLevel[], clusters: readonly FoliageClusterInstance[]) => {
      const cores = coresRef.current;
      const shadow = coreShadowRef.current;
      clusters.forEach((cluster, index) => {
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
        cores?.setMatrixAt(index, scratch.matrix);
        shadow?.setMatrixAt(index, scratch.matrix);
        if (cores) {
          scratch.color.set(cluster.color);
          cores.setColorAt(index, scratch.color);
        }
      });
      if (cores) {
        cores.count = clusters.length;
        cores.visible = clusters.length > 0;
        cores.instanceMatrix.needsUpdate = true;
        if (cores.instanceColor) cores.instanceColor.needsUpdate = true;
        cores.computeBoundingSphere();
      }
      if (shadow) {
        shadow.count = clusters.length;
        shadow.visible = clusters.length > 0;
        shadow.instanceMatrix.needsUpdate = true;
        shadow.computeBoundingSphere();
      }
    },
    [scratch],
  );

  const writeFoliage = useCallback(
    (levels: readonly FoliageLevel[]) => {
      if (tier === 'low') {
        // Low is the procedural contract: no GLB partition, state update, or
        // loader path runs on this tier.
        writeStatic(trunksRef.current, layout.trunks);
        writeStatic(branchesRef.current, layout.branches);
        writeCores(levels, layout.clusters);
        writeCards(levels, layout.clusters);
        return;
      }
      // The committed readiness set, not the ref: the trunk placements and the
      // composite instances read the same state, so a placement's procedural
      // canopy can never be removed before its replacement is committed.
      const readyNear: number[] = [];
      layout.placements.forEach((placement, placementIndex) => {
        if (levels[placementIndex] !== 'near') return;
        if (placement.kind === 'tree') {
          const model = modelForTree(placement.key);
          if (model && readyModels.has(model)) readyNear.push(placementIndex);
        } else if (readyModels.has('shrubClump')) {
          readyNear.push(placementIndex);
        }
      });
      const partition = partitionFoliageInstances(layout, levels, readyNear);
      writeStatic(trunksRef.current, partition.trunks);
      writeStatic(branchesRef.current, partition.branches);
      writeCores(levels, partition.clusters);
      writeCards(levels, partition.clusters);
    },
    [layout, readyModels, tier, writeCards, writeCores, writeStatic],
  );

  const writeFoliageRef = useRef(writeFoliage);
  useEffect(() => {
    writeFoliageRef.current = writeFoliage;
  }, [writeFoliage]);

  const handleModelReady = useCallback((model: GLBFoliageModelKey, ready: boolean) => {
    const previous = readyModelsRef.current;
    if (previous.has(model) === ready) return;
    const next = new Set(previous);
    if (ready) next.add(model);
    else next.delete(model);
    readyModelsRef.current = next;
    setReadyModels(next);
    // The procedural rewrite is deliberately left to the `readyModels` layout
    // effect: it runs in the same commit that activates the trunk placements
    // and writes the composite instances, so no commit can hide the procedural
    // canopy before its replacement exists (section 4.10).
  }, []);

  const attachTrunk = useCallback(
    (mesh: THREE.InstancedMesh | null) => {
      trunksRef.current = mesh;
      if (mesh) writeFoliage(levelsRef.current);
    },
    [writeFoliage],
  );
  const attachBranch = useCallback(
    (mesh: THREE.InstancedMesh | null) => {
      branchesRef.current = mesh;
      if (mesh) writeFoliage(levelsRef.current);
    },
    [writeFoliage],
  );
  const attachCores = useCallback(
    (mesh: THREE.InstancedMesh | null) => {
      coresRef.current = mesh;
      if (mesh) writeFoliage(levelsRef.current);
    },
    [writeFoliage],
  );
  const attachCoreShadow = useCallback(
    (mesh: THREE.InstancedMesh | null) => {
      coreShadowRef.current = mesh;
      if (mesh) writeFoliage(levelsRef.current);
    },
    [writeFoliage],
  );
  const attachCards = useCallback(
    (mesh: THREE.InstancedMesh | null) => {
      cardsRef.current = mesh;
      if (mesh) writeFoliage(levelsRef.current);
    },
    [writeFoliage],
  );

  // Mount-only initial assignment. `writeFoliage` changes identity whenever the
  // tier or the staged card material changes; re-running this effect then would
  // reset the sampled levels to the mount-time tiers and submit the old
  // procedural instances next to a ready trunk and composite for up to one 4 Hz
  // sample. The next effect re-writes the batches with the current levels.
  useLayoutEffect(() => {
    levelsRef.current = initialLevels;
    writeFoliageRef.current(initialLevels);
  }, [initialLevels]);

  useLayoutEffect(() => {
    writeFoliage(levelsRef.current);
  }, [writeFoliage]);

  // A layout effect, not a passive one: the trunk batches and the composite
  // instances are written in this same commit, so the procedural instances of
  // the ready placements must be removed before the browser can paint a frame
  // that submits both (section 4.10).
  useLayoutEffect(() => {
    readyModelsRef.current = readyModels;
    writeFoliage(levelsRef.current);
  }, [readyModels, writeFoliage]);

  const lodAccumulator = useRef(0);

  useEffect(() => {
    // Tier threshold changes take effect on the next frame rather than
    // waiting up to one 4 Hz sample.
    lodAccumulator.current = LOD_SAMPLE_SECONDS;
  }, [farDistance, nearDistance]);

  useFrame((_, delta) => {
    if (lodOverride) return;
    lodAccumulator.current += Math.min(delta, 0.25);
    if (lodAccumulator.current < LOD_SAMPLE_SECONDS) return;
    lodAccumulator.current = 0;

    const result = assignFoliageLevels(
      layout,
      localPlayerRuntime.position.x * FOLLOW_FACTOR,
      localPlayerRuntime.position.z * FOLLOW_FACTOR,
      lodDistances,
      levelsRef.current,
    );
    if (!result.changed) return;

    levelsRef.current = result.levels;
    if (tier !== 'low') {
      setNearSelection((previous) => {
        const next = nearFoliageSelection(layout.placements, result.levels);
        return sameNearSelection(previous, next) ? previous : next;
      });
    }
    writeFoliage(result.levels);
  });

  // Low: the detail-1 cores cast the simplified canopy shadow.
  // Medium: a detail-0 shadow proxy stands in for the cores so the same
  // simplified shadow is submitted with 1,800 instead of 7,200 triangles.
  // High/Ultra: the alpha-matched card depth material casts; cores do not.
  const cardsCastShadow = tier === 'high' || tier === 'ultra';
  const coresCastShadow = tier === 'low';
  const coreProxyCasts = tier === 'medium';

  return (
    <group>
      <BarkBatches
        trunkGeometry={trunkGeometry}
        branchGeometry={branchGeometry}
        trunkCount={layout.trunks.length}
        branchCount={layout.branches.length}
        attachTrunk={attachTrunk}
        attachBranch={attachBranch}
        material={barkMaterial ?? fallbackBarkMaterial}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.bark}
        options={propMaterialOptions('bark', {
          resolution,
          anisotropy: config.anisotropy,
          color: '#a67c5b',
        })}
        onMaterial={setBarkMaterial}
      />

      <instancedMesh
        ref={attachCores}
        args={[coreGeometry, coreSurfaceMaterial, layout.clusters.length]}
        castShadow={coresCastShadow}
        receiveShadow
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.garden}
        options={propMaterialOptions('garden', {
          resolution,
          anisotropy: config.anisotropy,
          color: '#ffffff',
        })}
        onMaterial={setGardenMaterial}
      />
      {coreProxyCasts ? (
        <instancedMesh
          ref={attachCoreShadow}
          args={[coreShadowGeometry, coreShadowMaterial, layout.clusters.length]}
          castShadow
          receiveShadow={false}
          frustumCulled={false}
        />
      ) : null}

      <instancedMesh
        ref={attachCards}
        args={[cardGeometry, cardMaterial ?? coreMaterial, layout.clusters.length]}
        castShadow={cardsCastShadow && cardDepthMaterial !== null}
        receiveShadow
        customDepthMaterial={cardsCastShadow && cardDepthMaterial ? cardDepthMaterial : undefined}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.foliage}
        options={propMaterialOptions('foliageCard', {
          resolution,
          anisotropy: config.anisotropy,
          color: '#ffffff',
        })}
        onMaterial={setCardMaterial}
      />
      {tier !== 'low' ? (
        <>
          <GLBFoliage
            tier={tier}
            near={nearSelection}
            onModelReady={handleModelReady}
            compositeMaterialsReady={compositeMaterialsReady}
            readyModels={readyModels}
          />
          {compositeMaterialsReady ? (
            <CompositeCanopy
              tier={tier}
              near={nearSelection}
              readyModels={readyModels}
              cardGeometry={cardGeometry}
              coreGeometry={coreGeometry}
              cardMaterial={cardMaterial}
              coreMaterial={coreSurfaceMaterial}
              cardDepthMaterial={cardDepthMaterial}
            />
          ) : null}
        </>
      ) : null}
    </group>
  );
}

/** Probe helper: expands one tree definition for the development probe. */
export { createFoliageCardGeometry };

export function createProbeTree(
  key: string,
  position: readonly [number, number],
  scale: number,
  rotation = 0,
): FoliageTreePlacement {
  return { key, position, scale, rotation };
}

export type { FoliageClusterInstance };
