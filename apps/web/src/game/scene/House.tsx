import { RoundedBox } from '@react-three/drei';
import { useState } from 'react';
import type * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { ParkedPBRMaterial } from '../loaders/ParkedPBRMaterial';
import { ASSET_ENTRIES, resolutionForTextureScale } from '../loaders/assetManifest';
import { getGraphicsConfig } from '../settings/GraphicsConfig';
import { useSurfaceMaterial } from '../textures';

function HouseWindow({ x, y }: { x: number; y: number }) {
  return (
    <group position={[x, y, 2.32]}>
      <RoundedBox args={[1.52, 1.5, 0.12]} radius={0.04} smoothness={3}>
        <meshStandardMaterial color="#f8f0e3" roughness={0.7} envMapIntensity={0.35} />
      </RoundedBox>
      <RoundedBox args={[1.28, 1.26, 0.05]} position={[0, 0, 0.09]} radius={0.03} smoothness={3}>
        <meshStandardMaterial
          color="#a4dcec"
          emissive="#ffd79a"
          emissiveIntensity={0.18}
          roughness={0.07}
          metalness={0.12}
          envMapIntensity={1.05}
        />
      </RoundedBox>
      <mesh position={[0, 0, 0.12]}>
        <boxGeometry args={[0.04, 1.26, 0.02]} />
        <meshStandardMaterial color="#f8f0e3" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0, 0.12]}>
        <boxGeometry args={[1.28, 0.035, 0.02]} />
        <meshStandardMaterial color="#f8f0e3" roughness={0.7} />
      </mesh>
      <mesh castShadow position={[0, -0.82, 0.08]}>
        <boxGeometry args={[1.66, 0.09, 0.2]} />
        <meshStandardMaterial color="#e7d4c4" roughness={0.9} envMapIntensity={0.25} />
      </mesh>

      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.92, 0, 0.02]}>
          <mesh castShadow>
            <boxGeometry args={[0.34, 1.34, 0.06]} />
            <meshStandardMaterial color="#8f5e4a" roughness={0.82} envMapIntensity={0.3} />
          </mesh>
          {[-0.45, -0.15, 0.15, 0.45].map((offset) => (
            <mesh key={offset} position={[0, offset, 0.045]}>
              <boxGeometry args={[0.3, 0.035, 0.02]} />
              <meshStandardMaterial color="#a26c55" roughness={0.8} />
            </mesh>
          ))}
        </group>
      ))}

      <group position={[0, -0.86, 0.24]}>
        <mesh castShadow>
          <boxGeometry args={[1.45, 0.22, 0.35]} />
          <meshStandardMaterial color="#a96f52" roughness={0.9} envMapIntensity={0.25} />
        </mesh>
        <mesh castShadow position={[0, 0.14, 0]}>
          <boxGeometry args={[1.3, 0.1, 0.3]} />
          <meshStandardMaterial color="#6d9d5c" roughness={0.95} />
        </mesh>
        {[-0.48, -0.24, 0, 0.24, 0.48].map((flowerX) => (
          <mesh key={flowerX} castShadow position={[flowerX, 0.24, 0.02]}>
            <sphereGeometry args={[0.09, 7, 7]} />
            <meshStandardMaterial color="#f2a3b7" roughness={0.85} />
          </mesh>
        ))}
        <mesh position={[0.36, 0.26, -0.03]}>
          <sphereGeometry args={[0.06, 6, 6]} />
          <meshStandardMaterial color="#f6d37a" roughness={0.85} />
        </mesh>
      </group>
    </group>
  );
}

export function House() {
  const wallMaterial = useSurfaceMaterial('plaster', 31, '#f1d8cf', {
    envMapIntensity: 0.38,
    normalScale: 0.95,
    repeat: 2,
  });
  const graphics = useGameStore((state) => state.graphics);
  const graphicsConfig = getGraphicsConfig(graphics);
  const resolution = resolutionForTextureScale(graphicsConfig.textureScale);
  const [facadeMaterial, setFacadeMaterial] = useState<THREE.MeshStandardMaterial | null>(null);
  const stoneMaterial = useSurfaceMaterial('stone', 32, '#d8c3b4', {
    envMapIntensity: 0.4,
    normalScale: 1.05,
    repeat: 2,
  });
  const roofMaterial = useSurfaceMaterial('shingle', 33, '#6d4c45', {
    envMapIntensity: 0.3,
    normalScale: 1.15,
    repeat: 2,
    flatShading: true,
  });
  const trimMaterial = useSurfaceMaterial('plaster', 34, '#f7f1e8', {
    envMapIntensity: 0.3,
    normalScale: 0.9,
    repeat: 2,
  });

  return (
    <group position={[-10.2, 0, 8.1]} rotation-y={Math.PI}>
      <RoundedBox
        args={[5.6, 3.4, 4.6]}
        radius={0.08}
        smoothness={4}
        castShadow
        receiveShadow
        position={[0, 1.7, 0]}
        material={facadeMaterial ?? wallMaterial}
      />

      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.facade}
        options={{
          resolution,
          anisotropy: graphicsConfig.anisotropy,
          repeat: [2, 2],
          color: '#f1d8cf',
          normalScale: 0.45,
        }}
        onMaterial={setFacadeMaterial}
      />

      <mesh receiveShadow position={[0, 0.16, 0]} material={stoneMaterial}>
        <boxGeometry args={[5.8, 0.32, 4.8]} />
      </mesh>
      <mesh receiveShadow position={[0, 0.35, 0]} material={stoneMaterial}>
        <boxGeometry args={[5.72, 0.1, 4.72]} />
      </mesh>

      <mesh castShadow receiveShadow position={[0, 3.24, 0]} material={trimMaterial}>
        <boxGeometry args={[5.68, 0.14, 4.68]} />
      </mesh>

      <RoundedBox args={[1.05, 2.1, 0.12]} radius={0.05} smoothness={3} position={[0, 1.05, 2.34]}>
        <meshStandardMaterial color="#7f513f" roughness={0.72} envMapIntensity={0.35} />
      </RoundedBox>
      <mesh position={[0, 1.05, 2.42]}>
        <boxGeometry args={[0.78, 0.86, 0.04]} />
        <meshStandardMaterial
          color="#a4dcec"
          emissive="#ffd79a"
          emissiveIntensity={0.14}
          roughness={0.1}
          metalness={0.1}
          envMapIntensity={0.9}
        />
      </mesh>
      <mesh position={[0, 1.05, 2.45]}>
        <boxGeometry args={[0.04, 0.86, 0.02]} />
        <meshStandardMaterial color="#7f513f" roughness={0.72} />
      </mesh>
      <mesh position={[0.34, 1.02, 2.43]}>
        <sphereGeometry args={[0.05, 8, 8]} />
        <meshStandardMaterial
          color="#d7b15d"
          metalness={0.55}
          roughness={0.3}
          envMapIntensity={0.8}
        />
      </mesh>
      <mesh castShadow position={[0, 0.09, 2.44]} material={stoneMaterial}>
        <boxGeometry args={[1.3, 0.18, 0.42]} />
      </mesh>

      <HouseWindow x={-1.75} y={1.9} />
      <HouseWindow x={1.75} y={1.9} />

      <group position={[0, 0.04, 3.1]}>
        <mesh receiveShadow material={stoneMaterial}>
          <boxGeometry args={[3.0, 0.18, 1.8]} />
        </mesh>
        <mesh receiveShadow position={[0, -0.1, 0.55]} material={stoneMaterial}>
          <boxGeometry args={[2.5, 0.12, 0.7]} />
        </mesh>
        {[-1.35, 1.35].map((x) => (
          <group key={x}>
            <mesh castShadow position={[x, 1.35, 0.65]} material={trimMaterial}>
              <cylinderGeometry args={[0.08, 0.09, 2.7, 8]} />
            </mesh>
            <mesh castShadow position={[x, 0.06, 0.65]} material={trimMaterial}>
              <cylinderGeometry args={[0.13, 0.15, 0.12, 10]} />
            </mesh>
          </group>
        ))}
        <mesh castShadow position={[0, 2.68, 0.55]} rotation-x={-0.12} material={roofMaterial}>
          <boxGeometry args={[3.1, 0.16, 1.5]} />
        </mesh>
        <mesh castShadow position={[0, 2.55, 0.55]} material={trimMaterial}>
          <boxGeometry args={[3.16, 0.08, 1.54]} />
        </mesh>
        <mesh castShadow position={[0, 0.18, -0.4]} material={trimMaterial}>
          <boxGeometry args={[2.4, 0.08, 0.4]} />
        </mesh>
        {[-0.85, 0.85].map((x) => (
          <mesh key={x} castShadow position={[x, 0.58, 0.25]} material={trimMaterial}>
            <boxGeometry args={[0.08, 0.72, 0.08]} />
          </mesh>
        ))}
        <mesh castShadow position={[0, 0.9, 0.25]} material={trimMaterial}>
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
      <mesh castShadow position={[0, 3.36, 2.31]} material={trimMaterial}>
        <boxGeometry args={[5.84, 0.14, 0.2]} />
      </mesh>
      <mesh castShadow position={[0, 3.36, -2.31]} material={trimMaterial}>
        <boxGeometry args={[5.84, 0.14, 0.2]} />
      </mesh>
      <mesh castShadow position={[2.31, 3.36, 0]} material={trimMaterial}>
        <boxGeometry args={[0.2, 0.14, 4.72]} />
      </mesh>
      <mesh castShadow position={[-2.31, 3.36, 0]} material={trimMaterial}>
        <boxGeometry args={[0.2, 0.14, 4.72]} />
      </mesh>
      <mesh castShadow position={[0, 5.2, 0]} material={trimMaterial}>
        <boxGeometry args={[0.12, 0.3, 0.12]} />
      </mesh>

      <mesh castShadow position={[1.5, 4.35, -0.8]} material={stoneMaterial}>
        <boxGeometry args={[0.5, 1.5, 0.5]} />
      </mesh>
      <mesh position={[1.5, 5.12, -0.8]} material={stoneMaterial}>
        <boxGeometry args={[0.62, 0.15, 0.62]} />
      </mesh>

      <group position={[-0.76, 1.7, 2.42]}>
        <mesh castShadow>
          <boxGeometry args={[0.16, 0.28, 0.16]} />
          <meshStandardMaterial color="#3b424b" metalness={0.4} roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.18, 0]}>
          <cylinderGeometry args={[0.11, 0.08, 0.18, 6]} />
          <meshStandardMaterial
            color="#ffe5ae"
            emissive="#ffc76a"
            emissiveIntensity={1.2}
            roughness={0.4}
          />
        </mesh>
      </group>

      <group position={[0, 0.02, 2.55]}>
        {Array.from({ length: 15 }, (_, index) => (
          <group key={index} position={[-2.55 + index * 0.365, 0, 0]}>
            <mesh castShadow position={[0, 0.38, 0]} material={trimMaterial}>
              <boxGeometry args={[0.1, 0.76, 0.1]} />
            </mesh>
            <mesh position={[0, 0.68, 0]} rotation-z={0.2} material={trimMaterial}>
              <boxGeometry args={[0.16, 0.2, 0.12]} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 0.5, 0]} material={trimMaterial}>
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
          <mesh castShadow receiveShadow>
            <icosahedronGeometry args={[0.38, 1]} />
            <meshStandardMaterial
              color={index === 0 ? '#7aa86d' : '#88b878'}
              roughness={0.9}
              envMapIntensity={0.2}
            />
          </mesh>
          <mesh castShadow position={[0.16, 0.16, 0.04]}>
            <icosahedronGeometry args={[0.2, 1]} />
            <meshStandardMaterial color="#6d9d5c" roughness={0.9} />
          </mesh>
        </group>
      ))}

      <group position={[2.9, 0.78, 3.2]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.05, 0.05, 1.3, 6]} />
          <meshStandardMaterial color="#f5eee1" roughness={0.85} />
        </mesh>
        <mesh castShadow position={[0, 0.62, 0]} rotation-z={Math.PI / 2}>
          <boxGeometry args={[0.55, 0.3, 0.28]} />
          <meshStandardMaterial color="#86b7ca" roughness={0.85} envMapIntensity={0.3} />
        </mesh>
      </group>
    </group>
  );
}
