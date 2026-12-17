import { useMemo, useState } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { ParkedPBRMaterial } from '../loaders/ParkedPBRMaterial';
import { ASSET_ENTRIES, resolutionForTextureScale } from '../loaders/assetManifest';
import { getGraphicsConfig } from '../settings/GraphicsConfig';
import { FlowerInstances, type FlowerCluster } from './Nature';
import { useGlassSurface } from './glassSurface';
import { propMaterialOptions, useFlatMaterial, useStagedTint } from './propMaterials';

interface DecorMaterials {
  readonly wood: THREE.Material;
  readonly metal: THREE.Material;
  readonly glass: THREE.Material;
  readonly masonry: THREE.Material;
}

function BusShelter({ wood, metal, glass, masonry }: DecorMaterials) {
  return (
    <group position={[-9.2, 0, 14.7]}>
      <mesh castShadow receiveShadow position={[0, 2.35, 0]} material={glass}>
        <boxGeometry args={[3.6, 0.12, 1.45]} />
      </mesh>
      <mesh receiveShadow position={[0, 1.3, -0.62]} material={glass}>
        <boxGeometry args={[3.25, 1.8, 0.035]} />
      </mesh>
      {[-1.68, 1.68].map((x) => (
        <group key={x}>
          <mesh receiveShadow position={[x, 1.3, 0]} material={glass}>
            <boxGeometry args={[0.035, 1.8, 1.2]} />
          </mesh>
          {[-0.62, 0.62].map((z) => (
            <mesh key={z} castShadow position={[x, 1.18, z]} material={metal}>
              <boxGeometry args={[0.07, 2.36, 0.07]} />
            </mesh>
          ))}
        </group>
      ))}
      <mesh castShadow position={[0, 2.28, -0.62]} material={metal}>
        <boxGeometry args={[3.5, 0.08, 0.08]} />
      </mesh>
      <mesh castShadow position={[0, 0.52, -0.18]} material={wood}>
        <boxGeometry args={[2.35, 0.1, 0.48]} />
      </mesh>
      {[-0.9, 0.9].map((x) => (
        <mesh key={x} castShadow position={[x, 0.26, -0.18]} material={metal}>
          <boxGeometry args={[0.08, 0.52, 0.38]} />
        </mesh>
      ))}
      <mesh position={[1.64, 1.25, 0.12]} material={masonry}>
        <boxGeometry args={[0.045, 1.25, 0.58]} />
      </mesh>
      <mesh castShadow position={[-1.25, 0.05, 0]} material={masonry}>
        <boxGeometry args={[0.5, 0.1, 1.5]} />
      </mesh>
    </group>
  );
}

function Tube({
  from,
  to,
  radius,
  material,
}: {
  readonly from: readonly [number, number, number];
  readonly to: readonly [number, number, number];
  readonly radius: number;
  readonly material: THREE.Material;
}) {
  const transform = useMemo(() => {
    const start = new THREE.Vector3(...from);
    const end = new THREE.Vector3(...to);
    const direction = end.clone().sub(start);
    const midpoint = start.clone().add(end).multiplyScalar(0.5);
    const quaternion = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      direction.clone().normalize(),
    );
    return { midpoint, quaternion, length: direction.length() };
  }, [from, to]);
  return (
    <mesh
      castShadow
      position={transform.midpoint}
      quaternion={transform.quaternion}
      material={material}
    >
      <cylinderGeometry args={[radius, radius, transform.length, 6]} />
    </mesh>
  );
}

function Bicycle({
  position,
  metal,
  wood,
}: Pick<DecorMaterials, 'metal' | 'wood'> & {
  readonly position: readonly [number, number, number];
}) {
  return (
    <group position={position} rotation-y={Math.PI / 2}>
      {[-0.42, 0.42].map((x) => (
        <mesh key={x} castShadow position={[x, 0.34, 0]} material={metal}>
          <torusGeometry args={[0.32, 0.025, 6, 20]} />
        </mesh>
      ))}
      <Tube from={[-0.42, 0.34, 0]} to={[-0.08, 0.78, 0]} radius={0.025} material={metal} />
      <Tube from={[-0.08, 0.78, 0]} to={[0.24, 0.34, 0]} radius={0.025} material={metal} />
      <Tube from={[0.24, 0.34, 0]} to={[-0.42, 0.34, 0]} radius={0.025} material={metal} />
      <Tube from={[-0.08, 0.78, 0]} to={[0.42, 0.34, 0]} radius={0.025} material={metal} />
      <Tube from={[0.24, 0.34, 0]} to={[0.34, 0.88, 0]} radius={0.022} material={metal} />
      <Tube from={[0.34, 0.88, 0]} to={[0.42, 0.34, 0]} radius={0.022} material={metal} />
      <Tube from={[0.27, 0.9, -0.16]} to={[0.27, 0.9, 0.16]} radius={0.018} material={metal} />
      <mesh castShadow position={[-0.1, 0.84, 0]} material={wood}>
        <boxGeometry args={[0.24, 0.05, 0.13]} />
      </mesh>
    </group>
  );
}

function OuterBench({
  position,
  rotation,
  wood,
  metal,
}: {
  readonly position: readonly [number, number, number];
  readonly rotation: number;
  readonly wood: THREE.Material;
  readonly metal: THREE.Material;
}) {
  return (
    <group position={position} rotation-y={rotation}>
      {[-0.18, 0, 0.18].map((z) => (
        <mesh key={z} castShadow receiveShadow position={[0, 0.5, z]} material={wood}>
          <boxGeometry args={[1.8, 0.09, 0.15]} />
        </mesh>
      ))}
      {[0.76, 0.96].map((y) => (
        <mesh key={y} castShadow position={[0, y, -0.25]} material={wood}>
          <boxGeometry args={[1.8, 0.15, 0.08]} />
        </mesh>
      ))}
      {[-0.68, 0.68].map((x) => (
        <group key={x}>
          <mesh castShadow position={[x, 0.25, 0]} material={metal}>
            <boxGeometry args={[0.07, 0.5, 0.42]} />
          </mesh>
          <mesh castShadow position={[x, 0.72, -0.25]} material={metal}>
            <boxGeometry args={[0.07, 0.65, 0.07]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Bin({
  position,
  metal,
}: {
  readonly position: [number, number, number];
  readonly metal: THREE.Material;
}) {
  return (
    <group position={position}>
      <mesh castShadow receiveShadow position={[0, 0.38, 0]} material={metal}>
        <cylinderGeometry args={[0.24, 0.26, 0.76, 12]} />
      </mesh>
      <mesh castShadow position={[0, 0.78, 0]} material={metal}>
        <cylinderGeometry args={[0.28, 0.28, 0.08, 12]} />
      </mesh>
      <mesh position={[0, 0.825, 0]} material={metal}>
        <torusGeometry args={[0.14, 0.025, 6, 16]} />
      </mesh>
    </group>
  );
}

export function NeighborhoodDecor() {
  const graphics = useGameStore((state) => state.graphics);
  const config = getGraphicsConfig(graphics);
  const resolution = resolutionForTextureScale(config.textureScale);
  const anisotropy = config.anisotropy;
  const [woodRaw, setWoodRaw] = useState<THREE.MeshStandardMaterial | null>(null);
  const [metalRaw, setMetalRaw] = useState<THREE.MeshStandardMaterial | null>(null);
  const [glassRaw, setGlassRaw] = useState<THREE.MeshStandardMaterial | null>(null);
  const [masonryRaw, setMasonryRaw] = useState<THREE.MeshStandardMaterial | null>(null);
  const woodFallback = useFlatMaterial('#9b6a45', { roughness: 0.75, envMapIntensity: 0.3 });
  const metalFallback = useFlatMaterial('#343e46', {
    roughness: 0.42,
    metalness: 0.5,
    envMapIntensity: 0.8,
  });
  const glassFallback = useFlatMaterial('#88b7c8', {
    roughness: 0.06,
    metalness: 0,
    envMapIntensity: 1.7,
  });
  const masonryFallback = useFlatMaterial('#e7d6b7', { roughness: 0.65 });
  const materials: DecorMaterials = {
    wood: useStagedTint(woodRaw, woodFallback, '#9b6a45'),
    metal: useStagedTint(metalRaw, metalFallback, '#343e46'),
    glass: useGlassSurface(useStagedTint(glassRaw, glassFallback, '#88b7c8'), config.hdrEnabled),
    masonry: useStagedTint(masonryRaw, masonryFallback, '#e7d6b7'),
  };
  const flowerClusters = useMemo<readonly FlowerCluster[]>(() => {
    const count = { low: 10, medium: 20, high: 34, ultra: 48 }[getGraphicsConfig(graphics).detail];
    return [
      { x: -14.4, z: -6.1, radius: 0.62, count, baseY: 0.42, seed: 101 },
      { x: -6.2, z: 14.15, radius: 0.62, count, baseY: 0.42, seed: 103 },
      { x: 6.3, z: 14.15, radius: 0.62, count, baseY: 0.42, seed: 107 },
    ];
  }, [graphics]);

  return (
    <group>
      <BusShelter {...materials} />
      {[-0.8, 0, 0.8].map((z) => (
        <group key={z} position={[14.75, 0, -1.2 + z]}>
          <Bicycle position={[0, 0, 0]} metal={materials.metal} wood={materials.wood} />
        </group>
      ))}
      <OuterBench position={[-14.65, 0, -4.2]} rotation={Math.PI / 2} {...materials} />
      <OuterBench position={[3.7, 0, 14.55]} rotation={Math.PI} {...materials} />
      <Bin position={[-14.25, 0, 6.8]} metal={materials.metal} />
      <Bin position={[14.4, 0, 4.5]} metal={materials.metal} />
      <Bin position={[14.4, 0, -5.2]} metal={materials.metal} />
      {(
        [
          [-14.4, -6.1],
          [-6.2, 14.15],
          [6.3, 14.15],
        ] as const
      ).map(([x, z]) => (
        <mesh
          key={`${x}-${z}`}
          castShadow
          receiveShadow
          position={[x, 0.24, z]}
          material={materials.wood}
        >
          <boxGeometry args={[1.45, 0.48, 1.45]} />
        </mesh>
      ))}
      <FlowerInstances clusters={flowerClusters} />

      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.wood}
        options={propMaterialOptions('wood.raw', { resolution, anisotropy, color: '#9b6a45' })}
        onMaterial={setWoodRaw}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.metal}
        options={propMaterialOptions('metal.structural', {
          resolution,
          anisotropy,
          color: '#343e46',
        })}
        onMaterial={setMetalRaw}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.carPaint}
        options={propMaterialOptions('building.glass', {
          resolution,
          anisotropy,
          color: '#88b7c8',
        })}
        onMaterial={setGlassRaw}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.masonry}
        options={propMaterialOptions('masonry.mineral', {
          resolution,
          anisotropy,
          color: '#e7d6b7',
        })}
        onMaterial={setMasonryRaw}
      />
    </group>
  );
}
