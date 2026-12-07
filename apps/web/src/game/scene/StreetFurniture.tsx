import { BENCH_TRANSFORMS } from '@the-simsis/game-config';
import { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { AssetBoundary } from '../loaders/AssetErrorBoundary';
import { ASSET_PATHS } from '../loaders/assetManifest';
import { computeModelFit, useGLTFInstance } from '../loaders/useAssetGLTF';
import { getGraphicsConfig } from '../settings/GraphicsConfig';
import { FlowerInstances, type FlowerCluster } from './Nature';

interface BenchProps {
  position: [number, number];
  rotation: number;
}

interface BenchDefinition extends BenchProps {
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

function ProceduralBench({ position, rotation }: BenchProps) {
  return (
    <group position={[position[0], 0, position[1]]} rotation-y={rotation}>
      <mesh castShadow receiveShadow position={[0, 0.52, 0]}>
        <boxGeometry args={[1.75, 0.12, 0.55]} />
        <meshStandardMaterial color="#b9835f" roughness={0.88} envMapIntensity={0.3} />
      </mesh>
      <mesh castShadow position={[0, 0.94, -0.24]} rotation-x={-0.13}>
        <boxGeometry args={[1.75, 0.5, 0.1]} />
        <meshStandardMaterial color="#b9835f" roughness={0.88} envMapIntensity={0.3} />
      </mesh>
      {[-0.7, 0.7].map((x) => (
        <group key={x}>
          <mesh castShadow position={[x, 0.28, -0.17]}>
            <boxGeometry args={[0.09, 0.56, 0.09]} />
            <meshStandardMaterial color="#3c434c" metalness={0.25} roughness={0.65} />
          </mesh>
          <mesh castShadow position={[x, 0.28, 0.17]}>
            <boxGeometry args={[0.09, 0.56, 0.09]} />
            <meshStandardMaterial color="#3c434c" metalness={0.25} roughness={0.65} />
          </mesh>
          <mesh castShadow position={[x, 0.72, 0]}>
            <boxGeometry args={[0.09, 0.4, 0.09]} />
            <meshStandardMaterial color="#3c434c" metalness={0.25} roughness={0.65} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function ProceduralBenches() {
  return (
    <>
      {BENCHES.map((bench) => (
        <ProceduralBench key={bench.id} position={bench.position} rotation={bench.rotation} />
      ))}
    </>
  );
}

function BenchInstance({ position, rotation }: BenchProps) {
  const { scene } = useGLTFInstance(ASSET_PATHS.bench);
  const fit = useMemo(() => computeModelFit(scene, 1.05), [scene]);

  useLayoutEffect(() => {
    scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.castShadow = true;
      object.receiveShadow = true;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (material instanceof THREE.MeshStandardMaterial) {
          material.color.set('#9b6a45');
          material.roughness = 0.68;
          material.metalness = 0.04;
          material.envMapIntensity = 0.55;
        }
      }
    });
  }, [scene]);

  return (
    <group position={[position[0], 0, position[1]]} rotation-y={rotation}>
      <group position={[0, fit.offsetY, 0]} rotation-y={Math.PI} scale={fit.scale}>
        <primitive object={scene} />
      </group>
    </group>
  );
}

function Benches() {
  return (
    <AssetBoundary
      resetKey={ASSET_PATHS.bench}
      errorFallback={<ProceduralBenches />}
      loadingFallback={<ProceduralBenches />}
    >
      {BENCHES.map((bench) => (
        <BenchInstance key={bench.id} position={bench.position} rotation={bench.rotation} />
      ))}
    </AssetBoundary>
  );
}

interface LampProps {
  position: [number, number];
  lightIndex: number;
  pointLights: boolean;
  maxPointLights: number;
  shadowCastingPointLights: number;
}

function StreetLamp({
  position,
  lightIndex,
  pointLights,
  maxPointLights,
  shadowCastingPointLights,
}: LampProps) {
  return (
    <group position={[position[0], 0, position[1]]}>
      <mesh castShadow position={[0, 0.1, 0]}>
        <cylinderGeometry args={[0.22, 0.28, 0.2, 10]} />
        <meshStandardMaterial
          color="#3b424b"
          roughness={0.55}
          metalness={0.35}
          envMapIntensity={0.7}
        />
      </mesh>
      <mesh castShadow position={[0, 1.65, 0]}>
        <cylinderGeometry args={[0.055, 0.075, 3.2, 8]} />
        <meshStandardMaterial
          color="#3b424b"
          roughness={0.55}
          metalness={0.35}
          envMapIntensity={0.7}
        />
      </mesh>
      <mesh castShadow position={[0, 3.36, 0]}>
        <boxGeometry args={[0.42, 0.52, 0.42]} />
        <meshStandardMaterial
          color="#3b424b"
          roughness={0.55}
          metalness={0.4}
          envMapIntensity={0.8}
        />
      </mesh>
      <mesh position={[0, 3.36, 0]}>
        <boxGeometry args={[0.3, 0.4, 0.3]} />
        <meshStandardMaterial
          color="#ffe5ae"
          emissive="#ffc76a"
          emissiveIntensity={1.6}
          roughness={0.3}
          envMapIntensity={0.7}
        />
      </mesh>
      <mesh castShadow position={[0, 3.7, 0]}>
        <coneGeometry args={[0.34, 0.25, 4]} />
        <meshStandardMaterial
          color="#3b424b"
          roughness={0.55}
          metalness={0.35}
          envMapIntensity={0.7}
        />
      </mesh>
      <mesh castShadow position={[0, 3.85, 0]}>
        <sphereGeometry args={[0.08, 8, 8]} />
        <meshStandardMaterial color="#3b424b" metalness={0.4} roughness={0.5} />
      </mesh>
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

function FlowerBed({ position }: { position: [number, number] }) {
  return (
    <group position={[position[0], 0, position[1]]}>
      <mesh castShadow receiveShadow position={[0, 0.18, 0]}>
        <cylinderGeometry args={[1.16, 1.24, 0.36, 24]} />
        <meshStandardMaterial
          color="#b39572"
          roughness={0.9}
          metalness={0.02}
          envMapIntensity={0.3}
        />
      </mesh>
      <mesh receiveShadow position={[0, 0.33, 0]}>
        <cylinderGeometry args={[1.03, 1.03, 0.1, 24]} />
        <meshStandardMaterial color="#5f4634" roughness={1} />
      </mesh>
      <mesh castShadow position={[0.55, 0.25, 0.6]} scale={[1.2, 0.6, 1]}>
        <icosahedronGeometry args={[0.28, 1]} />
        <meshStandardMaterial color="#6e9d5d" roughness={0.9} envMapIntensity={0.2} />
      </mesh>
      <mesh castShadow position={[0.68, 0.3, 0.48]} scale={[0.7, 0.5, 0.7]}>
        <icosahedronGeometry args={[0.2, 1]} />
        <meshStandardMaterial color="#86b673" roughness={0.9} />
      </mesh>
    </group>
  );
}

function CafeTable({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh castShadow receiveShadow position={[0, 0.78, 0]}>
        <cylinderGeometry args={[0.72, 0.68, 0.08, 16]} />
        <meshStandardMaterial color="#f2e7d8" roughness={0.82} envMapIntensity={0.35} />
      </mesh>
      <mesh castShadow position={[0, 0.38, 0]}>
        <cylinderGeometry args={[0.06, 0.09, 0.76, 8]} />
        <meshStandardMaterial color="#4b4f56" metalness={0.35} roughness={0.55} />
      </mesh>
      <mesh castShadow position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.32, 0.36, 0.06, 12]} />
        <meshStandardMaterial color="#4b4f56" metalness={0.35} roughness={0.55} />
      </mesh>

      <mesh position={[0.18, 0.85, -0.14]}>
        <cylinderGeometry args={[0.05, 0.042, 0.08, 10]} />
        <meshStandardMaterial color="#f7f1e8" roughness={0.6} />
      </mesh>
      <mesh position={[0.18, 0.81, -0.14]}>
        <cylinderGeometry args={[0.085, 0.085, 0.015, 12]} />
        <meshStandardMaterial color="#e7ded2" roughness={0.7} />
      </mesh>
      <mesh position={[-0.2, 0.83, 0.16]}>
        <cylinderGeometry args={[0.11, 0.11, 0.02, 12]} />
        <meshStandardMaterial color="#e8d5b4" roughness={0.7} />
      </mesh>
      <mesh position={[-0.2, 0.86, 0.16]}>
        <sphereGeometry args={[0.05, 8, 6]} />
        <meshStandardMaterial color="#d9a45f" roughness={0.8} />
      </mesh>

      {(
        [
          [0, 0.78, -0.92, 0],
          [0, 0.78, 0.92, Math.PI],
          [0.92, 0.78, 0, Math.PI / 2],
        ] as const
      ).map(([chairX, chairY, chairZ, rotation], index) => (
        <group key={index} position={[chairX, chairY, chairZ]} rotation-y={rotation}>
          <mesh castShadow position={[0, -0.28, 0]}>
            <boxGeometry args={[0.46, 0.08, 0.46]} />
            <meshStandardMaterial color="#c17152" roughness={0.78} envMapIntensity={0.3} />
          </mesh>
          <mesh castShadow position={[0, -0.02, -0.2]}>
            <boxGeometry args={[0.46, 0.5, 0.07]} />
            <meshStandardMaterial color="#c17152" roughness={0.78} envMapIntensity={0.3} />
          </mesh>
          {[-0.17, 0.17].map((legX) => (
            <mesh key={legX} castShadow position={[legX, -0.53, 0]}>
              <boxGeometry args={[0.05, 0.44, 0.44]} />
              <meshStandardMaterial color="#4b4f56" metalness={0.3} roughness={0.6} />
            </mesh>
          ))}
        </group>
      ))}

      <mesh castShadow position={[0, 1.8, 0]}>
        <cylinderGeometry args={[0.04, 0.055, 2.0, 8]} />
        <meshStandardMaterial color="#4b4f56" metalness={0.3} roughness={0.58} />
      </mesh>
      <mesh castShadow position={[0, 2.82, 0]}>
        <coneGeometry args={[1.55, 0.5, 10]} />
        <meshStandardMaterial color="#f4e4cb" roughness={0.82} envMapIntensity={0.3} />
      </mesh>
      <mesh position={[0, 2.62, 0]}>
        <torusGeometry args={[1.38, 0.035, 6, 32]} />
        <meshStandardMaterial color="#d05d54" roughness={0.75} envMapIntensity={0.25} />
      </mesh>
      <mesh position={[0, 2.96, 0]}>
        <sphereGeometry args={[0.08, 8, 8]} />
        <meshStandardMaterial color="#d05d54" roughness={0.7} />
      </mesh>
    </group>
  );
}

export function StreetFurniture() {
  const graphics = useGameStore((state) => state.graphics);
  const config = getGraphicsConfig(graphics);

  return (
    <group>
      <Benches />

      {[
        [-8.8, -8.8],
        [8.8, -8.8],
        [-8.8, 8.8],
        [8.8, 8.8],
      ].map(([x, z], index) => (
        <StreetLamp
          key={`${x}-${z}`}
          position={[x as number, z as number]}
          lightIndex={index}
          pointLights={config.pointLights}
          maxPointLights={config.maxPointLights}
          shadowCastingPointLights={config.shadowCastingPointLights}
        />
      ))}

      {FLOWER_BEDS.map((bed) => (
        <FlowerBed key={`${bed.x}-${bed.z}`} position={[bed.x, bed.z]} />
      ))}
      <FlowerInstances clusters={FLOWER_BED_CLUSTERS} />

      <CafeTable x={-7.4} z={-1.6} />
      <CafeTable x={-10.7} z={-0.9} />

      <group position={[-5.9, 0, -2.6]} rotation-y={0.35}>
        <mesh castShadow position={[-0.28, 0.55, 0]} rotation-z={-0.18}>
          <boxGeometry args={[0.75, 1.1, 0.06]} />
          <meshStandardMaterial color="#3c3a35" roughness={0.92} envMapIntensity={0.2} />
        </mesh>
        <mesh castShadow position={[0.28, 0.55, 0]} rotation-z={0.18}>
          <boxGeometry args={[0.75, 1.1, 0.06]} />
          <meshStandardMaterial color="#3c3a35" roughness={0.92} envMapIntensity={0.2} />
        </mesh>
        <mesh position={[0, 0.63, 0.035]}>
          <boxGeometry args={[0.56, 0.12, 0.02]} />
          <meshStandardMaterial color="#f2e7d8" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.45, 0.035]}>
          <boxGeometry args={[0.42, 0.08, 0.02]} />
          <meshStandardMaterial color="#e5b779" roughness={0.8} />
        </mesh>
      </group>
    </group>
  );
}
