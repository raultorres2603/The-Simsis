import { Html, RoundedBox } from '@react-three/drei';
import { useState } from 'react';
import type * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { ParkedPBRMaterial } from '../loaders/ParkedPBRMaterial';
import { ASSET_ENTRIES, resolutionForTextureScale } from '../loaders/assetManifest';
import { getGraphicsConfig } from '../settings/GraphicsConfig';
import { buildingSurfaceLevel, useBuildingSurface } from './buildingSurface';
import { GLASS_GLOW, GLASS_TINT, useGlassSurface } from './glassSurface';
import { useLeafSurface } from './foliageSurface/leafSurface';
import { propMaterialOptions, useFlatMaterial, useStagedTint } from './propMaterials';

interface WindowProps {
  x: number;
  y?: number;
  width?: number;
  height?: number;
  rotationY?: number;
  z?: number;
  frameMaterial: THREE.Material;
  sillMaterial: THREE.Material;
  glassMaterial: THREE.Material;
}

function Window({
  x,
  y = 2.05,
  width = 1.7,
  height = 1.6,
  rotationY = 0,
  z = 2.84,
  frameMaterial,
  sillMaterial,
  glassMaterial,
}: WindowProps) {
  return (
    <group position={[x, y, z]} rotation-y={rotationY}>
      <RoundedBox
        args={[width + 0.18, height + 0.18, 0.12]}
        radius={0.05}
        smoothness={3}
        material={frameMaterial}
      />
      <RoundedBox
        args={[width, height, 0.06]}
        position={[0, 0, 0.085]}
        radius={0.04}
        smoothness={3}
        material={glassMaterial}
      />
      <mesh position={[0, 0, 0.125]} material={frameMaterial}>
        <boxGeometry args={[0.045, height, 0.025]} />
      </mesh>
      <mesh position={[0, 0, 0.125]} material={frameMaterial}>
        <boxGeometry args={[width, 0.04, 0.025]} />
      </mesh>
      {rotationY === 0 && (
        <>
          <mesh castShadow position={[0, -height / 2 - 0.12, 0.06]} material={sillMaterial}>
            <boxGeometry args={[width + 0.26, 0.08, 0.24]} />
          </mesh>
          <mesh castShadow position={[0, height / 2 + 0.1, 0.02]} material={sillMaterial}>
            <boxGeometry args={[width + 0.24, 0.09, 0.16]} />
          </mesh>
        </>
      )}
    </group>
  );
}

interface StripedAwningProps {
  cream: THREE.Material;
  coral: THREE.Material;
  support: THREE.Material;
}

function StripedAwning({ cream, coral, support }: StripedAwningProps) {
  return (
    <group position={[0, 3.55, 3.02]} rotation-x={-0.16}>
      {Array.from({ length: 9 }, (_, index) => (
        <mesh
          key={index}
          castShadow
          position={[-3.2 + index * 0.8, 0, 0.68]}
          material={index % 2 === 0 ? cream : coral}
        >
          <boxGeometry args={[0.8, 0.075, 1.55]} />
        </mesh>
      ))}
      {Array.from({ length: 9 }, (_, index) => (
        <mesh
          key={`trim-${index}`}
          castShadow
          position={[-3.2 + index * 0.8, -0.12, 1.44]}
          material={index % 2 === 0 ? cream : coral}
        >
          <boxGeometry args={[0.8, 0.18, 0.04]} />
        </mesh>
      ))}
      <mesh castShadow position={[0, 0.02, 1.46]} rotation-x={0.02} material={support}>
        <boxGeometry args={[7.24, 0.05, 0.05]} />
      </mesh>
    </group>
  );
}

export function Cafe() {
  const graphics = useGameStore((state) => state.graphics);
  const graphicsConfig = getGraphicsConfig(graphics);
  const resolution = resolutionForTextureScale(graphicsConfig.textureScale);
  const anisotropy = graphicsConfig.anisotropy;
  const surfaceLevel = buildingSurfaceLevel(graphics);

  const [facadeMaterial, setFacadeMaterial] = useState<THREE.MeshStandardMaterial | null>(null);
  const [stucco, setStucco] = useState<THREE.MeshStandardMaterial | null>(null);
  const [roof, setRoof] = useState<THREE.MeshStandardMaterial | null>(null);
  const [masonry, setMasonry] = useState<THREE.MeshStandardMaterial | null>(null);
  const [woodRaw, setWoodRaw] = useState<THREE.MeshStandardMaterial | null>(null);
  const [woodTrim, setWoodTrim] = useState<THREE.MeshStandardMaterial | null>(null);
  const [metalStructural, setMetalStructural] = useState<THREE.MeshStandardMaterial | null>(null);
  const [metalHandle, setMetalHandle] = useState<THREE.MeshStandardMaterial | null>(null);
  const [fabric, setFabric] = useState<THREE.MeshStandardMaterial | null>(null);
  const [glass, setGlass] = useState<THREE.MeshStandardMaterial | null>(null);
  const [lens, setLens] = useState<THREE.MeshStandardMaterial | null>(null);
  const [garden, setGarden] = useState<THREE.MeshStandardMaterial | null>(null);

  const wallMaterial = useFlatMaterial('#f1e2cc', {
    roughness: 0.9,
    envMapIntensity: 0.4,
  });
  const foundationFallback = useFlatMaterial('#e5d3b6', {
    roughness: 0.9,
    envMapIntensity: 0.45,
  });
  const roofFallback = useFlatMaterial('#57443d', {
    roughness: 0.9,
    envMapIntensity: 0.35,
    flatShading: true,
  });
  const trimFallback = useFlatMaterial('#f6e8d4', {
    roughness: 0.8,
    envMapIntensity: 0.35,
  });
  const flatWood = useFlatMaterial('#ffffff', { roughness: 0.8, envMapIntensity: 0.35 });
  const flatMetal = useFlatMaterial('#ffffff', {
    roughness: 0.55,
    metalness: 0.35,
    envMapIntensity: 0.7,
  });
  const flatFabric = useFlatMaterial('#ffffff', { roughness: 0.78, envMapIntensity: 0.3 });
  const flatGlass = useFlatMaterial('#ffffff', {
    roughness: 0.06,
    metalness: 0,
    envMapIntensity: 1.1,
    emissive: '#ffc97c',
    emissiveIntensity: 0.22,
  });
  const flatLens = useFlatMaterial('#ffe2a1', {
    roughness: 0.35,
    envMapIntensity: 0.6,
    emissive: '#ffc76a',
    emissiveIntensity: 1.5,
  });
  const flatLeaf = useFlatMaterial('#ffffff', { roughness: 0.9, envMapIntensity: 0.2 });

  const wall = useBuildingSurface(facadeMaterial ?? wallMaterial, 'wall', surfaceLevel);
  const foundation = useBuildingSurface(
    useStagedTint(stucco, foundationFallback, '#e5d3b6'),
    'plinth',
    surfaceLevel,
  );
  const roofMaterial = useBuildingSurface(
    useStagedTint(roof, roofFallback, '#57443d'),
    'roof',
    surfaceLevel,
  );
  const trim = useBuildingSurface(
    useStagedTint(woodTrim, trimFallback, '#f6e8d4'),
    'trim',
    surfaceLevel,
  );
  const frame = useBuildingSurface(
    useStagedTint(woodTrim, trimFallback, '#fff8ed'),
    'trim',
    surfaceLevel,
  );
  const sill = useBuildingSurface(
    useStagedTint(woodTrim, trimFallback, '#e7d7c2'),
    'trim',
    surfaceLevel,
  );
  const door = useStagedTint(woodRaw, flatWood, '#5d4436');
  const signBacking = useStagedTint(woodRaw, flatWood, '#3f3330');
  const signPanel = useStagedTint(woodRaw, flatWood, '#4a3b36');
  const glassMaterial = useGlassSurface(
    useStagedTint(glass, flatGlass, GLASS_TINT, '#ffc97c', GLASS_GLOW),
    graphicsConfig.hdrEnabled,
  );
  const awningCream = useStagedTint(fabric, flatFabric, '#f7e6cc');
  const awningCoral = useStagedTint(fabric, flatFabric, '#d95f56');
  const awningSupport = useStagedTint(metalStructural, flatMetal, '#8a5b45');
  const hardware = useStagedTint(metalStructural, flatMetal, '#3b424b');
  const cord = useStagedTint(metalStructural, flatMetal, '#4b3a30');
  const handle = useStagedTint(metalHandle, flatMetal, '#d8b054');
  const lampLens = useStagedTint(lens, flatLens, '#ffe2a1', '#ffc76a', 1.5);
  const pot = useStagedTint(masonry, foundationFallback, '#a96b51');
  const leafDark = useLeafSurface(useStagedTint(garden, flatLeaf, '#5f9558'), graphics);
  const leafMid = useLeafSurface(useStagedTint(garden, flatLeaf, '#7fb36f'), graphics);
  const leafLight = useLeafSurface(useStagedTint(garden, flatLeaf, '#8cbc77'), graphics);
  const flowerPink = useStagedTint(garden, flatLeaf, '#f4a7b9');
  const flowerYellow = useStagedTint(garden, flatLeaf, '#f6d37a');

  return (
    <group position={[-9.4, 0, -7.05]}>
      <RoundedBox
        args={[7.4, 4.6, 5.6]}
        radius={0.1}
        smoothness={4}
        castShadow
        receiveShadow
        position={[0, 2.3, 0]}
        material={wall}
      />

      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.buildingRender}
        options={propMaterialOptions('building.render', {
          resolution,
          anisotropy,
          color: '#f1e2cc',
        })}
        onMaterial={setFacadeMaterial}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.buildingStucco}
        options={propMaterialOptions('building.stucco', {
          resolution,
          anisotropy,
          color: '#e5d3b6',
        })}
        onMaterial={setStucco}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.roof}
        options={propMaterialOptions('roof', {
          resolution,
          anisotropy,
          color: '#57443d',
        })}
        onMaterial={setRoof}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.masonry}
        options={propMaterialOptions('masonry.mineral', {
          resolution,
          anisotropy,
          color: '#e5d3b6',
        })}
        onMaterial={setMasonry}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.wood}
        options={propMaterialOptions('wood.raw', {
          resolution,
          anisotropy,
          color: '#5d4436',
        })}
        onMaterial={setWoodRaw}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.wood}
        options={propMaterialOptions('wood.trim', {
          resolution,
          anisotropy,
          color: '#f6e8d4',
        })}
        onMaterial={setWoodTrim}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.metal}
        options={propMaterialOptions('metal.structural', {
          resolution,
          anisotropy,
          color: '#3b424b',
        })}
        onMaterial={setMetalStructural}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.metal}
        options={propMaterialOptions('metal.handle', {
          resolution,
          anisotropy,
          color: '#d8b054',
        })}
        onMaterial={setMetalHandle}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.fabric}
        options={propMaterialOptions('fabric', {
          resolution,
          anisotropy,
          color: '#f7e6cc',
        })}
        onMaterial={setFabric}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.carPaint}
        options={propMaterialOptions('building.glass', {
          resolution,
          anisotropy,
          color: '#7aaabd',
          emissive: '#ffc97c',
          emissiveIntensity: 0.22,
        })}
        onMaterial={setGlass}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.carPaint}
        options={propMaterialOptions('carPaint.lens', {
          resolution,
          anisotropy,
          color: '#ffe2a1',
          emissive: '#ffc76a',
          emissiveIntensity: 1.5,
        })}
        onMaterial={setLens}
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

      <mesh receiveShadow position={[0, 0.22, 0]} material={foundation}>
        <boxGeometry args={[7.56, 0.44, 5.76]} />
      </mesh>
      <mesh receiveShadow position={[0, 0.46, 0]} material={foundation}>
        <boxGeometry args={[7.56, 0.12, 5.76]} />
      </mesh>

      <mesh castShadow receiveShadow position={[0, 3.92, 0]} material={trim}>
        <boxGeometry args={[7.56, 0.16, 5.76]} />
      </mesh>

      {(
        [
          [-3.67, 2.35, -2.77],
          [3.67, 2.35, -2.77],
          [-3.67, 2.35, 2.77],
          [3.67, 2.35, 2.77],
        ] as const
      ).map(([x, y, z], index) => (
        <mesh key={index} castShadow position={[x, y, z]} material={trim}>
          <boxGeometry args={[0.18, 4.1, 0.18]} />
        </mesh>
      ))}

      <Window x={-2.15} frameMaterial={frame} sillMaterial={sill} glassMaterial={glassMaterial} />
      <Window
        x={2.35}
        width={1.45}
        frameMaterial={frame}
        sillMaterial={sill}
        glassMaterial={glassMaterial}
      />

      <group position={[0.35, 1.18, 2.86]}>
        <RoundedBox args={[1.18, 2.36, 0.14]} radius={0.06} smoothness={3} material={door} />
        <RoundedBox
          args={[0.88, 1.5, 0.05]}
          position={[0, 0.28, 0.09]}
          radius={0.03}
          smoothness={3}
          material={glassMaterial}
        />
        <mesh position={[0, 0.28, 0.12]} material={door}>
          <boxGeometry args={[0.04, 1.5, 0.02]} />
        </mesh>
        <mesh position={[0.38, -0.1, 0.18]} material={handle}>
          <sphereGeometry args={[0.055, 8, 8]} />
        </mesh>
      </group>

      <mesh castShadow receiveShadow position={[0, 0.1, 3.02]} material={foundation}>
        <boxGeometry args={[1.5, 0.18, 0.55]} />
      </mesh>

      <mesh position={[0, 1.7, 2.52]} material={signBacking}>
        <boxGeometry args={[6.0, 2.2, 0.08]} />
      </mesh>
      {[-0.75, 1.28].map((x) => (
        <group key={x} position={[x, 2.2, 2.95]}>
          <mesh material={lampLens}>
            <sphereGeometry args={[0.11, 12, 8]} />
          </mesh>
          <mesh position={[0, -0.22, 0]} material={cord}>
            <cylinderGeometry args={[0.012, 0.012, 0.35, 6]} />
          </mesh>
          <mesh position={[0, 0.13, 0]} material={hardware}>
            <cylinderGeometry args={[0.14, 0.11, 0.05, 10]} />
          </mesh>
        </group>
      ))}

      <StripedAwning cream={awningCream} coral={awningCoral} support={awningSupport} />

      <RoundedBox
        args={[3.2, 0.86, 0.16]}
        radius={0.08}
        smoothness={3}
        castShadow
        position={[0, 4.15, 2.92]}
        material={signBacking}
      />
      <mesh position={[0, 4.15, 3.01]} material={signPanel}>
        <boxGeometry args={[3.0, 0.66, 0.01]} />
      </mesh>
      <Html
        position={[0, 4.16, 3.02]}
        center
        zIndexRange={[30, 0]}
        style={{ pointerEvents: 'none' }}
      >
        <div className="cafe-sign">
          <span className="cafe-sign__cup">☕</span>
          <span>CAFÉ</span>
        </div>
      </Html>

      <mesh
        castShadow
        position={[0, 5.35, 0]}
        rotation-y={Math.PI / 4}
        scale={[1.28, 1, 0.97]}
        material={roofMaterial}
      >
        <coneGeometry args={[4.55, 1.8, 4]} />
      </mesh>
      <mesh castShadow position={[0, 4.58, 2.86]} material={trim}>
        <boxGeometry args={[7.56, 0.16, 0.26]} />
      </mesh>
      <mesh castShadow position={[0, 4.58, -2.86]} material={trim}>
        <boxGeometry args={[7.56, 0.16, 0.26]} />
      </mesh>
      <mesh castShadow position={[3.68, 4.58, 0]} material={trim}>
        <boxGeometry args={[0.2, 0.16, 5.76]} />
      </mesh>
      <mesh castShadow position={[-3.68, 4.58, 0]} material={trim}>
        <boxGeometry args={[0.2, 0.16, 5.76]} />
      </mesh>

      <mesh castShadow position={[-2.35, 5.35, -0.8]} material={foundation}>
        <boxGeometry args={[0.62, 1.9, 0.62]} />
      </mesh>
      <mesh position={[-2.35, 6.35, -0.8]} material={trim}>
        <boxGeometry args={[0.75, 0.18, 0.75]} />
      </mesh>

      <Window
        x={3.72}
        y={2.4}
        z={0.4}
        width={1.4}
        height={1.5}
        rotationY={Math.PI / 2}
        frameMaterial={frame}
        sillMaterial={sill}
        glassMaterial={glassMaterial}
      />
      <Window
        x={3.72}
        y={2.4}
        z={-1.5}
        width={1.2}
        height={1.2}
        rotationY={Math.PI / 2}
        frameMaterial={frame}
        sillMaterial={sill}
        glassMaterial={glassMaterial}
      />

      {(
        [
          [-3.1, 0.7, 3.1],
          [3.1, 0.55, 3.0],
        ] as const
      ).map(([x, y, z], index) => (
        <group key={index} position={[x, y, z]}>
          <mesh castShadow material={pot}>
            <cylinderGeometry args={[0.24, 0.18, 0.5, 10]} />
          </mesh>
          <mesh castShadow position={[0, 0.48, 0]} material={index === 0 ? leafDark : leafMid}>
            <icosahedronGeometry args={[0.33, 1]} />
          </mesh>
          <mesh castShadow position={[0.16, 0.6, 0.08]} material={leafLight}>
            <icosahedronGeometry args={[0.18, 1]} />
          </mesh>
          {[0, 0.13].map((offset) => (
            <mesh
              key={offset}
              position={[offset, 0.7, 0.02]}
              material={index === 0 ? flowerPink : flowerYellow}
            >
              <sphereGeometry args={[0.05, 6, 6]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}
