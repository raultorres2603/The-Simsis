import { RoundedBox } from '@react-three/drei';
import { useState } from 'react';
import type * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { ParkedPBRMaterial } from '../loaders/ParkedPBRMaterial';
import { ASSET_ENTRIES, resolutionForTextureScale } from '../loaders/assetManifest';
import { getGraphicsConfig } from '../settings/GraphicsConfig';
import { buildingSurfaceLevel, useBuildingSurface } from './buildingSurface';
import { MarketFront } from './MarketFront';
import { GLASS_GLOW, GLASS_TINT, useGlassSurface } from './glassSurface';
import { useLeafSurface } from './foliageSurface/leafSurface';
import { propMaterialOptions, useFlatMaterial, useStagedTint } from './propMaterials';

/** Four storeys of 3.15 m plus the plinth: the market block reads as a mid-rise. */
const HEIGHT = 12.45;

interface ApartmentWindowProps {
  x: number;
  y: number;
  width?: number;
  height?: number;
  frameMaterial: THREE.Material;
  sillMaterial: THREE.Material;
  glassMaterial: THREE.Material;
}

function ApartmentWindow({
  x,
  y,
  width = 1.25,
  height = 1.55,
  frameMaterial,
  sillMaterial,
  glassMaterial,
}: ApartmentWindowProps) {
  return (
    <group position={[x, y, 2.93]}>
      <RoundedBox
        args={[width + 0.16, height + 0.16, 0.1]}
        radius={0.04}
        smoothness={3}
        material={frameMaterial}
      />
      <RoundedBox
        args={[width, height, 0.05]}
        position={[0, 0, 0.075]}
        radius={0.03}
        smoothness={3}
        material={glassMaterial}
      />
      <mesh position={[0, 0, 0.115]} material={frameMaterial}>
        <boxGeometry args={[0.04, height, 0.025]} />
      </mesh>
      <mesh position={[0, 0, 0.115]} material={frameMaterial}>
        <boxGeometry args={[width, 0.035, 0.025]} />
      </mesh>
      <mesh castShadow position={[0, -height / 2 - 0.11, 0.05]} material={sillMaterial}>
        <boxGeometry args={[width + 0.3, 0.08, 0.22]} />
      </mesh>
      <mesh castShadow position={[0, height / 2 + 0.1, 0.03]} material={sillMaterial}>
        <boxGeometry args={[width + 0.22, 0.09, 0.16]} />
      </mesh>
    </group>
  );
}

interface BalconyProps {
  y: number;
  slabMaterial: THREE.Material;
  railMaterial: THREE.Material;
  potMaterial: THREE.Material;
  leafMaterial: THREE.Material;
  leafLightMaterial: THREE.Material;
  flowerMaterial: THREE.Material;
}

function Balcony({
  y,
  slabMaterial,
  railMaterial,
  potMaterial,
  leafMaterial,
  leafLightMaterial,
  flowerMaterial,
}: BalconyProps) {
  return (
    <group position={[0, y, 3.22]}>
      <mesh castShadow receiveShadow material={slabMaterial}>
        <boxGeometry args={[5.9, 0.16, 1.05]} />
      </mesh>
      {Array.from({ length: 13 }, (_, index) => (
        <mesh key={index} position={[-2.65 + index * 0.44, 0.48, 0.46]} material={railMaterial}>
          <boxGeometry args={[0.035, 0.9, 0.035]} />
        </mesh>
      ))}
      <mesh position={[0, 0.94, 0.46]} material={railMaterial}>
        <boxGeometry args={[5.9, 0.045, 0.045]} />
      </mesh>
      <group position={[-2.45, 0.22, 0]}>
        <mesh castShadow material={potMaterial}>
          <cylinderGeometry args={[0.2, 0.16, 0.34, 10]} />
        </mesh>
        <mesh castShadow position={[0, 0.3, 0]} material={leafMaterial}>
          <icosahedronGeometry args={[0.3, 1]} />
        </mesh>
        <mesh castShadow position={[0.14, 0.42, 0.06]} material={leafLightMaterial}>
          <icosahedronGeometry args={[0.16, 1]} />
        </mesh>
      </group>
      <group position={[2.35, 0.22, 0]}>
        <mesh castShadow material={potMaterial}>
          <cylinderGeometry args={[0.18, 0.14, 0.3, 10]} />
        </mesh>
        <mesh castShadow position={[0, 0.26, 0]} material={leafLightMaterial}>
          <icosahedronGeometry args={[0.26, 1]} />
        </mesh>
        <mesh position={[-0.1, 0.38, 0.04]} material={flowerMaterial}>
          <sphereGeometry args={[0.05, 6, 6]} />
        </mesh>
      </group>
    </group>
  );
}

interface RooftopUnitProps {
  x: number;
  z: number;
  housingMaterial: THREE.Material;
  ventMaterial: THREE.Material;
  knobMaterial: THREE.Material;
}

function RooftopUnit({ x, z, housingMaterial, ventMaterial, knobMaterial }: RooftopUnitProps) {
  return (
    <group position={[x, HEIGHT + 0.44, z]}>
      <mesh castShadow receiveShadow material={housingMaterial}>
        <boxGeometry args={[1.15, 0.62, 0.82]} />
      </mesh>
      {[-0.2, 0, 0.2].map((offset) => (
        <mesh key={offset} position={[0, offset, 0.42]} material={ventMaterial}>
          <boxGeometry args={[0.9, 0.05, 0.02]} />
        </mesh>
      ))}
      <mesh position={[0, 0.4, 0]} material={knobMaterial}>
        <cylinderGeometry args={[0.18, 0.18, 0.12, 12]} />
      </mesh>
    </group>
  );
}

export function Residence() {
  const graphics = useGameStore((state) => state.graphics);
  const graphicsConfig = getGraphicsConfig(graphics);
  const resolution = resolutionForTextureScale(graphicsConfig.textureScale);
  const anisotropy = graphicsConfig.anisotropy;
  const surfaceLevel = buildingSurfaceLevel(graphics);

  const [facadeMaterial, setFacadeMaterial] = useState<THREE.MeshStandardMaterial | null>(null);
  const [masonry, setMasonry] = useState<THREE.MeshStandardMaterial | null>(null);
  const [woodRaw, setWoodRaw] = useState<THREE.MeshStandardMaterial | null>(null);
  const [woodTrim, setWoodTrim] = useState<THREE.MeshStandardMaterial | null>(null);
  const [metalStructural, setMetalStructural] = useState<THREE.MeshStandardMaterial | null>(null);
  const [metalFastener, setMetalFastener] = useState<THREE.MeshStandardMaterial | null>(null);
  const [metalHandle, setMetalHandle] = useState<THREE.MeshStandardMaterial | null>(null);
  const [glass, setGlass] = useState<THREE.MeshStandardMaterial | null>(null);
  const [garden, setGarden] = useState<THREE.MeshStandardMaterial | null>(null);

  const wallMaterial = useFlatMaterial('#eee7dc', {
    roughness: 0.9,
    envMapIntensity: 0.38,
  });
  const stoneFallback = useFlatMaterial('#d9d2c7', {
    roughness: 0.9,
    envMapIntensity: 0.45,
  });
  const trimFallback = useFlatMaterial('#f7f1e8', {
    roughness: 0.8,
    envMapIntensity: 0.32,
  });
  const flatWood = useFlatMaterial('#ffffff', { roughness: 0.8, envMapIntensity: 0.35 });
  const flatMetal = useFlatMaterial('#ffffff', {
    roughness: 0.55,
    metalness: 0.35,
    envMapIntensity: 0.7,
  });
  const flatGlass = useFlatMaterial('#ffffff', {
    roughness: 0.07,
    metalness: 0,
    envMapIntensity: 1.05,
    emissive: '#ffd79a',
    emissiveIntensity: 0.18,
  });
  const flatLeaf = useFlatMaterial('#ffffff', { roughness: 0.9, envMapIntensity: 0.2 });

  const wall = useBuildingSurface(facadeMaterial ?? wallMaterial, 'wall', surfaceLevel);
  const stone = useBuildingSurface(
    useStagedTint(facadeMaterial, stoneFallback, '#d9d2c7'),
    'plinth',
    surfaceLevel,
  );
  const trim = useBuildingSurface(
    useStagedTint(woodTrim, trimFallback, '#f7f1e8'),
    'trim',
    surfaceLevel,
  );
  const frame = useBuildingSurface(
    useStagedTint(woodTrim, trimFallback, '#35404f'),
    'trim',
    surfaceLevel,
  );
  const sill = useBuildingSurface(
    useStagedTint(woodTrim, trimFallback, '#e2d9cc'),
    'trim',
    surfaceLevel,
  );
  const door = useStagedTint(woodRaw, flatWood, '#4a5563');
  const handle = useStagedTint(metalHandle, flatMetal, '#d8b054');
  const glassMaterial = useGlassSurface(
    useStagedTint(glass, flatGlass, GLASS_TINT, '#ffd79a', GLASS_GLOW),
    graphicsConfig.hdrEnabled,
  );
  const railing = useStagedTint(metalStructural, flatMetal, '#4b5666');
  const sideAccent = useStagedTint(metalStructural, flatMetal, '#5a6470');
  const drainpipe = useStagedTint(metalStructural, flatMetal, '#7f8790');
  const bracket = useStagedTint(metalFastener, flatMetal, '#646c75');
  const hvacHousing = useStagedTint(metalStructural, flatMetal, '#b9c0c7');
  const hvacVent = useStagedTint(metalFastener, flatMetal, '#6e767e');
  const hvacKnob = useStagedTint(metalFastener, flatMetal, '#899099');
  const pergola = useStagedTint(woodTrim, trimFallback, '#8b6b51');
  const pot = useStagedTint(masonry, stoneFallback, '#b77858');
  const leafDark = useLeafSurface(useStagedTint(garden, flatLeaf, '#6da663'), graphics);
  const leafMid = useLeafSurface(useStagedTint(garden, flatLeaf, '#86b673'), graphics);
  const flower = useStagedTint(garden, flatLeaf, '#f4a7b9');
  const tank = useStagedTint(metalStructural, flatMetal, '#9aa3ab');
  const tankCap = useStagedTint(metalStructural, flatMetal, '#7f8891');

  return (
    <group position={[10.2, 0, -8.0]}>
      <RoundedBox
        args={[6.2, HEIGHT, 5.8]}
        radius={0.08}
        smoothness={4}
        castShadow
        receiveShadow
        position={[0, HEIGHT / 2, 0]}
        material={wall}
      />

      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.buildingStucco}
        options={propMaterialOptions('building.stucco', {
          resolution,
          anisotropy,
          color: '#eee7dc',
        })}
        onMaterial={setFacadeMaterial}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.masonry}
        options={propMaterialOptions('masonry.mineral', {
          resolution,
          anisotropy,
          color: '#d9d2c7',
        })}
        onMaterial={setMasonry}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.wood}
        options={propMaterialOptions('wood.raw', {
          resolution,
          anisotropy,
          color: '#4a5563',
        })}
        onMaterial={setWoodRaw}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.wood}
        options={propMaterialOptions('wood.trim', {
          resolution,
          anisotropy,
          color: '#f7f1e8',
        })}
        onMaterial={setWoodTrim}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.metal}
        options={propMaterialOptions('metal.structural', {
          resolution,
          anisotropy,
          color: '#7f8790',
        })}
        onMaterial={setMetalStructural}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.metal}
        options={propMaterialOptions('metal.fastener', {
          resolution,
          anisotropy,
          color: '#899099',
        })}
        onMaterial={setMetalFastener}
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
        asset={ASSET_ENTRIES.carPaint}
        options={propMaterialOptions('building.glass', {
          resolution,
          anisotropy,
          color: '#7aaabd',
          emissive: '#ffd79a',
          emissiveIntensity: 0.2,
        })}
        onMaterial={setGlass}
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

      <mesh position={[-3.09, HEIGHT / 2, 0]} material={sideAccent}>
        <boxGeometry args={[0.16, HEIGHT, 2.0]} />
      </mesh>

      {[3.2, 6.4, 9.6].map((y) => (
        <mesh key={y} receiveShadow position={[0, y, 0]} material={trim}>
          <boxGeometry args={[6.45, 0.16, 6.05]} />
        </mesh>
      ))}

      <mesh position={[0, 0.13, 0]} material={stone}>
        <boxGeometry args={[6.4, 0.26, 6.0]} />
      </mesh>
      <mesh position={[0, 0.3, 0]} material={stone}>
        <boxGeometry args={[6.32, 0.12, 5.92]} />
      </mesh>

      {(
        [
          [-3.01, HEIGHT / 2, -2.86],
          [3.01, HEIGHT / 2, -2.86],
          [-3.01, HEIGHT / 2, 2.86],
          [3.01, HEIGHT / 2, 2.86],
        ] as const
      ).map(([x, y, z], index) => (
        <mesh key={index} castShadow receiveShadow position={[x, y, z]} material={trim}>
          <boxGeometry args={[0.14, HEIGHT - 0.1, 0.14]} />
        </mesh>
      ))}

      {[1.75, 4.9, 8.05, 11.2].map((y) => (
        <group key={y}>
          <ApartmentWindow
            x={-1.45}
            y={y}
            frameMaterial={frame}
            sillMaterial={sill}
            glassMaterial={glassMaterial}
          />
          <ApartmentWindow
            x={1.45}
            y={y}
            frameMaterial={frame}
            sillMaterial={sill}
            glassMaterial={glassMaterial}
          />
        </group>
      ))}

      <group position={[0, 1.12, 2.94]}>
        <RoundedBox args={[1.05, 2.24, 0.12]} radius={0.05} smoothness={3} material={door} />
        <mesh position={[0, 0.12, 0.08]} material={glassMaterial}>
          <boxGeometry args={[0.78, 1.3, 0.03]} />
        </mesh>
        <mesh position={[0.33, -0.15, 0.13]} material={handle}>
          <sphereGeometry args={[0.05, 8, 8]} />
        </mesh>
      </group>

      <MarketFront />
      <mesh castShadow position={[0, 0.12, 3.3]} material={stone}>
        <boxGeometry args={[1.5, 0.16, 0.7]} />
      </mesh>

      {[-2.98, 2.98].map((x) => (
        <group key={x} position={[x, HEIGHT / 2 + 0.05, 2.93]}>
          <mesh castShadow material={drainpipe}>
            <cylinderGeometry args={[0.05, 0.05, HEIGHT - 0.4, 8]} />
          </mesh>
          {[-4.6, -1.5, 1.5, 4.6].map((offset) => (
            <mesh key={offset} position={[0, offset, 0]} material={bracket}>
              <boxGeometry args={[0.14, 0.08, 0.12]} />
            </mesh>
          ))}
        </group>
      ))}

      <Balcony
        y={9.73}
        slabMaterial={stone}
        railMaterial={railing}
        potMaterial={pot}
        leafMaterial={leafDark}
        leafLightMaterial={leafMid}
        flowerMaterial={flower}
      />
      <Balcony
        y={6.53}
        slabMaterial={stone}
        railMaterial={railing}
        potMaterial={pot}
        leafMaterial={leafDark}
        leafLightMaterial={leafMid}
        flowerMaterial={flower}
      />

      {[1.8, 5.0, 8.2, 11.4].map((y) => (
        <group key={y} position={[3.13, y, 0.4]}>
          <mesh rotation-y={Math.PI / 2} position={[0, 0, 0]} material={glassMaterial}>
            <boxGeometry args={[1.4, 1.5, 0.06]} />
          </mesh>
          <mesh rotation-y={Math.PI / 2} position={[-0.04, 0, 0]} material={frame}>
            <boxGeometry args={[1.58, 1.68, 0.1]} />
          </mesh>
        </group>
      ))}

      <mesh castShadow receiveShadow position={[0, HEIGHT + 0.06, 0]} material={stone}>
        <boxGeometry args={[6.3, 0.14, 5.9]} />
      </mesh>
      {(
        [
          [-2.9, HEIGHT + 0.15, -2.7, 5.9, 0.4],
          [-2.9, HEIGHT + 0.15, 2.7, 5.9, 0.4],
          [-2.9, HEIGHT + 0.15, 0, 0.4, 5.4],
          [2.9, HEIGHT + 0.15, 0, 0.4, 5.4],
        ] as const
      ).map(([x, y, z, width, depth], index) => (
        <mesh key={index} position={[x, y, z]} material={trim}>
          <boxGeometry args={[width, 0.6, depth]} />
        </mesh>
      ))}

      <group position={[1.4, HEIGHT + 0.2, -0.9]}>
        {(
          [
            [-1.2, 0, -1.2],
            [1.2, 0, -1.2],
            [-1.2, 0, 1.2],
            [1.2, 0, 1.2],
          ] as const
        ).map(([x, , z], index) => (
          <mesh key={index} castShadow position={[x, 0.9, z]} material={pergola}>
            <boxGeometry args={[0.14, 1.8, 0.14]} />
          </mesh>
        ))}
        {[-1.2, 1.2].map((x) => (
          <mesh key={x} castShadow position={[x, 1.85, 0]} material={pergola}>
            <boxGeometry args={[0.18, 0.14, 2.8]} />
          </mesh>
        ))}
        <mesh castShadow position={[0, 1.5, 1.2]} material={pot}>
          <cylinderGeometry args={[0.4, 0.32, 0.6, 12]} />
        </mesh>
        <mesh castShadow position={[0, 1.95, 1.2]} material={leafDark}>
          <icosahedronGeometry args={[0.5, 1]} />
        </mesh>
        <mesh castShadow position={[0.28, 2.1, 1.28]} material={leafMid}>
          <icosahedronGeometry args={[0.24, 1]} />
        </mesh>
      </group>

      <RooftopUnit
        x={-1.4}
        z={-1.45}
        housingMaterial={hvacHousing}
        ventMaterial={hvacVent}
        knobMaterial={hvacKnob}
      />
      <group position={[2.05, HEIGHT + 0.65, 1.55]}>
        <mesh castShadow material={tank}>
          <cylinderGeometry args={[0.42, 0.42, 1.05, 12]} />
        </mesh>
        <mesh castShadow position={[0, 0.56, 0]} material={tankCap}>
          <cylinderGeometry args={[0.43, 0.43, 0.1, 12]} />
        </mesh>
      </group>
    </group>
  );
}
