import { RoundedBox } from '@react-three/drei';
import { useState } from 'react';
import type * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { ParkedPBRMaterial } from '../loaders/ParkedPBRMaterial';
import { ASSET_ENTRIES, resolutionForTextureScale } from '../loaders/assetManifest';
import { getGraphicsConfig } from '../settings/GraphicsConfig';
import { useSurfaceMaterial } from '../textures';

function ApartmentWindow({
  x,
  y,
  width = 1.25,
  height = 1.55,
}: {
  x: number;
  y: number;
  width?: number;
  height?: number;
}) {
  return (
    <group position={[x, y, 2.93]}>
      <RoundedBox args={[width + 0.16, height + 0.16, 0.1]} radius={0.04} smoothness={3}>
        <meshStandardMaterial color="#35404f" roughness={0.6} envMapIntensity={0.35} />
      </RoundedBox>
      <RoundedBox
        args={[width, height, 0.05]}
        position={[0, 0, 0.075]}
        radius={0.03}
        smoothness={3}
      >
        <meshStandardMaterial
          color="#a4dcec"
          emissive="#ffd79a"
          emissiveIntensity={0.2}
          roughness={0.07}
          metalness={0.14}
          envMapIntensity={1.05}
        />
      </RoundedBox>
      <mesh position={[0, 0, 0.115]}>
        <boxGeometry args={[0.04, height, 0.025]} />
        <meshStandardMaterial color="#3a4554" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0, 0.115]}>
        <boxGeometry args={[width, 0.035, 0.025]} />
        <meshStandardMaterial color="#3a4554" roughness={0.6} />
      </mesh>
      <mesh castShadow position={[0, -height / 2 - 0.11, 0.05]}>
        <boxGeometry args={[width + 0.3, 0.08, 0.22]} />
        <meshStandardMaterial color="#e2d9cc" roughness={0.9} envMapIntensity={0.25} />
      </mesh>
      <mesh castShadow position={[0, height / 2 + 0.1, 0.03]}>
        <boxGeometry args={[width + 0.22, 0.09, 0.16]} />
        <meshStandardMaterial color="#e2d9cc" roughness={0.9} envMapIntensity={0.25} />
      </mesh>
    </group>
  );
}

function Balcony({ y }: { y: number }) {
  return (
    <group position={[0, y, 3.22]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[5.9, 0.16, 1.05]} />
        <meshStandardMaterial color="#efe9df" roughness={0.85} envMapIntensity={0.3} />
      </mesh>
      {Array.from({ length: 13 }, (_, index) => (
        <mesh key={index} position={[-2.65 + index * 0.44, 0.48, 0.46]}>
          <boxGeometry args={[0.035, 0.9, 0.035]} />
          <meshStandardMaterial
            color="#4b5666"
            roughness={0.55}
            metalness={0.3}
            envMapIntensity={0.6}
          />
        </mesh>
      ))}
      <mesh position={[0, 0.94, 0.46]}>
        <boxGeometry args={[5.9, 0.045, 0.045]} />
        <meshStandardMaterial
          color="#4b5666"
          roughness={0.55}
          metalness={0.3}
          envMapIntensity={0.6}
        />
      </mesh>
      <group position={[-2.45, 0.22, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.2, 0.16, 0.34, 10]} />
          <meshStandardMaterial color="#b77858" roughness={0.9} envMapIntensity={0.25} />
        </mesh>
        <mesh castShadow position={[0, 0.3, 0]}>
          <icosahedronGeometry args={[0.3, 1]} />
          <meshStandardMaterial color="#6da663" roughness={0.9} envMapIntensity={0.2} />
        </mesh>
        <mesh castShadow position={[0.14, 0.42, 0.06]}>
          <icosahedronGeometry args={[0.16, 1]} />
          <meshStandardMaterial color="#86b673" roughness={0.9} />
        </mesh>
      </group>
      <group position={[2.35, 0.22, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.18, 0.14, 0.3, 10]} />
          <meshStandardMaterial color="#b77858" roughness={0.9} envMapIntensity={0.25} />
        </mesh>
        <mesh castShadow position={[0, 0.26, 0]}>
          <icosahedronGeometry args={[0.26, 1]} />
          <meshStandardMaterial color="#86b673" roughness={0.9} envMapIntensity={0.2} />
        </mesh>
        <mesh position={[-0.1, 0.38, 0.04]}>
          <sphereGeometry args={[0.05, 6, 6]} />
          <meshStandardMaterial color="#f4a7b9" roughness={0.85} />
        </mesh>
      </group>
    </group>
  );
}

function RooftopUnit({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 9.74, z]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[1.15, 0.62, 0.82]} />
        <meshStandardMaterial
          color="#b9c0c7"
          roughness={0.55}
          metalness={0.35}
          envMapIntensity={0.8}
        />
      </mesh>
      {[-0.2, 0, 0.2].map((offset) => (
        <mesh key={offset} position={[0, offset, 0.42]}>
          <boxGeometry args={[0.9, 0.05, 0.02]} />
          <meshStandardMaterial color="#6e767e" roughness={0.65} metalness={0.3} />
        </mesh>
      ))}
      <mesh position={[0, 0.4, 0]}>
        <cylinderGeometry args={[0.18, 0.18, 0.12, 12]} />
        <meshStandardMaterial color="#899099" metalness={0.5} roughness={0.4} />
      </mesh>
    </group>
  );
}

export function Residence() {
  const wallMaterial = useSurfaceMaterial('plaster', 21, '#eee7dc', {
    envMapIntensity: 0.38,
    normalScale: 0.95,
    repeat: 2,
  });
  const graphics = useGameStore((state) => state.graphics);
  const graphicsConfig = getGraphicsConfig(graphics);
  const resolution = resolutionForTextureScale(graphicsConfig.textureScale);
  const [facadeMaterial, setFacadeMaterial] = useState<THREE.MeshStandardMaterial | null>(null);
  const stoneMaterial = useSurfaceMaterial('stone', 22, '#d9d2c7', {
    envMapIntensity: 0.45,
    normalScale: 1.05,
    repeat: 2,
  });
  const trimMaterial = useSurfaceMaterial('plaster', 23, '#f7f1e8', {
    envMapIntensity: 0.32,
    normalScale: 0.9,
    repeat: 2,
  });

  return (
    <group position={[10.2, 0, -8.0]}>
      <RoundedBox
        args={[6.2, 9.3, 5.8]}
        radius={0.08}
        smoothness={4}
        castShadow
        receiveShadow
        position={[0, 4.65, 0]}
        material={facadeMaterial ?? wallMaterial}
      />

      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.facade}
        options={{
          resolution,
          anisotropy: graphicsConfig.anisotropy,
          repeat: [2, 2],
          color: '#eee7dc',
          normalScale: 0.45,
        }}
        onMaterial={setFacadeMaterial}
      />

      <mesh position={[-3.09, 4.65, 0]}>
        <boxGeometry args={[0.16, 9.3, 2.0]} />
        <meshStandardMaterial
          color="#5a6470"
          roughness={0.7}
          metalness={0.15}
          envMapIntensity={0.45}
        />
      </mesh>

      {[3.2, 6.4].map((y) => (
        <mesh key={y} receiveShadow position={[0, y, 0]} material={trimMaterial}>
          <boxGeometry args={[6.45, 0.16, 6.05]} />
        </mesh>
      ))}

      <mesh position={[0, 0.13, 0]} material={stoneMaterial}>
        <boxGeometry args={[6.4, 0.26, 6.0]} />
      </mesh>
      <mesh position={[0, 0.3, 0]} material={stoneMaterial}>
        <boxGeometry args={[6.32, 0.12, 5.92]} />
      </mesh>

      {(
        [
          [-3.01, 4.65, -2.86],
          [3.01, 4.65, -2.86],
          [-3.01, 4.65, 2.86],
          [3.01, 4.65, 2.86],
        ] as const
      ).map(([x, y, z], index) => (
        <mesh key={index} castShadow receiveShadow position={[x, y, z]} material={trimMaterial}>
          <boxGeometry args={[0.14, 9.2, 0.14]} />
        </mesh>
      ))}

      {[1.75, 4.9, 8.05].map((y) => (
        <group key={y}>
          <ApartmentWindow x={-1.45} y={y} />
          <ApartmentWindow x={1.45} y={y} />
        </group>
      ))}

      <group position={[0, 1.12, 2.94]}>
        <RoundedBox args={[1.05, 2.24, 0.12]} radius={0.05} smoothness={3}>
          <meshStandardMaterial color="#4a5563" roughness={0.62} envMapIntensity={0.4} />
        </RoundedBox>
        <mesh position={[0, 0.12, 0.08]}>
          <boxGeometry args={[0.78, 1.3, 0.03]} />
          <meshStandardMaterial
            color="#a4dcec"
            emissive="#ffd79a"
            emissiveIntensity={0.16}
            roughness={0.08}
            metalness={0.12}
            envMapIntensity={1}
          />
        </mesh>
        <mesh position={[0.33, -0.15, 0.13]}>
          <sphereGeometry args={[0.05, 8, 8]} />
          <meshStandardMaterial color="#d8b054" metalness={0.55} roughness={0.3} />
        </mesh>
      </group>

      <mesh castShadow receiveShadow position={[0, 2.65, 3.12]}>
        <boxGeometry args={[1.75, 0.1, 0.9]} />
        <meshStandardMaterial color="#e7ded2" roughness={0.85} envMapIntensity={0.3} />
      </mesh>
      {[-0.72, 0.72].map((x) => (
        <mesh key={x} position={[x, 2.42, 3.5]}>
          <cylinderGeometry args={[0.035, 0.035, 0.42, 6]} />
          <meshStandardMaterial color="#4b5666" metalness={0.35} roughness={0.5} />
        </mesh>
      ))}
      <mesh castShadow position={[0, 0.12, 3.3]} material={stoneMaterial}>
        <boxGeometry args={[1.5, 0.16, 0.7]} />
      </mesh>

      {[-2.98, 2.98].map((x) => (
        <group key={x} position={[x, 4.7, 2.93]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.05, 0.05, 8.9, 8]} />
            <meshStandardMaterial
              color="#7f8790"
              roughness={0.5}
              metalness={0.45}
              envMapIntensity={0.7}
            />
          </mesh>
          {[-3.4, 0, 3.4].map((offset) => (
            <mesh key={offset} position={[0, offset, 0]}>
              <boxGeometry args={[0.14, 0.08, 0.12]} />
              <meshStandardMaterial color="#646c75" metalness={0.4} roughness={0.55} />
            </mesh>
          ))}
        </group>
      ))}

      <Balcony y={3.33} />
      <Balcony y={6.53} />

      {[1.8, 5.0].map((y) => (
        <group key={y} position={[3.13, y, 0.4]}>
          <mesh rotation-y={Math.PI / 2} position={[0, 0, 0]}>
            <boxGeometry args={[1.4, 1.5, 0.06]} />
            <meshStandardMaterial
              color="#a4dcec"
              emissive="#ffd79a"
              emissiveIntensity={0.18}
              roughness={0.08}
              metalness={0.12}
              envMapIntensity={1}
            />
          </mesh>
          <mesh rotation-y={Math.PI / 2} position={[-0.04, 0, 0]}>
            <boxGeometry args={[1.58, 1.68, 0.1]} />
            <meshStandardMaterial color="#3b4656" roughness={0.6} envMapIntensity={0.35} />
          </mesh>
        </group>
      ))}

      <mesh castShadow receiveShadow position={[0, 9.36, 0]} material={stoneMaterial}>
        <boxGeometry args={[6.3, 0.14, 5.9]} />
      </mesh>
      {(
        [
          [-2.9, 9.45, -2.7, 5.9, 0.4],
          [-2.9, 9.45, 2.7, 5.9, 0.4],
          [-2.9, 9.45, 0, 0.4, 5.4],
          [2.9, 9.45, 0, 0.4, 5.4],
        ] as const
      ).map(([x, y, z, width, depth], index) => (
        <mesh key={index} position={[x, y, z]} material={trimMaterial}>
          <boxGeometry args={[width, 0.6, depth]} />
        </mesh>
      ))}

      <group position={[1.4, 9.5, -0.9]}>
        {(
          [
            [-1.2, 0, -1.2],
            [1.2, 0, -1.2],
            [-1.2, 0, 1.2],
            [1.2, 0, 1.2],
          ] as const
        ).map(([x, , z], index) => (
          <mesh key={index} castShadow position={[x, 0.9, z]}>
            <boxGeometry args={[0.14, 1.8, 0.14]} />
            <meshStandardMaterial color="#8b6b51" roughness={0.9} />
          </mesh>
        ))}
        {[-1.2, 1.2].map((x) => (
          <mesh key={x} castShadow position={[x, 1.85, 0]}>
            <boxGeometry args={[0.18, 0.14, 2.8]} />
            <meshStandardMaterial color="#8b6b51" roughness={0.9} />
          </mesh>
        ))}
        <mesh castShadow position={[0, 1.5, 1.2]}>
          <cylinderGeometry args={[0.4, 0.32, 0.6, 12]} />
          <meshStandardMaterial color="#b87558" roughness={0.9} />
        </mesh>
        <mesh castShadow position={[0, 1.95, 1.2]}>
          <icosahedronGeometry args={[0.5, 1]} />
          <meshStandardMaterial color="#6ca562" roughness={0.9} />
        </mesh>
        <mesh castShadow position={[0.28, 2.1, 1.28]}>
          <icosahedronGeometry args={[0.24, 1]} />
          <meshStandardMaterial color="#86b673" roughness={0.9} />
        </mesh>
      </group>

      <RooftopUnit x={-1.4} z={-1.45} />
      <group position={[2.05, 9.95, 1.55]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.42, 0.42, 1.05, 12]} />
          <meshStandardMaterial color="#9aa3ab" metalness={0.35} roughness={0.55} />
        </mesh>
        <mesh castShadow position={[0, 0.56, 0]}>
          <cylinderGeometry args={[0.43, 0.43, 0.1, 12]} />
          <meshStandardMaterial color="#7f8891" metalness={0.4} roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
}
