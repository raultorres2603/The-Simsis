import { RoundedBox } from '@react-three/drei';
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

interface HouseWindowProps {
  x: number;
  y: number;
  frameMaterial: THREE.Material;
  sillMaterial: THREE.Material;
  glassMaterial: THREE.Material;
  shutterMaterial: THREE.Material;
  slatMaterial: THREE.Material;
  boxMaterial: THREE.Material;
  leafMaterial: THREE.Material;
  flowerMaterial: THREE.Material;
  flowerAccentMaterial: THREE.Material;
}

function HouseWindow({
  x,
  y,
  frameMaterial,
  sillMaterial,
  glassMaterial,
  shutterMaterial,
  slatMaterial,
  boxMaterial,
  leafMaterial,
  flowerMaterial,
  flowerAccentMaterial,
}: HouseWindowProps) {
  return (
    <group position={[x, y, 2.32]}>
      <RoundedBox args={[1.52, 1.5, 0.12]} radius={0.04} smoothness={3} material={frameMaterial} />
      <RoundedBox
        args={[1.28, 1.26, 0.05]}
        position={[0, 0, 0.09]}
        radius={0.03}
        smoothness={3}
        material={glassMaterial}
      />
      <mesh position={[0, 0, 0.12]} material={frameMaterial}>
        <boxGeometry args={[0.04, 1.26, 0.02]} />
      </mesh>
      <mesh position={[0, 0, 0.12]} material={frameMaterial}>
        <boxGeometry args={[1.28, 0.035, 0.02]} />
      </mesh>
      <mesh castShadow position={[0, -0.82, 0.08]} material={sillMaterial}>
        <boxGeometry args={[1.66, 0.09, 0.2]} />
      </mesh>

      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.92, 0, 0.02]}>
          <mesh castShadow material={shutterMaterial}>
            <boxGeometry args={[0.34, 1.34, 0.06]} />
          </mesh>
          {[-0.45, -0.15, 0.15, 0.45].map((offset) => (
            <mesh key={offset} position={[0, offset, 0.045]} material={slatMaterial}>
              <boxGeometry args={[0.3, 0.035, 0.02]} />
            </mesh>
          ))}
        </group>
      ))}

      <group position={[0, -0.86, 0.24]}>
        <mesh castShadow material={boxMaterial}>
          <boxGeometry args={[1.45, 0.22, 0.35]} />
        </mesh>
        <mesh castShadow position={[0, 0.14, 0]} material={leafMaterial}>
          <boxGeometry args={[1.3, 0.1, 0.3]} />
        </mesh>
        {[-0.48, -0.24, 0, 0.24, 0.48].map((flowerX) => (
          <mesh key={flowerX} castShadow position={[flowerX, 0.24, 0.02]} material={flowerMaterial}>
            <sphereGeometry args={[0.09, 7, 7]} />
          </mesh>
        ))}
        <mesh position={[0.36, 0.26, -0.03]} material={flowerAccentMaterial}>
          <sphereGeometry args={[0.06, 6, 6]} />
        </mesh>
      </group>
    </group>
  );
}

export function House() {
  const graphics = useGameStore((state) => state.graphics);
  const graphicsConfig = getGraphicsConfig(graphics);
  const resolution = resolutionForTextureScale(graphicsConfig.textureScale);
  const anisotropy = graphicsConfig.anisotropy;
  const surfaceLevel = buildingSurfaceLevel(graphics);

  const [facadeMaterial, setFacadeMaterial] = useState<THREE.MeshStandardMaterial | null>(null);
  const [roof, setRoof] = useState<THREE.MeshStandardMaterial | null>(null);
  const [woodRaw, setWoodRaw] = useState<THREE.MeshStandardMaterial | null>(null);
  const [woodTrim, setWoodTrim] = useState<THREE.MeshStandardMaterial | null>(null);
  const [metalStructural, setMetalStructural] = useState<THREE.MeshStandardMaterial | null>(null);
  const [metalHandle, setMetalHandle] = useState<THREE.MeshStandardMaterial | null>(null);
  const [glass, setGlass] = useState<THREE.MeshStandardMaterial | null>(null);
  const [lens, setLens] = useState<THREE.MeshStandardMaterial | null>(null);
  const [garden, setGarden] = useState<THREE.MeshStandardMaterial | null>(null);

  const wallMaterial = useFlatMaterial('#f1d8cf', {
    roughness: 0.9,
    envMapIntensity: 0.38,
  });
  const stoneFallback = useFlatMaterial('#d8c3b4', {
    roughness: 0.9,
    envMapIntensity: 0.4,
  });
  const roofFallback = useFlatMaterial('#6d4c45', {
    roughness: 0.9,
    envMapIntensity: 0.3,
    flatShading: true,
  });
  const trimFallback = useFlatMaterial('#f7f1e8', {
    roughness: 0.8,
    envMapIntensity: 0.3,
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
  const flatLens = useFlatMaterial('#ffe5ae', {
    roughness: 0.4,
    envMapIntensity: 0.6,
    emissive: '#ffc76a',
    emissiveIntensity: 1.2,
  });
  const flatLeaf = useFlatMaterial('#ffffff', { roughness: 0.9, envMapIntensity: 0.2 });

  const wall = useBuildingSurface(facadeMaterial ?? wallMaterial, 'wall', surfaceLevel);
  const stone = useBuildingSurface(
    useStagedTint(facadeMaterial, stoneFallback, '#d8c3b4'),
    'plinth',
    surfaceLevel,
  );
  const roofMaterial = useBuildingSurface(
    useStagedTint(roof, roofFallback, '#6d4c45'),
    'roof',
    surfaceLevel,
  );
  const trim = useBuildingSurface(
    useStagedTint(woodTrim, trimFallback, '#f7f1e8'),
    'trim',
    surfaceLevel,
  );
  const frame = useBuildingSurface(
    useStagedTint(woodTrim, trimFallback, '#f8f0e3'),
    'trim',
    surfaceLevel,
  );
  const sill = useBuildingSurface(
    useStagedTint(woodTrim, trimFallback, '#e7d4c4'),
    'trim',
    surfaceLevel,
  );
  const door = useStagedTint(woodRaw, flatWood, '#7f513f');
  const shutter = useStagedTint(woodRaw, flatWood, '#8f5e4a');
  const shutterSlat = useStagedTint(woodRaw, flatWood, '#a26c55');
  const flowerBox = useStagedTint(woodRaw, flatWood, '#a96f52');
  const mailboxPost = useStagedTint(woodRaw, flatWood, '#f5eee1');
  const mailbox = useStagedTint(metalStructural, flatMetal, '#86b7ca');
  const handle = useStagedTint(metalHandle, flatMetal, '#d7b15d');
  const lampHardware = useStagedTint(metalStructural, flatMetal, '#3b424b');
  const lampLens = useStagedTint(lens, flatLens, '#ffe5ae', '#ffc76a', 1.2);
  const glassMaterial = useGlassSurface(
    useStagedTint(glass, flatGlass, GLASS_TINT, '#ffd79a', GLASS_GLOW),
    graphicsConfig.hdrEnabled,
  );
  const leafDark = useLeafSurface(useStagedTint(garden, flatLeaf, '#7aa86d'), graphics);
  const leafMid = useLeafSurface(useStagedTint(garden, flatLeaf, '#88b878'), graphics);
  const leafLight = useLeafSurface(useStagedTint(garden, flatLeaf, '#6d9d5c'), graphics);
  const flowerPink = useStagedTint(garden, flatLeaf, '#f2a3b7');
  const flowerYellow = useStagedTint(garden, flatLeaf, '#f6d37a');

  return (
    <group position={[-11.3, 0, 8.1]} rotation-y={Math.PI / 2}>
      <RoundedBox
        args={[5.6, 3.4, 4.6]}
        radius={0.08}
        smoothness={4}
        castShadow
        receiveShadow
        position={[0, 1.7, 0]}
        material={wall}
      />

      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.buildingStucco}
        options={propMaterialOptions('building.stucco', {
          resolution,
          anisotropy,
          color: '#f1d8cf',
        })}
        onMaterial={setFacadeMaterial}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.roof}
        options={propMaterialOptions('roof', {
          resolution,
          anisotropy,
          color: '#6d4c45',
        })}
        onMaterial={setRoof}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.wood}
        options={propMaterialOptions('wood.raw', {
          resolution,
          anisotropy,
          color: '#8f5e4a',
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
          color: '#3b424b',
        })}
        onMaterial={setMetalStructural}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.metal}
        options={propMaterialOptions('metal.handle', {
          resolution,
          anisotropy,
          color: '#d7b15d',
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
          emissiveIntensity: 0.18,
        })}
        onMaterial={setGlass}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.carPaint}
        options={propMaterialOptions('carPaint.lens', {
          resolution,
          anisotropy,
          color: '#ffe5ae',
          emissive: '#ffc76a',
          emissiveIntensity: 1.2,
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

      <mesh receiveShadow position={[0, 0.16, 0]} material={stone}>
        <boxGeometry args={[5.8, 0.32, 4.8]} />
      </mesh>
      <mesh receiveShadow position={[0, 0.35, 0]} material={stone}>
        <boxGeometry args={[5.72, 0.1, 4.72]} />
      </mesh>

      <mesh castShadow receiveShadow position={[0, 3.24, 0]} material={trim}>
        <boxGeometry args={[5.68, 0.14, 4.68]} />
      </mesh>

      <RoundedBox
        args={[1.05, 2.1, 0.12]}
        radius={0.05}
        smoothness={3}
        position={[0, 1.05, 2.34]}
        material={door}
      />
      <mesh position={[0, 1.05, 2.42]} material={glassMaterial}>
        <boxGeometry args={[0.78, 0.86, 0.04]} />
      </mesh>
      <mesh position={[0, 1.05, 2.45]} material={door}>
        <boxGeometry args={[0.04, 0.86, 0.02]} />
      </mesh>
      <mesh position={[0.34, 1.02, 2.43]} material={handle}>
        <sphereGeometry args={[0.05, 8, 8]} />
      </mesh>
      <mesh castShadow position={[0, 0.09, 2.44]} material={stone}>
        <boxGeometry args={[1.3, 0.18, 0.42]} />
      </mesh>

      <HouseWindow
        x={-1.75}
        y={1.9}
        frameMaterial={frame}
        sillMaterial={sill}
        glassMaterial={glassMaterial}
        shutterMaterial={shutter}
        slatMaterial={shutterSlat}
        boxMaterial={flowerBox}
        leafMaterial={leafLight}
        flowerMaterial={flowerPink}
        flowerAccentMaterial={flowerYellow}
      />
      <HouseWindow
        x={1.75}
        y={1.9}
        frameMaterial={frame}
        sillMaterial={sill}
        glassMaterial={glassMaterial}
        shutterMaterial={shutter}
        slatMaterial={shutterSlat}
        boxMaterial={flowerBox}
        leafMaterial={leafLight}
        flowerMaterial={flowerPink}
        flowerAccentMaterial={flowerYellow}
      />

      <group position={[0, 0.04, 3.1]}>
        <mesh receiveShadow material={stone}>
          <boxGeometry args={[3.0, 0.18, 1.8]} />
        </mesh>
        <mesh receiveShadow position={[0, -0.1, 0.55]} material={stone}>
          <boxGeometry args={[2.5, 0.12, 0.7]} />
        </mesh>
        {[-1.35, 1.35].map((x) => (
          <group key={x}>
            <mesh castShadow position={[x, 1.35, 0.65]} material={trim}>
              <cylinderGeometry args={[0.08, 0.09, 2.7, 8]} />
            </mesh>
            <mesh castShadow position={[x, 0.06, 0.65]} material={trim}>
              <cylinderGeometry args={[0.13, 0.15, 0.12, 10]} />
            </mesh>
          </group>
        ))}
        <mesh castShadow position={[0, 2.68, 0.55]} rotation-x={-0.12} material={roofMaterial}>
          <boxGeometry args={[3.1, 0.16, 1.5]} />
        </mesh>
        <mesh castShadow position={[0, 2.55, 0.55]} material={trim}>
          <boxGeometry args={[3.16, 0.08, 1.54]} />
        </mesh>
        <mesh castShadow position={[0, 0.18, -0.4]} material={trim}>
          <boxGeometry args={[2.4, 0.08, 0.4]} />
        </mesh>
        {[-0.85, 0.85].map((x) => (
          <mesh key={x} castShadow position={[x, 0.58, 0.25]} material={trim}>
            <boxGeometry args={[0.08, 0.72, 0.08]} />
          </mesh>
        ))}
        <mesh castShadow position={[0, 0.9, 0.25]} material={trim}>
          <boxGeometry args={[1.8, 0.08, 0.08]} />
        </mesh>
      </group>

      <mesh
        castShadow
        position={[0, 4.18, 0]}
        rotation-y={Math.PI / 4}
        scale={[1.1, 1, 0.92]}
        material={roofMaterial}
      >
        <coneGeometry args={[3.75, 1.9, 4]} />
      </mesh>
      <mesh castShadow position={[0, 3.36, 2.31]} material={trim}>
        <boxGeometry args={[5.84, 0.14, 0.2]} />
      </mesh>
      <mesh castShadow position={[0, 3.36, -2.31]} material={trim}>
        <boxGeometry args={[5.84, 0.14, 0.2]} />
      </mesh>
      <mesh castShadow position={[2.31, 3.36, 0]} material={trim}>
        <boxGeometry args={[0.2, 0.14, 4.72]} />
      </mesh>
      <mesh castShadow position={[-2.31, 3.36, 0]} material={trim}>
        <boxGeometry args={[0.2, 0.14, 4.72]} />
      </mesh>
      <mesh castShadow position={[0, 5.2, 0]} material={trim}>
        <boxGeometry args={[0.12, 0.3, 0.12]} />
      </mesh>

      <mesh castShadow position={[1.5, 4.35, -0.8]} material={stone}>
        <boxGeometry args={[0.5, 1.5, 0.5]} />
      </mesh>
      <mesh position={[1.5, 5.12, -0.8]} material={stone}>
        <boxGeometry args={[0.62, 0.15, 0.62]} />
      </mesh>

      <group position={[-0.76, 1.7, 2.42]}>
        <mesh castShadow material={lampHardware}>
          <boxGeometry args={[0.16, 0.28, 0.16]} />
        </mesh>
        <mesh position={[0, 0.18, 0]} material={lampLens}>
          <cylinderGeometry args={[0.11, 0.08, 0.18, 6]} />
        </mesh>
      </group>

      <group position={[0, 0.02, 2.55]}>
        {Array.from({ length: 15 }, (_, index) => (
          <group key={index} position={[-2.55 + index * 0.365, 0, 0]}>
            <mesh castShadow position={[0, 0.38, 0]} material={trim}>
              <boxGeometry args={[0.1, 0.76, 0.1]} />
            </mesh>
            <mesh position={[0, 0.68, 0]} rotation-z={0.2} material={trim}>
              <boxGeometry args={[0.16, 0.2, 0.12]} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 0.5, 0]} material={trim}>
          <boxGeometry args={[5.4, 0.08, 0.08]} />
        </mesh>
      </group>

      {(
        [
          [-2.9, 0.5, 2.9],
          [2.9, 0.45, 2.7],
          [2.7, 0.4, -2.5],
        ] as const
      ).map(([x, y, z], index) => (
        <group key={index} position={[x, y, z]}>
          <mesh castShadow receiveShadow material={index === 0 ? leafDark : leafMid}>
            <icosahedronGeometry args={[0.38, 1]} />
          </mesh>
          <mesh castShadow position={[0.16, 0.16, 0.04]} material={leafLight}>
            <icosahedronGeometry args={[0.2, 1]} />
          </mesh>
        </group>
      ))}

      <group position={[2.9, 0.78, 3.2]}>
        <mesh castShadow material={mailboxPost}>
          <cylinderGeometry args={[0.05, 0.05, 1.3, 6]} />
        </mesh>
        <mesh castShadow position={[0, 0.62, 0]} rotation-z={Math.PI / 2} material={mailbox}>
          <boxGeometry args={[0.55, 0.3, 0.28]} />
        </mesh>
      </group>
    </group>
  );
}
