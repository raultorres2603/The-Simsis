import { RoundedBox } from '@react-three/drei';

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
        <meshStandardMaterial color="#35404f" roughness={0.65} />
      </RoundedBox>
      <RoundedBox
        args={[width, height, 0.05]}
        position={[0, 0, 0.075]}
        radius={0.03}
        smoothness={3}
      >
        <meshStandardMaterial
          color="#9cd9ea"
          emissive="#ffd79a"
          emissiveIntensity={0.25}
          roughness={0.28}
        />
      </RoundedBox>
      <mesh position={[0, 0, 0.115]}>
        <boxGeometry args={[0.04, height, 0.025]} />
        <meshStandardMaterial color="#3a4554" />
      </mesh>
    </group>
  );
}

function Balcony({ y }: { y: number }) {
  return (
    <group position={[0, y, 3.22]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[5.9, 0.16, 1.05]} />
        <meshStandardMaterial color="#efe9df" roughness={0.9} />
      </mesh>
      {Array.from({ length: 13 }, (_, index) => (
        <mesh key={index} position={[-2.65 + index * 0.44, 0.48, 0.46]}>
          <boxGeometry args={[0.035, 0.9, 0.035]} />
          <meshStandardMaterial color="#4b5666" roughness={0.7} />
        </mesh>
      ))}
      <mesh position={[0, 0.94, 0.46]}>
        <boxGeometry args={[5.9, 0.045, 0.045]} />
        <meshStandardMaterial color="#4b5666" roughness={0.7} />
      </mesh>
      <group position={[-2.45, 0.22, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.2, 0.16, 0.34, 10]} />
          <meshStandardMaterial color="#c98d69" roughness={0.95} />
        </mesh>
        <mesh castShadow position={[0, 0.3, 0]}>
          <icosahedronGeometry args={[0.3, 1]} />
          <meshStandardMaterial color="#6da663" roughness={0.95} />
        </mesh>
      </group>
      <group position={[2.35, 0.22, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.18, 0.14, 0.3, 10]} />
          <meshStandardMaterial color="#c98d69" roughness={0.95} />
        </mesh>
        <mesh castShadow position={[0, 0.26, 0]}>
          <icosahedronGeometry args={[0.26, 1]} />
          <meshStandardMaterial color="#86b673" roughness={0.95} />
        </mesh>
      </group>
    </group>
  );
}

export function Residence() {
  return (
    <group position={[10.2, 0, -8.0]}>
      <RoundedBox
        args={[6.2, 9.3, 5.8]}
        radius={0.08}
        smoothness={4}
        castShadow
        receiveShadow
        position={[0, 4.65, 0]}
      >
        <meshStandardMaterial color="#eee7dc" roughness={0.9} />
      </RoundedBox>

      <mesh position={[-3.09, 4.65, 0]}>
        <boxGeometry args={[0.16, 9.3, 2.0]} />
        <meshStandardMaterial color="#5a6470" roughness={0.85} />
      </mesh>

      {[3.2, 6.4].map((y) => (
        <mesh key={y} receiveShadow position={[0, y, 0]}>
          <boxGeometry args={[6.45, 0.16, 6.05]} />
          <meshStandardMaterial color="#f7f1e8" roughness={0.85} />
        </mesh>
      ))}

      <mesh position={[0, 0.13, 0]}>
        <boxGeometry args={[6.4, 0.26, 6.0]} />
        <meshStandardMaterial color="#d6cfc3" roughness={0.95} />
      </mesh>

      {[1.75, 4.9, 8.05].map((y) => (
        <group key={y}>
          <ApartmentWindow x={-1.45} y={y} />
          <ApartmentWindow x={1.45} y={y} />
        </group>
      ))}

      <Balcony y={3.33} />
      <Balcony y={6.53} />

      {[1.8, 5.0].map((y) => (
        <group key={y} position={[3.13, y, 0.4]}>
          <mesh rotation-y={Math.PI / 2} position={[0, 0, 0]}>
            <boxGeometry args={[1.4, 1.5, 0.06]} />
            <meshStandardMaterial color="#9cd9ea" emissive="#ffd79a" emissiveIntensity={0.2} />
          </mesh>
          <mesh rotation-y={Math.PI / 2} position={[-0.04, 0, 0]}>
            <boxGeometry args={[1.58, 1.68, 0.1]} />
            <meshStandardMaterial color="#3b4656" roughness={0.6} />
          </mesh>
        </group>
      ))}

      <mesh castShadow receiveShadow position={[0, 9.36, 0]}>
        <boxGeometry args={[6.3, 0.14, 5.9]} />
        <meshStandardMaterial color="#d9d2c7" roughness={0.95} />
      </mesh>
      {(
        [
          [-2.9, 9.45, -2.7, 5.9, 0.4],
          [-2.9, 9.45, 2.7, 5.9, 0.4],
          [-2.9, 9.45, 0, 0.4, 5.4],
          [2.9, 9.45, 0, 0.4, 5.4],
        ] as const
      ).map(([x, y, z, width, depth], index) => (
        <mesh key={index} position={[x, y, z]}>
          <boxGeometry args={[width, 0.6, depth]} />
          <meshStandardMaterial color="#e8e1d6" roughness={0.9} />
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
            <meshStandardMaterial color="#8b6b51" roughness={0.95} />
          </mesh>
        ))}
        {[-1.2, 1.2].map((x) => (
          <mesh key={x} castShadow position={[x, 1.85, 0]}>
            <boxGeometry args={[0.18, 0.14, 2.8]} />
            <meshStandardMaterial color="#8b6b51" roughness={0.95} />
          </mesh>
        ))}
        <mesh castShadow position={[0, 1.5, 1.2]}>
          <cylinderGeometry args={[0.4, 0.32, 0.6, 12]} />
          <meshStandardMaterial color="#b87558" roughness={0.92} />
        </mesh>
        <mesh castShadow position={[0, 1.95, 1.2]}>
          <icosahedronGeometry args={[0.5, 1]} />
          <meshStandardMaterial color="#6ca562" roughness={0.95} />
        </mesh>
      </group>
    </group>
  );
}
