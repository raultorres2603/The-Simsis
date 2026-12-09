import { BENCH_TRANSFORMS } from '@the-simsis/game-config';
import { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { AssetBoundary } from '../loaders/AssetErrorBoundary';
import { ASSET_PATHS, ASSET_ENTRIES, resolutionForTextureScale } from '../loaders/assetManifest';
import { computeModelFit, useGLTFInstance } from '../loaders/useAssetGLTF';
import { ParkedPBRMaterial } from '../loaders/ParkedPBRMaterial';
import { getGraphicsConfig } from '../settings/GraphicsConfig';
import { ensureMeshBoxUVs } from './geometryUV';
import { GLBFlowerBeds, GLBLamps } from './GLBProps';
import { FlowerInstances, type FlowerCluster } from './Nature';
import { propMaterialOptions, useFlatMaterial, useStagedTint } from './propMaterials';

interface BenchMaterialProps {
  wood: THREE.Material;
  metal: THREE.Material;
}

interface BenchProps extends BenchMaterialProps {
  position: [number, number];
  rotation: number;
}

interface BenchDefinition extends Omit<BenchProps, 'wood' | 'metal'> {
  id: string;
}

/**
 * The scene consumes the shared catalog transforms so a bench cannot be moved
 * in rendering without also moving its collider, seats, and hit radius.
 */
const BENCHES: readonly BenchDefinition[] = BENCH_TRANSFORMS.map(({ id, position, rotation }) => ({
  id,
  position: [position.x, position.z],
  rotation,
}));

function ProceduralBench({ position, rotation, wood, metal }: BenchProps) {
  return (
    <group position={[position[0], 0, position[1]]} rotation-y={rotation}>
      <mesh castShadow receiveShadow position={[0, 0.52, 0]} material={wood}>
        <boxGeometry args={[1.75, 0.12, 0.55]} />
      </mesh>
      <mesh castShadow position={[0, 0.94, -0.24]} rotation-x={-0.13} material={wood}>
        <boxGeometry args={[1.75, 0.5, 0.1]} />
      </mesh>
      {[-0.7, 0.7].map((x) => (
        <group key={x}>
          <mesh castShadow position={[x, 0.28, -0.17]} material={metal}>
            <boxGeometry args={[0.09, 0.56, 0.09]} />
          </mesh>
          <mesh castShadow position={[x, 0.28, 0.17]} material={metal}>
            <boxGeometry args={[0.09, 0.56, 0.09]} />
          </mesh>
          <mesh castShadow position={[x, 0.72, 0]} material={metal}>
            <boxGeometry args={[0.09, 0.4, 0.09]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function ProceduralBenches({ wood, metal }: BenchMaterialProps) {
  return (
    <>
      {BENCHES.map((bench) => (
        <ProceduralBench
          key={bench.id}
          position={bench.position}
          rotation={bench.rotation}
          wood={wood}
          metal={metal}
        />
      ))}
    </>
  );
}

function BenchInstance({ position, rotation, wood }: Omit<BenchProps, 'metal'>) {
  const { scene } = useGLTFInstance(ASSET_PATHS.bench);
  const fit = useMemo(() => computeModelFit(scene, 1.05), [scene]);

  // The cached GLB has no UV attribute. Augment the shared geometry once;
  // three instances and every later remount reuse the same UV buffer.
  useMemo(() => {
    ensureMeshBoxUVs(scene, 0.75);
  }, [scene]);

  useLayoutEffect(() => {
    scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.castShadow = true;
      object.receiveShadow = true;
      object.material = wood;
    });
  }, [scene, wood]);

  return (
    <group position={[position[0], 0, position[1]]} rotation-y={rotation}>
      <group position={[0, fit.offsetY, 0]} rotation-y={Math.PI} scale={fit.scale}>
        <primitive object={scene} />
      </group>
    </group>
  );
}

interface BenchesProps {
  woodBase: THREE.MeshStandardMaterial | null;
  metalBase: THREE.MeshStandardMaterial | null;
  woodFallback: THREE.MeshStandardMaterial;
  metalFallback: THREE.MeshStandardMaterial;
}

function Benches({ woodBase, metalBase, woodFallback, metalFallback }: BenchesProps) {
  const wood = useStagedTint(woodBase, woodFallback, '#9b6a45');
  const metal = useStagedTint(metalBase, metalFallback, '#3c434c');
  return (
    <AssetBoundary
      resetKey={ASSET_PATHS.bench}
      errorFallback={<ProceduralBenches wood={wood} metal={metal} />}
      loadingFallback={<ProceduralBenches wood={wood} metal={metal} />}
    >
      {BENCHES.map((bench) => (
        <BenchInstance
          key={bench.id}
          position={bench.position}
          rotation={bench.rotation}
          wood={wood}
        />
      ))}
    </AssetBoundary>
  );
}

interface LampProps {
  position: [number, number];
  metalMaterial: THREE.Material;
  lensMaterial: THREE.Material;
}

interface LampLightProps {
  position: [number, number];
  lightIndex: number;
  pointLights: boolean;
  maxPointLights: number;
  shadowCastingPointLights: number;
}

function StreetLamp({ position, metalMaterial, lensMaterial }: LampProps) {
  return (
    <group position={[position[0], 0, position[1]]}>
      <mesh castShadow position={[0, 0.1, 0]} material={metalMaterial}>
        <cylinderGeometry args={[0.22, 0.28, 0.2, 10]} />
      </mesh>
      <mesh castShadow position={[0, 1.65, 0]} material={metalMaterial}>
        <cylinderGeometry args={[0.055, 0.075, 3.2, 8]} />
      </mesh>
      <mesh castShadow position={[0, 3.36, 0]} material={metalMaterial}>
        <boxGeometry args={[0.42, 0.52, 0.42]} />
      </mesh>
      <mesh position={[0, 3.36, 0]} material={lensMaterial}>
        <boxGeometry args={[0.3, 0.4, 0.3]} />
      </mesh>
      <mesh castShadow position={[0, 3.7, 0]} material={metalMaterial}>
        <coneGeometry args={[0.34, 0.25, 4]} />
      </mesh>
      <mesh castShadow position={[0, 3.85, 0]} material={metalMaterial}>
        <sphereGeometry args={[0.08, 8, 8]} />
      </mesh>
    </group>
  );
}

/** The unchanged tier-gated point light; the GLB replacement never owns it. */
function StreetLampLight({
  position,
  lightIndex,
  pointLights,
  maxPointLights,
  shadowCastingPointLights,
}: LampLightProps) {
  return (
    <group position={[position[0], 0, position[1]]}>
      {pointLights && lightIndex < maxPointLights ? (
        <pointLight
          color="#ffd89a"
          intensity={3.2}
          distance={7}
          decay={2}
          position={[0, 3.3, 0]}
          castShadow={lightIndex < shadowCastingPointLights}
          shadow-mapSize-width={512}
          shadow-mapSize-height={512}
          shadow-bias={-0.002}
        />
      ) : null}
    </group>
  );
}

const FLOWER_BEDS = [
  { x: -4.8, z: -4.8 },
  { x: 4.8, z: -4.8 },
  { x: -4.8, z: 4.8 },
  { x: 4.8, z: 4.8 },
] as const;

const FLOWER_BED_CLUSTERS: readonly FlowerCluster[] = FLOWER_BEDS.map((bed, index) => ({
  x: bed.x,
  z: bed.z,
  radius: 0.92,
  count: 15,
  baseY: 0.38,
  seed: 21 + index * 7,
}));

interface FlowerBedProps {
  position: [number, number];
  potMaterial: THREE.Material;
  soilMaterial: THREE.Material;
  leafMaterial: THREE.Material;
  leafLightMaterial: THREE.Material;
}

function FlowerBed({
  position,
  potMaterial,
  soilMaterial,
  leafMaterial,
  leafLightMaterial,
}: FlowerBedProps) {
  return (
    <group position={[position[0], 0, position[1]]}>
      <mesh castShadow receiveShadow position={[0, 0.18, 0]} material={potMaterial}>
        <cylinderGeometry args={[1.16, 1.24, 0.36, 24]} />
      </mesh>
      <mesh receiveShadow position={[0, 0.33, 0]} material={soilMaterial}>
        <cylinderGeometry args={[1.03, 1.03, 0.1, 24]} />
      </mesh>
      <mesh castShadow position={[0.55, 0.25, 0.6]} scale={[1.2, 0.6, 1]} material={leafMaterial}>
        <icosahedronGeometry args={[0.28, 1]} />
      </mesh>
      <mesh
        castShadow
        position={[0.68, 0.3, 0.48]}
        scale={[0.7, 0.5, 0.7]}
        material={leafLightMaterial}
      >
        <icosahedronGeometry args={[0.2, 1]} />
      </mesh>
    </group>
  );
}

interface CafeTableProps {
  x: number;
  z: number;
  ceramicMaterial: THREE.Material;
  placeMaterial: THREE.Material;
  plateMaterial: THREE.Material;
  pastryMaterial: THREE.Material;
  metalMaterial: THREE.Material;
  chairMaterial: THREE.Material;
  fabricMaterial: THREE.Material;
  fabricTrimMaterial: THREE.Material;
}

function CafeTable({
  x,
  z,
  ceramicMaterial,
  placeMaterial,
  plateMaterial,
  pastryMaterial,
  metalMaterial,
  chairMaterial,
  fabricMaterial,
  fabricTrimMaterial,
}: CafeTableProps) {
  return (
    <group position={[x, 0, z]}>
      <mesh castShadow receiveShadow position={[0, 0.78, 0]} material={ceramicMaterial}>
        <cylinderGeometry args={[0.72, 0.68, 0.08, 16]} />
      </mesh>
      <mesh castShadow position={[0, 0.38, 0]} material={metalMaterial}>
        <cylinderGeometry args={[0.06, 0.09, 0.76, 8]} />
      </mesh>
      <mesh castShadow position={[0, 0.03, 0]} material={metalMaterial}>
        <cylinderGeometry args={[0.32, 0.36, 0.06, 12]} />
      </mesh>

      <mesh position={[0.18, 0.85, -0.14]} material={placeMaterial}>
        <cylinderGeometry args={[0.05, 0.042, 0.08, 10]} />
      </mesh>
      <mesh position={[0.18, 0.81, -0.14]} material={plateMaterial}>
        <cylinderGeometry args={[0.085, 0.085, 0.015, 12]} />
      </mesh>
      <mesh position={[-0.2, 0.83, 0.16]} material={plateMaterial}>
        <cylinderGeometry args={[0.11, 0.11, 0.02, 12]} />
      </mesh>
      <mesh position={[-0.2, 0.86, 0.16]} material={pastryMaterial}>
        <sphereGeometry args={[0.05, 8, 6]} />
      </mesh>

      {(
        [
          [0, 0.78, -0.92, 0],
          [0, 0.78, 0.92, Math.PI],
          [0.92, 0.78, 0, Math.PI / 2],
        ] as const
      ).map(([chairX, chairY, chairZ, rotation], index) => (
        <group key={index} position={[chairX, chairY, chairZ]} rotation-y={rotation}>
          <mesh castShadow position={[0, -0.28, 0]} material={chairMaterial}>
            <boxGeometry args={[0.46, 0.08, 0.46]} />
          </mesh>
          <mesh castShadow position={[0, -0.02, -0.2]} material={chairMaterial}>
            <boxGeometry args={[0.46, 0.5, 0.07]} />
          </mesh>
          {[-0.17, 0.17].map((legX) => (
            <mesh key={legX} castShadow position={[legX, -0.53, 0]} material={metalMaterial}>
              <boxGeometry args={[0.05, 0.44, 0.44]} />
            </mesh>
          ))}
        </group>
      ))}

      <mesh castShadow position={[0, 1.8, 0]} material={metalMaterial}>
        <cylinderGeometry args={[0.04, 0.055, 2.0, 8]} />
      </mesh>
      <mesh castShadow position={[0, 2.82, 0]} material={fabricMaterial}>
        <coneGeometry args={[1.55, 0.5, 10]} />
      </mesh>
      <mesh position={[0, 2.62, 0]} material={fabricTrimMaterial}>
        <torusGeometry args={[1.38, 0.035, 6, 32]} />
      </mesh>
      <mesh position={[0, 2.96, 0]} material={fabricTrimMaterial}>
        <sphereGeometry args={[0.08, 8, 8]} />
      </mesh>
    </group>
  );
}

export function StreetFurniture() {
  const graphics = useGameStore((state) => state.graphics);
  const config = getGraphicsConfig(graphics);
  const resolution = resolutionForTextureScale(config.textureScale);
  const anisotropy = config.anisotropy;
  const useGlbProps = graphics !== 'low';
  const [lampReadyTier, setLampReadyTier] = useState<string | null>(null);
  const [bedReadyTier, setBedReadyTier] = useState<string | null>(null);
  const lampReady = useGlbProps && lampReadyTier === graphics;
  const bedReady = useGlbProps && bedReadyTier === graphics;

  const handleLampReady = useCallback(() => setLampReadyTier(graphics), [graphics]);
  const handleLampError = useCallback(() => setLampReadyTier(null), []);
  const handleBedReady = useCallback(() => setBedReadyTier(graphics), [graphics]);
  const handleBedError = useCallback(() => setBedReadyTier(null), []);

  const [woodRaw, setWoodRaw] = useState<THREE.MeshStandardMaterial | null>(null);
  const [metalStructural, setMetalStructural] = useState<THREE.MeshStandardMaterial | null>(null);
  const [masonryMineral, setMasonryMineral] = useState<THREE.MeshStandardMaterial | null>(null);
  const [masonryCeramic, setMasonryCeramic] = useState<THREE.MeshStandardMaterial | null>(null);
  const [soil, setSoil] = useState<THREE.MeshStandardMaterial | null>(null);
  const [garden, setGarden] = useState<THREE.MeshStandardMaterial | null>(null);
  const [fabric, setFabric] = useState<THREE.MeshStandardMaterial | null>(null);
  const [sand, setSand] = useState<THREE.MeshStandardMaterial | null>(null);
  const [lens, setLens] = useState<THREE.MeshStandardMaterial | null>(null);

  const woodFallback = useFlatMaterial('#9b6a45', {
    roughness: 0.88,
    metalness: 0,
    envMapIntensity: 0.3,
  });
  const metalFallback = useFlatMaterial('#3c434c', {
    roughness: 0.6,
    metalness: 0.3,
    envMapIntensity: 0.6,
  });
  const ceramicFallback = useFlatMaterial('#f2e7d8', { roughness: 0.7, envMapIntensity: 0.35 });
  const mortarFallback = useFlatMaterial('#b39572', {
    roughness: 0.9,
    metalness: 0.02,
    envMapIntensity: 0.3,
  });
  const soilFallback = useFlatMaterial('#5f4634', { roughness: 1, envMapIntensity: 0.15 });
  const leafFallback = useFlatMaterial('#ffffff', { roughness: 0.9, envMapIntensity: 0.2 });
  const fabricFallback = useFlatMaterial('#ffffff', { roughness: 0.8, envMapIntensity: 0.3 });
  const pastryFallback = useFlatMaterial('#d9a45f', { roughness: 0.8, envMapIntensity: 0.2 });
  const lensFallback = useFlatMaterial('#ffe5ae', {
    roughness: 0.3,
    envMapIntensity: 0.7,
    emissive: '#ffc76a',
    emissiveIntensity: 1.6,
  });

  const lampMetal = useStagedTint(metalStructural, metalFallback, '#3b424b');
  const lampLens = useStagedTint(lens, lensFallback, '#ffe5ae', '#ffc76a', 1.6);
  const pot = useStagedTint(masonryMineral, mortarFallback, '#b39572');
  const soilMaterial = useStagedTint(soil, soilFallback, '#5f4634');
  const leafDark = useStagedTint(garden, leafFallback, '#6e9d5d');
  const leafLight = useStagedTint(garden, leafFallback, '#86b673');
  const tableTop = useStagedTint(masonryCeramic, ceramicFallback, '#f2e7d8');
  const tableMetal = useStagedTint(metalStructural, metalFallback, '#4b4f56');
  const cup = useStagedTint(masonryCeramic, ceramicFallback, '#f7f1e8');
  const saucer = useStagedTint(masonryCeramic, ceramicFallback, '#e7ded2');
  const pastry = useStagedTint(sand, pastryFallback, '#d9a45f');
  const chair = useStagedTint(woodRaw, woodFallback, '#c17152');
  const umbrella = useStagedTint(fabric, fabricFallback, '#f4e4cb');
  const umbrellaTrim = useStagedTint(fabric, fabricFallback, '#d05d54');
  const menuPanel = useStagedTint(woodRaw, woodFallback, '#3c3a35');
  const menuStrip = useStagedTint(masonryCeramic, ceramicFallback, '#f2e7d8');
  const menuAccent = useStagedTint(masonryCeramic, ceramicFallback, '#e5b779');

  return (
    <group>
      <Benches
        woodBase={woodRaw}
        metalBase={metalStructural}
        woodFallback={woodFallback}
        metalFallback={metalFallback}
      />

      {[
        [-8.8, -8.8],
        [8.8, -8.8],
        [-8.8, 8.8],
        [8.8, 8.8],
      ].map(([x, z], index) => (
        <StreetLampLight
          key={`light-${x}-${z}`}
          position={[x as number, z as number]}
          lightIndex={index}
          pointLights={config.pointLights}
          maxPointLights={config.maxPointLights}
          shadowCastingPointLights={config.shadowCastingPointLights}
        />
      ))}
      {!useGlbProps || !lampReady
        ? [
            [-8.8, -8.8],
            [8.8, -8.8],
            [-8.8, 8.8],
            [8.8, 8.8],
          ].map(([x, z]) => (
            <StreetLamp
              key={`procedural-lamp-${x}-${z}`}
              position={[x as number, z as number]}
              metalMaterial={lampMetal}
              lensMaterial={lampLens}
            />
          ))
        : null}
      {useGlbProps ? (
        <GLBLamps key={graphics} onReady={handleLampReady} onError={handleLampError} />
      ) : null}

      {!useGlbProps || !bedReady
        ? FLOWER_BEDS.map((bed) => (
            <FlowerBed
              key={`${bed.x}-${bed.z}`}
              position={[bed.x, bed.z]}
              potMaterial={pot}
              soilMaterial={soilMaterial}
              leafMaterial={leafDark}
              leafLightMaterial={leafLight}
            />
          ))
        : null}
      {!useGlbProps || !bedReady ? <FlowerInstances clusters={FLOWER_BED_CLUSTERS} /> : null}
      {useGlbProps ? (
        <GLBFlowerBeds key={graphics} onReady={handleBedReady} onError={handleBedError} />
      ) : null}

      <CafeTable
        x={-7.4}
        z={-1.6}
        ceramicMaterial={tableTop}
        placeMaterial={cup}
        plateMaterial={saucer}
        pastryMaterial={pastry}
        metalMaterial={tableMetal}
        chairMaterial={chair}
        fabricMaterial={umbrella}
        fabricTrimMaterial={umbrellaTrim}
      />
      <CafeTable
        x={-10.7}
        z={-0.9}
        ceramicMaterial={tableTop}
        placeMaterial={cup}
        plateMaterial={saucer}
        pastryMaterial={pastry}
        metalMaterial={tableMetal}
        chairMaterial={chair}
        fabricMaterial={umbrella}
        fabricTrimMaterial={umbrellaTrim}
      />

      <group position={[-5.9, 0, -2.6]} rotation-y={0.35}>
        <mesh castShadow position={[-0.28, 0.55, 0]} rotation-z={-0.18} material={menuPanel}>
          <boxGeometry args={[0.75, 1.1, 0.06]} />
        </mesh>
        <mesh castShadow position={[0.28, 0.55, 0]} rotation-z={0.18} material={menuPanel}>
          <boxGeometry args={[0.75, 1.1, 0.06]} />
        </mesh>
        <mesh position={[0, 0.63, 0.035]} material={menuStrip}>
          <boxGeometry args={[0.56, 0.12, 0.02]} />
        </mesh>
        <mesh position={[0, 0.45, 0.035]} material={menuAccent}>
          <boxGeometry args={[0.42, 0.08, 0.02]} />
        </mesh>
      </group>

      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.wood}
        options={propMaterialOptions('wood.raw', {
          resolution,
          anisotropy,
          color: '#9b6a45',
        })}
        onMaterial={setWoodRaw}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.metal}
        options={propMaterialOptions('metal.structural', {
          resolution,
          anisotropy,
          color: '#4b4f56',
        })}
        onMaterial={setMetalStructural}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.masonry}
        options={propMaterialOptions('masonry.mineral', {
          resolution,
          anisotropy,
          color: '#b39572',
        })}
        onMaterial={setMasonryMineral}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.masonry}
        options={propMaterialOptions('masonry.ceramic', {
          resolution,
          anisotropy,
          color: '#f2e7d8',
        })}
        onMaterial={setMasonryCeramic}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.soil}
        options={propMaterialOptions('soil', {
          resolution,
          anisotropy,
          color: '#5f4634',
        })}
        onMaterial={setSoil}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.garden}
        options={propMaterialOptions('garden', {
          resolution,
          anisotropy,
          color: '#ffffff',
        })}
        onMaterial={setGarden}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.fabric}
        options={propMaterialOptions('fabric', {
          resolution,
          anisotropy,
          color: '#f4e4cb',
        })}
        onMaterial={setFabric}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.sand}
        options={propMaterialOptions('sand.pastry', {
          resolution,
          anisotropy,
          color: '#d9a45f',
        })}
        onMaterial={setSand}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.carPaint}
        options={propMaterialOptions('carPaint.lens', {
          resolution,
          anisotropy,
          color: '#ffe5ae',
          emissive: '#ffc76a',
          emissiveIntensity: 1.6,
        })}
        onMaterial={setLens}
      />
    </group>
  );
}
