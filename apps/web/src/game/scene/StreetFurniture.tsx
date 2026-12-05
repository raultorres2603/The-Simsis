import { useMemo } from 'react';

const FLOWER_COLORS = ['#f4a7b9', '#f6d37a', '#c7a7e8', '#f08b7e', '#f4c4d4'] as const;

interface BenchProps {
  position: [number, number];
  rotation: number;
}

function Bench({ position, rotation }: BenchProps) {
  return (
    <group position={[position[0], 0, position[1]]} rotation-y={rotation}>
      <mesh castShadow receiveShadow position={[0, 0.52, 0]}>
        <boxGeometry args={[1.75, 0.12, 0.55]} />
        <meshStandardMaterial color="#b9835f" roughness={0.9} />
      </mesh>
      <mesh castShadow position={[0, 0.94, -0.24]} rotation-x={-0.13}>
        <boxGeometry args={[1.75, 0.5, 0.1]} />
        <meshStandardMaterial color="#b9835f" roughness={0.9} />
      </mesh>
      {[-0.7, 0.7].map((x) => (
        <group key={x}>
          <mesh castShadow position={[x, 0.28, -0.17]}>
            <boxGeometry args={[0.09, 0.56, 0.09]} />
            <meshStandardMaterial color="#3c434c" metalness={0.25} roughness={0.65} />
          </mesh>
          <mesh castShadow position={[x, 0.28, 0.17]}>
            <boxGeometry args={[0.09, 0.56, 0.09]} />
            <meshStandardMaterial color="#3c434c" metalness={0.25} roughness={0.65} />
          </mesh>
          <mesh castShadow position={[x, 0.72, 0]}>
            <boxGeometry args={[0.09, 0.4, 0.09]} />
            <meshStandardMaterial color="#3c434c" metalness={0.25} roughness={0.65} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

interface LampProps {
  position: [number, number];
}

function StreetLamp({ position }: LampProps) {
  return (
    <group position={[position[0], 0, position[1]]}>
      <mesh castShadow position={[0, 0.1, 0]}>
        <cylinderGeometry args={[0.22, 0.28, 0.2, 10]} />
        <meshStandardMaterial color="#3b424b" roughness={0.7} />
      </mesh>
      <mesh castShadow position={[0, 1.65, 0]}>
        <cylinderGeometry args={[0.055, 0.075, 3.2, 8]} />
        <meshStandardMaterial color="#3b424b" roughness={0.7} />
      </mesh>
      <mesh castShadow position={[0, 3.36, 0]}>
        <boxGeometry args={[0.42, 0.52, 0.42]} />
        <meshStandardMaterial color="#3b424b" roughness={0.65} />
      </mesh>
      <mesh position={[0, 3.36, 0]}>
        <boxGeometry args={[0.3, 0.4, 0.3]} />
        <meshStandardMaterial
          color="#ffe5ae"
          emissive="#ffc76a"
          emissiveIntensity={1.6}
          roughness={0.35}
        />
      </mesh>
      <mesh castShadow position={[0, 3.7, 0]}>
        <coneGeometry args={[0.34, 0.25, 4]} />
        <meshStandardMaterial color="#3b424b" roughness={0.7} />
      </mesh>
      <pointLight color="#ffd89a" intensity={3.2} distance={7} decay={2} position={[0, 3.3, 0]} />
    </group>
  );
}

interface FlowerBedProps {
  position: [number, number];
}

function FlowerBed({ position }: FlowerBedProps) {
  const flowers = useMemo(
    () =>
      Array.from({ length: 11 }, (_, index) => {
        const angle = index * 2.399 + position[0];
        const radius = 0.25 + ((index * 5) % 7) * 0.1;
        return {
          x: Math.cos(angle) * radius,
          z: Math.sin(angle) * radius,
          color: FLOWER_COLORS[index % FLOWER_COLORS.length] ?? FLOWER_COLORS[0],
          scale: 0.8 + (index % 3) * 0.12,
        };
      }),
    [position],
  );

  return (
    <group position={[position[0], 0, position[1]]}>
      <mesh castShadow receiveShadow position={[0, 0.18, 0]}>
        <cylinderGeometry args={[1.16, 1.24, 0.36, 24]} />
        <meshStandardMaterial color="#c3a582" roughness={0.95} />
      </mesh>
      <mesh receiveShadow position={[0, 0.33, 0]}>
        <cylinderGeometry args={[1.03, 1.03, 0.1, 24]} />
        <meshStandardMaterial color="#6f523c" roughness={1} />
      </mesh>
      {flowers.map((flower, index) => (
        <group key={index} position={[flower.x, 0.38, flower.z]} scale={flower.scale}>
          <mesh>
            <cylinderGeometry args={[0.012, 0.018, 0.3, 5]} />
            <meshStandardMaterial color="#4d7f43" roughness={1} />
          </mesh>
          <mesh castShadow position={[0, 0.19, 0]}>
            <sphereGeometry args={[0.085, 8, 8]} />
            <meshStandardMaterial color={flower.color} roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.19, 0]}>
            <sphereGeometry args={[0.035, 6, 6]} />
            <meshStandardMaterial color="#f7df86" roughness={0.8} />
          </mesh>
        </group>
      ))}
      <mesh castShadow position={[0.55, 0.25, 0.6]} scale={[1.2, 0.6, 1]}>
        <icosahedronGeometry args={[0.28, 1]} />
        <meshStandardMaterial color="#6e9d5d" roughness={0.95} />
      </mesh>
    </group>
  );
}

function CafeTable({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh castShadow receiveShadow position={[0, 0.78, 0]}>
        <cylinderGeometry args={[0.72, 0.68, 0.08, 16]} />
        <meshStandardMaterial color="#f2e7d8" roughness={0.85} />
      </mesh>
      <mesh castShadow position={[0, 0.38, 0]}>
        <cylinderGeometry args={[0.06, 0.09, 0.76, 8]} />
        <meshStandardMaterial color="#4b4f56" metalness={0.3} roughness={0.6} />
      </mesh>
      <mesh castShadow position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.32, 0.36, 0.06, 12]} />
        <meshStandardMaterial color="#4b4f56" metalness={0.3} roughness={0.6} />
      </mesh>

      {(
        [
          [0, 0.78, -0.92, 0],
          [0, 0.78, 0.92, Math.PI],
          [0.92, 0.78, 0, Math.PI / 2],
        ] as const
      ).map(([chairX, chairY, chairZ, rotation], index) => (
        <group key={index} position={[chairX, chairY, chairZ]} rotation-y={rotation}>
          <mesh castShadow position={[0, -0.28, 0]}>
            <boxGeometry args={[0.46, 0.08, 0.46]} />
            <meshStandardMaterial color="#c97c5d" roughness={0.85} />
          </mesh>
          <mesh castShadow position={[0, -0.02, -0.2]}>
            <boxGeometry args={[0.46, 0.5, 0.07]} />
            <meshStandardMaterial color="#c97c5d" roughness={0.85} />
          </mesh>
          {[-0.17, 0.17].map((legX) => (
            <mesh key={legX} castShadow position={[legX, -0.53, 0]}>
              <boxGeometry args={[0.05, 0.44, 0.44]} />
              <meshStandardMaterial color="#4b4f56" roughness={0.7} />
            </mesh>
          ))}
        </group>
      ))}

      <mesh castShadow position={[0, 1.8, 0]}>
        <cylinderGeometry args={[0.04, 0.055, 2.0, 8]} />
        <meshStandardMaterial color="#4b4f56" metalness={0.2} roughness={0.65} />
      </mesh>
      <mesh castShadow position={[0, 2.82, 0]}>
        <coneGeometry args={[1.55, 0.5, 10]} />
        <meshStandardMaterial color="#f4e4cb" roughness={0.85} />
      </mesh>
      <mesh position={[0, 2.62, 0]}>
        <torusGeometry args={[1.38, 0.035, 6, 32]} />
        <meshStandardMaterial color="#d05d54" roughness={0.8} />
      </mesh>
      <mesh position={[0, 2.96, 0]}>
        <sphereGeometry args={[0.08, 8, 8]} />
        <meshStandardMaterial color="#d05d54" roughness={0.7} />
      </mesh>
    </group>
  );
}

export function StreetFurniture() {
  return (
    <group>
      <Bench position={[0.2, 7.7]} rotation={Math.PI} />
      <Bench position={[7.6, 1.9]} rotation={-Math.PI / 2} />
      <Bench position={[-4.9, 6.5]} rotation={2.5} />

      {[
        [-8.8, -8.8],
        [8.8, -8.8],
        [-8.8, 8.8],
        [8.8, 8.8],
      ].map(([x, z]) => (
        <StreetLamp key={`${x}-${z}`} position={[x as number, z as number]} />
      ))}

      {[
        [-4.8, -4.8],
        [4.8, -4.8],
        [-4.8, 4.8],
        [4.8, 4.8],
      ].map(([x, z]) => (
        <FlowerBed key={`${x}-${z}`} position={[x as number, z as number]} />
      ))}

      <CafeTable x={-7.4} z={-1.6} />
      <CafeTable x={-10.7} z={-0.9} />

      <group position={[-5.9, 0, -2.6]} rotation-y={0.35}>
        <mesh castShadow position={[-0.28, 0.55, 0]} rotation-z={-0.18}>
          <boxGeometry args={[0.75, 1.1, 0.06]} />
          <meshStandardMaterial color="#3c3a35" roughness={0.95} />
        </mesh>
        <mesh castShadow position={[0.28, 0.55, 0]} rotation-z={0.18}>
          <boxGeometry args={[0.75, 1.1, 0.06]} />
          <meshStandardMaterial color="#3c3a35" roughness={0.95} />
        </mesh>
        <mesh position={[0, 0.63, 0.035]}>
          <boxGeometry args={[0.56, 0.12, 0.02]} />
          <meshStandardMaterial color="#f2e7d8" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.45, 0.035]}>
          <boxGeometry args={[0.42, 0.08, 0.02]} />
          <meshStandardMaterial color="#e5b779" roughness={0.8} />
        </mesh>
      </group>
    </group>
  );
}
