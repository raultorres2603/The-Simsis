import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState, type RefCallback } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { ParkedPBRMaterial } from '../loaders/ParkedPBRMaterial';
import {
  ASSET_ENTRIES,
  resolutionForTextureScale,
  type TextureResolution,
} from '../loaders/assetManifest';
import { getGraphicsConfig, type GraphicsSetting } from '../settings/GraphicsConfig';
import { propMaterialOptions, useStagedTint } from './propMaterials';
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

interface TrafficCarLayersProps {
  geometry: TrafficGeometrySet;
  materials: TrafficMaterials;
  resolution: TextureResolution;
  anisotropy: number;
  count: number;
  /** Scenery realization: keep albedo, drop normal/roughness on sub-40px batches. */
  scenery: boolean;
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
  scenery,
  attachPaint,
  attachGlazing,
  attachDark,
  attachChrome,
  attachHeadlights,
  attachTaillights,
}: TrafficCarLayersProps) {
  const [paintMaterial, setPaintMaterial] = useState<THREE.MeshStandardMaterial | null>(null);
  const [glassMaterial, setGlassMaterial] = useState<THREE.MeshStandardMaterial | null>(null);
  const [rubber, setRubber] = useState<THREE.MeshStandardMaterial | null>(null);
  const [chrome, setChrome] = useState<THREE.MeshStandardMaterial | null>(null);
  const [lens, setLens] = useState<THREE.MeshStandardMaterial | null>(null);
  const paint = paintMaterial ?? materials.fallbackPaint;
  const glazing = useStagedTint(
    glassMaterial,
    materials.glazing,
    '#668596',
    undefined,
    undefined,
    scenery,
  );
  const dark = useStagedTint(rubber, materials.dark, '#2f3338', undefined, undefined, scenery);
  const chromeMaterial = useStagedTint(
    chrome,
    materials.chrome,
    '#b6b9bc',
    undefined,
    undefined,
    scenery,
  );
  const headlights = useStagedTint(
    lens,
    materials.headlights,
    '#ffe2a1',
    '#ffc76a',
    0.8,
    scenery,
  );
  const taillights = useStagedTint(
    lens,
    materials.taillights,
    '#b84f45',
    '#7d1f18',
    0.5,
    scenery,
  );

  return (
    <group>
      <instancedMesh
        ref={attachPaint}
        args={[geometry.paint, paint, count]}
        castShadow={TRAFFIC_SHADOW_CASTERS.paint}
        receiveShadow
        frustumCulled={false}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.carPaint}
        options={propMaterialOptions('carPaint', {
          resolution,
          anisotropy,
          color: '#ffffff',
        })}
        onMaterial={setPaintMaterial}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.carPaint}
        options={propMaterialOptions('carPaint.glass', {
          resolution,
          anisotropy,
          color: '#668596',
        })}
        onMaterial={setGlassMaterial}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.metal}
        options={propMaterialOptions('metal.rubber', {
          resolution,
          anisotropy,
          color: '#2f3338',
        })}
        onMaterial={setRubber}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.metal}
        options={propMaterialOptions('metal.chrome', {
          resolution,
          anisotropy,
          color: '#b6b9bc',
        })}
        onMaterial={setChrome}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.carPaint}
        options={propMaterialOptions('carPaint.lens', {
          resolution,
          anisotropy,
          color: '#ffffff',
        })}
        onMaterial={setLens}
      />

      <instancedMesh
        ref={attachGlazing}
        args={[geometry.glazing, glazing, count]}
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={attachDark}
        args={[geometry.dark, dark, count]}
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={attachChrome}
        args={[geometry.chrome, chromeMaterial, count]}
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={attachHeadlights}
        args={[geometry.headlights, headlights, count]}
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={attachTaillights}
        args={[geometry.taillights, taillights, count]}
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
      scenery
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
        scenery={false}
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
