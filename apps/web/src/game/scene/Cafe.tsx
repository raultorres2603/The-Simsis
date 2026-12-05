import { Html, RoundedBox } from '@react-three/drei';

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
        <meshStandardMaterial color="#fff8ed" roughness={0.75} />
      </RoundedBox>
      <RoundedBox
        args={[width, height, 0.06]}
        position={[0, 0, 0.085]}
        radius={0.04}
        smoothness={3}
      >
        <meshStandardMaterial
          color="#93d5e9"
          emissive="#ffc97c"
          emissiveIntensity={0.34}
          roughness={0.24}
          metalness={0.05}
        />
      </RoundedBox>
      <mesh position={[0, 0, 0.125]}>
        <boxGeometry args={[0.045, height, 0.025]} />
        <meshStandardMaterial color="#fff8ed" roughness={0.7} />
      </mesh>
    </group>
  );
}

function StripedAwning() {
  return (
    <group position={[0, 3.55, 3.02]} rotation-x={-0.16}>
      {Array.from({ length: 9 }, (_, index) => (
        <mesh key={index} castShadow position={[-3.2 + index * 0.8, 0, 0.68]}>
          <boxGeometry args={[0.8, 0.075, 1.55]} />
          <meshStandardMaterial color={index % 2 === 0 ? '#f7e6cc' : '#d95f56'} roughness={0.82} />
        </mesh>
      ))}
      {Array.from({ length: 9 }, (_, index) => (
        <mesh key={`trim-${index}`} castShadow position={[-3.2 + index * 0.8, -0.12, 1.44]}>
          <boxGeometry args={[0.8, 0.18, 0.04]} />
          <meshStandardMaterial color={index % 2 === 0 ? '#f7e6cc' : '#d95f56'} roughness={0.82} />
        </mesh>
      ))}
    </group>
  );
}

export function Cafe() {
  return (
    <group position={[-9.4, 0, -7.05]}>
      <RoundedBox
        args={[7.4, 4.6, 5.6]}
        radius={0.1}
        smoothness={4}
        castShadow
        receiveShadow
        position={[0, 2.3, 0]}
      >
        <meshStandardMaterial color="#f1e2cc" roughness={0.9} />
      </RoundedBox>

      <mesh receiveShadow position={[0, 0.22, 0]}>
        <boxGeometry args={[7.6, 0.44, 5.8]} />
        <meshStandardMaterial color="#e5d3b6" roughness={0.95} />
      </mesh>

      <Window x={-2.15} />
      <Window x={2.35} width={1.45} />

      <group position={[0.35, 1.18, 2.86]}>
        <RoundedBox args={[1.18, 2.36, 0.14]} radius={0.06} smoothness={3}>
          <meshStandardMaterial color="#624b3f" roughness={0.82} />
        </RoundedBox>
        <RoundedBox
          args={[0.88, 1.5, 0.05]}
          position={[0, 0.28, 0.09]}
          radius={0.03}
          smoothness={3}
        >
          <meshStandardMaterial
            color="#93d5e9"
            emissive="#ffc97c"
            emissiveIntensity={0.25}
            roughness={0.35}
          />
        </RoundedBox>
        <mesh position={[0.38, -0.1, 0.18]}>
          <sphereGeometry args={[0.055, 8, 8]} />
          <meshStandardMaterial color="#d8b054" metalness={0.5} roughness={0.35} />
        </mesh>
      </group>

      <mesh position={[0, 1.7, 2.52]}>
        <boxGeometry args={[6.0, 2.2, 0.08]} />
        <meshStandardMaterial color="#6b4637" roughness={0.9} />
      </mesh>
      {[-1.5, 1.6].map((x) => (
        <group key={x} position={[x, 2.2, 2.62]}>
          <mesh>
            <sphereGeometry args={[0.11, 12, 8]} />
            <meshStandardMaterial
              color="#ffe2a1"
              emissive="#ffc76a"
              emissiveIntensity={1.5}
              roughness={0.4}
            />
          </mesh>
          <mesh position={[0, -0.22, 0]}>
            <cylinderGeometry args={[0.012, 0.012, 0.35, 6]} />
            <meshStandardMaterial color="#4b3a30" />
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
        <meshStandardMaterial color="#3f3330" roughness={0.75} />
      </RoundedBox>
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

      <mesh castShadow position={[0, 5.35, 0]} rotation-y={Math.PI / 4} scale={[1.28, 1, 0.97]}>
        <coneGeometry args={[4.55, 1.8, 4]} />
        <meshStandardMaterial color="#57443d" roughness={0.9} flatShading />
      </mesh>
      <mesh castShadow position={[-2.35, 5.35, -0.8]}>
        <boxGeometry args={[0.62, 1.9, 0.62]} />
        <meshStandardMaterial color="#8f7764" roughness={0.95} />
      </mesh>
      <mesh position={[-2.35, 6.35, -0.8]}>
        <boxGeometry args={[0.75, 0.18, 0.75]} />
        <meshStandardMaterial color="#71594a" roughness={0.95} />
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
            <meshStandardMaterial color="#c47b5e" roughness={0.9} />
          </mesh>
          <mesh castShadow position={[0, 0.48, 0]}>
            <icosahedronGeometry args={[0.33, 1]} />
            <meshStandardMaterial color={index === 0 ? '#5f9558' : '#7fb36f'} roughness={0.95} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
