/* eslint-disable react-hooks/immutability -- The dev probe must save/restore the renderer's gl.info.autoReset flag to accumulate whole-frame counters; mutating the renderer returned by useThree is the supported Three/R3F pattern, not React state. */
import {
  Environment,
  OrbitControls,
  useAnimations,
  useProgress,
  useTexture,
} from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useLayoutEffect, useMemo, useState, type CSSProperties } from 'react';
import * as THREE from 'three';
import { AssetBoundary, AssetErrorPlaceholder } from '../loaders/AssetErrorBoundary';
import {
  ALL_ASSET_ENTRIES,
  ASSET_ENTRIES,
  ASSET_MANIFEST,
  ASSET_PATHS,
  getAllAssetPaths,
  getAssetFilePaths,
  getTextureFilePaths,
  resolutionForTextureScale,
  selectTextureVariant,
} from '../loaders/assetManifest';
import { computeModelFit, findAnimationClip, useGLTFInstance } from '../loaders/useAssetGLTF';
import { StagedGLB } from '../loaders/StagedGLB';
import { ParkedPBRMaterial } from '../loaders/ParkedPBRMaterial';
import { usePBRMaterial } from '../loaders/usePBRMaterial';
import { useGameStore } from '../../state/useGameStore';
import { getGraphicsConfig } from '../settings/GraphicsConfig';
import { getRendererLabelSnapshot } from '../settings/rendererInfo';
import {
  captureVisualFidelitySnapshot,
  summarizeTextureInventory,
  type VisualFidelitySnapshot,
} from './renderStats';
import { TrafficCarBatch } from '../scene/TrafficCars';
import { Foliage, createFoliageCardGeometry } from '../scene/Foliage';
import type { GLBFoliageModelKey, NearFoliageSelection } from '../scene/glbModels';
import { GLBSeesaw, GLBSwingSet } from '../scene/GLBProps';
import { InstancedGLB, type GLBPlacement } from '../scene/InstancedGLB';
import { GROUND_ROLE_OVERRIDES } from '../scene/GroundModules';
import { groundModuleMatrix } from '../scene/groundModules';
import { CompositeCanopy, type CompositePlacement } from '../scene/CompositeCanopy';
import {
  FOLIAGE_GROUND_SINK,
  FOLIAGE_TARGET_HEIGHT,
  PLACEMENT_CAPACITY,
  PROP_FITS,
  SOURCE_BOUNDS,
  computeFit,
  computeFlowerBedFit,
  lampFacingRotation,
  placementMatrix,
} from '../scene/glbModels';
import { ensureMeshBoxUVs } from '../scene/geometryUV';
import {
  propMaterialOptions,
  PROP_MATERIAL_PRESETS,
  type PropPresetId,
} from '../scene/propMaterials';

const CHARACTER_HEIGHT = 1.75;

const overlayStyle: CSSProperties = {
  position: 'fixed',
  top: 16,
  left: 16,
  zIndex: 10,
  width: 'min(560px, calc(100vw - 32px))',
  padding: '14px 16px',
  borderRadius: 12,
  background: 'rgba(12, 18, 26, 0.82)',
  color: '#f4f7fa',
  font: '12px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace',
  pointerEvents: 'none',
  backdropFilter: 'blur(8px)',
  boxShadow: '0 10px 30px rgba(0, 0, 0, 0.35)',
};

const errorStyle: CSSProperties = {
  marginTop: 6,
  padding: '6px 8px',
  borderRadius: 6,
  background: 'rgba(255, 45, 149, 0.18)',
  color: '#ff8bc4',
};

const listStyle: CSSProperties = {
  margin: '8px 0 0',
  padding: 0,
  listStyle: 'none',
  display: 'grid',
  gap: 2,
};

const linkStyle: CSSProperties = {
  display: 'inline-block',
  marginTop: 8,
  color: '#9fd8ff',
  pointerEvents: 'auto',
};

function ProbeGroundFallback() {
  return (
    <mesh receiveShadow rotation-x={-Math.PI / 2}>
      <planeGeometry args={[12, 12]} />
      <meshStandardMaterial color="#5f6f55" roughness={0.95} />
    </mesh>
  );
}

function ProbeGround() {
  const material = usePBRMaterial(
    ASSET_ENTRIES.grass,
    propMaterialOptions('grass', { resolution: '1k', anisotropy: 8, color: '#b4f0c4' }),
  );
  const geometry = useMemo(() => {
    const plane = new THREE.PlaneGeometry(12, 12);
    const uv = plane.getAttribute('uv');
    // The production material repeats 32 times over the 96-unit ground; on a
    // 12-unit plane, 5/32 keeps the same physical grass scale.
    for (let index = 0; index < uv.count; index += 1) {
      uv.setXY(index, uv.getX(index) * (5 / 32), uv.getY(index) * (5 / 32));
    }
    uv.needsUpdate = true;
    return plane;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);

  return <mesh receiveShadow rotation-x={-Math.PI / 2} geometry={geometry} material={material} />;
}

interface ProbeCharacterProps {
  clip: string;
  position: [number, number, number];
  rotation: [number, number, number];
}

function ProbeCharacter({ clip, position, rotation }: ProbeCharacterProps) {
  const { scene, animations } = useGLTFInstance(ASSET_PATHS.humanoid);
  const { mixer, clips } = useAnimations(animations, scene);
  const fit = useMemo(() => computeModelFit(scene, CHARACTER_HEIGHT), [scene]);

  useEffect(() => {
    const target = findAnimationClip(clips, clip);
    if (!target) {
      return;
    }

    const action = mixer.clipAction(target);
    action.reset().play();
    return () => {
      action.stop();
    };
  }, [clip, clips, mixer]);

  return (
    <group
      position={[position[0], position[1] + fit.offsetY, position[2]]}
      rotation={rotation}
      scale={fit.scale}
    >
      <primitive object={scene} />
    </group>
  );
}

function ProbeBench() {
  const { scene } = useGLTFInstance(ASSET_PATHS.bench);
  const material = usePBRMaterial(
    ASSET_ENTRIES.wood,
    propMaterialOptions('wood.raw', { resolution: '1k', anisotropy: 8, color: '#9b6a45' }),
  );

  useMemo(() => {
    ensureMeshBoxUVs(scene, 0.75);
  }, [scene]);

  useLayoutEffect(() => {
    scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.castShadow = true;
      object.receiveShadow = true;
      object.material = material;
    });
  }, [material, scene]);

  return (
    <group position={[1.55, 0, 0.35]} rotation-y={-0.55} scale={2.1}>
      <primitive object={scene} />
    </group>
  );
}

/** Actual production garden material on a small decorative shrub. */
function ProbeGardenShrub() {
  const leaf = usePBRMaterial(
    ASSET_ENTRIES.garden,
    propMaterialOptions('garden', { resolution: '1k', anisotropy: 8, color: '#7fb36f' }),
  );
  const pot = usePBRMaterial(
    ASSET_ENTRIES.masonry,
    propMaterialOptions('masonry.mineral', {
      resolution: '1k',
      anisotropy: 8,
      color: '#b39572',
    }),
  );

  return (
    <group position={[3.1, 0, 0.55]}>
      <mesh castShadow receiveShadow material={pot}>
        <cylinderGeometry args={[0.26, 0.2, 0.32, 10]} />
      </mesh>
      <mesh castShadow position={[0, 0.42, 0]} material={leaf}>
        <icosahedronGeometry args={[0.36, 1]} />
      </mesh>
      <mesh castShadow position={[0.18, 0.55, 0.06]} material={leaf}>
        <icosahedronGeometry args={[0.2, 1]} />
      </mesh>
    </group>
  );
}

/** Actual production foliage: one tree at the fixed probe position, all-near. */
function ProbeTree() {
  const trees = useMemo(
    () => [{ key: 'probe-tree', position: [-2.6, -1.8] as const, scale: 0.65, rotation: 0.4 }],
    [],
  );
  const bushes = useMemo(() => [], []);
  return <Foliage trees={trees} bushes={bushes} lodOverride="near" tierOverride="high" />;
}

function foliagePlacements(
  model: 'cherryBlossom' | 'oliveTree' | 'figTree' | 'shrubClump',
  position: readonly [number, number],
  rotation: number,
  scale = 1,
): readonly GLBPlacement[] {
  const fit = computeFit(
    SOURCE_BOUNDS[model],
    FOLIAGE_TARGET_HEIGHT[model],
    scale,
    FOLIAGE_GROUND_SINK[model],
  );
  return [
    {
      key: `${model}-probe`,
      matrix: placementMatrix(fit, position, rotation, scale).elements,
      variant: 'green',
      active: true,
    },
  ];
}

/**
 * Matching composite placements for the probe's GLB factories. The shrub uses
 * `bush-<index>` keys because `CompositeCanopy` resolves shrub activity through
 * the near selection's `bushIndices`, exactly like the plaza.
 */
function compositePlacements(
  model: 'oliveTree' | 'figTree',
  position: readonly [number, number],
  rotation: number,
  scale = 1,
): readonly CompositePlacement[] {
  const fit = computeFit(
    SOURCE_BOUNDS[model],
    FOLIAGE_TARGET_HEIGHT[model],
    scale,
    FOLIAGE_GROUND_SINK[model],
  );
  return [
    {
      key: `${model}-probe`,
      model,
      matrix: placementMatrix(fit, position, rotation, scale).elements,
      variant: 'green',
    },
  ];
}

function shrubCompositePlacement(
  index: number,
  position: readonly [number, number],
  rotation: number,
  variant: 'green' | 'pink',
): CompositePlacement {
  const fit = computeFit(
    SOURCE_BOUNDS.shrubClump,
    FOLIAGE_TARGET_HEIGHT.shrubClump,
    1,
    FOLIAGE_GROUND_SINK.shrubClump,
  );
  return {
    key: `bush-${index}`,
    model: 'shrubClump',
    matrix: placementMatrix(fit, position, rotation, 1).elements,
    variant,
  };
}

const PROBE_SHRUB_PLACEMENTS: readonly GLBPlacement[] = [
  {
    key: 'probe-shrub-green',
    matrix: placementMatrix(
      computeFit(SOURCE_BOUNDS.shrubClump, FOLIAGE_TARGET_HEIGHT.shrubClump),
      [2.7, -0.5],
      0,
    ).elements,
    variant: 'green',
    active: true,
  },
  {
    key: 'probe-shrub-pink',
    matrix: placementMatrix(
      computeFit(SOURCE_BOUNDS.shrubClump, FOLIAGE_TARGET_HEIGHT.shrubClump),
      [2.7, 1.1],
      1.8,
    ).elements,
    variant: 'pink',
    active: true,
  },
];

const PROBE_LAMP_PLACEMENTS: readonly GLBPlacement[] = [
  {
    key: 'probe-lamp',
    matrix: placementMatrix(
      computeFit(SOURCE_BOUNDS.parkLampPost, PROP_FITS.parkLampPost.targetHeight),
      [4.8, -0.5],
      lampFacingRotation([4.8, -0.5]),
    ).elements,
    variant: 'green',
    active: true,
  },
];

const PROBE_FLOWER_BED_PLACEMENTS: readonly GLBPlacement[] = [
  {
    key: 'probe-flower-bed',
    matrix: placementMatrix(
      computeFlowerBedFit(SOURCE_BOUNDS.circularFlowerBed, PROP_FITS.circularFlowerBed.footprint),
      [-5.1, 1.1],
      0,
    ).elements,
    variant: 'green',
    active: true,
  },
];

const PROBE_CHERRY_PLACEMENTS = foliagePlacements('cherryBlossom', [-3.5, -0.4], 0.4);
// The fig sits east of the shrub probes and the lamp probe so no canopy or
// post overlaps it in the probe row.
const PROBE_FIG_ANCHOR: readonly [number, number] = [6.6, -0.4];
const PROBE_OLIVE_PLACEMENTS = foliagePlacements('oliveTree', [-0.2, -0.4], 1.8);
const PROBE_FIG_PLACEMENTS = foliagePlacements('figTree', PROBE_FIG_ANCHOR, 2.3);

const PROBE_COMPOSITE_PLACEMENTS: readonly CompositePlacement[] = [
  ...compositePlacements('oliveTree', [-0.2, -0.4], 1.8),
  ...compositePlacements('figTree', PROBE_FIG_ANCHOR, 2.3),
  shrubCompositePlacement(0, [2.7, -0.5], 0, 'green'),
  shrubCompositePlacement(1, [2.7, 1.1], 1.8, 'pink'),
];
const PROBE_COMPOSITE_READY: ReadonlySet<GLBFoliageModelKey> = new Set<GLBFoliageModelKey>([
  'oliveTree',
  'figTree',
  'shrubClump',
]);
const PROBE_COMPOSITE_NEAR: NearFoliageSelection = {
  treeKeys: ['oliveTree-probe', 'figTree-probe'],
  bushIndices: [0, 1],
};

/**
 * TASK-021 ground modules staged at close range for visual-fit evidence. The
 * plain section and the gully variant sit side by side at the locked 0.92
 * scale; the DEV-only anisotropy fix is unnecessary here (probe tiers are
 * fixed by the overlay), so the shared production role resolvers apply.
 */
function ProbeGroundModules() {
  return (
    <group>
      <StagedGLB path={ASSET_PATHS.streetRoadSection}>
        {(gltf) => (
          <InstancedGLB
            model="streetRoadSection"
            scene={gltf.scene}
            roles={GROUND_ROLE_OVERRIDES.streetRoadSection}
            authoredCapacity={{ green: 1, pink: 0 }}
            placements={[
              {
                key: 'probe-street-road-section',
                matrix: groundModuleMatrix(-2.0, 0, 0).elements,
                variant: 'green',
                active: true,
              },
            ]}
          />
        )}
      </StagedGLB>
      <StagedGLB path={ASSET_PATHS.streetRoadGully}>
        {(gltf) => (
          <InstancedGLB
            model="streetRoadGully"
            scene={gltf.scene}
            roles={GROUND_ROLE_OVERRIDES.streetRoadGully}
            authoredCapacity={{ green: 1, pink: 0 }}
            placements={[
              {
                key: 'probe-street-road-gully',
                matrix: groundModuleMatrix(2.0, 0, 0).elements,
                variant: 'green',
                active: true,
              },
            ]}
          />
        )}
      </StagedGLB>
    </group>
  );
}

/** Production GLB factories at close range for TASK-024 visual-fit evidence. */
function ProbeTask019() {
  return (
    <group>
      <StagedGLB path={ASSET_PATHS.cherryBlossom}>
        {(gltf) => (
          <InstancedGLB
            model="cherryBlossom"
            scene={gltf.scene}
            authoredCapacity={PLACEMENT_CAPACITY.cherryBlossom}
            placements={PROBE_CHERRY_PLACEMENTS}
          />
        )}
      </StagedGLB>
      <StagedGLB path={ASSET_PATHS.oliveTree}>
        {(gltf) => (
          <InstancedGLB
            model="oliveTree"
            scene={gltf.scene}
            authoredCapacity={PLACEMENT_CAPACITY.oliveTree}
            placements={PROBE_OLIVE_PLACEMENTS}
          />
        )}
      </StagedGLB>
      <StagedGLB path={ASSET_PATHS.figTree}>
        {(gltf) => (
          <InstancedGLB
            model="figTree"
            scene={gltf.scene}
            authoredCapacity={PLACEMENT_CAPACITY.figTree}
            placements={PROBE_FIG_PLACEMENTS}
          />
        )}
      </StagedGLB>
      <StagedGLB path={ASSET_PATHS.shrubClump}>
        {(gltf) => (
          <InstancedGLB
            model="shrubClump"
            scene={gltf.scene}
            authoredCapacity={PLACEMENT_CAPACITY.shrubClump}
            placements={PROBE_SHRUB_PLACEMENTS}
          />
        )}
      </StagedGLB>
      <StagedGLB path={ASSET_PATHS.parkLampPost}>
        {(gltf) => (
          <InstancedGLB
            model="parkLampPost"
            scene={gltf.scene}
            authoredCapacity={PLACEMENT_CAPACITY.parkLampPost}
            placements={PROBE_LAMP_PLACEMENTS}
          />
        )}
      </StagedGLB>
      <StagedGLB path={ASSET_PATHS.circularFlowerBed}>
        {(gltf) => (
          <InstancedGLB
            model="circularFlowerBed"
            scene={gltf.scene}
            authoredCapacity={PLACEMENT_CAPACITY.circularFlowerBed}
            placements={PROBE_FLOWER_BED_PLACEMENTS}
          />
        )}
      </StagedGLB>
      <group position={[0.4, 0, 3.6]}>
        <GLBSwingSet />
      </group>
      <group position={[3.9, 0, 3.2]}>
        <GLBSeesaw />
      </group>
    </group>
  );
}

/** The TASK-024 composite over the probe's olive and fig trunk factories. */
function ProbeComposite() {
  const cardGeometry = useMemo(() => createFoliageCardGeometry(), []);
  const coreGeometry = useMemo(() => new THREE.IcosahedronGeometry(1, 1), []);
  const [cardMaterial, setCardMaterial] = useState<THREE.MeshStandardMaterial | null>(null);
  const [gardenMaterial, setGardenMaterial] = useState<THREE.MeshStandardMaterial | null>(null);
  const cardDepthMaterial = useMemo(() => {
    if (!cardMaterial) return null;
    return new THREE.MeshDepthMaterial({
      map: cardMaterial.map,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      depthPacking: THREE.RGBADepthPacking,
    });
  }, [cardMaterial]);

  useEffect(
    () => () => {
      cardGeometry.dispose();
      coreGeometry.dispose();
    },
    [cardGeometry, coreGeometry],
  );
  useEffect(() => () => cardDepthMaterial?.dispose(), [cardDepthMaterial]);

  return (
    <group>
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.foliage}
        options={propMaterialOptions('foliageCard', {
          resolution: '512',
          anisotropy: 8,
          color: '#ffffff',
        })}
        onMaterial={setCardMaterial}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.garden}
        options={propMaterialOptions('garden', {
          resolution: '512',
          anisotropy: 8,
          color: '#ffffff',
        })}
        onMaterial={setGardenMaterial}
      />
      {cardMaterial && gardenMaterial ? (
        <CompositeCanopy
          tier="high"
          near={PROBE_COMPOSITE_NEAR}
          readyModels={PROBE_COMPOSITE_READY}
          cardGeometry={cardGeometry}
          coreGeometry={coreGeometry}
          cardMaterial={cardMaterial}
          coreMaterial={gardenMaterial}
          cardDepthMaterial={cardDepthMaterial}
          extraPlacements={PROBE_COMPOSITE_PLACEMENTS}
        />
      ) : null}
    </group>
  );
}

/** Actual procedural car from the production factory, one static transform. */
function ProbeCar() {
  return (
    <TrafficCarBatch
      tier="high"
      transforms={[{ x: 0, y: 0, z: 0, rotationY: 0 }]}
      colors={['#5e8fb7']}
      position={[0, 0, -1.8]}
      rotationY={-0.25}
    />
  );
}

interface ProbeMaterialCubeProps {
  preset: PropPresetId;
  position: readonly [number, number, number];
  color: string;
}

/** One 0.65-unit material sample using the production preset parameters. */
function ProbeMaterialCube({ preset, position, color }: ProbeMaterialCubeProps) {
  const material = usePBRMaterial(
    // The preset table owns the asset; indexing it keeps probe values identical
    // to the production scene.
    PROP_MATERIAL_PRESETS[preset].asset,
    propMaterialOptions(preset, { resolution: '512', anisotropy: 8, color }),
  );
  return (
    <mesh castShadow receiveShadow position={[position[0], position[1], position[2]]}>
      <boxGeometry args={[0.65, 0.65, 0.65]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
}

const PROBE_MATERIAL_CUBES: readonly ProbeMaterialCubeProps[] = [
  { preset: 'roof', position: [2.25, 0.5, -1.8], color: '#57443d' },
  { preset: 'wood.raw', position: [2.95, 0.5, -1.8], color: '#9b6a45' },
  { preset: 'masonry.mineral', position: [3.65, 0.5, -1.8], color: '#d9cdbb' },
  { preset: 'metal.structural', position: [4.35, 0.5, -1.8], color: '#3b424b' },
  { preset: 'fabric', position: [2.25, 1.25, -1.8], color: '#f7e6cc' },
  { preset: 'soil', position: [2.95, 1.25, -1.8], color: '#5f4634' },
  { preset: 'sand', position: [3.65, 1.25, -1.8], color: '#ecd9ad' },
  { preset: 'garden', position: [4.35, 1.25, -1.8], color: '#7fb36f' },
];

/**
 * Inspection views. The probe tree sits at [-2.6, 0, -1.8]; the four tree
 * views keep the same distance and elevation as the initial probe camera and
 * center the tree, because the absolute scene-orbit positions put the tree
 * outside the frame from two sides. `surfaces` frames the four material cubes
 * and the car; `props` frames the eight TASK-017 preset swatches.
 */
const PROBE_VIEWS = {
  front: { target: [-2.6, 1.5, -1.8] as const, position: [1.8, 3.7, 3.8] as const },
  right: { target: [-2.6, 1.5, -1.8] as const, position: [-7.0, 3.7, 3.8] as const },
  back: { target: [-2.6, 1.5, -1.8] as const, position: [1.8, 3.7, -7.4] as const },
  left: { target: [-2.6, 1.5, -1.8] as const, position: [-7.0, 3.7, -7.4] as const },
  surfaces: { target: [1.8, 0.8, -1.8] as const, position: [5.6, 2.8, 1.8] as const },
  props: { target: [3.3, 1.1, -1.8] as const, position: [7.2, 3.2, 1.6] as const },
  task019: { target: [0, 1.3, 0.6] as const, position: [9.4, 5.0, 9.4] as const },
  task019Front: { target: [0, 1.2, 1.2] as const, position: [0, 4.2, 14] as const },
  task019Right: { target: [0, 1.2, 1.2] as const, position: [14, 4.2, 1.2] as const },
} as const;

export type ProbeView = keyof typeof PROBE_VIEWS;

interface ProbeStats extends VisualFidelitySnapshot {
  /** RGBA8-equivalent bytes of every decoded TASK-016+TASK-017 WebP. */
  decodeAllEstimatedBytes: number;
  decodeAllEstimatedMiB: number;
  /** TASK-017 subset only (the 24 new files). */
  task017DecodedTextures: number;
  task017DecodedBytes: number;
  task017DecodedMiB: number;
  totalWebpFiles: number;
  task019Glbs: number;
}

interface ProbeApi {
  setView(view: ProbeView): boolean;
  getStats(): ProbeStats;
}

declare global {
  interface Window {
    /** Development-only asset probe controls for scripted screenshot capture. */
    __simsisAssetProbe?: ProbeApi;
  }
}

const probeRenderStats = { calls: 0, triangles: 0 };
const probeDecodedTextures: { current: THREE.Texture[] } = { current: [] };
const probeTask017Textures: { current: THREE.Texture[] } = { current: [] };

const TASK_017_TEXTURE_KEYS = [
  'roof',
  'wood',
  'masonry',
  'metal',
  'fabric',
  'soil',
  'sand',
] as const;
const TASK_017_DECODE_PATHS: readonly string[] = (() => {
  const paths = new Set<string>();
  for (const key of TASK_017_TEXTURE_KEYS) {
    for (const assetPath of getTextureFilePaths(ASSET_MANIFEST.textures[key])) {
      paths.add(assetPath);
    }
  }
  const gardenAlbedo = ASSET_MANIFEST.textures.garden.variants['512']?.albedo;
  if (gardenAlbedo) paths.add(gardenAlbedo);
  return [...paths];
})();

/** Whole-frame counter for the probe, mirroring the plaza debug sampler. */
function ProbeRenderSampler() {
  const gl = useThree((state) => state.gl);

  useEffect(() => {
    const info = gl.info;
    const previous = info.autoReset;
    info.autoReset = false;
    return () => {
      info.autoReset = previous;
    };
  }, [gl]);

  useFrame(() => {
    probeRenderStats.calls = gl.info.render.calls;
    probeRenderStats.triangles = gl.info.render.triangles;
    gl.info.reset();
  });

  return null;
}

/**
 * Decodes every shipped WebP derivative so the probe proves all 48 files load,
 * and keeps the 24 TASK-017 files in a separate inventory.
 */
function ProbeTextureDecode() {
  const urls = useMemo(
    () => getAllAssetPaths().filter((assetPath) => assetPath.endsWith('.webp')),
    [],
  );
  const textures = useTexture(urls);
  const task017Textures = useTexture([...TASK_017_DECODE_PATHS]);
  useEffect(() => {
    probeDecodedTextures.current = Array.isArray(textures) ? textures : [textures];
  }, [textures]);
  useEffect(() => {
    probeTask017Textures.current = Array.isArray(task017Textures)
      ? task017Textures
      : [task017Textures];
  }, [task017Textures]);
  return null;
}

function ProbeDevApi() {
  const camera = useThree((state) => state.camera);
  const controls = useThree((state) => state.controls) as {
    target: THREE.Vector3;
    update: () => void;
  } | null;
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);

  useEffect(() => {
    const api: ProbeApi = {
      setView(view) {
        const preset = PROBE_VIEWS[view];
        if (!preset) return false;
        camera.position.set(preset.position[0], preset.position[1], preset.position[2]);
        camera.lookAt(preset.target[0], preset.target[1], preset.target[2]);
        if (controls) {
          controls.target.set(preset.target[0], preset.target[1], preset.target[2]);
          controls.update();
        }
        return true;
      },
      getStats() {
        const state = useGameStore.getState();
        const config = getGraphicsConfig(state.graphics);
        const resolution = resolutionForTextureScale(config.textureScale);
        const selectedResolutions: Record<string, string> = {};
        for (const [key, asset] of Object.entries(ASSET_MANIFEST.textures)) {
          selectedResolutions[key] = selectTextureVariant(asset, resolution).resolution;
        }
        const snapshot = captureVisualFidelitySnapshot({
          gl,
          scene,
          renderer: getRendererLabelSnapshot(),
          tier: state.graphics,
          selectedResolutions,
          traffic: [],
          scope: 'probe-decode-all',
        });
        const decodeInventory = summarizeTextureInventory(probeDecodedTextures.current);
        const task017Inventory = summarizeTextureInventory(probeTask017Textures.current);
        return {
          ...snapshot,
          calls: probeRenderStats.calls,
          triangles: probeRenderStats.triangles,
          decodeAllEstimatedBytes: decodeInventory.estimatedBytes,
          decodeAllEstimatedMiB: Number(decodeInventory.estimatedMiB.toFixed(2)),
          task017DecodedTextures: task017Inventory.uniqueTextures,
          task017DecodedBytes: task017Inventory.estimatedBytes,
          task017DecodedMiB: Number(task017Inventory.estimatedMiB.toFixed(2)),
          totalWebpFiles: getAllAssetPaths().filter((assetPath) => assetPath.endsWith('.webp'))
            .length,
          task019Glbs: 8,
        };
      },
    };
    window.__simsisAssetProbe = api;
    probeStatsProvider.current = api.getStats;
    return () => {
      if (window.__simsisAssetProbe === api) {
        delete window.__simsisAssetProbe;
      }
      probeStatsProvider.current = null;
    };
  }, [camera, controls, gl, scene]);

  return null;
}

const probeStatsProvider: { current: (() => ProbeStats) | null } = { current: null };

function ProbeLighting() {
  return (
    <>
      <AssetBoundary
        resetKey={ASSET_PATHS.environment1k}
        errorFallback={<hemisphereLight args={['#dbefff', '#5c7350', 1.1]} />}
      >
        <Environment
          files={ASSET_PATHS.environment1k}
          background
          backgroundBlurriness={0.45}
          environmentIntensity={0.85}
        />
      </AssetBoundary>
      <ambientLight intensity={0.08} />
      <hemisphereLight args={['#e8f6ff', '#6f8f5c', 0.35]} />
      <directionalLight
        castShadow
        color="#ffe7c2"
        intensity={2.4}
        position={[4, 6.5, 3]}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.0003}
        shadow-normalBias={0.02}
      >
        <orthographicCamera attach="shadow-camera" args={[-5, 5, 5, -5, 0.5, 20]} />
      </directionalLight>
    </>
  );
}

function ProbeScene() {
  return (
    <>
      <color attach="background" args={['#101820']} />
      <ProbeLighting />

      <AssetBoundary
        resetKey={ASSET_PATHS.grass.albedo}
        errorFallback={<ProbeGroundFallback />}
        loadingFallback={<ProbeGroundFallback />}
      >
        <ProbeGround />
      </AssetBoundary>

      <AssetBoundary
        resetKey={ASSET_PATHS.humanoid}
        errorFallback={
          <group position={[-1.05, 0, 0.25]}>
            <AssetErrorPlaceholder height={CHARACTER_HEIGHT} />
          </group>
        }
      >
        <ProbeCharacter clip="Idle" position={[-1.05, 0, 0.25]} rotation={[0, 0.5, 0]} />
      </AssetBoundary>

      <AssetBoundary
        resetKey={`${ASSET_PATHS.humanoid}:walk`}
        errorFallback={
          <group position={[0.1, 0, 0.25]}>
            <AssetErrorPlaceholder height={CHARACTER_HEIGHT} />
          </group>
        }
      >
        <ProbeCharacter clip="Walk" position={[0.1, 0, 0.25]} rotation={[0, -0.25, 0]} />
      </AssetBoundary>

      <AssetBoundary
        resetKey={ASSET_PATHS.bench}
        errorFallback={
          <group position={[1.55, 0, 0.35]}>
            <AssetErrorPlaceholder height={0.6} />
          </group>
        }
      >
        <ProbeBench />
      </AssetBoundary>

      <ProbeCar />
      <ProbeTree />
      <ProbeTask019 />
      <ProbeGroundModules />
      <ProbeComposite />
      {PROBE_MATERIAL_CUBES.map((cube) => (
        <AssetBoundary key={cube.preset} resetKey={cube.preset} errorFallback={null}>
          <ProbeMaterialCube preset={cube.preset} position={cube.position} color={cube.color} />
        </AssetBoundary>
      ))}
      <AssetBoundary resetKey="garden-shrub" errorFallback={null}>
        <ProbeGardenShrub />
      </AssetBoundary>
      <AssetBoundary resetKey="task017-textures" errorFallback={null}>
        <ProbeTextureDecode />
      </AssetBoundary>
      <ProbeRenderSampler />
      <ProbeDevApi />
    </>
  );
}

function AssetProbeOverlay() {
  const { active, errors, loaded, progress, total } = useProgress();
  const [stats, setStats] = useState<ProbeStats | null>(null);
  const clipList = ASSET_ENTRIES.humanoid.clips?.join(', ') ?? 'none';
  const task017Count = TASK_017_DECODE_PATHS.length;
  const totalWebps = getAllAssetPaths().filter((assetPath) => assetPath.endsWith('.webp')).length;

  useEffect(() => {
    const interval = window.setInterval(() => {
      setStats(probeStatsProvider.current?.() ?? null);
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <div className="asset-probe-overlay" style={overlayStyle}>
      <div>
        <strong>ASSET PROBE</strong> — dev only — <code>?assetProbe=1</code>
      </div>
      <div>
        {active ? 'loading' : 'loaded'} {loaded}/{total} resources · {Math.round(progress)}%
      </div>
      {errors.length > 0 && <div style={errorStyle}>{errors.join(' · ')}</div>}
      <ul style={listStyle}>
        {ALL_ASSET_ENTRIES.map((entry) => (
          <li key={entry.id}>
            {entry.title} — {entry.author} — {entry.license} — {getAssetFilePaths(entry).length}{' '}
            file(s)
          </li>
        ))}
      </ul>
      <div style={{ marginTop: 8 }}>humanoid clips: {clipList}</div>
      <div>grass: 1K albedo + normal + roughness · HDRI: 1K environment lighting</div>
      <div>
        TASK-017: {task017Count} TASK-017 WebPs decoded · {totalWebps} total WebPs · production
        presets drive every swatch
      </div>
      <div>
        TASK-024: 8 production GLB factories · olive/fig trunk + composite ·{' '}
        <code>setView('task019')</code>
      </div>
      {stats && (
        <div>
          probe decode-all: {stats.textures} GL textures · {stats.uniqueTextureDimensions.length}{' '}
          unique sizes · {stats.estimatedTextureMiB} MiB RGBA8+mip estimate · calls {stats.calls} ·
          tris {stats.triangles}
        </div>
      )}
      {stats && (
        <div>
          TASK-017 subset: {stats.task017DecodedTextures} decoded · {stats.task017DecodedMiB} MiB
          RGBA8+mip · full WebP set {stats.totalWebpFiles} files · agent-api GLBs{' '}
          {stats.task019Glbs}
          /8
        </div>
      )}
      <a href="/" style={linkStyle}>
        plaza
      </a>
    </div>
  );
}

/**
 * Developer-only scene that proves the loader pipeline without touching the
 * plaza. It is lazy-loaded only when `import.meta.env.DEV` is true in App.tsx.
 */
export default function AssetProbe() {
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#101820' }}>
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [4.4, 3.1, 5.6], fov: 38, near: 0.1, far: 100 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <Suspense fallback={null}>
          <ProbeScene />
        </Suspense>
        <OrbitControls
          makeDefault
          target={[0, 0.9, 0]}
          enablePan={false}
          minDistance={3.5}
          maxDistance={11}
          maxPolarAngle={Math.PI / 2 - 0.08}
        />
      </Canvas>
      <AssetProbeOverlay />
    </div>
  );
}
