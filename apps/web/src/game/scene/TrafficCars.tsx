import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, type RefCallback } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { AssetBoundary } from '../loaders/AssetErrorBoundary';
import {
  ASSET_ENTRIES,
  resolutionForTextureScale,
  type TextureResolution,
} from '../loaders/assetManifest';
import { usePBRMaterial } from '../loaders/usePBRMaterial';
import { getGraphicsConfig, type GraphicsSetting } from '../settings/GraphicsConfig';
import {
  TRAFFIC_DEFINITIONS,
  TRAFFIC_SHADOW_CASTERS,
  createTrafficGeometry,
  createTrafficMaterials,
  sampleTrafficTransform,
  type TrafficBatchKey,
  type TrafficGeometrySet,
  type TrafficMaterials,
  type TrafficTransform,
} from './trafficGeometry';

/**
 * Six instanced draws for the four decorative traffic cars: paint, glazing,
 * tires/dark trim, rims/chrome, headlights, and taillights. Geometry is built
 * once per tier and shared by every instance; motion is written to instance
 * matrices from one `useFrame` without React state or per-frame allocation.
 */

function useTrafficCarMaterials(): TrafficMaterials {
  const materials = useMemo(() => createTrafficMaterials(), []);
  useEffect(() => () => materials.dispose(), [materials]);
  return materials;
}

interface PhotographicPaintBatchProps {
  geometry: THREE.BufferGeometry;
  count: number;
  resolution: TextureResolution;
  anisotropy: number;
  attach: RefCallback<THREE.InstancedMesh>;
}

/**
 * The paint batch loads the photographic car-paint set inside its own local
 * boundary, so a missing map leaves the flat painted fallback attached instead
 * of suspending the plaza or drawing a magenta placeholder.
 */
function PhotographicPaintBatch({
  geometry,
  count,
  resolution,
  anisotropy,
  attach,
}: PhotographicPaintBatchProps) {
  const material = usePBRMaterial(ASSET_ENTRIES.carPaint, {
    resolution,
    anisotropy,
    repeat: [1, 1],
    clamp: true,
    color: '#ffffff',
    normalScale: 0.18,
    metalness: 0.45,
    envMapIntensity: 0.5,
  });

  return (
    <instancedMesh
      ref={attach}
      args={[geometry, material, count]}
      castShadow={TRAFFIC_SHADOW_CASTERS.paint}
      receiveShadow
      frustumCulled={false}
    />
  );
}

interface TrafficCarLayersProps {
  geometry: TrafficGeometrySet;
  materials: TrafficMaterials;
  resolution: TextureResolution;
  anisotropy: number;
  count: number;
  attachPaint: RefCallback<THREE.InstancedMesh>;
  attachGlazing: RefCallback<THREE.InstancedMesh>;
  attachDark: RefCallback<THREE.InstancedMesh>;
  attachChrome: RefCallback<THREE.InstancedMesh>;
  attachHeadlights: RefCallback<THREE.InstancedMesh>;
  attachTaillights: RefCallback<THREE.InstancedMesh>;
}

/** The six instanced batches. Shared by the animated scene and the probe. */
function TrafficCarLayers({
  geometry,
  materials,
  resolution,
  anisotropy,
  count,
  attachPaint,
  attachGlazing,
  attachDark,
  attachChrome,
  attachHeadlights,
  attachTaillights,
}: TrafficCarLayersProps) {
  const paintFallback = (
    <instancedMesh
      ref={attachPaint}
      args={[geometry.paint, materials.fallbackPaint, count]}
      castShadow={TRAFFIC_SHADOW_CASTERS.paint}
      receiveShadow
      frustumCulled={false}
    />
  );

  return (
    <group>
      <AssetBoundary
        resetKey={`${ASSET_ENTRIES.carPaint.id}:${resolution}`}
        loadingFallback={paintFallback}
        errorFallback={paintFallback}
      >
        <PhotographicPaintBatch
          geometry={geometry.paint}
          count={count}
          resolution={resolution}
          anisotropy={anisotropy}
          attach={attachPaint}
        />
      </AssetBoundary>

      <instancedMesh
        ref={attachGlazing}
        args={[geometry.glazing, materials.glazing, count]}
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={attachDark}
        args={[geometry.dark, materials.dark, count]}
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={attachChrome}
        args={[geometry.chrome, materials.chrome, count]}
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={attachHeadlights}
        args={[geometry.headlights, materials.headlights, count]}
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={attachTaillights}
        args={[geometry.taillights, materials.taillights, count]}
        receiveShadow
        frustumCulled={false}
      />
    </group>
  );
}

/** The six moving decorative cars used by `DistantScene`. */
export function TrafficCars() {
  const graphics = useGameStore((state) => state.graphics);
  const config = getGraphicsConfig(graphics);
  const resolution = resolutionForTextureScale(config.textureScale);
  const geometry = useMemo(() => createTrafficGeometry(graphics), [graphics]);
  const materials = useTrafficCarMaterials();
  const clock = useThree((state) => state.clock);

  const paintRef = useRef<THREE.InstancedMesh | null>(null);
  const glazingRef = useRef<THREE.InstancedMesh | null>(null);
  const darkRef = useRef<THREE.InstancedMesh | null>(null);
  const chromeRef = useRef<THREE.InstancedMesh | null>(null);
  const headlightsRef = useRef<THREE.InstancedMesh | null>(null);
  const taillightsRef = useRef<THREE.InstancedMesh | null>(null);
  const refs = useMemo(
    () => [paintRef, glazingRef, darkRef, chromeRef, headlightsRef, taillightsRef],
    [paintRef, darkRef, chromeRef, glazingRef, headlightsRef, taillightsRef],
  );

  const scratch = useMemo(
    () => ({
      position: new THREE.Vector3(),
      quaternion: new THREE.Quaternion(),
      scale: new THREE.Vector3(1, 1, 1),
      matrix: new THREE.Matrix4(),
      up: new THREE.Vector3(0, 1, 0),
      color: new THREE.Color(),
    }),
    [],
  );

  useEffect(() => () => geometry.dispose(), [geometry]);

  const writeMatrix = useCallback(
    (mesh: THREE.InstancedMesh, index: number, elapsedSeconds: number) => {
      const definition = TRAFFIC_DEFINITIONS[index];
      if (!definition) return;
      const transform = sampleTrafficTransform(definition, elapsedSeconds);
      scratch.position.set(transform.x, transform.y, transform.z);
      scratch.quaternion.setFromAxisAngle(scratch.up, transform.rotationY);
      scratch.matrix.compose(scratch.position, scratch.quaternion, scratch.scale);
      mesh.setMatrixAt(index, scratch.matrix);
    },
    [scratch],
  );

  const setRef = useCallback((key: TrafficBatchKey, mesh: THREE.InstancedMesh | null) => {
    switch (key) {
      case 'paint':
        paintRef.current = mesh;
        break;
      case 'glazing':
        glazingRef.current = mesh;
        break;
      case 'dark':
        darkRef.current = mesh;
        break;
      case 'chrome':
        chromeRef.current = mesh;
        break;
      case 'headlights':
        headlightsRef.current = mesh;
        break;
      case 'taillights':
        taillightsRef.current = mesh;
        break;
    }
  }, []);

  const attachMesh = useCallback(
    (key: TrafficBatchKey, mesh: THREE.InstancedMesh | null) => {
      setRef(key, mesh);
      if (!mesh) return;
      const elapsed = clock.getElapsedTime();
      for (let index = 0; index < TRAFFIC_DEFINITIONS.length; index += 1) {
        writeMatrix(mesh, index, elapsed);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (key === 'paint') {
        for (let index = 0; index < TRAFFIC_DEFINITIONS.length; index += 1) {
          scratch.color.set(TRAFFIC_DEFINITIONS[index]?.color ?? '#ffffff');
          mesh.setColorAt(index, scratch.color);
        }
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    },
    [clock, scratch.color, setRef, writeMatrix],
  );

  const attachPaint = useCallback(
    (mesh: THREE.InstancedMesh | null) => attachMesh('paint', mesh),
    [attachMesh],
  );
  const attachGlazing = useCallback(
    (mesh: THREE.InstancedMesh | null) => attachMesh('glazing', mesh),
    [attachMesh],
  );
  const attachDark = useCallback(
    (mesh: THREE.InstancedMesh | null) => attachMesh('dark', mesh),
    [attachMesh],
  );
  const attachChrome = useCallback(
    (mesh: THREE.InstancedMesh | null) => attachMesh('chrome', mesh),
    [attachMesh],
  );
  const attachHeadlights = useCallback(
    (mesh: THREE.InstancedMesh | null) => attachMesh('headlights', mesh),
    [attachMesh],
  );
  const attachTaillights = useCallback(
    (mesh: THREE.InstancedMesh | null) => attachMesh('taillights', mesh),
    [attachMesh],
  );

  useFrame(() => {
    const elapsed = clock.getElapsedTime();
    for (const ref of refs) {
      const mesh = ref.current;
      if (!mesh) continue;
      for (let index = 0; index < TRAFFIC_DEFINITIONS.length; index += 1) {
        writeMatrix(mesh, index, elapsed);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <TrafficCarLayers
      geometry={geometry}
      materials={materials}
      resolution={resolution}
      anisotropy={config.anisotropy}
      count={TRAFFIC_DEFINITIONS.length}
      attachPaint={attachPaint}
      attachGlazing={attachGlazing}
      attachDark={attachDark}
      attachChrome={attachChrome}
      attachHeadlights={attachHeadlights}
      attachTaillights={attachTaillights}
    />
  );
}

export interface TrafficCarBatchProps {
  tier?: GraphicsSetting;
  transforms: readonly TrafficTransform[];
  colors?: readonly string[];
  position?: readonly [number, number, number];
  rotationY?: number;
}

/**
 * Static variant of the six instanced batches for the development probe. It
 * accepts explicit transforms and reuses the production factories/materials.
 */
export function TrafficCarBatch({
  tier = 'high',
  transforms,
  colors,
  position,
  rotationY = 0,
}: TrafficCarBatchProps) {
  const config = getGraphicsConfig(tier);
  const resolution = resolutionForTextureScale(config.textureScale);
  const geometry = useMemo(() => createTrafficGeometry(tier), [tier]);
  const materials = useTrafficCarMaterials();
  const count = transforms.length;

  const paintRef = useRef<THREE.InstancedMesh | null>(null);
  const glazingRef = useRef<THREE.InstancedMesh | null>(null);
  const darkRef = useRef<THREE.InstancedMesh | null>(null);
  const chromeRef = useRef<THREE.InstancedMesh | null>(null);
  const headlightsRef = useRef<THREE.InstancedMesh | null>(null);
  const taillightsRef = useRef<THREE.InstancedMesh | null>(null);

  useEffect(() => () => geometry.dispose(), [geometry]);

  const setRef = useCallback((key: TrafficBatchKey, mesh: THREE.InstancedMesh | null) => {
    switch (key) {
      case 'paint':
        paintRef.current = mesh;
        break;
      case 'glazing':
        glazingRef.current = mesh;
        break;
      case 'dark':
        darkRef.current = mesh;
        break;
      case 'chrome':
        chromeRef.current = mesh;
        break;
      case 'headlights':
        headlightsRef.current = mesh;
        break;
      case 'taillights':
        taillightsRef.current = mesh;
        break;
    }
  }, []);

  const applyTransforms = useCallback(
    (mesh: THREE.InstancedMesh, key: TrafficBatchKey) => {
      const positionVector = new THREE.Vector3();
      const quaternion = new THREE.Quaternion();
      const up = new THREE.Vector3(0, 1, 0);
      const scale = new THREE.Vector3(1, 1, 1);
      const matrix = new THREE.Matrix4();
      const color = new THREE.Color();
      transforms.forEach((transform, index) => {
        positionVector.set(transform.x, transform.y, transform.z);
        quaternion.setFromAxisAngle(up, transform.rotationY);
        matrix.compose(positionVector, quaternion, scale);
        mesh.setMatrixAt(index, matrix);
        if (key === 'paint') {
          color.set(colors?.[index] ?? TRAFFIC_DEFINITIONS[index]?.color ?? '#ffffff');
          mesh.setColorAt(index, color);
        }
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    [colors, transforms],
  );

  const attachMesh = useCallback(
    (key: TrafficBatchKey, mesh: THREE.InstancedMesh | null) => {
      setRef(key, mesh);
      if (mesh) applyTransforms(mesh, key);
    },
    [applyTransforms, setRef],
  );

  const attachPaint = useCallback(
    (mesh: THREE.InstancedMesh | null) => attachMesh('paint', mesh),
    [attachMesh],
  );
  const attachGlazing = useCallback(
    (mesh: THREE.InstancedMesh | null) => attachMesh('glazing', mesh),
    [attachMesh],
  );
  const attachDark = useCallback(
    (mesh: THREE.InstancedMesh | null) => attachMesh('dark', mesh),
    [attachMesh],
  );
  const attachChrome = useCallback(
    (mesh: THREE.InstancedMesh | null) => attachMesh('chrome', mesh),
    [attachMesh],
  );
  const attachHeadlights = useCallback(
    (mesh: THREE.InstancedMesh | null) => attachMesh('headlights', mesh),
    [attachMesh],
  );
  const attachTaillights = useCallback(
    (mesh: THREE.InstancedMesh | null) => attachMesh('taillights', mesh),
    [attachMesh],
  );

  return (
    <group
      position={position ? [position[0], position[1], position[2]] : undefined}
      rotation-y={rotationY}
    >
      <TrafficCarLayers
        geometry={geometry}
        materials={materials}
        resolution={resolution}
        anisotropy={config.anisotropy}
        count={count}
        attachPaint={attachPaint}
        attachGlazing={attachGlazing}
        attachDark={attachDark}
        attachChrome={attachChrome}
        attachHeadlights={attachHeadlights}
        attachTaillights={attachTaillights}
      />
    </group>
  );
}
