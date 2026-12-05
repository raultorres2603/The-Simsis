import { RoundedBox } from '@react-three/drei';

function HouseWindow({ x, y }: { x: number; y: number }) {
  return (
    <group position={[x, y, 2.32]}>
      <RoundedBox args={[1.52, 1.5, 0.12]} radius={0.04} smoothness={3}>
        <meshStandardMaterial color="#f8f0e3" roughness={0.8} />
      </RoundedBox>
      <RoundedBox args={[1.28, 1.26, 0.05]} position={[0, 0, 0.09]} radius={0.03} smoothness={3}>
        <meshStandardMaterial
          color="#8fd2e8"
          emissive="#ffd79a"
          emissiveIntensity={0.24}
          roughness={0.3}
        />
      </RoundedBox>
      <mesh position={[0, 0, 0.125]}>
        <boxGeometry args={[0.04, 1.26, 0.02]} />
        <meshStandardMaterial color="#f8f0e3" />
      </mesh>
      <group position={[0, -0.86, 0.24]}>
        <mesh castShadow>
          <boxGeometry args={[1.45, 0.22, 0.35]} />
          <meshStandardMaterial color="#b98261" roughness={0.95} />
        </mesh>
        {[-0.45, 0, 0.45].map((flowerX) => (
          <mesh key={flowerX} castShadow position={[flowerX, 0.18, 0.02]}>
            <sphereGeometry args={[0.12, 8, 8]} />
            <meshStandardMaterial color="#f2a3b7" roughness={0.9} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

export function House() {
  return (
    <group position={[-10.2, 0, 8.1]} rotation-y={Math.PI}>
      <RoundedBox
        args={[5.6, 3.4, 4.6]}
        radius={0.08}
        smoothness={4}
        castShadow
        receiveShadow
        position={[0, 1.7, 0]}
      >
        <meshStandardMaterial color="#f1d8cf" roughness={0.9} />
      </RoundedBox>

      <mesh receiveShadow position={[0, 0.16, 0]}>
        <boxGeometry args={[5.8, 0.32, 4.8]} />
        <meshStandardMaterial color="#d8c3b4" roughness={0.95} />
      </mesh>

      <RoundedBox args={[1.05, 2.1, 0.12]} radius={0.05} smoothness={3} position={[0, 1.05, 2.34]}>
        <meshStandardMaterial color="#8f5e4a" roughness={0.82} />
      </RoundedBox>
      <mesh position={[0.34, 1.02, 2.43]}>
        <sphereGeometry args={[0.05, 8, 8]} />
        <meshStandardMaterial color="#d7b15d" metalness={0.45} roughness={0.35} />
      </mesh>

      <HouseWindow x={-1.75} y={1.9} />
      <HouseWindow x={1.75} y={1.9} />

      <group position={[0, 0.04, 3.1]}>
        <mesh receiveShadow>
          <boxGeometry args={[3.0, 0.18, 1.8]} />
          <meshStandardMaterial color="#d8c3b4" roughness={0.95} />
        </mesh>
        <mesh receiveShadow position={[0, -0.1, 0.55]}>
          <boxGeometry args={[2.5, 0.12, 0.7]} />
          <meshStandardMaterial color="#cbb5a6" roughness={0.95} />
        </mesh>
        {[-1.35, 1.35].map((x) => (
          <mesh key={x} castShadow position={[x, 1.35, 0.65]}>
            <cylinderGeometry args={[0.08, 0.09, 2.7, 8]} />
            <meshStandardMaterial color="#f8f0e3" roughness={0.9} />
          </mesh>
        ))}
        <mesh castShadow position={[0, 2.68, 0.55]} rotation-x={-0.12}>
          <boxGeometry args={[3.1, 0.16, 1.5]} />
          <meshStandardMaterial color="#9c5d4e" roughness={0.9} />
        </mesh>
      </group>

      <mesh castShadow position={[0, 4.18, 0]} rotation-y={Math.PI / 4} scale={[1.1, 1, 0.92]}>
        <coneGeometry args={[3.75, 1.9, 4]} />
        <meshStandardMaterial color="#6d4c45" roughness={0.9} flatShading />
      </mesh>

      <mesh castShadow position={[1.5, 4.35, -0.8]}>
        <boxGeometry args={[0.5, 1.5, 0.5]} />
        <meshStandardMaterial color="#a48a74" roughness={0.95} />
      </mesh>
      <mesh position={[1.5, 5.12, -0.8]}>
        <boxGeometry args={[0.62, 0.15, 0.62]} />
        <meshStandardMaterial color="#856d5a" roughness={0.95} />
      </mesh>

      <group position={[0, 0.02, 2.55]}>
        {Array.from({ length: 15 }, (_, index) => (
          <group key={index} position={[-2.55 + index * 0.365, 0, 0]}>
            <mesh castShadow position={[0, 0.38, 0]}>
              <boxGeometry args={[0.1, 0.76, 0.1]} />
              <meshStandardMaterial color="#f7f1e8" roughness={0.85} />
            </mesh>
            <mesh position={[0, 0.68, 0]} rotation-z={0.2}>
              <boxGeometry args={[0.16, 0.2, 0.12]} />
              <meshStandardMaterial color="#f7f1e8" roughness={0.85} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 0.5, 0]}>
          <boxGeometry args={[5.4, 0.08, 0.08]} />
          <meshStandardMaterial color="#f7f1e8" roughness={0.85} />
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
          <mesh castShadow>
            <icosahedronGeometry args={[0.38, 1]} />
            <meshStandardMaterial color={index === 0 ? '#7aa86d' : '#88b878'} roughness={0.95} />
          </mesh>
        </group>
      ))}

      <group position={[2.9, 0.78, 3.2]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.05, 0.05, 1.3, 6]} />
          <meshStandardMaterial color="#f5eee1" roughness={0.9} />
        </mesh>
        <mesh castShadow position={[0, 0.62, 0]} rotation-z={Math.PI / 2}>
          <boxGeometry args={[0.55, 0.3, 0.28]} />
          <meshStandardMaterial color="#86b7ca" roughness={0.9} />
        </mesh>
      </group>
    </group>
  );
}
