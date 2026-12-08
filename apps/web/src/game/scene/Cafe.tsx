import { Html, RoundedBox } from '@react-three/drei';
import { useState } from 'react';
import type * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { ParkedPBRMaterial } from '../loaders/ParkedPBRMaterial';
import { ASSET_ENTRIES, resolutionForTextureScale } from '../loaders/assetManifest';
import { getGraphicsConfig } from '../settings/GraphicsConfig';
import { useSurfaceMaterial } from '../textures';

interface WindowProps {
  x: number;
  y?: number;
  width?: number;
  height?: number;
  rotationY?: number;
  z?: number;
}

function Window({ x, y = 2.05, width = 1.7, height = 1.6, rotationY = 0, z = 2.84 }: WindowProps) {
  return (
    <group position={[x, y, z]} rotation-y={rotationY}>
      <RoundedBox args={[width + 0.18, height + 0.18, 0.12]} radius={0.05} smoothness={3}>
        <meshStandardMaterial color="#fff8ed" roughness={0.7} envMapIntensity={0.4} />
      </RoundedBox>
      <RoundedBox
        args={[width, height, 0.06]}
        position={[0, 0, 0.085]}
        radius={0.04}
        smoothness={3}
      >
        <meshStandardMaterial
          color="#a7dcec"
          emissive="#ffc97c"
          emissiveIntensity={0.22}
          roughness={0.06}
          metalness={0.14}
          envMapIntensity={1.1}
        />
      </RoundedBox>
      <mesh position={[0, 0, 0.125]}>
        <boxGeometry args={[0.045, height, 0.025]} />
        <meshStandardMaterial color="#fff8ed" roughness={0.7} envMapIntensity={0.4} />
      </mesh>
      <mesh position={[0, 0, 0.125]}>
        <boxGeometry args={[width, 0.04, 0.025]} />
        <meshStandardMaterial color="#fff8ed" roughness={0.7} envMapIntensity={0.4} />
      </mesh>
      {rotationY === 0 && (
        <>
          <mesh castShadow position={[0, -height / 2 - 0.12, 0.06]}>
            <boxGeometry args={[width + 0.26, 0.08, 0.24]} />
            <meshStandardMaterial color="#e7d7c2" roughness={0.9} envMapIntensity={0.25} />
          </mesh>
          <mesh castShadow position={[0, height / 2 + 0.1, 0.02]}>
            <boxGeometry args={[width + 0.24, 0.09, 0.16]} />
            <meshStandardMaterial color="#e7d7c2" roughness={0.9} envMapIntensity={0.25} />
          </mesh>
        </>
      )}
    </group>
  );
}

function StripedAwning() {
  return (
    <group position={[0, 3.55, 3.02]} rotation-x={-0.16}>
      {Array.from({ length: 9 }, (_, index) => (
        <mesh key={index} castShadow position={[-3.2 + index * 0.8, 0, 0.68]}>
          <boxGeometry args={[0.8, 0.075, 1.55]} />
          <meshStandardMaterial
            color={index % 2 === 0 ? '#f7e6cc' : '#d95f56'}
            roughness={0.78}
            envMapIntensity={0.3}
          />
        </mesh>
      ))}
      {Array.from({ length: 9 }, (_, index) => (
        <mesh key={`trim-${index}`} castShadow position={[-3.2 + index * 0.8, -0.12, 1.44]}>
          <boxGeometry args={[0.8, 0.18, 0.04]} />
          <meshStandardMaterial
            color={index % 2 === 0 ? '#f7e6cc' : '#d95f56'}
            roughness={0.78}
            envMapIntensity={0.3}
          />
        </mesh>
      ))}
      <mesh castShadow position={[0, 0.02, 1.46]} rotation-x={0.02}>
        <boxGeometry args={[7.24, 0.05, 0.05]} />
        <meshStandardMaterial color="#8a5b45" roughness={0.75} />
      </mesh>
    </group>
  );
}

export function Cafe() {
  const wallMaterial = useSurfaceMaterial('plaster', 11, '#f1e2cc', {
    envMapIntensity: 0.4,
    normalScale: 0.95,
    repeat: 2,
  });
  const graphics = useGameStore((state) => state.graphics);
  const graphicsConfig = getGraphicsConfig(graphics);
  const resolution = resolutionForTextureScale(graphicsConfig.textureScale);
  const [facadeMaterial, setFacadeMaterial] = useState<THREE.MeshStandardMaterial | null>(null);
  const foundationMaterial = useSurfaceMaterial('stone', 12, '#e5d3b6', {
    envMapIntensity: 0.45,
    normalScale: 1.1,
    repeat: 2,
  });
  const roofMaterial = useSurfaceMaterial('shingle', 13, '#57443d', {
    envMapIntensity: 0.35,
    normalScale: 1.1,
    repeat: 2,
    flatShading: true,
  });
  const trimMaterial = useSurfaceMaterial('plaster', 14, '#f6e8d4', {
    envMapIntensity: 0.35,
    normalScale: 0.9,
    repeat: 2,
  });

  return (
    <group position={[-9.4, 0, -7.05]}>
      <RoundedBox
        args={[7.4, 4.6, 5.6]}
        radius={0.1}
        smoothness={4}
        castShadow
        receiveShadow
        position={[0, 2.3, 0]}
        material={facadeMaterial ?? wallMaterial}
      />

      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.facade}
        options={{
          resolution,
          anisotropy: graphicsConfig.anisotropy,
          repeat: [2, 2],
          color: '#f1e2cc',
          normalScale: 0.45,
        }}
        onMaterial={setFacadeMaterial}
      />

      <mesh receiveShadow position={[0, 0.22, 0]} material={foundationMaterial}>
        <boxGeometry args={[7.56, 0.44, 5.76]} />
      </mesh>
      <mesh receiveShadow position={[0, 0.46, 0]} material={foundationMaterial}>
        <boxGeometry args={[7.56, 0.12, 5.76]} />
      </mesh>

      <mesh castShadow receiveShadow position={[0, 3.92, 0]} material={trimMaterial}>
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
        <mesh key={index} castShadow position={[x, y, z]} material={trimMaterial}>
          <boxGeometry args={[0.18, 4.1, 0.18]} />
        </mesh>
      ))}

      <Window x={-2.15} />
      <Window x={2.35} width={1.45} />

      <group position={[0.35, 1.18, 2.86]}>
        <RoundedBox args={[1.18, 2.36, 0.14]} radius={0.06} smoothness={3}>
          <meshStandardMaterial color="#5d4436" roughness={0.7} envMapIntensity={0.35} />
        </RoundedBox>
        <RoundedBox
          args={[0.88, 1.5, 0.05]}
          position={[0, 0.28, 0.09]}
          radius={0.03}
          smoothness={3}
        >
          <meshStandardMaterial
            color="#a7dcec"
            emissive="#ffc97c"
            emissiveIntensity={0.2}
            roughness={0.08}
            metalness={0.12}
            envMapIntensity={1.05}
          />
        </RoundedBox>
        <mesh position={[0, 0.28, 0.12]}>
          <boxGeometry args={[0.04, 1.5, 0.02]} />
          <meshStandardMaterial color="#5d4436" roughness={0.7} />
        </mesh>
        <mesh position={[0.38, -0.1, 0.18]}>
          <sphereGeometry args={[0.055, 8, 8]} />
          <meshStandardMaterial
            color="#d8b054"
            metalness={0.55}
            roughness={0.3}
            envMapIntensity={0.8}
          />
        </mesh>
      </group>

      <mesh castShadow receiveShadow position={[0, 0.1, 3.02]} material={foundationMaterial}>
        <boxGeometry args={[1.5, 0.18, 0.55]} />
      </mesh>

      <mesh position={[0, 1.7, 2.52]}>
        <boxGeometry args={[6.0, 2.2, 0.08]} />
        <meshStandardMaterial color="#6b4637" roughness={0.82} envMapIntensity={0.35} />
      </mesh>
      {[-0.75, 1.28].map((x) => (
        <group key={x} position={[x, 2.2, 2.95]}>
          <mesh>
            <sphereGeometry args={[0.11, 12, 8]} />
            <meshStandardMaterial
              color="#ffe2a1"
              emissive="#ffc76a"
              emissiveIntensity={1.5}
              roughness={0.35}
              envMapIntensity={0.6}
            />
          </mesh>
          <mesh position={[0, -0.22, 0]}>
            <cylinderGeometry args={[0.012, 0.012, 0.35, 6]} />
            <meshStandardMaterial color="#4b3a30" />
          </mesh>
          <mesh position={[0, 0.13, 0]}>
            <cylinderGeometry args={[0.14, 0.11, 0.05, 10]} />
            <meshStandardMaterial color="#3b424b" metalness={0.4} roughness={0.5} />
          </mesh>
        </group>
      ))}

      <StripedAwning />

      <RoundedBox
        args={[3.2, 0.86, 0.16]}
        radius={0.08}
        smoothness={3}
        castShadow
        position={[0, 4.15, 2.92]}
      >
        <meshStandardMaterial color="#3f3330" roughness={0.68} envMapIntensity={0.4} />
      </RoundedBox>
      <mesh position={[0, 4.15, 3.01]}>
        <boxGeometry args={[3.0, 0.66, 0.01]} />
        <meshStandardMaterial color="#4a3b36" roughness={0.8} />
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
      <mesh castShadow position={[0, 4.58, 2.86]} material={trimMaterial}>
        <boxGeometry args={[7.56, 0.16, 0.26]} />
      </mesh>
      <mesh castShadow position={[0, 4.58, -2.86]} material={trimMaterial}>
        <boxGeometry args={[7.56, 0.16, 0.26]} />
      </mesh>
      <mesh castShadow position={[3.68, 4.58, 0]} material={trimMaterial}>
        <boxGeometry args={[0.2, 0.16, 5.76]} />
      </mesh>
      <mesh castShadow position={[-3.68, 4.58, 0]} material={trimMaterial}>
        <boxGeometry args={[0.2, 0.16, 5.76]} />
      </mesh>

      <mesh castShadow position={[-2.35, 5.35, -0.8]} material={foundationMaterial}>
        <boxGeometry args={[0.62, 1.9, 0.62]} />
      </mesh>
      <mesh position={[-2.35, 6.35, -0.8]} material={trimMaterial}>
        <boxGeometry args={[0.75, 0.18, 0.75]} />
      </mesh>

      <Window x={3.72} y={2.4} z={0.4} width={1.4} height={1.5} rotationY={Math.PI / 2} />
      <Window x={3.72} y={2.4} z={-1.5} width={1.2} height={1.2} rotationY={Math.PI / 2} />

      {(
        [
          [-3.1, 0.7, 3.1],
          [3.1, 0.55, 3.0],
        ] as const
      ).map(([x, y, z], index) => (
        <group key={index} position={[x, y, z]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.24, 0.18, 0.5, 10]} />
            <meshStandardMaterial color="#a96b51" roughness={0.85} envMapIntensity={0.3} />
          </mesh>
          <mesh castShadow position={[0, 0.48, 0]}>
            <icosahedronGeometry args={[0.33, 1]} />
            <meshStandardMaterial
              color={index === 0 ? '#5f9558' : '#7fb36f'}
              roughness={0.9}
              envMapIntensity={0.2}
            />
          </mesh>
          <mesh castShadow position={[0.16, 0.6, 0.08]}>
            <icosahedronGeometry args={[0.18, 1]} />
            <meshStandardMaterial color="#8cbc77" roughness={0.9} />
          </mesh>
          {[0, 0.13].map((offset) => (
            <mesh key={offset} position={[offset, 0.7, 0.02]}>
              <sphereGeometry args={[0.05, 6, 6]} />
              <meshStandardMaterial color={index === 0 ? '#f4a7b9' : '#f6d37a'} roughness={0.85} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}
